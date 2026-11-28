import {
  getActiveArea,
  getActiveProject,
  getState,
  selectArea,
  setModal,
  setTool,
  setViewport,
  showToast,
  toggleConnectors,
  toggleCursors,
  updateAreaGeometry,
} from '../state/store.js';
import { escapeHtml, ICONS, pluralRu } from '../utils/dom.js';

function renderCardBody(card) {
  if (card.type === 'note') {
    const lines = (card.content || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 3);
    return `
      <h4 class="card-title">${escapeHtml(card.title)}</h4>
      <div class="note-lines">
        ${lines.map((line) => `<div class="note-line-preview">${escapeHtml(line)}</div>`).join('')}
      </div>
    `;
  }

  if (card.type === 'chat') {
    return `
      <h4 class="card-title">${escapeHtml(card.title)}</h4>
      <div class="chat-preview-bubbles">
        ${card.userSnippet ? `<div class="bubble-user">${escapeHtml(card.userSnippet)}</div>` : ''}
        ${card.aiSnippet ? `<div class="bubble-ai">${escapeHtml(card.aiSnippet)}</div>` : ''}
      </div>
    `;
  }

  if (card.type === 'file') {
    const wireframes =
      card.fileKind === 'figma'
        ? `
          <div class="file-wireframes">
            <div class="wireframe-phone">
              <div class="wireframe-head"></div>
              <div class="wireframe-field"></div>
              <div class="wireframe-cta"></div>
            </div>
            <div class="wireframe-phone">
              <div class="wireframe-head" style="width:45%"></div>
              <div style="display:flex;gap:2px;">
                <div class="wireframe-field" style="flex:1"></div>
                <div class="wireframe-field" style="flex:1"></div>
                <div class="wireframe-field" style="flex:1"></div>
              </div>
              <div class="wireframe-cta" style="opacity:0.5"></div>
            </div>
            <div class="wireframe-phone">
              <div class="wireframe-head" style="width:55%"></div>
              <div class="wireframe-field" style="height:14px"></div>
              <div class="wireframe-cta"></div>
            </div>
          </div>
        `
        : `<div class="card-body-text">${escapeHtml(card.content || 'Прикреплённый документ области')}</div>`;
    return `
      ${wireframes}
      <h4 class="card-title" style="margin-top:auto">${escapeHtml(card.title)}</h4>
    `;
  }

  if (card.type === 'git') {
    const commits = (card.commits || []).slice(0, 3);
    return `
      <h4 class="card-title">${ICONS.gitBranch}<span>${escapeHtml(card.title)}</span></h4>
      <div class="git-commits">
        ${commits
          .map((c, idx) => {
            const sign = idx === 0 ? '<span class="git-plus">+</span>' : '<span class="git-mod">~</span>';
            return `<div class="git-line">${sign}<span>${escapeHtml(c)}</span></div>`;
          })
          .join('')}
      </div>
      ${
        card.status
          ? `<span class="status-pill ${card.statusVariant || ''}"><span class="pulse-dot" style="width:5px;height:5px;background:var(--accent-blue);box-shadow:none"></span>${escapeHtml(card.status)}</span>`
          : ''
      }
    `;
  }

  if (card.type === 'decision') {
    return `
      <span class="kicker-left" style="color:var(--accent-blue);min-width:86px;">
        ${ICONS.checkShield}
        <span class="card-kicker" style="color:var(--accent-blue)">${escapeHtml(card.kicker || 'РЕШЕНИЕ')}</span>
      </span>
      <span style="font-size:12px;color:var(--text-primary);font-weight:500;">${escapeHtml(card.content)}</span>
    `;
  }

  return `
    <h4 class="card-title">${escapeHtml(card.title)}</h4>
    <div class="card-body-text">${escapeHtml(card.content || '')}</div>
  `;
}

