import { MAPS_CATALOG, FOW_GRID, repo, getUserColor } from "../repo.js";
import { store } from "../store.js";

const DEFAULT_STAGE_W = 1536;
const DEFAULT_STAGE_H = 864;

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2;
}

function drawFowOnCanvas(ctx, w, h, revealed, isAdmin) {
  ctx.clearRect(0, 0, w, h);
  const cellW = w / FOW_GRID.cols;
  const cellH = h / FOW_GRID.rows;
  ctx.fillStyle = isAdmin ? "rgba(8, 4, 22, 0.58)" : "rgba(6, 3, 18, 0.98)";
  for (let r = 0; r < FOW_GRID.rows; r += 1) {
    for (let c = 0; c < FOW_GRID.cols; c += 1) {
      if (revealed[r]?.[c]) continue;
      ctx.fillRect(c * cellW, r * cellH, cellW + 0.5, cellH + 0.5);
    }
  }
}

export function mountMaps(root, modalHost) {
  const isAdmin = store.role === "admin";
  let activeMapId = null;
  let mode = "view"; // "view" | "pin" | "draw" | "fow"
  let scope = "personal"; // "personal" | "global"
  let drawTool = "pen"; // "pen" | "eraser"
  let fowAction = "reveal"; // "reveal" | "hide" | "rect-reveal" | "rect-hide"
  let modalEscHandler = null;

  // Pan/zoom state
  let scale = 1;
  let tx = 0;
  let ty = 0;

  // Active pointer gestures
  const pointers = new Map();
  let lastPinchDist = null;
  let isPanning = false;
  let panStart = { x: 0, y: 0, tx: 0, ty: 0 };
  let activeStroke = null;
  let isPaintingFow = false;
  let fowRectStart = null;
  let fowRectCurrent = null;
  let pendingFowMap = new Map();
  let fowFlushTimer = null;
  let unsubMaps = null;

  function clearFowTimer() {
    if (fowFlushTimer) {
      clearTimeout(fowFlushTimer);
      fowFlushTimer = null;
    }
    pendingFowMap.clear();
  }

  function resetStageGestures() {
    pointers.clear();
    lastPinchDist = null;
    isPanning = false;
    activeStroke = null;
    isPaintingFow = false;
    fowRectStart = null;
    fowRectCurrent = null;
    clearFowTimer();
  }

  function closeModal() {
    if (!modalHost) return;
    modalHost.hidden = true;
    modalHost.innerHTML = "";
    if (modalEscHandler) {
      document.removeEventListener("keydown", modalEscHandler);
      modalEscHandler = null;
    }
  }

  function openModal(html, wireFn) {
    if (!modalHost) return;
    modalHost.innerHTML = `<div class="modal__panel mailModal__panel" role="dialog" aria-modal="true">${html}</div>`;
    modalHost.hidden = false;

    const onBackdrop = (e) => {
      if (e.target === modalHost) cleanup();
    };
    const cleanup = () => {
      modalHost.removeEventListener("click", onBackdrop);
      closeModal();
    };

    modalHost.addEventListener("click", onBackdrop);
    modalEscHandler = (e) => {
      if (e.key === "Escape") cleanup();
    };
    document.addEventListener("keydown", modalEscHandler);
    wireFn(cleanup);
  }

  function renderGalleryPreviews() {
    root.querySelectorAll(".mapTilePreview").forEach((wrap) => {
      const mapId = wrap.dataset.mapId;
      const canvas = wrap.querySelector(".mapTilePreview__fow");
      if (!canvas) return;
      const state = repo.loadMapState(mapId, store.userId);
      const ctx = canvas.getContext("2d");
      drawFowOnCanvas(
        ctx,
        canvas.width,
        canvas.height,
        state.revealed,
        isAdmin,
      );
    });
  }

  function renderGallery() {
    resetStageGestures();
    if (unsubMaps) {
      unsubMaps();
      unsubMaps = null;
    }

    root.innerHTML = `
      <section class="mapsGalleryView">
        <div class="mapsGrid">
          ${MAPS_CATALOG.map((m) => {
            const w = Number(m.width) || DEFAULT_STAGE_W;
            const h = Number(m.height) || DEFAULT_STAGE_H;
            const previewW = 320;
            const previewH = Math.round((previewW * h) / w);
            return `
            <button type="button" class="mapTile" data-map-id="${escapeHtml(m.id)}">
              <div class="mapTilePreview" data-map-id="${escapeHtml(m.id)}" style="aspect-ratio:${w} / ${h};">
                <img class="mapTilePreview__img" src="${escapeHtml(m.imageUrl)}" alt="${escapeHtml(m.title)}" loading="lazy" decoding="async" />
                <canvas class="mapTilePreview__fow" width="${previewW}" height="${previewH}"></canvas>
              </div>
              <div class="mapTile__body">
                <span class="mapTile__scale">${escapeHtml(m.scale)}</span>
                <h3 class="mapTile__title">${escapeHtml(m.title)}</h3>
                <p class="mapTile__summary">${escapeHtml(m.summary)}</p>
              </div>
            </button>
          `;
          }).join("")}
        </div>
      </section>
    `;

    root.querySelectorAll(".mapTile").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeMapId = btn.dataset.mapId;
        scale = 1;
        tx = 0;
        ty = 0;
        mode = "view";
        renderStage();
      });
    });

    renderGalleryPreviews();
    unsubMaps = repo.subscribeMaps(() => renderGalleryPreviews());
  }

  function eraseStrokeAt(pt) {
    const state = repo.loadMapState(activeMapId, store.userId);
    const list =
      scope === "global" ? state.globalStrokes : state.personalStrokes;
    const hitRadius = 0.035;
    const hitRadiusSq = hitRadius * hitRadius;

    const target = [...list].reverse().find((s) => {
      if (scope === "global" && !isAdmin && s.ownerId !== store.userId) {
        return false;
      }
      const pts = s.points || [];
      for (let i = 0; i < pts.length - 1; i += 1) {
        if (
          pointToSegmentDistSq(
            pt.x,
            pt.y,
            pts[i].x,
            pts[i].y,
            pts[i + 1].x,
            pts[i + 1].y,
          ) <= hitRadiusSq
        ) {
          return true;
        }
      }
      return false;
    });

    if (!target) return false;
    return Boolean(
      repo.deleteMapStroke?.(activeMapId, target.id, scope, store.userId),
    );
  }

  function renderStage() {
    resetStageGestures();
    if (unsubMaps) {
      unsubMaps();
      unsubMaps = null;
    }

    const mapMeta = MAPS_CATALOG.find((m) => m.id === activeMapId);
    if (!mapMeta) {
      renderGallery();
      return;
    }

    const stageW = Number(mapMeta.width) || DEFAULT_STAGE_W;
    const stageH = Number(mapMeta.height) || DEFAULT_STAGE_H;

    root.innerHTML = `
      <section class="mapStageView">
        <div class="mapBar">
          <button type="button" class="friendCard__edit" id="mapBackBtn">← Maps</button>
          <span class="mapBar__title">${escapeHtml(mapMeta.title)}</span>
          <button type="button" class="friendCard__edit" id="mapResetZoomBtn">100%</button>
        </div>

        <div class="mapTools">
          <div class="mapTools__modes">
            <button type="button" class="invSortBtn ${mode === "view" ? "invSortBtn--active" : ""}" data-mode="view">View</button>
            <button type="button" class="invSortBtn ${mode === "pin" ? "invSortBtn--active" : ""}" data-mode="pin">Pin</button>
            <button type="button" class="invSortBtn ${mode === "draw" ? "invSortBtn--active" : ""}" data-mode="draw">Draw</button>
            ${isAdmin ? `<button type="button" class="invSortBtn ${mode === "fow" ? "invSortBtn--active" : ""}" data-mode="fow">FoW</button>` : ""}
          </div>

          <div class="mapTools__scope" id="mapScopeRow" ${mode === "fow" ? "hidden" : ""}>
            <button type="button" class="invSortBtn ${scope === "personal" ? "invSortBtn--active" : ""}" data-scope="personal">Account</button>
            <button type="button" class="invSortBtn ${scope === "global" ? "invSortBtn--active" : ""}" data-scope="global">Global</button>
            ${
              mode === "draw"
                ? `
              <button type="button" class="invSortBtn ${drawTool === "pen" ? "invSortBtn--active" : ""}" data-draw="pen">Pen</button>
              <button type="button" class="invSortBtn ${drawTool === "eraser" ? "invSortBtn--active" : ""}" data-draw="eraser">Erase</button>
              <button type="button" class="friendCard__edit" id="mapUndoBtn">Undo</button>
              <button type="button" class="friendCard__remove" id="mapClearBtn">Clear</button>
            `
                : ""
            }
          </div>

          ${
            isAdmin && mode === "fow"
              ? `
            <div class="mapTools__scope">
              <button type="button" class="invSortBtn ${fowAction === "reveal" ? "invSortBtn--active" : ""}" data-fow="reveal">Lift Brush</button>
              <button type="button" class="invSortBtn ${fowAction === "hide" ? "invSortBtn--active" : ""}" data-fow="hide">Fog Brush</button>
              <button type="button" class="invSortBtn ${fowAction === "rect-reveal" ? "invSortBtn--active" : ""}" data-fow="rect-reveal">Box Lift</button>
              <button type="button" class="invSortBtn ${fowAction === "rect-hide" ? "invSortBtn--active" : ""}" data-fow="rect-hide">Box Fog</button>
              <button type="button" class="friendCard__edit" id="fowRevealAllBtn">Reveal All</button>
              <button type="button" class="friendCard__remove" id="fowResetBtn">Reset Fog</button>
            </div>
          `
              : ""
          }
        </div>

        <div class="mapViewport" id="mapViewport">
          <div class="mapCanvasWrap" id="mapCanvasWrap" style="width:${stageW}px;height:${stageH}px;">
            <img class="mapBaseImg" src="${escapeHtml(mapMeta.imageUrl)}" alt="${escapeHtml(mapMeta.title)}" decoding="async" draggable="false" />
            <canvas class="mapDrawCanvas" id="mapDrawCanvas" width="${stageW}" height="${stageH}"></canvas>
            <canvas class="mapFowCanvas" id="mapFowCanvas" width="${stageW}" height="${stageH}"></canvas>
            <div class="mapPinsLayer" id="mapPinsLayer"></div>
          </div>
        </div>
      </section>
    `;

    const viewport = root.querySelector("#mapViewport");
    const wrap = root.querySelector("#mapCanvasWrap");
    const drawCanvas = root.querySelector("#mapDrawCanvas");
    const fowCanvas = root.querySelector("#mapFowCanvas");
    const pinsLayer = root.querySelector("#mapPinsLayer");
    const drawCtx = drawCanvas.getContext("2d");
    const fowCtx = fowCanvas.getContext("2d");

    function applyTransform() {
      wrap.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    }

    function clientToStage(clientX, clientY) {
      const rect = wrap.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 0, y: 0 };
      const x = ((clientX - rect.left) / rect.width) * stageW;
      const y = ((clientY - rect.top) / rect.height) * stageH;
      return {
        x: Math.max(0, Math.min(stageW, x)),
        y: Math.max(0, Math.min(stageH, y)),
      };
    }

    function openPinCreateModal(normX, normY) {
      openModal(
        `
          <h2 class="modal__title">New Map Pin</h2>
          <div class="mailField">
            <label class="mailField__label" for="pinTitleInput">Title</label>
            <input type="text" id="pinTitleInput" class="mailInput" maxlength="60" placeholder="Landmark, hazard, cache…" autocomplete="off" />
          </div>
          <div class="mailField">
            <label class="mailField__label" for="pinScopeSelect">Visibility</label>
            <select id="pinScopeSelect" class="mailInput">
              <option value="personal" ${scope === "personal" ? "selected" : ""}>Account Only</option>
              <option value="global" ${scope === "global" ? "selected" : ""}>Pin to All</option>
            </select>
          </div>
          <div class="mailField">
            <label class="mailField__label" for="pinInfoInput">Info</label>
            <textarea id="pinInfoInput" class="mailTextarea" rows="4" maxlength="600" placeholder="Notes visible when clicking this pin…"></textarea>
          </div>
          <p class="mailError" id="pinError" hidden></p>
          <div class="modal__actions">
            <button class="modal__cancel" id="pinCancel" type="button">Cancel</button>
            <button class="modal__confirm" id="pinSave" type="button">Save Pin</button>
          </div>
        `,
        (cleanup) => {
          const errEl = modalHost.querySelector("#pinError");
          modalHost
            .querySelector("#pinCancel")
            .addEventListener("click", cleanup);
          modalHost.querySelector("#pinSave").addEventListener("click", () => {
            const title = modalHost
              .querySelector("#pinTitleInput")
              .value.trim();
            if (!title) {
              errEl.textContent = "Pin title is required.";
              errEl.hidden = false;
              return;
            }
            repo.saveMapPin(
              activeMapId,
              {
                x: normX,
                y: normY,
                title,
                scope: modalHost.querySelector("#pinScopeSelect").value,
                info: modalHost.querySelector("#pinInfoInput").value.trim(),
              },
              store.userId,
            );
            cleanup();
            renderOverlays();
          });
        },
      );
    }

    function openPinInfoModal(pin) {
      const canManage = isAdmin || pin.ownerId === store.userId;
      openModal(
        `
          <h2 class="modal__title">${escapeHtml(pin.title)}</h2>
          <div class="mailReader__meta">
            <div><strong>Scope:</strong> ${pin.scope === "global" ? "Global (All Accounts)" : "Account Only"}</div>
            <div><strong>Added by:</strong> ${escapeHtml(pin.ownerName || pin.ownerId)}</div>
          </div>
          ${
            canManage
              ? `
            <div class="mailField">
              <label class="mailField__label" for="editPinTitle">Title</label>
              <input type="text" id="editPinTitle" class="mailInput" maxlength="60" value="${escapeHtml(pin.title)}" />
            </div>
            <div class="mailField">
              <label class="mailField__label" for="editPinInfo">Info</label>
              <textarea id="editPinInfo" class="mailTextarea" rows="4" maxlength="600">${escapeHtml(pin.info || "")}</textarea>
            </div>
          `
              : `<p class="mailReader__text">${escapeHtml(pin.info || "No additional notes.")}</p>`
          }
          <div class="modal__actions">
            ${canManage ? `<button class="invActionBtn invActionBtn--consume" id="pinDeleteBtn" type="button">Delete</button>` : ""}
            <button class="modal__cancel" id="pinCloseBtn" type="button">Close</button>
            ${canManage ? `<button class="modal__confirm" id="pinUpdateBtn" type="button">Save</button>` : ""}
          </div>
        `,
        (cleanup) => {
          modalHost
            .querySelector("#pinCloseBtn")
            .addEventListener("click", cleanup);
          modalHost
            .querySelector("#pinDeleteBtn")
            ?.addEventListener("click", () => {
              repo.deleteMapPin(activeMapId, pin.id, store.userId);
              cleanup();
              renderOverlays();
            });
          modalHost
            .querySelector("#pinUpdateBtn")
            ?.addEventListener("click", () => {
              repo.saveMapPin(
                activeMapId,
                {
                  id: pin.id,
                  title: modalHost.querySelector("#editPinTitle").value.trim(),
                  info: modalHost.querySelector("#editPinInfo").value.trim(),
                  scope: pin.scope,
                },
                store.userId,
              );
              cleanup();
              renderOverlays();
            });
        },
      );
    }

    function drawStrokesList(strokes) {
      strokes.forEach((s) => {
        if (!Array.isArray(s.points) || s.points.length < 2) return;
        drawCtx.save();
        drawCtx.strokeStyle = s.color || "#00e8ff";
        drawCtx.lineWidth = s.width || 3;
        drawCtx.lineCap = "round";
        drawCtx.lineJoin = "round";
        drawCtx.beginPath();
        drawCtx.moveTo(s.points[0].x * stageW, s.points[0].y * stageH);
        for (let i = 1; i < s.points.length; i += 1) {
          drawCtx.lineTo(s.points[i].x * stageW, s.points[i].y * stageH);
        }
        drawCtx.stroke();
        drawCtx.restore();
      });
    }

    function renderOverlays() {
      const state = repo.loadMapState(activeMapId, store.userId);

      drawCtx.clearRect(0, 0, stageW, stageH);
      drawStrokesList(state.globalStrokes);
      drawStrokesList(state.personalStrokes);
      if (activeStroke) drawStrokesList([activeStroke]);

      drawFowOnCanvas(fowCtx, stageW, stageH, state.revealed, isAdmin);

      if (fowRectStart && fowRectCurrent) {
        const x0 = Math.min(fowRectStart.x, fowRectCurrent.x);
        const y0 = Math.min(fowRectStart.y, fowRectCurrent.y);
        const w = Math.abs(fowRectCurrent.x - fowRectStart.x);
        const h = Math.abs(fowRectCurrent.y - fowRectStart.y);
        fowCtx.save();
        fowCtx.strokeStyle =
          fowAction === "rect-reveal" ? "#00e8ff" : "#ff3ea5";
        fowCtx.lineWidth = 4;
        fowCtx.setLineDash([12, 8]);
        fowCtx.strokeRect(x0, y0, w, h);
        fowCtx.restore();
      }

      pinsLayer.innerHTML = state.pins
        .filter((p) => {
          if (isAdmin) return true;
          const c = Math.min(
            FOW_GRID.cols - 1,
            Math.max(0, Math.floor(p.x * FOW_GRID.cols)),
          );
          const r = Math.min(
            FOW_GRID.rows - 1,
            Math.max(0, Math.floor(p.y * FOW_GRID.rows)),
          );
          return Boolean(state.revealed[r]?.[c]);
        })
        .map((p) => {
          const color =
            p.scope === "global" ? "#ffcf40" : getUserColor(p.ownerId);
          return `
            <button
              type="button"
              class="mapPin ${p.scope === "global" ? "mapPin--global" : ""}"
              data-pin-id="${escapeHtml(p.id)}"
              style="left:${p.x * 100}%;top:${p.y * 100}%;--pin-color:${color}"
              title="${escapeHtml(p.title)}"
            >
              <span class="mapPin__dot"></span>
              <span class="mapPin__label">${escapeHtml(p.title)}</span>
            </button>
          `;
        })
        .join("");

      const pinMap = new Map(state.pins.map((p) => [p.id, p]));
      pinsLayer.querySelectorAll(".mapPin").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const pin = pinMap.get(btn.dataset.pinId);
          if (pin) openPinInfoModal(pin);
        });
      });
    }

    function paintFowBrushAt(pt) {
      const c = Math.min(
        FOW_GRID.cols - 1,
        Math.max(0, Math.floor((pt.x / stageW) * FOW_GRID.cols)),
      );
      const r = Math.min(
        FOW_GRID.rows - 1,
        Math.max(0, Math.floor((pt.y / stageH) * FOW_GRID.rows)),
      );
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < FOW_GRID.rows && nc >= 0 && nc < FOW_GRID.cols) {
            pendingFowMap.set(`${nr}:${nc}`, { r: nr, c: nc });
          }
        }
      }
      if (fowFlushTimer) return;
      fowFlushTimer = setTimeout(() => {
        fowFlushTimer = null;
        if (!pendingFowMap.size) return;
        const cells = Array.from(pendingFowMap.values());
        pendingFowMap.clear();
        repo.setMapFowCells(
          activeMapId,
          cells,
          fowAction === "reveal",
          store.userId,
        );
        renderOverlays();
      }, 35);
    }

    function applyFowRect(p0, p1, revealedValue) {
      const c0 = Math.max(
        0,
        Math.floor((Math.min(p0.x, p1.x) / stageW) * FOW_GRID.cols),
      );
      const c1 = Math.min(
        FOW_GRID.cols - 1,
        Math.floor((Math.max(p0.x, p1.x) / stageW) * FOW_GRID.cols),
      );
      const r0 = Math.max(
        0,
        Math.floor((Math.min(p0.y, p1.y) / stageH) * FOW_GRID.rows),
      );
      const r1 = Math.min(
        FOW_GRID.rows - 1,
        Math.floor((Math.max(p0.y, p1.y) / stageH) * FOW_GRID.rows),
      );
      const cells = [];
      for (let r = r0; r <= r1; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          cells.push({ r, c });
        }
      }
      repo.setMapFowCells(activeMapId, cells, revealedValue, store.userId);
      renderOverlays();
    }

    viewport.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        scale = Math.max(0.6, Math.min(4, scale * factor));
        applyTransform();
      },
      { passive: false },
    );

    viewport.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".mapPin")) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      viewport.setPointerCapture(e.pointerId);

      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
        isPanning = false;
        activeStroke = null;
        fowRectStart = null;
        fowRectCurrent = null;
        return;
      }

      const pt = clientToStage(e.clientX, e.clientY);

      if (mode === "pin") {
        openPinCreateModal(pt.x / stageW, pt.y / stageH);
        return;
      }

      if (mode === "draw") {
        if (drawTool === "eraser") {
          if (eraseStrokeAt({ x: pt.x / stageW, y: pt.y / stageH })) {
            renderOverlays();
          }
          return;
        }
        activeStroke = {
          color: scope === "global" ? "#ffcf40" : getUserColor(store.userId),
          width: scope === "global" ? 4 : 3,
          points: [{ x: pt.x / stageW, y: pt.y / stageH }],
          ownerId: store.userId,
        };
        return;
      }

      if (mode === "fow" && isAdmin) {
        if (fowAction === "rect-reveal" || fowAction === "rect-hide") {
          fowRectStart = pt;
          fowRectCurrent = pt;
          renderOverlays();
          return;
        }
        isPaintingFow = true;
        paintFowBrushAt(pt);
        return;
      }

      isPanning = true;
      panStart = { x: e.clientX, y: e.clientY, tx, ty };
    });

    viewport.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (lastPinchDist) {
          scale = Math.max(0.6, Math.min(4, scale * (dist / lastPinchDist)));
          applyTransform();
        }
        lastPinchDist = dist;
        return;
      }

      const pt = clientToStage(e.clientX, e.clientY);

      if (
        mode === "draw" &&
        drawTool === "eraser" &&
        pointers.size === 1 &&
        !isPanning
      ) {
        if (eraseStrokeAt({ x: pt.x / stageW, y: pt.y / stageH })) {
          renderOverlays();
        }
        return;
      }

      if (activeStroke && mode === "draw") {
        activeStroke.points.push({ x: pt.x / stageW, y: pt.y / stageH });
        renderOverlays();
        return;
      }

      if (fowRectStart && mode === "fow" && isAdmin) {
        fowRectCurrent = pt;
        renderOverlays();
        return;
      }

      if (isPaintingFow && mode === "fow" && isAdmin) {
        paintFowBrushAt(pt);
        return;
      }

      if (isPanning) {
        tx = panStart.tx + (e.clientX - panStart.x);
        ty = panStart.ty + (e.clientY - panStart.y);
        applyTransform();
      }
    });

    const releasePointer = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = null;

      if (activeStroke) {
        repo.addMapStroke(activeMapId, activeStroke, scope, store.userId);
        activeStroke = null;
        renderOverlays();
      }
      if (fowRectStart && fowRectCurrent) {
        applyFowRect(fowRectStart, fowRectCurrent, fowAction === "rect-reveal");
        fowRectStart = null;
        fowRectCurrent = null;
      }
      isPaintingFow = false;
      isPanning = false;
    };

    viewport.addEventListener("pointerup", releasePointer);
    viewport.addEventListener("pointercancel", releasePointer);

    root.querySelector("#mapBackBtn").addEventListener("click", () => {
      activeMapId = null;
      renderGallery();
    });
    root.querySelector("#mapResetZoomBtn").addEventListener("click", () => {
      scale = 1;
      tx = 0;
      ty = 0;
      applyTransform();
    });

    root.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.dataset.mode;
        renderStage();
      });
    });
    root.querySelectorAll("[data-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        scope = btn.dataset.scope;
        renderStage();
      });
    });
    root.querySelectorAll("[data-draw]").forEach((btn) => {
      btn.addEventListener("click", () => {
        drawTool = btn.dataset.draw;
        renderStage();
      });
    });
    root.querySelectorAll("[data-fow]").forEach((btn) => {
      btn.addEventListener("click", () => {
        fowAction = btn.dataset.fow;
        renderStage();
      });
    });

    root.querySelector("#mapUndoBtn")?.addEventListener("click", () => {
      repo.undoMapStroke(activeMapId, scope, store.userId);
      renderOverlays();
    });
    root.querySelector("#mapClearBtn")?.addEventListener("click", () => {
      repo.clearMapStrokes(activeMapId, scope, store.userId);
      renderOverlays();
    });
    root.querySelector("#fowRevealAllBtn")?.addEventListener("click", () => {
      repo.resetMapFow(activeMapId, true, store.userId);
      renderOverlays();
    });
    root.querySelector("#fowResetBtn")?.addEventListener("click", () => {
      repo.resetMapFow(activeMapId, false, store.userId);
      renderOverlays();
    });

    applyTransform();
    renderOverlays();
    unsubMaps = repo.subscribeMaps(() => renderOverlays());
  }

  renderGallery();

  return () => {
    clearFowTimer();
    if (unsubMaps) unsubMaps();
    closeModal();
  };
}
