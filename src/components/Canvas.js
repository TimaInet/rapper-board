import {
  addInstantNoteCard,
  attachNativeFiles,
  createAreaInstant,
  cycleCardHighlight,
  deleteCard,
  getActiveArea,
  getActiveProject,
  getState,
  loadChatCardIntoPanel,
  renameArea,
  selectArea,
  selectCard,
  setModal,
  setTool,
  setViewport,
  toggleCardSpan,
  toggleConnectors,
  toggleCursors,
  updateAreaGeometry,
  updateCardPatch,
  updateNoteBlocks,
} from '../state/store.js';
import { escapeHtml, ICONS, pluralRu, uid } from '../utils/dom.js';

function renderNoteBlocks(areaId, card) {
  const blocks = card.blocks && card.blocks.length
    ? card.blocks
    : [{ id: 'b0', type: 'text', text: card.content || '' }];

  return `
    <div class="note-blocks" data-note-blocks="${escapeHtml(areaId)}:${escapeHtml(card.id)}">
      ${blocks
        .map((b) => {
          if (b.type === 'divider') {
            return `<div class="note-divider" data-divider-block="${escapeHtml(b.id)}" title="Разделитель (клик для удаления)"></div>`;
          }
          const cls =
            b.type === 'h1' ? 'is-h1' : b.type === 'h2' ? 'is-h2' : '';
          const placeholder =
            b.type === 'h1'
              ? 'Заголовок...'
              : b.type === 'h2'
              ? 'Подзаголовок...'
              : 'Пишите текст или / для блоков...';
          return `
            <div class="note-block-row" data-block-row="${escapeHtml(b.id)}">
              ${b.type === 'bullet' ? '<span class="note-block-bullet">•</span>' : ''}
              <textarea
                rows="1"
                class="note-block-input ${cls}"
                data-block-input="${escapeHtml(areaId)}:${escapeHtml(card.id)}:${escapeHtml(b.id)}"
                placeholder="${placeholder}"
              >${escapeHtml(b.text)}</textarea>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderCardBody(areaId, card) {
  if (card.type === 'note') {
    return renderNoteBlocks(areaId, card);
  }

  if (card.type === 'chat') {
    return `
      <h4 class="card-title">${escapeHtml(card.title)}</h4>
      <div class="chat-preview-bubbles">
        ${card.userSnippet ? `<div class="bubble-user">${escapeHtml(card.userSnippet)}</div>` : ''}
        ${card.aiSnippet ? `<div class="bubble-ai">${escapeHtml(card.aiSnippet)}</div>` : ''}
      </div>
      <div style="font-size:10.5px;color:var(--accent-blue);margin-top:auto;">Нажмите, чтобы открыть в чате →</div>
    `;
  }

  if (card.type === 'file') {
    let preview = '';
    if (card.previewUrl) {
      preview = `<img class="file-thumb-img" src="${escapeHtml(card.previewUrl)}" alt="${escapeHtml(card.title)}" />`;
    } else if (card.fileKind === 'figma') {
      preview = `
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
      `;
    } else {
      preview = `<div class="card-body-text">${escapeHtml(card.content || 'Прикреплённый файл')}</div>`;
    }

    return `
      ${preview}
      <h4 class="card-title" style="margin-top:auto">${escapeHtml(card.title)}</h4>
      ${card.fileSize ? `<div class="file-meta-row"><span>${escapeHtml(card.fileSize)}</span><span>файл</span></div>` : ''}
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

  if (card.type === 'mcp') {
    const sources = card.sourcesRead || [];
    return `
      <h4 class="card-title">${ICONS.mcp}<span>${escapeHtml(card.title)}</span></h4>
      <div class="card-body-text">${escapeHtml(card.content || '')}</div>
      ${
        sources.length
          ? `<div class="mcp-sources">${sources.map((s) => `<span class="mcp-source-chip">read: ${escapeHtml(s)}</span>`).join('')}</div>`
          : ''
      }
    `;
  }

  return `
    <h4 class="card-title">${escapeHtml(card.title)}</h4>
    <div class="card-body-text">${escapeHtml(card.content || '')}</div>
  `;
}

function renderFrame(area, isSelected, selectedCardId) {
  const cardsHtml = area.cards
    .map((card) => {
      const classes = ['board-card', `card-type-${card.type}`];
      if (card.span === 2) classes.push('span-2');
      if (selectedCardId === card.id) classes.push('card-selected');
      if (card.highlight === 'final') classes.push('highlight-final');
      else if (card.highlight === 'blue') classes.push('highlight-blue');
      else if (card.highlight === 'amber') classes.push('highlight-amber');

      const badgeCls =
        card.highlight === 'blue' ? 'blue' : card.highlight === 'amber' ? 'amber' : '';
      const minHStyle = card.minHeight ? `min-height:${card.minHeight}px;` : '';

      return `
        <article
          class="${classes.join(' ')}"
          data-card-id="${escapeHtml(card.id)}"
          data-card-type="${escapeHtml(card.type)}"
          data-area-id="${escapeHtml(area.id)}"
          style="${minHStyle}"
        >
          <div class="card-kicker">
            <span class="kicker-left">
              <span class="kicker-dot ${escapeHtml(card.type)}"></span>
              <span>${escapeHtml(card.kicker || 'ЭЛЕМЕНТ')}</span>
              ${
                card.badge
                  ? `<span class="card-badge-pill ${badgeCls}">${escapeHtml(card.badge)}</span>`
                  : ''
              }
            </span>
            <span class="kicker-right">
              <span class="card-quick-tools">
                <button class="card-mini-btn" data-card-highlight="${escapeHtml(area.id)}:${escapeHtml(card.id)}" title="Выделить обводкой как итоговый материал">
                  Метка
                </button>
                <button class="card-mini-btn" data-card-span="${escapeHtml(area.id)}:${escapeHtml(card.id)}" title="Растянуть на всю ширину / 1 колонку">
                  ${card.span === 2 ? '1:2' : '2×'}
                </button>
                <button class="card-mini-btn" data-card-delete="${escapeHtml(area.id)}:${escapeHtml(card.id)}" title="Удалить">
                  ×
                </button>
              </span>
              ${card.includedInContext ? '<span title="В контексте ИИ" style="color:var(--accent-blue)">●</span>' : ''}
            </span>
          </div>
          ${renderCardBody(area.id, card)}
          <span class="card-resize-handle" data-card-resize="${escapeHtml(area.id)}:${escapeHtml(card.id)}" title="Потяните, чтобы изменить высоту"></span>
        </article>
      `;
    })
    .join('');

  return `
    <section
      class="task-frame ${isSelected ? 'selected' : ''}"
      data-frame-id="${escapeHtml(area.id)}"
      style="left:${area.x}px;top:${area.y}px;width:${area.width}px;min-height:${area.height}px;"
    >
      <div class="frame-header" data-drag-frame="${escapeHtml(area.id)}">
        <div class="frame-title-group">
          <span class="frame-title" data-frame-rename="${escapeHtml(area.id)}" title="Двойной клик — переименовать">${escapeHtml(area.title)}</span>
          <span class="frame-meta">${pluralRu(area.participantsCount, ['участник', 'участника', 'участников'])} · ${pluralRu(area.agentsCount, ['агент', 'агента', 'агентов'])}</span>
        </div>
        <div class="frame-actions">
          <button class="frame-action-btn" data-add-note-to="${escapeHtml(area.id)}" title="Создать заметку сразу на доске">
            + Заметка
          </button>
          <button class="frame-action-btn" data-add-file-to="${escapeHtml(area.id)}" title="Выбрать файл с компьютера">
            + Файл
          </button>
          <button class="frame-action-btn" data-open-mcp-for="${escapeHtml(area.id)}" title="Подключить или симулировать MCP">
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
          area.cards.length <= 2
            ? `<div class="frame-dropzone" data-add-file-to="${escapeHtml(area.id)}">Перетащите файл с компьютера сюда — или нажмите, чтобы выбрать</div>`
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
    { label: 'Claude', cls: 'ai', x: first.x + Math.round(first.width * 0.78), y: first.y + 152 },
    { label: 'Дизайнер', cls: 'human', x: first.x + Math.round(first.width * 0.34), y: first.y + 244 },
  ];

  if (second) {
    cursors.push({
      label: 'Разработчик',
      cls: 'dev',
      x: second.x + Math.round(second.width * 0.64),
      y: second.y + 114,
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
  const ghostX = firstArea ? firstArea.x : 12;
  const ghostY = firstArea ? firstArea.y + firstArea.height + 34 : 490;

  const viewportClasses = ['canvas-viewport'];
  if (state.tool === 'hand') viewportClasses.push('panning-mode');

  const gridStyle = getGridStyle(state.viewport);

  return `
    <main
      class="${viewportClasses.join(' ')}"
      id="canvas-viewport"
      style="background-size: ${gridStyle.bgSize}; background-position: ${gridStyle.bgPos};"
    >
      <input type="file" id="native-file-input" multiple hidden />

      <div
        class="canvas-stage"
        id="canvas-stage"
        style="transform: ${gridStyle.transform};"
      >
        ${state.showConnectors ? renderConnectors(project) : ''}
        ${project.areas.map((area) => renderFrame(area, activeArea?.id === area.id, state.selectedCardId)).join('')}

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
        <button class="tool-btn ${state.tool === 'select' ? 'active' : ''}" data-tool="select" title="Выбор (V)">
          ${ICONS.cursor}
        </button>
        <button class="tool-btn ${state.tool === 'hand' ? 'active' : ''}" data-tool="hand" title="Рука / перемещение доски (H)">
          ${ICONS.hand}
        </button>
        <button class="tool-btn" data-tool="frame" title="Создать новую задачу (F)">
          ${ICONS.frame}
        </button>
        <div class="tool-divider"></div>
        <button class="tool-btn" data-quick-add="note" title="Быстрая заметка на доску (N)">
          ${ICONS.note}
          <span>Заметка</span>
        </button>
        <button class="tool-btn" data-quick-add="file" title="Прикрепить файл с компьютера">
          ${ICONS.file}
          <span>Файл</span>
        </button>
        <button class="tool-btn" data-quick-add="git" title="Добавить Git-ветку">
          ${ICONS.link}
        </button>
        <div class="tool-divider"></div>
        <button class="tool-btn ${state.showConnectors ? 'active' : ''}" data-action="toggle-connectors" title="Связи между областями">
          ${ICONS.connect}
        </button>
        <button class="tool-btn ${state.showCursors ? 'active' : ''}" data-action="toggle-cursors" title="Курсоры команды">
          ${ICONS.spark}
        </button>
      </div>
    </main>
  `;
}

function autoSizeTextarea(el) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

function showSlashBlockMenu(rowEl, areaId, cardId, blockId, onConverted) {
  document.querySelectorAll('.slash-menu').forEach((m) => m.remove());
  const menu = document.createElement('div');
  menu.className = 'slash-menu';
  const options = [
    { type: 'h1', label: 'Заголовок', code: '/' },
    { type: 'h2', label: 'Подзаголовок', code: '//' },
    { type: 'text', label: 'Обычный текст', code: 'txt' },
    { type: 'bullet', label: 'Пункт списка', code: '- ' },
    { type: 'divider', label: 'Разделитель', code: '---' },
  ];
  menu.innerHTML = options
    .map(
      (opt) => `
      <button type="button" class="slash-menu-item" data-slash-type="${opt.type}">
        <span>${opt.label}</span>
        <span class="slash-hint-code">${opt.code}</span>
      </button>
    `
    )
    .join('');
  rowEl.appendChild(menu);

  menu.querySelectorAll('[data-slash-type]').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      menu.remove();
      onConverted(btn.dataset.slashType);
    });
  });

  const dismiss = (ev) => {
    if (!menu.contains(ev.target)) {
      menu.remove();
      window.removeEventListener('pointerdown', dismiss);
    }
  };
  setTimeout(() => window.addEventListener('pointerdown', dismiss), 0);
}

