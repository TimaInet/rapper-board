import {
  addLibraryItem,
  createArea,
  createProject,
  deleteCard,
  getActiveArea,
  getActiveProject,
  getState,
  resetDemo,
  saveCard,
  selectProject,
  setModal,
  showToast,
} from '../state/store.js';
import { escapeHtml, ICONS, pluralRu } from '../utils/dom.js';

function renderProjectsModal(state) {
  return `
    <div class="modal-card wide">
      <div class="modal-header">
        <h3 class="modal-title">Все проекты команды</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <div class="projects-grid">
          ${state.projects
            .map((p) => {
              const isActive = p.id === state.activeProjectId;
              return `
                <button class="project-tile ${isActive ? 'active' : ''}" data-select-project="${escapeHtml(p.id)}">
                  <div class="project-preview">
                    ${p.areas
                      .slice(0, 2)
                      .map(
                        () => `
                      <div class="mini-frame">
                        <div class="mini-box"></div>
                        <div class="mini-box"></div>
                        <div class="mini-box"></div>
                        <div class="mini-box"></div>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                  <div class="project-info">
                    <div class="project-name">${escapeHtml(p.name)}</div>
                    <div class="project-meta">${pluralRu(p.areas.length, ['область', 'области', 'областей'])} · ${escapeHtml(p.updatedAt)}</div>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>

        <form id="new-project-form" style="display:flex;gap:8px;margin-top:8px;">
          <input class="field-input" id="new-project-name" placeholder="Название новой доски проекта..." />
          <button type="submit" class="btn-primary" style="white-space:nowrap">+ Создать доску</button>
        </form>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" data-reset-demo>Сбросить демо-данные</button>
        <button class="btn-secondary" data-close-modal>Закрыть</button>
      </div>
    </div>
  `;
}

function renderNewAreaModal() {
  return `
    <div class="modal-card">
      <div class="modal-header">
        <h3 class="modal-title">Новая рабочая область</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <form id="new-area-form">
        <div class="modal-body">
          <div class="field-group">
            <label class="field-label" for="new-area-title">Название области (задачи или гипотезы)</label>
            <input class="field-input" id="new-area-title" placeholder="Например: Интеграция с GitLab или Онбординг v2" autofocus />
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" data-close-modal>Отмена</button>
          <button type="submit" class="btn-primary">Создать область</button>
        </div>
      </form>
    </div>
  `;
}

function renderEditCardModal(state, modal) {
  const project = getActiveProject(state);
  const area = project.areas.find((a) => a.id === modal.areaId) || getActiveArea(state);
  const existing = modal.cardId ? area?.cards.find((c) => c.id === modal.cardId) : null;
  const type = existing?.type || modal.cardType || 'note';

  const kickerByType = {
    note: 'ЗАМЕТКА',
    file: 'ФАЙЛ',
    git: 'GIT',
    decision: 'РЕШЕНИЕ',
    chat: 'ЧАТ С ИИ',
  };

  return `
    <div class="modal-card">
      <div class="modal-header">
        <h3 class="modal-title">${existing ? 'Редактировать элемент' : 'Добавить элемент в область'}</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <form id="edit-card-form">
        <div class="modal-body">
          <div class="field-group">
            <label class="field-label" for="card-type">Тип элемента</label>
            <select class="field-select" id="card-type" ${existing ? 'disabled' : ''}>
              <option value="note" ${type === 'note' ? 'selected' : ''}>Заметка / ТЗ</option>
              <option value="file" ${type === 'file' ? 'selected' : ''}>Файл / Макет</option>
              <option value="git" ${type === 'git' ? 'selected' : ''}>Git-ветка / Ссылка</option>
              <option value="decision" ${type === 'decision' ? 'selected' : ''}>Решение области</option>
            </select>
          </div>

          <div class="field-group">
            <label class="field-label" for="card-title">Заголовок</label>
            <input
              class="field-input"
              id="card-title"
              value="${escapeHtml(existing?.title || (type === 'decision' ? 'Решение' : ''))}"
              placeholder="Например: ТЗ на вход или Макет.fig"
              required
            />
          </div>

          <div class="field-group">
            <label class="field-label" for="card-content">
              ${type === 'git' ? 'Коммиты / описание (по строке)' : 'Содержимое и причины'}
            </label>
            <textarea class="field-textarea" id="card-content" placeholder="Опишите требования, выводы или вставьте ссылку...">${escapeHtml(
              existing?.content ||
                modal.prefillContent ||
                (existing?.commits ? existing.commits.join('\n') : '') ||
                (existing?.aiSnippet ? `${existing.userSnippet || ''}\n${existing.aiSnippet}` : '')
            )}</textarea>
          </div>
        </div>
        <div class="modal-footer">
          ${
            existing
              ? `<button type="button" class="btn-danger" data-delete-card="${escapeHtml(existing.id)}">Удалить</button>`
              : ''
          }
          <button type="button" class="btn-secondary" data-close-modal>Отмена</button>
          <button type="submit" class="btn-primary">Сохранить</button>
        </div>
      </form>
    </div>
  `;
}

function renderLibraryModal(state, modal) {
  const tab = modal.tab || 'skills';
  const items = state.library[tab] || [];
  const labels = { prompts: 'Промпты', skills: 'Скиллы', rules: 'Правила проекта' };

  return `
    <div class="modal-card wide">
      <div class="modal-header">
        <h3 class="modal-title">Библиотека команды — ${labels[tab] || 'Скиллы'}</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <div style="display:flex;gap:8px;">
          ${Object.entries(labels)
            .map(
              ([key, title]) => `
            <button class="${key === tab ? 'btn-primary' : 'btn-secondary'}" data-switch-lib="${key}">
              ${title} (${state.library[key].length})
            </button>
          `
            )
            .join('')}
        </div>

        <div class="library-list">
          ${items
            .map(
              (item) => `
            <div class="library-item">
              <div class="library-item-top">
                <span class="library-item-title">${escapeHtml(item.title)}</span>
                <button class="frame-action-btn" data-apply-lib="${escapeHtml(item.title + ': ' + item.body)}">
                  Вставить в чат
                </button>
              </div>
              <div class="library-item-desc">${escapeHtml(item.body)}</div>
            </div>
          `
            )
            .join('')}
        </div>

        <form id="add-lib-form" class="library-item" style="gap:10px;border-style:dashed;">
          <div class="field-label">Добавить в «${labels[tab]}»</div>
          <input class="field-input" id="lib-title" placeholder="Название..." required />
          <textarea class="field-textarea" id="lib-body" style="min-height:70px" placeholder="Инструкция или правило для ИИ-агентов..." required></textarea>
          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn-primary">Добавить</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderAgentsModal(state) {
  const area = getActiveArea(state);
  const project = getActiveProject(state);
  const mcpUrl = `mcp://rapper.app/projects/${project.id}/areas/${area?.id || 'main'}`;

  return `
    <div class="modal-card">
      <div class="modal-header">
        <h3 class="modal-title">Подключённые ИИ-агенты и MCP</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <div class="library-list">
          ${state.agents
            .map(
              (a) => `
            <div class="library-item">
              <div class="library-item-top">
                <span class="library-item-title">${escapeHtml(a.name)}</span>
                <span class="sidebar-mcp-tag">${escapeHtml(a.mode)} · ${escapeHtml(a.status)}</span>
              </div>
              <div class="library-item-desc">${escapeHtml(a.description)}</div>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="field-group">
          <span class="field-label">MCP-ссылка на текущую область «${escapeHtml(area?.title || '')}»</span>
          <div class="code-block">${escapeHtml(mcpUrl)}</div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" data-copy-text="${escapeHtml(mcpUrl)}">Скопировать MCP-ссылку</button>
        <button class="btn-primary" data-close-modal>Готово</button>
      </div>
    </div>
  `;
}

function renderHistoryModal(state) {
  return `
    <div class="modal-card">
      <div class="modal-header">
        <h3 class="modal-title">История работы и решений</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <div class="library-list">
          ${state.history
            .map(
              (h) => `
            <div class="library-item">
              <div class="library-item-top">
                <span class="library-item-title">${escapeHtml(h.actor)} · ${escapeHtml(h.areaTitle)}</span>
                <span class="sidebar-badge">${escapeHtml(h.time)}</span>
              </div>
              <div class="library-item-desc">${escapeHtml(h.action)}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;
}

function renderShareModal(state) {
  const project = getActiveProject(state);
  const area = getActiveArea(state);
  const mcpUrl = `https://rapper.app/board/${project.id}?area=${area?.id || ''}`;
  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        rapper: {
          url: `https://mcp.rapper.app/v1/areas/${area?.id || 'main'}`,
          scope: ['notes', 'files', 'decisions', 'skills'],
        },
      },
    },
    null,
    2
  );

  return `
    <div class="modal-card">
      <div class="modal-header">
        <h3 class="modal-title">Поделиться областью с коллегой или агентом</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <div class="field-group">
          <span class="field-label">Ссылка для коллеги (сразу откроет контекст «${escapeHtml(area?.title || '')}»)</span>
          <div class="code-block">${escapeHtml(mcpUrl)}</div>
        </div>
        <div class="field-group">
          <span class="field-label">Подключение к Claude / Cursor по MCP</span>
          <div class="code-block">${escapeHtml(mcpConfig)}</div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" data-copy-text="${escapeHtml(mcpUrl)}">Скопировать ссылку</button>
        <button class="btn-primary" data-copy-text="${escapeHtml(mcpConfig)}">Скопировать MCP JSON</button>
      </div>
    </div>
  `;
}

export function renderModal() {
  const state = getState();
  const modal = state.modal;
  if (!modal) return '';

  let content = '';
  if (modal.type === 'projects') content = renderProjectsModal(state);
  else if (modal.type === 'new-area') content = renderNewAreaModal();
  else if (modal.type === 'edit-card') content = renderEditCardModal(state, modal);
  else if (modal.type === 'library') content = renderLibraryModal(state, modal);
  else if (modal.type === 'agents') content = renderAgentsModal(state);
  else if (modal.type === 'history') content = renderHistoryModal(state);
  else if (modal.type === 'share') content = renderShareModal(state);

  return `<div class="modal-backdrop" id="modal-backdrop" role="dialog" aria-modal="true">${content}</div>`;
}

export function bindModalEvents(root) {
  const state = getState();
  const modal = state.modal;
  if (!modal) return;

  root.querySelector('#modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') setModal(null);
  });
  root.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => setModal(null));
  });

  root.querySelectorAll('[data-select-project]').forEach((btn) => {
    btn.addEventListener('click', () => selectProject(btn.dataset.selectProject));
  });

  root.querySelector('[data-reset-demo]')?.addEventListener('click', () => resetDemo());

  root.querySelector('#new-project-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = root.querySelector('#new-project-name')?.value || '';
    createProject(val);
  });

  root.querySelector('#new-area-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = root.querySelector('#new-area-title')?.value || '';
    createArea(val);
  });

  root.querySelector('#edit-card-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const type = root.querySelector('#card-type')?.value || 'note';
    const title = root.querySelector('#card-title')?.value.trim();
    const content = root.querySelector('#card-content')?.value.trim();
    if (!title) return;

    const kickerMap = {
      note: 'ЗАМЕТКА',
      file: 'ФАЙЛ',
      git: 'GIT',
      decision: 'РЕШЕНИЕ',
      chat: 'ЧАТ С ИИ',
    };

    const payload = {
      id: modal.cardId,
      type,
      kicker: kickerMap[type] || 'ЭЛЕМЕНТ',
      title,
      content,
    };

    if (type === 'git') {
      payload.commits = content.split('\n').map((l) => l.trim()).filter(Boolean);
      payload.status = 'в работе';
      payload.statusVariant = 'review';
    } else if (type === 'file') {
      payload.fileKind = title.endsWith('.fig') ? 'figma' : 'doc';
    }

    saveCard(modal.areaId, payload);
  });

  root.querySelector('[data-delete-card]')?.addEventListener('click', (e) => {
    deleteCard(modal.areaId, e.target.dataset.deleteCard);
  });

  root.querySelectorAll('[data-switch-lib]').forEach((btn) => {
    btn.addEventListener('click', () => setModal({ type: 'library', tab: btn.dataset.switchLib }));
  });

  root.querySelectorAll('[data-apply-lib]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = btn.dataset.applyLib;
      setModal(null);
      const chatInput = document.querySelector('#chat-input');
      if (chatInput) {
        chatInput.value = text;
        chatInput.focus();
      }
      showToast('Шаблон вставлен в чат области');
    });
  });

  root.querySelector('#add-lib-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = root.querySelector('#lib-title')?.value || '';
    const body = root.querySelector('#lib-body')?.value || '';
    addLibraryItem(modal.tab || 'skills', title, body);
  });

  root.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigator.clipboard?.writeText(btn.dataset.copyText).catch(() => {});
      showToast('Скопировано в буфер обмена');
    });
  });
}
