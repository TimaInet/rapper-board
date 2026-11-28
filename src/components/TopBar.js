import { getActiveProject, getState, setModal, setView } from '../state/store.js';
import { escapeHtml, ICONS, pluralRu } from '../utils/dom.js';

export function renderTopBar() {
  const state = getState();
  const project = getActiveProject(state);

  const avatarsHtml = state.team
    .map(
      (member) =>
        `<span class="avatar-chip" title="${escapeHtml(member.name)}">${escapeHtml(member.initials)}</span>`
    )
    .join('');

  return `
    <header class="topbar">
      <div class="topbar-left">
        <button class="brand-pill" data-action="go-projects" title="Все доски команды">
          ${ICONS.rapperSwirl}
          <span>rapper</span>
        </button>

        <nav class="breadcrumbs" aria-label="Навигация">
          <button class="breadcrumb-link ${state.view === 'projects' ? 'active' : ''}" data-action="go-projects">
            ${ICONS.grid}
            <span>Проекты</span>
          </button>
          ${
            state.view === 'board'
              ? `
                <span class="breadcrumb-sep">/</span>
                <span class="breadcrumb-current">${escapeHtml(project.name)}</span>
              `
              : ''
          }
        </nav>

        <span class="mcp-live-tag" title="Статус MCP-подключения">
          <span class="pulse-dot"></span>
          <span>MCP · ${pluralRu(state.agents.length, ['агент', 'агента', 'агентов'])}</span>
        </span>
      </div>

      <div class="topbar-right">
        <div class="avatar-stack">${avatarsHtml}</div>
        <button class="topbar-btn" data-action="open-agents" title="Подключённые ИИ-агенты и MCP">
          ${ICONS.plus}
          <span>${pluralRu(state.agents.length, ['агент', 'агента', 'агентов'])}</span>
        </button>
        <button class="topbar-btn" data-action="open-history" title="История решений и запусков">
          История
        </button>
        <button class="topbar-btn-primary" data-action="open-share">
          Поделиться
        </button>
      </div>
    </header>
  `;
}

export function bindTopBarEvents(root) {
  root.querySelectorAll('[data-action="go-projects"]').forEach((el) => {
    el.addEventListener('click', () => {
      const next = getState().view === 'projects' ? 'board' : 'projects';
      setView(next);
    });
  });
  root.querySelector('[data-action="open-agents"]')?.addEventListener('click', () => {
    setModal({ type: 'agents' });
  });
  root.querySelector('[data-action="open-history"]')?.addEventListener('click', () => {
    setModal({ type: 'history' });
  });
  root.querySelector('[data-action="open-share"]')?.addEventListener('click', () => {
    setModal({ type: 'share' });
  });
}