export function bindCanvasEvents(root) {
  const viewport = root.querySelector('#canvas-viewport');
  const stage = root.querySelector('#canvas-stage');
  const fileInput = root.querySelector('#native-file-input');
  if (!viewport || !stage) return;

  let pendingFileAreaId = null;

  fileInput?.addEventListener('change', (e) => {
    if (e.target.files?.length) {
      attachNativeFiles(pendingFileAreaId, e.target.files);
      e.target.value = '';
    }
  });

  const triggerNativeFilePicker = (areaId) => {
    pendingFileAreaId = areaId || getActiveArea()?.id || getActiveProject().areas[0]?.id;
    fileInput?.click();
  };

  // Auto-size all inline note block inputs and bind block editing + slash commands
  viewport.querySelectorAll('[data-block-input]').forEach((ta) => {
    autoSizeTextarea(ta);

    const [areaId, cardId, blockId] = ta.dataset.blockInput.split(':');

    const getCardBlocks = () => {
      const area = getActiveProject().areas.find((a) => a.id === areaId);
      const card = area?.cards.find((c) => c.id === cardId);
      return card?.blocks ? card.blocks.map((b) => ({ ...b })) : [];
    };

    const convertBlockType = (newType, strippedText) => {
      const blocks = getCardBlocks();
      const idx = blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return;
      blocks[idx] = { ...blocks[idx], type: newType, text: strippedText };
      if (newType === 'divider') {
        blocks.splice(idx + 1, 0, { id: uid('b'), type: 'text', text: '' });
      }
      updateNoteBlocks(areaId, cardId, blocks);
      requestAnimationFrame(() => {
        const targetId = newType === 'divider' ? blocks[idx + 1].id : blockId;
        const nextEl = document.querySelector(`[data-block-input="${areaId}:${cardId}:${targetId}"]`);
        nextEl?.focus();
      });
    };

    ta.addEventListener('pointerdown', (e) => e.stopPropagation());
    ta.addEventListener('click', (e) => e.stopPropagation());

    ta.addEventListener('input', () => {
      autoSizeTextarea(ta);
      const val = ta.value;

      if (val === '/') {
        const rowEl = ta.closest('.note-block-row');
        if (rowEl) {
          showSlashBlockMenu(rowEl, areaId, cardId, blockId, (newType) =>
            convertBlockType(newType, '')
          );
        }
      } else if (val.startsWith('// ')) {
        convertBlockType('h2', val.slice(3));
        return;
      } else if (val.startsWith('/ ') || val.startsWith('# ')) {
        convertBlockType('h1', val.slice(2));
        return;
      } else if (val.startsWith('## ')) {
        convertBlockType('h2', val.slice(3));
        return;
      } else if (val.startsWith('- ')) {
        convertBlockType('bullet', val.slice(2));
        return;
      } else if (val === '---') {
        convertBlockType('divider', '');
        return;
      }

      const blocks = getCardBlocks();
      const idx = blocks.findIndex((b) => b.id === blockId);
      if (idx !== -1) {
        blocks[idx].text = val;
        updateNoteBlocks(areaId, cardId, blocks, { persistOnly: true });
      }
    });

    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const blocks = getCardBlocks();
        const idx = blocks.findIndex((b) => b.id === blockId);
        if (idx === -1) return;
        const newBlock = {
          id: uid('b'),
          type: blocks[idx].type === 'bullet' ? 'bullet' : 'text',
          text: '',
        };
        blocks.splice(idx + 1, 0, newBlock);
        updateNoteBlocks(areaId, cardId, blocks);
        requestAnimationFrame(() => {
          document.querySelector(`[data-block-input="${areaId}:${cardId}:${newBlock.id}"]`)?.focus();
        });
      } else if (e.key === 'Backspace' && ta.value === '') {
        const blocks = getCardBlocks();
        const idx = blocks.findIndex((b) => b.id === blockId);
        if (idx > 0) {
          e.preventDefault();
          const prevId = blocks[idx - 1].id;
          blocks.splice(idx, 1);
          updateNoteBlocks(areaId, cardId, blocks);
          requestAnimationFrame(() => {
            document.querySelector(`[data-block-input="${areaId}:${cardId}:${prevId}"]`)?.focus();
          });
        }
      }
    });

    ta.addEventListener('blur', () => {
      const blocks = getCardBlocks();
      updateNoteBlocks(areaId, cardId, blocks);
    });
  });

  // Divider click removes divider
  viewport.querySelectorAll('[data-divider-block]').forEach((div) => {
    div.addEventListener('click', (e) => {
      e.stopPropagation();
      const blocksWrap = div.closest('[data-note-blocks]');
      if (!blocksWrap) return;
      const [areaId, cardId] = blocksWrap.dataset.noteBlocks.split(':');
      const area = getActiveProject().areas.find((a) => a.id === areaId);
      const card = area?.cards.find((c) => c.id === cardId);
      if (!card?.blocks) return;
      const next = card.blocks.filter((b) => b.id !== div.dataset.dividerBlock);
      updateNoteBlocks(areaId, cardId, next);
    });
  });

  // Card clicks & quick tools
  viewport.querySelectorAll('[data-card-highlight]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [areaId, cardId] = btn.dataset.cardHighlight.split(':');
      cycleCardHighlight(areaId, cardId);
    });
  });

  viewport.querySelectorAll('[data-card-span]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [areaId, cardId] = btn.dataset.cardSpan.split(':');
      toggleCardSpan(areaId, cardId);
    });
  });

  viewport.querySelectorAll('[data-card-delete]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [areaId, cardId] = btn.dataset.cardDelete.split(':');
      deleteCard(areaId, cardId);
    });
  });

  viewport.querySelectorAll('[data-card-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('textarea')) return;
      e.stopPropagation();
      const { areaId, cardId, cardType } = el.dataset;
      if (cardType === 'chat') {
        loadChatCardIntoPanel(areaId, cardId);
      } else if (cardType === 'note') {
        selectCard(areaId, cardId);
      } else {
        selectCard(areaId, cardId);
        setModal({ type: 'edit-card', areaId, cardId });
      }
    });
  });

  // Instant Note / Native File / MCP triggers on Frame headers
  viewport.querySelectorAll('[data-add-note-to]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const newCardId = addInstantNoteCard(el.dataset.addNoteTo);
      if (newCardId) {
        requestAnimationFrame(() => {
          document
            .querySelector(`[data-card-id="${newCardId}"] [data-block-input]`)
            ?.focus();
        });
      }
    });
  });

  viewport.querySelectorAll('[data-add-file-to]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerNativeFilePicker(el.dataset.addFileTo);
    });
  });

  viewport.querySelectorAll('[data-open-mcp-for]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      selectArea(el.dataset.openMcpFor);
      setModal({ type: 'agents', targetAreaId: el.dataset.openMcpFor });
    });
  });

  // Native OS Drag-and-Drop of files onto frames
  viewport.querySelectorAll('[data-frame-id]').forEach((frameEl) => {
    frameEl.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        frameEl.classList.add('drag-over');
      }
    });
    frameEl.addEventListener('dragleave', () => {
      frameEl.classList.remove('drag-over');
    });
    frameEl.addEventListener('drop', (e) => {
      frameEl.classList.remove('drag-over');
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        attachNativeFiles(frameEl.dataset.frameId, e.dataTransfer.files);
      }
    });
  });

  // Double-click frame title to rename inline
  viewport.querySelectorAll('[data-frame-rename]').forEach((titleEl) => {
    titleEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const areaId = titleEl.dataset.frameRename;
      const current = titleEl.textContent || '';
      const input = document.createElement('input');
      input.className = 'frame-rename-input';
      input.value = current;
      titleEl.replaceWith(input);
      input.focus();
      input.select();

      const commit = () => renameArea(areaId, input.value || current);
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          commit();
        } else if (ev.key === 'Escape') {
          selectArea(areaId);
        }
      });
    });
  });

  // Ghost "+ Новая область" -> instant create
  viewport.querySelector('[data-action="quick-new-area"]')?.addEventListener('click', () => {
    createAreaInstant();
  });

  // Toolbar controls
  viewport.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tool === 'frame') {
        createAreaInstant();
        return;
      }
      setTool(btn.dataset.tool);
    });
  });

  viewport.querySelectorAll('[data-quick-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.quickAdd;
      const targetArea = getActiveArea() || getActiveProject().areas[0];
      if (!targetArea) return;
      if (kind === 'note') {
        const newCardId = addInstantNoteCard(targetArea.id);
        if (newCardId) {
          requestAnimationFrame(() => {
            document
              .querySelector(`[data-card-id="${newCardId}"] [data-block-input]`)
              ?.focus();
          });
        }
      } else if (kind === 'file') {
        triggerNativeFilePicker(targetArea.id);
      } else {
        setModal({ type: 'edit-card', areaId: targetArea.id, cardType: kind });
      }
    });
  });

  viewport.querySelector('[data-action="toggle-connectors"]')?.addEventListener('click', () => {
    toggleConnectors();
  });

  viewport.querySelector('[data-action="toggle-cursors"]')?.addEventListener('click', () => {
    toggleCursors();
  });

  // Zoom controls
  viewport.querySelectorAll('[data-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { zoom } = getState().viewport;
      const action = btn.dataset.zoom;
      if (action === 'in') setViewport({ zoom: Math.min(2, +(zoom + 0.15).toFixed(2)) });
      else if (action === 'out') setViewport({ zoom: Math.max(0.4, +(zoom - 0.15).toFixed(2)) });
      else setViewport({ x: 12, y: 36, zoom: 1 });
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
    const cardResizeTarget = e.target.closest('[data-card-resize]');
    const resizeTarget = e.target.closest('[data-resize]');
    const dragFrameHeader = e.target.closest('[data-drag-frame]');

    // 1. Card resize (square / rectangle / tall)
    if (cardResizeTarget) {
      e.stopPropagation();
      const [areaId, cardId] = cardResizeTarget.dataset.cardResize.split(':');
      const cardEl = cardResizeTarget.closest('.board-card');
      const area = getActiveProject().areas.find((a) => a.id === areaId);
      const card = area?.cards.find((c) => c.id === cardId);
      if (!cardEl || !card) return;

      const startY = e.clientY;
      const startX = e.clientX;
      const origH = cardEl.getBoundingClientRect().height / getState().viewport.zoom;
      const zoom = getState().viewport.zoom;

      const onMove = (ev) => {
        const nextH = Math.max(82, Math.round(origH + (ev.clientY - startY) / zoom));
        cardEl.style.minHeight = `${nextH}px`;
        const dx = (ev.clientX - startX) / zoom;
        if (dx > 90 && !cardEl.classList.contains('span-2')) {
          cardEl.classList.add('span-2');
          updateCardPatch(areaId, cardId, { minHeight: nextH, span: 2 }, { persistOnly: true });
        } else {
          updateCardPatch(areaId, cardId, { minHeight: nextH }, { persistOnly: true });
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // 2. Frame resize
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

    // 3. Drag frame via header
    if (dragFrameHeader && !e.target.closest('button') && e.target.tagName !== 'INPUT') {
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

    // 4. Click empty space inside a frame selects it
    const frameEl = e.target.closest('[data-frame-id]');
    if (frameEl && !e.target.closest('[data-card-id]') && !e.target.closest('button')) {
      const frameId = frameEl.dataset.frameId;
      if (getState().activeAreaId !== frameId) {
        selectArea(frameId);
      }
      return;
    }

    // 5. Click/Drag on empty canvas background: pan AND deselect active area if just clicked
    const isBackground = e.target === viewport || e.target === stage;
    if (isBackground || getState().tool === 'hand' || e.button === 1) {
      viewport.classList.add('is-panning');
      const startX = e.clientX;
      const startY = e.clientY;
      const orig = { ...getState().viewport };
      let moved = false;

      const onMove = (ev) => {
        if (Math.abs(ev.clientX - startX) > 4 || Math.abs(ev.clientY - startY) > 4) {
          moved = true;
        }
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
        if (!moved && isBackground && getState().activeAreaId !== null) {
          selectArea(null);
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  });
}