function renderFrame(area, isSelected) {
  const cardsHtml = area.cards
    .map((card) => {
      const classes = ['board-card', `card-type-${card.type}`];
      if (card.type === 'decision') classes.push('decision-card');
      else if (card.span === 2 || (area.cards.length === 3 && card.type === 'note')) classes.push('span-2');

      return `
        <article class="${classes.join(' ')}" data-card-id="${escapeHtml(card.id)}" data-area-id="${escapeHtml(area.id)}">
          ${
            card.type === 'decision'
              ? renderCardBody(card)
              : `
                <div class="card-kicker">
                  <span class="kicker-left">
                    <span class="kicker-dot ${escapeHtml(card.type)}"></span>
                    <span>${escapeHtml(card.kicker || 'ЭЛЕМЕНТ')}</span>
                  </span>
                  ${card.includedInContext ? '<span title="В контексте ИИ" style="color:var(--accent-blue)">●</span>' : ''}
                </div>
                ${renderCardBody(card)}
              `
          }
        </article>
      `;
    })
    .join('');

  const showDropzone = area.cards.length <= 2;

  return `
    <section
      class="task-frame ${isSelected ? 'selected' : ''}"
      data-frame-id="${escapeHtml(area.id)}"
      style="left:${area.x}px;top:${area.y}px;width:${area.width}px;min-height:${area.height}px;"
    >
      <div class="frame-header" data-drag-frame="${escapeHtml(area.id)}">
        <div class="frame-title-group">
          <span class="frame-title">${escapeHtml(area.title)}</span>
          <span class="frame-meta">${pluralRu(area.participantsCount, ['участник', 'участника', 'участников'])} · ${pluralRu(area.agentsCount, ['агент', 'агента', 'агентов'])}</span>
        </div>
        <div class="frame-actions">
          <button class="frame-action-btn" data-add-card-to="${escapeHtml(area.id)}" title="Добавить элемент в область">
            + Элемент
          </button>
          <button class="frame-action-btn" data-copy-mcp="${escapeHtml(area.id)}" title="Скопировать MCP-ссылку области">
            MCP
          </button>
        </div>
      </div>

      <span class="frame-handle nw" data-resize="${escapeHtml(area.id)}:nw"></span>
      <span class="frame-handle ne" data-resize="${escapeHtml(area.id)}:ne"></span>
      <span class="frame-handle sw" data-resize="${escapeHtml(area.id)}:sw"></span>
      <span class="frame-handle se" data-resize="${escapeHtml(area.id)}:se"></span>

      <div class="cards-grid">
        ${cardsHtml}
        ${
          showDropzone
            ? `<div class="frame-dropzone" data-add-card-to="${escapeHtml(area.id)}">Перетащите файл или ссылку — или нажмите, чтобы добавить</div>`
            : ''
        }
      </div>
    </section>
  `;
}

function buildConnectorGeom(fromArea, toArea) {
  const x1 = fromArea.x + fromArea.width;
  const y1 = fromArea.y + Math.round(fromArea.height * 0.45);
  const x2 = toArea.x;
  const y2 = toArea.y + Math.round(toArea.height * 0.45);
  const dx = Math.max(36, Math.abs(x2 - x1) * 0.55);
  const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  const midX = Math.round((x1 + x2) / 2);
  const midY = Math.round((y1 + y2) / 2);
  return { path, midX, midY };
}

function renderConnectors(project) {
  const links = project.connections || [];
  if (!links.length) return '';

  const paths = [];
  const pills = [];

  links.forEach((conn, idx) => {
    const fromArea = project.areas.find((a) => a.id === conn.from);
    const toArea = project.areas.find((a) => a.id === conn.to);
    if (!fromArea || !toArea) return;
    const { path, midX, midY } = buildConnectorGeom(fromArea, toArea);
    paths.push(`<path class="connector-path" data-conn-idx="${idx}" d="${path}" />`);
    if (conn.label) {
      pills.push(
        `<span class="connector-pill" data-conn-pill="${idx}" style="left:${midX}px;top:${midY}px;">${escapeHtml(conn.label)}</span>`
      );
    }
  });

  return `
    <svg class="canvas-connectors">${paths.join('')}</svg>
    ${pills.join('')}
  `;
}

function updateLiveConnectorsInDom(stage, project) {
  const links = project.connections || [];
  links.forEach((conn, idx) => {
    const fromArea = project.areas.find((a) => a.id === conn.from);
    const toArea = project.areas.find((a) => a.id === conn.to);
    if (!fromArea || !toArea) return;
    const { path, midX, midY } = buildConnectorGeom(fromArea, toArea);
    const pathEl = stage.querySelector(`[data-conn-idx="${idx}"]`);
    const pillEl = stage.querySelector(`[data-conn-pill="${idx}"]`);
    if (pathEl) pathEl.setAttribute('d', path);
    if (pillEl) {
      pillEl.style.left = `${midX}px`;
      pillEl.style.top = `${midY}px`;
    }
  });
}

