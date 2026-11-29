import {
  createAreaInstant,
  getActiveArea,
  getActiveProject,
  getState,
  renameArea,
  selectArea,
  setModal,
  toggleAreaExpanded,
} from '../state/store.js';
import { escapeHtml, ICONS } from '../utils/dom.js';

function getCardIcon(type) {
  if (type === 'note') return ICONS.note;
  if (type === 'chat') return ICONS.chat;
  if (type === 'file') return ICONS.file;
  if (type === 'git') return ICONS.gitBranch;
  if (type === 'mcp') return ICONS.mcp;
  return ICONS.note;
}

export function renderSidebar() {
  const state = getState();
  const project = getActiveProject(state);
  const activeArea = getActiveArea(state);

  const areasHtml = project.areas
    .map((area) => {
      const isActive = activeArea?.id === area.id;
      const isExpanded = state.expandedAreaIds.includes(area.id);

      const childrenHtml = isExpanded
        ? `
          <div class="tree-children">
            ${area.cards
              .map((card) => {
                const isCardSelected = state.selectedCardId === card.id;
                return `
                  <button
                    class="tree-child-btn ${isCardSelected ? 'selected' : ''}"
                    data-tree-card="${escapeHtml(area.id)}:${escapeHtml(card.id)}"
                    title="${escapeHtml(card.title)}"
                  >
                    <span class="tree-child-left">
                      ${getCardIcon(card.type)}
                      <span class="tree-child-title">${escapeHtml(card.title)}</span>
                    </span>
                    ${
                      card.badge
                        ? `<span style="font-size:9px;color:var(--accent-blue)">●</span>`
                        : ''
                    }
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : '';

      return `
        <div>
          <div class="sidebar-tree-row ${isActive ? 'active' : ''}">
            <button
              class="tree-toggle"
              data-toggle-expand="${escapeHtml(area.id)}"
              title="${isExpanded ? 'Свернуть содержимое' : 'Развернуть содержимое'}"
            >
              ${isExpanded ? ICONS.chevronDown : ICONS.chevronRight}
            </button>
            <button
              class="tree-area-btn"
              data-area-select="${escapeHtml(area.id)}"
              data-area-dbl="${escapeHtml(area.id)}"
              title="Клик — перейти к области, двойной клик — переименовать"
            >
              ${ICONS.frame}
              <span class="sidebar-item-title">${escapeHtml(area.title)}</span>
            </button>
          </div>
          ${childrenHtml}
        </div>
      `;
    })
    .join('');

  return `
    <aside class="sidebar">
      <div class="sidebar-section">
        <div class="sidebar-label">
          <span>Области и слои</span>
          ${
            activeArea === null
              ? '<span style="color:var(--accent-blue);text-transform:none;letter-spacing:0">весь проект</span>'
              : ''
          }
        </div>
        ${areasHtml}
        <button class="sidebar-add-btn" data-action="instant-new-area">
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
  root.querySelectorAll('[data-toggle-expand]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAreaExpanded(btn.dataset.toggleExpand);
    });
  });

  root.querySelectorAll('[data-area-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectArea(btn.dataset.areaSelect, { center: true });
    });

    btn.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const areaId = btn.dataset.areaDbl;
      const titleSpan = btn.querySelector('.sidebar-item-title');
      if (!titleSpan) return;
      const current = titleSpan.textContent || '';
      const input = document.createElement('input');
      input.className = 'frame-rename-input';
      input.style.width = '100%';
      input.value = current;
      titleSpan.replaceWith(input);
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

  root.querySelectorAll('[data-tree-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [areaId, cardId] = btn.dataset.treeCard.split(':');
      selectArea(areaId, { center: true, cardId });
    });
  });

  root.querySelector('[data-action="instant-new-area"]')?.addEventListener('click', () => {
    createAreaInstant();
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
