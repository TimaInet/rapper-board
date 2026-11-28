import { getActiveArea, getActiveProject, getState, selectArea, setModal } from '../state/store.js';
import { escapeHtml, ICONS } from '../utils/dom.js';

export function renderSidebar() {
  const state = getState();
  const project = getActiveProject(state);
  const activeArea = getActiveArea(state);

  const areasHtml = project.areas
    .map((area) => {
      const isActive = activeArea?.id === area.id;
      return `
        <button class="sidebar-item ${isActive ? 'active' : ''}" data-area-select="${escapeHtml(area.id)}">
          <span class="sidebar-item-left">
            ${ICONS.frame}
            <span class="sidebar-item-title">${escapeHtml(area.title)}</span>
          </span>
        </button>
      `;
    })
    .join('');

  return `
    <aside class="sidebar">
      <div class="sidebar-section">
        <div class="sidebar-label">Области</div>
        ${areasHtml}
        <button class="sidebar-add-btn" data-action="new-area-modal">
          ${ICONS.plus}
          <span>Новая область</span>
        </button>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">Библиотека</div>
        <button class="sidebar-item" data-library-tab="prompts">
          <span class="sidebar-item-left">
            <span class="sidebar-item-title">Промпты</span>
          </span>
          <span class="sidebar-badge">${state.library.prompts.length}</span>
        </button>
        <button class="sidebar-item" data-library-tab="skills">
          <span class="sidebar-item-left">
            <span class="sidebar-item-title">Скиллы</span>
          </span>
          <span class="sidebar-badge">${state.library.skills.length}</span>
        </button>
        <button class="sidebar-item" data-library-tab="rules">
          <span class="sidebar-item-left">
            <span class="sidebar-item-title">Правила проекта</span>
          </span>
          <span class="sidebar-badge">${state.library.rules.length}</span>
        </button>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">Агенты</div>
        ${state.agents
          .map(
            (agent) => `
          <button class="sidebar-item" data-agent-open="${escapeHtml(agent.id)}">
            <span class="sidebar-item-left">
              <span class="sidebar-item-title">${escapeHtml(agent.name)}</span>
            </span>
            <span class="sidebar-mcp-tag">${escapeHtml(agent.mode)}</span>
          </button>
        `
          )
          .join('')}
      </div>
    </aside>
  `;
}

export function bindSidebarEvents(root) {
  root.querySelectorAll('[data-area-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectArea(btn.dataset.areaSelect, { center: true });
    });
  });

  root.querySelector('[data-action="new-area-modal"]')?.addEventListener('click', () => {
    setModal({ type: 'new-area' });
  });

  root.querySelectorAll('[data-library-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setModal({ type: 'library', tab: btn.dataset.libraryTab });
    });
  });

  root.querySelectorAll('[data-agent-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setModal({ type: 'agents', selectedAgentId: btn.dataset.agentOpen });
    });
  });
}