function renderCursors(project) {
  const first = project.areas[0];
  const second = project.areas[1];
  if (!first) return '';

  const cursorSvg = `
    <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
      <path d="M1.5 1.5L12.5 6.8L7.2 8.7L5.2 14L1.5 1.5Z" fill="#f1f2f4" stroke="#0a0b0e" stroke-width="1.2"/>
    </svg>
  `;

  const cursors = [
    {
      label: 'Claude',
      cls: 'ai',
      x: first.x + Math.round(first.width * 0.78),
      y: first.y + 158,
    },
    {
      label: 'Дизайнер',
      cls: 'human',
      x: first.x + Math.round(first.width * 0.34),
      y: first.y + 258,
    },
  ];

  if (second) {
    cursors.push({
      label: 'Разработчик',
      cls: 'dev',
      x: second.x + Math.round(second.width * 0.66),
      y: second.y + 130,
    });
  }

  return cursors
    .map(
      (c) => `
      <div class="live-cursor" style="transform:translate(${c.x}px, ${c.y}px)">
        ${cursorSvg}
        <span class="cursor-tag ${c.cls}">${escapeHtml(c.label)}</span>
      </div>
    `
    )
    .join('');
}

function getGridStyle(vp) {
  const step = +(24 * vp.zoom).toFixed(2);
  const bx = +vp.x.toFixed(2);
  const by = +vp.y.toFixed(2);
  return {
    bgSize: `100% 100%, 100% 100%, ${step}px ${step}px`,
    bgPos: `0 0, 0 0, ${bx}px ${by}px`,
    transform: `translate(${bx}px, ${by}px) scale(${vp.zoom})`,
  };
}

function applyViewportTransform(viewportEl, stageEl, vp, zoomLabelEl) {
  const style = getGridStyle(vp);
  stageEl.style.transform = style.transform;
  viewportEl.style.backgroundSize = style.bgSize;
  viewportEl.style.backgroundPosition = style.bgPos;
  if (zoomLabelEl) zoomLabelEl.textContent = `${Math.round(vp.zoom * 100)}%`;
}

export function renderCanvas() {
  const state = getState();
  const project = getActiveProject(state);
  const activeArea = getActiveArea(state);

  const firstArea = project.areas[0];
  const ghostX = firstArea ? firstArea.x : 14;
  const ghostY = firstArea ? firstArea.y + firstArea.height + 34 : 480;

  const viewportClasses = ['canvas-viewport'];
  if (state.tool === 'hand') viewportClasses.push('panning-mode');
  if (state.tool === 'frame') viewportClasses.push('frame-draw-mode');

  const gridStyle = getGridStyle(state.viewport);

  return `
    <main
      class="${viewportClasses.join(' ')}"
      id="canvas-viewport"
      style="background-size: ${gridStyle.bgSize}; background-position: ${gridStyle.bgPos};"
    >
      <div
        class="canvas-stage"
        id="canvas-stage"
        style="transform: ${gridStyle.transform};"
      >
        ${state.showConnectors ? renderConnectors(project) : ''}
        ${project.areas.map((area) => renderFrame(area, activeArea?.id === area.id)).join('')}

        <button class="new-area-ghost" data-action="quick-new-area" style="left:${ghostX}px;top:${ghostY}px;">
          ${ICONS.plus}
          <span>Новая область</span>
        </button>

        ${state.showCursors ? renderCursors(project) : ''}
      </div>

      <div class="zoom-pill">
        <button class="zoom-btn" data-zoom="out" title="Отдалить">−</button>
        <span class="zoom-value" data-zoom="reset" title="Сбросить масштаб к 100%">
          ${Math.round(state.viewport.zoom * 100)}%
        </span>
        <button class="zoom-btn" data-zoom="in" title="Приблизить">+</button>
      </div>

      <div class="canvas-toolbar">
        <button class="tool-btn ${state.tool === 'select' ? 'active' : ''}" data-tool="select" title="Выбор и перемещение (V)">
          ${ICONS.cursor}
        </button>
        <button class="tool-btn ${state.tool === 'hand' ? 'active' : ''}" data-tool="hand" title="Рука / перемещение доски (H)">
          ${ICONS.hand}
        </button>
        <button class="tool-btn ${state.tool === 'frame' ? 'active' : ''}" data-tool="frame" title="Создать область (F)">
          ${ICONS.frame}
        </button>
        <div class="tool-divider"></div>
        <button class="tool-btn" data-quick-add="note" title="Добавить заметку">
          ${ICONS.note}
        </button>
        <button class="tool-btn" data-quick-add="file" title="Добавить файл">
          ${ICONS.file}
        </button>
        <button class="tool-btn" data-quick-add="git" title="Добавить Git-ветку или ссылку">
          ${ICONS.link}
        </button>
        <div class="tool-divider"></div>
        <button class="tool-btn ${state.showConnectors ? 'active' : ''}" data-action="toggle-connectors" title="Показать/скрыть связи между областями">
          ${ICONS.connect}
        </button>
        <button class="tool-btn ${state.showCursors ? 'active' : ''}" data-action="toggle-cursors" title="Показать/скрыть курсоры команды">
          ${ICONS.spark}
        </button>
      </div>
    </main>
  `;
}

