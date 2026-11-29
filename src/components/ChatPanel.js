import {
  createNoteFromChatText,
  getActiveArea,
  getActiveProject,
  getState,
  publishChatToBoard,
  selectArea,
  sendChatMessage,
  setModel,
  startNewChat,
  toggleCardInContext,
  toggleChecklistItem,
} from '../state/store.js';
import { escapeHtml, ICONS } from '../utils/dom.js';

export function renderChatPanel() {
  const state = getState();
  const project = getActiveProject(state);
  const area = getActiveArea(state);

  const isProjectWide = !area;
  const messages = isProjectWide ? project.projectMessages || [] : area.messages || [];

  const contextHeader = isProjectWide
    ? `<span>Контекст всего проекта</span><span style="font-weight:400;text-transform:none;letter-spacing:0">${project.areas.length} обл.</span>`
    : `<span>Контекст для ИИ</span><span style="font-weight:400;text-transform:none;letter-spacing:0">${area.cards.filter((c) => c.includedInContext).length} из ${area.cards.length}</span>`;

  const contextPills = isProjectWide
    ? project.areas
        .map(
          (a) => `
          <button class="context-pill included" data-jump-area="${escapeHtml(a.id)}" title="Нажмите, чтобы перейти к задаче">
            <span>${escapeHtml(a.title)}</span>
          </button>
        `
        )
        .join('')
    : area.cards
        .map((card) => {
          const cls = card.includedInContext ? 'context-pill included' : 'context-pill muted';
          return `
            <button class="${cls}" data-toggle-context="${escapeHtml(card.id)}" title="Нажмите, чтобы включить или исключить из контекста ИИ">
              <span>${escapeHtml(card.title)}</span>
            </button>
          `;
        })
        .join('');

  const messagesHtml = messages.length
    ? messages
        .map((msg) => {
          const checklistHtml = msg.checklist
            ? `
              <div class="msg-checklist">
                ${msg.checklist
                  .map(
                    (item) => `
                  <label class="checklist-item ${item.done ? 'checked' : ''}">
                    <input type="checkbox" data-check-msg="${escapeHtml(msg.id)}" data-check-item="${escapeHtml(item.id)}" ${item.done ? 'checked' : ''} />
                    <span>${escapeHtml(item.label)}</span>
                  </label>
                `
                  )
                  .join('')}
              </div>
            `
            : '';

          const aiActions = msg.isAi
            ? `
              <div class="msg-actions">
                <button class="msg-action-chip" data-save-note="${escapeHtml(msg.text)}">
                  В заметку
                </button>
                <button class="msg-action-chip" data-publish-chat>
                  Весь чат на доску
                </button>
              </div>
            `
            : '';

          return `
            <div class="msg-group">
              <div class="msg-author ${msg.isAi ? 'is-ai' : ''}">
                <span>${escapeHtml(msg.author)}</span>
              </div>
              <div class="msg-bubble ${msg.isAi ? '' : 'is-user'}">
                <div>${escapeHtml(msg.text)}</div>
                ${checklistHtml}
                ${aiActions}
              </div>
            </div>
          `;
        })
        .join('')
    : `
      <div style="color:var(--text-muted);font-size:12px;line-height:1.5;padding:8px 2px;">
        ${
          isProjectWide
            ? 'Общий чат по всему проекту. Спросите о статусе задач, связях между областями или составьте план.'
            : 'Ваш личный чат с ИИ по этой области. Отмеченные материалы выше подтянутся автоматически, а диалог можно сохранить карточкой на доску.'
        }
      </div>
    `;

  const thinkingHtml = state.isAiThinking
    ? `
      <div class="thinking-pill">
        <span class="pulse-dot" style="background:var(--accent-blue);box-shadow:0 0 8px var(--accent-blue)"></span>
        <span>${escapeHtml(state.selectedModel)} анализирует контекст...</span>
      </div>
    `
    : '';

  const models = ['Claude', 'ChatGPT', 'Корпоративная модель'];

  return `
    <aside class="chat-panel">
      <div class="chat-header">
        <div class="chat-header-top">
          <div class="chat-title-wrap">
            <div class="chat-title-row">
              <span>Личный чат с ИИ</span>
            </div>
            <div class="chat-area-subtitle">
              ${isProjectWide ? `Весь проект · ${escapeHtml(project.name)}` : `Область · ${escapeHtml(area.title)}`}
            </div>
          </div>
          <select class="model-select" id="model-select" aria-label="Выбор модели">
            ${models
              .map(
                (m) =>
                  `<option value="${escapeHtml(m)}" ${state.selectedModel === m ? 'selected' : ''}>${escapeHtml(m)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="chat-header-actions">
          <button class="chat-mini-btn" data-action="new-chat" title="Начать новый диалог (текущий сохранится на доску, если там есть сообщения)">
            ${ICONS.plus}
            <span>Новый чат</span>
          </button>
          <button class="chat-mini-btn accent" data-action="publish-chat" title="Сохранить текущий диалог карточкой в область">
            <span>На доску</span>
          </button>
        </div>
      </div>

      <div class="chat-context-bar">
        <div class="context-label">${contextHeader}</div>
        <div class="context-pills">${contextPills}</div>
      </div>

      <div class="chat-messages" id="chat-messages">
        ${messagesHtml}
        ${thinkingHtml}
      </div>

      <div class="chat-composer-wrap">
        <div class="mention-popover" id="mention-popover" hidden></div>
        <div class="chat-composer">
          <textarea
            id="chat-input"
            class="chat-textarea"
            rows="2"
            placeholder="${isProjectWide ? 'Спросить ИИ по всему проекту...' : 'Спросить ИИ по области...'}"
          ></textarea>
          <div class="chat-composer-footer">
            <div class="chat-hints">
              <button class="hint-chip" data-insert-trigger="@">@ материал</button>
              <button class="hint-chip" data-insert-trigger="/">/ скилл</button>
            </div>
            <button class="send-btn" id="chat-send-btn" title="Отправить (Enter)">
              ${ICONS.send}
            </button>
          </div>
        </div>
      </div>
    </aside>
  `;
}

export function bindChatPanelEvents(root) {
  const area = getActiveArea();
  const project = getActiveProject();
  const state = getState();
  const input = root.querySelector('#chat-input');
  const popover = root.querySelector('#mention-popover');
  const msgContainer = root.querySelector('#chat-messages');

  if (msgContainer) {
    msgContainer.scrollTop = msgContainer.scrollHeight;
  }

  root.querySelector('#model-select')?.addEventListener('change', (e) => {
    setModel(e.target.value);
  });

  root.querySelector('[data-action="new-chat"]')?.addEventListener('click', () => {
    const msgs = area ? area.messages : project.projectMessages || [];
    startNewChat({ saveCurrentToBoard: Boolean(area && msgs.length > 0) });
  });

  root.querySelector('[data-action="publish-chat"]')?.addEventListener('click', () => {
    publishChatToBoard();
  });

  root.querySelectorAll('[data-publish-chat]').forEach((btn) => {
    btn.addEventListener('click', () => publishChatToBoard());
  });

  root.querySelectorAll('[data-toggle-context]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleCardInContext(btn.dataset.toggleContext);
    });
  });

  root.querySelectorAll('[data-jump-area]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectArea(btn.dataset.jumpArea, { center: true });
    });
  });

  root.querySelectorAll('[data-check-msg]').forEach((chk) => {
    chk.addEventListener('change', () => {
      toggleChecklistItem(chk.dataset.checkMsg, chk.dataset.checkItem);
    });
  });

  root.querySelectorAll('[data-save-note]').forEach((btn) => {
    btn.addEventListener('click', () => {
      createNoteFromChatText(btn.dataset.saveNote);
    });
  });

  function showAutocomplete(trigger) {
    if (!popover) return;
    if (trigger === '@') {
      const items = area
        ? area.cards.map((c) => ({ label: c.title, meta: c.kicker, insert: `@${c.title} ` }))
        : project.areas.map((a) => ({ label: a.title, meta: 'ОБЛАСТЬ', insert: `@${a.title} ` }));

      popover.innerHTML = `
        <div class="mention-header">${area ? 'Материалы области' : 'Области проекта'}</div>
        ${items
          .map(
            (i) => `
          <button class="mention-item" data-insert-text="${escapeHtml(i.insert)}">
            <span>${escapeHtml(i.label)}</span>
            <span class="sidebar-badge">${escapeHtml(i.meta)}</span>
          </button>
        `
          )
          .join('')}
      `;
      popover.hidden = false;
    } else if (trigger === '/') {
      const skills = [...state.library.skills, ...state.library.prompts];
      popover.innerHTML = `
        <div class="mention-header">Скиллы и промпты команды</div>
        ${skills
          .map(
            (s) => `
          <button class="mention-item" data-insert-text="${escapeHtml(s.title + ': ' + s.body)}">
            <span>/${escapeHtml(s.title)}</span>
          </button>
        `
          )
          .join('')}
      `;
      popover.hidden = false;
    } else {
      popover.hidden = true;
      return;
    }

    popover.querySelectorAll('[data-insert-text]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!input) return;
        const val = input.value;
        input.value = val.replace(/[@/][^\s]*$/, '') + btn.dataset.insertText;
        popover.hidden = true;
        input.focus();
      });
    });
  }

  root.querySelectorAll('[data-insert-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!input) return;
      const t = btn.dataset.insertTrigger;
      input.value = (input.value ? input.value + ' ' : '') + t;
      input.focus();
      showAutocomplete(t);
    });
  });

  input?.addEventListener('input', () => {
    const val = input.value;
    if (val.endsWith('@')) showAutocomplete('@');
    else if (val.endsWith('/')) showAutocomplete('/');
    else if (popover && !/[@/][^\s]*$/.test(val)) popover.hidden = true;
  });

  const submit = () => {
    if (!input || !input.value.trim()) return;
    sendChatMessage(input.value);
  };

  root.querySelector('#chat-send-btn')?.addEventListener('click', submit);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });
}
