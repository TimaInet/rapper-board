import { createProject, getState, resetDemo, selectProject, setView } from '../state/store.js';
import { escapeHtml, ICONS, pluralRu } from '../utils/dom.js';

export function renderProjectsView() {
  const state = getState();

  return `
    <main class="projects-hub">
      <div class="hub-container">
        <section class="hub-hero">
          <div>
            <div class="hub-kicker">[ ВСЕ ПРОЕКТЫ КОМАНДЫ · КАК ФАЙЛЫ В FIGMA ]</div>
            <h1 class="hub-title">ОДНА ДОСКА <span>ДЛЯ КОМАНДЫ И ИИ</span></h1>
            <p class="hub-subtitle">
              У каждого проекта своя доска-пространство: рабочие области с заметками, чатами, файлами,
              ветками Git и подтверждёнными решениями доступны коллегам и внешним агентам по MCP.
            </p>
          </div>
          <div class="hub-controls">
            <button class="btn-secondary" data-action="back-to-board">Вернуться к доске</button>
            <button class="btn-secondary" data-action="hub-reset-demo">Сбросить демо</button>
          </div>
        </section>

        <form id="hub-new-project-form" style="display:flex;gap:10px;">
          <input
            class="field-input"
            id="hub-new-project-name"
            placeholder="Название нового проекта (например: Редизайн личного кабинета)..."
            style="max-width:440px;"
          />
          <button type="submit" class="btn-primary">+ Новая доска проекта</button>
        </form>

        <section class="projects-grid">
          ${state.projects
            .map((p) => {
              const isActive = p.id === state.activeProjectId;
              return `
                <button class="project-tile ${isActive ? 'active' : ''}" data-hub-select="${escapeHtml(p.id)}">
                  <div class="project-preview">
                    ${p.areas
                      .slice(0, 2)
                      .map(
                        (area, idx) => `
                      <div class="mini-frame">
                        <div class="mini-box ${idx === 0 ? 'accent' : ''}"></div>
                        <div class="mini-box"></div>
                        <div class="mini-box"></div>
                        <div class="mini-box ${area.cards.some((c) => c.type === 'decision') ? 'accent' : ''}"></div>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                  <div class="project-info">
                    <div class="project-name">
                      <span>${escapeHtml(p.name)}</span>
                      <span class="sidebar-mcp-tag">${pluralRu(p.areas.length, ['область', 'области', 'областей'])}</span>
                    </div>
                    <div class="project-meta">Обновлено: ${escapeHtml(p.updatedAt)} · ${state.agents.length} агента MCP</div>
                  </div>
                </button>
              `;
            })
            .join('')}
        </section>
      </div>
    </main>
  `;
}

export function bindProjectsViewEvents(root) {
  root.querySelectorAll('[data-hub-select]').forEach((btn) => {
    btn.addEventListener('click', () => selectProject(btn.dataset.hubSelect));
  });

  root.querySelector('[data-action="back-to-board"]')?.addEventListener('click', () => {
    setView('board');
  });

  root.querySelector('[data-action="hub-reset-demo"]')?.addEventListener('click', () => {
    resetDemo();
  });

  root.querySelector('#hub-new-project-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = root.querySelector('#hub-new-project-name')?.value || '';
    createProject(val);
  });
}
