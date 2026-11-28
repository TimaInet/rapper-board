import {
  getActiveArea,
  getState,
  pinDecisionToArea,
  sendChatMessage,
  setModal,
  setModel,
  toggleCardInContext,
  toggleChecklistItem,
} from '../state/store.js';
import { escapeHtml, ICONS } from '../utils/dom.js';

export function renderChatPanel() {
  const state = getState();
  const area = getActiveArea(state);
  if (!area) return `<aside class="chat-panel"></aside>`;

  const includedCount = area.cards.filter((c) => c.includedInContext).length;
  const contextPills = area.cards
    .map((card) => {
      const cls = card.includedInContext ? 'context-pill included' : 'context-pill muted';
      const label = card.type === 'decision' ? 'Решение' : card.title;
      return `
        <button class="${cls}" data-toggle-context="${escapeHtml(card.id)}" title="Нажмите, чтобы включить или исключить из контекста ИИ">
          <span>${escapeHtml(label)}</span>
        </button>
      `;
    })
    .join('');

  const messagesHtml = area.messages.length
    ? area.messages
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
                <button class="msg-action-chip" data-pin-decision="${escapeHtml(msg.text)}">
                  В «Решение»
                </button>
                <button class="msg-action-chip" data-save-note="${escapeHtml(msg.text)}">
                  Сохранить заметкой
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
        Диалог области пуст. Задайте вопрос по задаче — агент автоматически получит отмеченные материалы и правила проекта.
      </div>
    `;

  const thinkingHtml = state.isAiThinking
    ? `
      <div class="thinking-pill">
        <span class="pulse-dot" style="background:var(--accent-blue);box-shadow:0 0 8px var(--accent-blue)"></span>
        <span>${escapeHtml(state.selectedModel)} анализирует контекст (${includedCount})...</span>
      </div>
    `
    : '';

  const models = ['Claude', 'ChatGPT', 'Корпоративная модель'];

  return `
    <aside class="chat-panel">
      <div class="chat-header">
        <div class="chat-title-wrap">
          <div class="chat-title-row">
            <span>Чат области</span>
          </div>
          <div class="chat-area-subtitle">${escapeHtml(area.title)}</div>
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

      <div class="chat-context-bar">
        <div class="context-label">
          <span>Контекст для ИИ</span>
          <span style="font-weight:400;text-transform:none;letter-spacing:0">
            ${includedCount} из ${area.cards.length}
          </span>
        </div>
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
            placeholder="Спросить ИИ о задаче"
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

  root.querySelectorAll('[data-toggle-context]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleCardInContext(btn.dataset.toggleContext);
    });
  });

  root.querySelectorAll('[data-check-msg]').forEach((chk) => {
    chk.addEventListener('change', () => {
      toggleChecklistItem(chk.dataset.checkMsg, chk.dataset.checkItem);
    });
  });

  root.querySelectorAll('[data-pin-decision]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pinDecisionToArea(btn.dataset.pinDecision);
    });
  });

  root.querySelectorAll('[data-save-note]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!area) return;
      setModal({
        type: 'edit-card',
        areaId: area.id,
        cardType: 'note',
        prefillContent: btn.dataset.saveNote,
      });
    });
  });

  function showAutocomplete(trigger) {
    if (!popover || !area) return;
    if (trigger === '@') {
      const items = area.cards.map((c) => ({
        label: c.title,
        meta: c.kicker,
        insert: `@${c.title} `,
      }));
      popover.innerHTML = `
        <div class="mention-header">Материалы области</div>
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