export function bindCanvasEvents(root) {
  const viewport = root.querySelector('#canvas-viewport');
  const stage = root.querySelector('#canvas-stage');
  if (!viewport || !stage) return;

  viewport.querySelectorAll('[data-card-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const { areaId, cardId } = el.dataset;
      if (getState().activeAreaId !== areaId) {
        selectArea(areaId);
      }
      setModal({ type: 'edit-card', areaId, cardId });
    });
  });

  viewport.querySelectorAll('[data-add-card-to]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      setModal({ type: 'edit-card', areaId: el.dataset.addCardTo, cardType: 'note' });
    });
  });

  viewport.querySelectorAll('[data-copy-mcp]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const areaId = el.dataset.copyMcp;
      const url = `mcp://rapper.app/projects/${getState().activeProjectId}/areas/${areaId}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      showToast(`MCP-ссылка скопирована: ${url}`);
    });
  });

  viewport.querySelector('[data-action="quick-new-area"]')?.addEventListener('click', () => {
    setModal({ type: 'new-area' });
  });

  viewport.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tool === 'frame') {
        setModal({ type: 'new-area' });
        return;
      }
      setTool(btn.dataset.tool);
    });
  });

  viewport.querySelectorAll('[data-quick-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const activeArea = getActiveArea();
      if (!activeArea) return;
      setModal({ type: 'edit-card', areaId: activeArea.id, cardType: btn.dataset.quickAdd });
    });
  });

  viewport.querySelector('[data-action="toggle-connectors"]')?.addEventListener('click', () => {
    toggleConnectors();
  });

  viewport.querySelector('[data-action="toggle-cursors"]')?.addEventListener('click', () => {
    toggleCursors();
  });

  viewport.querySelectorAll('[data-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { zoom } = getState().viewport;
      const action = btn.dataset.zoom;
      if (action === 'in') setViewport({ zoom: Math.min(2, +(zoom + 0.15).toFixed(2)) });
      else if (action === 'out') setViewport({ zoom: Math.max(0.4, +(zoom - 0.15).toFixed(2)) });
      else setViewport({ x: 14, y: 36, zoom: 1 });
    });
  });

  const zoomLabel = viewport.querySelector('.zoom-value');

  viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const vp = getState().viewport;
      if (e.ctrlKey || e.metaKey) {
        const rect = viewport.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        const nextZoom = Math.min(2.2, Math.max(0.35, +(vp.zoom * factor).toFixed(3)));
        const scaleChange = nextZoom / vp.zoom;
        const nextX = cx - (cx - vp.x) * scaleChange;
        const nextY = cy - (cy - vp.y) * scaleChange;
        const nextVp = { x: nextX, y: nextY, zoom: nextZoom };
        setViewport(nextVp, { silent: true });
        applyViewportTransform(viewport, stage, nextVp, zoomLabel);
      } else {
        const nextX = vp.x - e.deltaX;
        const nextY = vp.y - e.deltaY;
        const nextVp = { ...vp, x: nextX, y: nextY };
        setViewport({ x: nextX, y: nextY }, { silent: true });
        applyViewportTransform(viewport, stage, nextVp, zoomLabel);
      }
    },
    { passive: false }
  );

  viewport.addEventListener('pointerdown', (e) => {
    const resizeTarget = e.target.closest('[data-resize]');
    const dragFrameHeader = e.target.closest('[data-drag-frame]');

    if (resizeTarget) {
      e.stopPropagation();
      const [areaId, corner] = resizeTarget.dataset.resize.split(':');
      const area = getActiveProject().areas.find((a) => a.id === areaId);
      const frameEl = viewport.querySelector(`[data-frame-id="${areaId}"]`);
      if (!area || !frameEl) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const orig = { x: area.x, y: area.y, width: area.width, height: area.height };
      const zoom = getState().viewport.zoom;

      const onMove = (ev) => {
        const dx = (ev.clientX - startX) / zoom;
        const dy = (ev.clientY - startY) / zoom;
        let next = { ...orig };
        if (corner.includes('e')) next.width = Math.max(300, orig.width + dx);
        if (corner.includes('s')) next.height = Math.max(190, orig.height + dy);
        if (corner.includes('w')) {
          const w = Math.max(300, orig.width - dx);
          next.x = orig.x + (orig.width - w);
          next.width = w;
        }
        if (corner.includes('n')) {
          const h = Math.max(190, orig.height - dy);
          next.y = orig.y + (orig.height - h);
          next.height = h;
        }
        frameEl.style.left = `${Math.round(next.x)}px`;
        frameEl.style.top = `${Math.round(next.y)}px`;
        frameEl.style.width = `${Math.round(next.width)}px`;
        frameEl.style.minHeight = `${Math.round(next.height)}px`;
        updateAreaGeometry(
          areaId,
          {
            x: Math.round(next.x),
            y: Math.round(next.y),
            width: Math.round(next.width),
            height: Math.round(next.height),
          },
          { persistOnly: true }
        );
        updateLiveConnectorsInDom(stage, getActiveProject());
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    if (dragFrameHeader && !e.target.closest('button')) {
      e.stopPropagation();
      const areaId = dragFrameHeader.dataset.dragFrame;
      const area = getActiveProject().areas.find((a) => a.id === areaId);
      const frameEl = viewport.querySelector(`[data-frame-id="${areaId}"]`);
      if (!area || !frameEl) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const origX = area.x;
      const origY = area.y;
      const zoom = getState().viewport.zoom;

      const onMove = (ev) => {
        const nextX = Math.round(origX + (ev.clientX - startX) / zoom);
        const nextY = Math.round(origY + (ev.clientY - startY) / zoom);
        frameEl.style.left = `${nextX}px`;
        frameEl.style.top = `${nextY}px`;
        updateAreaGeometry(areaId, { x: nextX, y: nextY }, { persistOnly: true });
        updateLiveConnectorsInDom(stage, getActiveProject());
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (getState().activeAreaId !== areaId) {
          selectArea(areaId);
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    const frameEl = e.target.closest('[data-frame-id]');
    if (frameEl && !e.target.closest('[data-card-id]') && !e.target.closest('button')) {
      const frameId = frameEl.dataset.frameId;
      if (getState().activeAreaId !== frameId) {
        selectArea(frameId);
      }
      return;
    }

    const isBackground = e.target === viewport || e.target === stage;
    if (isBackground || getState().tool === 'hand' || e.button === 1) {
      viewport.classList.add('is-panning');
      const startX = e.clientX;
      const startY = e.clientY;
      const orig = { ...getState().viewport };

      const onMove = (ev) => {
        const nextX = orig.x + (ev.clientX - startX);
        const nextY = orig.y + (ev.clientY - startY);
        const nextVp = { ...orig, x: nextX, y: nextY };
        applyViewportTransform(viewport, stage, nextVp, zoomLabel);
        setViewport({ x: nextX, y: nextY }, { silent: true });
      };

      const onUp = () => {
        viewport.classList.remove('is-panning');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  });
}
