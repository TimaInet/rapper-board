import { createSeedState, STORAGE_KEY } from '../data/seed.js';
import { formatBytes, uid } from '../utils/dom.js';

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        return {
          ...createSeedState(),
          ...parsed,
          isAiThinking: false,
          toast: null,
          modal: null,
        };
      }
    }
  } catch {
    // Ignore corrupt localStorage and fall back to seed
  }
  return createSeedState();
}

let state = loadInitialState();
const listeners = new Set();
let toastTimer = null;

function persist() {
  try {
    const snapshot = {
      view: state.view,
      openTabIds: state.openTabIds,
      activeProjectId: state.activeProjectId,
      activeAreaId: state.activeAreaId,
      expandedAreaIds: state.expandedAreaIds,
      selectedModel: state.selectedModel,
      showCursors: state.showCursors,
      showConnectors: state.showConnectors,
      viewport: state.viewport,
      library: state.library,
      history: state.history,
      projects: state.projects,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
}

function notify() {
  persist();
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return state;
}

export function getActiveProject(s = state) {
  return s.projects.find((p) => p.id === s.activeProjectId) || s.projects[0];
}

export function getActiveArea(s = state) {
  if (!s.activeAreaId) return null;
  const project = getActiveProject(s);
  return project.areas.find((a) => a.id === s.activeAreaId) || null;
}

export function showToast(message) {
  state = { ...state, toast: message };
  notify();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    state = { ...state, toast: null };
    notify();
  }, 2400);
}

export function resetDemo() {
  localStorage.removeItem(STORAGE_KEY);
  state = createSeedState();
  showToast('Демо-данные сброшены к исходному макету');
}

export function setView(view) {
  state = { ...state, view, modal: null };
  notify();
}

export function setModal(modal) {
  state = { ...state, modal };
  notify();
}

export function setTool(tool) {
  state = { ...state, tool };
  notify();
}

export function toggleCursors() {
  state = { ...state, showCursors: !state.showCursors };
  notify();
}

export function toggleConnectors() {
  state = { ...state, showConnectors: !state.showConnectors };
  notify();
}

export function setModel(selectedModel) {
  state = { ...state, selectedModel };
  notify();
}

export function setViewport(viewportPatch, { silent = false } = {}) {
  state = {
    ...state,
    viewport: { ...state.viewport, ...viewportPatch },
  };
  if (!silent) notify();
}

/* Tabs & Projects */
export function openProjectTab(projectId) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return;
  const openTabIds = state.openTabIds.includes(projectId)
    ? state.openTabIds
    : [...state.openTabIds, projectId];
  state = {
    ...state,
    view: 'board',
    openTabIds,
    activeProjectId: project.id,
    activeAreaId: project.areas[0]?.id || null,
    selectedCardId: null,
    modal: null,
    viewport: { x: 12, y: 36, zoom: 1 },
  };
  notify();
}

export function closeProjectTab(projectId) {
  const nextTabs = state.openTabIds.filter((id) => id !== projectId);
  let nextView = state.view;
  let nextActiveId = state.activeProjectId;

  if (state.activeProjectId === projectId) {
    if (nextTabs.length > 0) {
      nextActiveId = nextTabs[nextTabs.length - 1];
    } else {
      nextView = 'projects';
    }
  }
  state = {
    ...state,
    openTabIds: nextTabs,
    activeProjectId: nextActiveId,
    view: nextView,
  };
  notify();
}

export function createProjectInstant() {
  const idx = state.projects.length + 1;
  const name = `Новый проект ${idx}`;
  const areaId = uid('area');
  const project = {
    id: uid('proj'),
    name,
    updatedAt: 'только что',
    connections: [],
    projectMessages: [],
    areas: [
      {
        id: areaId,
        title: 'Новая задача 1',
        x: 32,
        y: 42,
        width: 452,
        height: 300,
        participantsCount: 1,
        agentsCount: 1,
        messages: [],
        cards: [
          {
            id: uid('card'),
            type: 'note',
            kicker: 'ЗАМЕТКА',
            title: 'Заметка',
            span: 2,
            blocks: [
              { id: uid('b'), type: 'h1', text: 'Цель и вводные' },
              { id: uid('b'), type: 'text', text: 'Нажмите / для заголовка, // для подзаголовка или сразу пишите мысли...' },
            ],
            includedInContext: true,
          },
        ],
      },
    ],
  };
  state = {
    ...state,
    view: 'board',
    projects: [project, ...state.projects],
    openTabIds: [...state.openTabIds, project.id],
    activeProjectId: project.id,
    activeAreaId: areaId,
    expandedAreaIds: [...state.expandedAreaIds, areaId],
    selectedCardId: null,
    modal: null,
    viewport: { x: 12, y: 36, zoom: 1 },
  };
  showToast(`Открыта вкладка «${name}» (двойной клик для переименования)`);
}

export function renameProject(projectId, newName) {
  const clean = newName.trim();
  if (!clean) return;
  state = {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, name: clean } : p)),
  };
  notify();
}

/* Areas & Sidebar Tree */
export function selectArea(areaId, { center = false, cardId = null } = {}) {
  if (areaId === null) {
    state = { ...state, activeAreaId: null, selectedCardId: null };
    notify();
    return;
  }
  const project = getActiveProject();
  const area = project.areas.find((a) => a.id === areaId);
  if (!area) return;
  let nextViewport = state.viewport;
  if (center) {
    nextViewport = {
      ...state.viewport,
      x: Math.round(48 - area.x * state.viewport.zoom),
      y: Math.round(44 - area.y * state.viewport.zoom),
    };
  }
  const expandedAreaIds = state.expandedAreaIds.includes(areaId)
    ? state.expandedAreaIds
    : [...state.expandedAreaIds, areaId];
  state = {
    ...state,
    activeAreaId: areaId,
    selectedCardId: cardId,
    expandedAreaIds,
    viewport: nextViewport,
  };
  notify();
}

export function toggleAreaExpanded(areaId) {
  const exists = state.expandedAreaIds.includes(areaId);
  state = {
    ...state,
    expandedAreaIds: exists
      ? state.expandedAreaIds.filter((id) => id !== areaId)
      : [...state.expandedAreaIds, areaId],
  };
  notify();
}

export function selectCard(areaId, cardId) {
  state = { ...state, activeAreaId: areaId, selectedCardId: cardId };
  notify();
}

export function createAreaInstant(pos) {
  const project = getActiveProject();
  const num = project.areas.length + 1;
  const title = `Новая задача ${num}`;
  const last = project.areas[project.areas.length - 1];
  const x = pos?.x ?? (last ? last.x : 24);
  const y = pos?.y ?? (last ? last.y + last.height + 54 : 44);

  const newArea = {
    id: uid('area'),
    title,
    x: Math.round(x),
    y: Math.round(y),
    width: pos?.width || 440,
    height: pos?.height || 246,
    participantsCount: 1,
    agentsCount: 1,
    messages: [],
    cards: [
      {
        id: uid('card'),
        type: 'note',
        kicker: 'ЗАМЕТКА',
        title: 'Заметка',
        span: 2,
        blocks: [
          { id: uid('b'), type: 'text', text: '' },
        ],
        includedInContext: true,
      },
    ],
  };

  const projects = state.projects.map((p) =>
    p.id === project.id ? { ...p, updatedAt: 'только что', areas: [...p.areas, newArea] } : p
  );

  state = {
    ...state,
    projects,
    activeAreaId: newArea.id,
    expandedAreaIds: [...state.expandedAreaIds, newArea.id],
    selectedCardId: newArea.cards[0].id,
    tool: 'select',
    modal: null,
    history: [
      {
        id: uid('hist'),
        time: 'Только что',
        actor: 'Вы',
        areaTitle: title,
        action: `Создана область «${title}».`,
      },
      ...state.history,
    ],
  };
  showToast(`Создана «${title}»`);
}

export function renameArea(areaId, newTitle) {
  const clean = newTitle.trim();
  if (!clean) return;
  const projects = state.projects.map((p) =>
    p.id === state.activeProjectId
      ? { ...p, areas: p.areas.map((a) => (a.id === areaId ? { ...a, title: clean } : a)) }
      : p
  );
  state = { ...state, projects };
  notify();
}

export function updateAreaGeometry(areaId, patch, { persistOnly = false } = {}) {
  const projects = state.projects.map((proj) => {
    if (proj.id !== state.activeProjectId) return proj;
    return {
      ...proj,
      areas: proj.areas.map((a) => (a.id === areaId ? { ...a, ...patch } : a)),
    };
  });
  state = { ...state, projects };
  if (persistOnly) persist();
  else notify();
}

/* Cards: Block Notes, Resize, Customization, Files, MCP */
export function addInstantNoteCard(areaId) {
  const targetAreaId = areaId || state.activeAreaId || getActiveProject().areas[0]?.id;
  if (!targetAreaId) return;
  const cardId = uid('card');
  const noteCard = {
    id: cardId,
    type: 'note',
    kicker: 'ЗАМЕТКА',
    title: 'Новая заметка',
    blocks: [{ id: uid('b'), type: 'text', text: '' }],
    includedInContext: true,
  };

  const projects = state.projects.map((p) => {
    if (p.id !== state.activeProjectId) return p;
    return {
      ...p,
      updatedAt: 'только что',
      areas: p.areas.map((a) =>
        a.id === targetAreaId ? { ...a, cards: [...a.cards, noteCard] } : a
      ),
    };
  });

  state = { ...state, projects, activeAreaId: targetAreaId, selectedCardId: cardId };
  notify();
  return cardId;
}

export function updateNoteBlocks(areaId, cardId, blocks, { persistOnly = false } = {}) {
  const firstHeading = blocks.find((b) => (b.type === 'h1' || b.type === 'h2') && b.text.trim());
  const firstLine = blocks.find((b) => b.text.trim());
  const derivedTitle = (firstHeading?.text || firstLine?.text || 'Заметка').trim().slice(0, 32);

  const projects = state.projects.map((p) => {
    if (p.id !== state.activeProjectId) return p;
    return {
      ...p,
      areas: p.areas.map((a) => {
        if (a.id !== areaId) return a;
        return {
          ...a,
          cards: a.cards.map((c) =>
            c.id === cardId ? { ...c, title: derivedTitle, blocks } : c
          ),
        };
      }),
    };
  });

  state = { ...state, projects };
  if (persistOnly) persist();
  else notify();
}

export function updateCardPatch(areaId, cardId, patch, { persistOnly = false } = {}) {
  const projects = state.projects.map((p) => {
    if (p.id !== state.activeProjectId) return p;
    return {
      ...p,
      areas: p.areas.map((a) => {
        if (a.id !== areaId) return a;
        return {
          ...a,
          cards: a.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
        };
      }),
    };
  });
  state = { ...state, projects };
  if (persistOnly) persist();
  else notify();
}

export function cycleCardHighlight(areaId, cardId) {
  const project = getActiveProject();
  const area = project.areas.find((a) => a.id === areaId);
  const card = area?.cards.find((c) => c.id === cardId);
  if (!card) return;

  const presets = [
    { highlight: null, badge: null },
    { highlight: 'final', badge: 'Итоговый материал' },
    { highlight: 'blue', badge: 'Утверждено' },
    { highlight: 'amber', badge: 'На проверке' },
  ];
  const currIdx = presets.findIndex((p) => p.highlight === (card.highlight || null));
  const next = presets[(currIdx + 1) % presets.length];
  updateCardPatch(areaId, cardId, next);
  showToast(next.badge ? `Метка: «${next.badge}»` : 'Метка снята');
}

export function toggleCardSpan(areaId, cardId) {
  const area = getActiveProject().areas.find((a) => a.id === areaId);
  const card = area?.cards.find((c) => c.id === cardId);
  if (!card) return;
  const nextSpan = card.span === 2 ? 1 : 2;
  updateCardPatch(areaId, cardId, { span: nextSpan });
}

export function attachNativeFiles(areaId, fileList) {
  const targetAreaId = areaId || state.activeAreaId || getActiveProject().areas[0]?.id;
  if (!targetAreaId || !fileList?.length) return;

  Array.from(fileList).forEach((file) => {
    const isImage = file.type.startsWith('image/');
    const isText =
      file.type.startsWith('text/') ||
      /\.(md|txt|json|js|ts|css|html|csv|py)$/i.test(file.name);

    const finalize = (extra = {}) => {
      const card = {
        id: uid('card'),
        type: 'file',
        kicker: 'ФАЙЛ',
        title: file.name,
        fileKind: isImage ? 'image' : 'doc',
        fileSize: formatBytes(file.size),
        content: extra.snippet || `${file.type || 'Файл'} · ${formatBytes(file.size)}`,
        previewUrl: extra.previewUrl || null,
        includedInContext: true,
      };

      const projects = state.projects.map((p) => {
        if (p.id !== state.activeProjectId) return p;
        return {
          ...p,
          updatedAt: 'только что',
          areas: p.areas.map((a) =>
            a.id === targetAreaId ? { ...a, cards: [...a.cards, card] } : a
          ),
        };
      });

      state = {
        ...state,
        projects,
        activeAreaId: targetAreaId,
        selectedCardId: card.id,
        history: [
          {
            id: uid('hist'),
            time: 'Только что',
            actor: 'Вы',
            areaTitle: getActiveProject().areas.find((a) => a.id === targetAreaId)?.title || 'Область',
            action: `Прикреплён файл с компьютера «${file.name}» (${formatBytes(file.size)}).`,
          },
          ...state.history,
        ],
      };
      showToast(`Прикреплён файл «${file.name}»`);
    };

    if (isImage && file.size < 450 * 1024) {
      const reader = new FileReader();
      reader.onload = () => finalize({ previewUrl: reader.result });
      reader.readAsDataURL(file);
    } else if (isText && file.size < 120 * 1024) {
      const reader = new FileReader();
      reader.onload = () => finalize({ snippet: String(reader.result || '').slice(0, 140) });
      reader.readAsText(file);
    } else {
      finalize();
    }
  });
}

export function saveCard(areaId, cardData) {
  const isNew = !cardData.id;
  const projects = state.projects.map((p) => {
    if (p.id !== state.activeProjectId) return p;
    return {
      ...p,
      updatedAt: 'только что',
      areas: p.areas.map((a) => {
        if (a.id !== areaId) return a;
        if (isNew) {
          return {
            ...a,
            cards: [...a.cards, { ...cardData, id: uid('card'), includedInContext: true }],
          };
        }
        return {
          ...a,
          cards: a.cards.map((c) => (c.id === cardData.id ? { ...c, ...cardData } : c)),
        };
      }),
    };
  });

  const area = getActiveProject().areas.find((a) => a.id === areaId);
  state = {
    ...state,
    projects,
    modal: null,
    history: [
      {
        id: uid('hist'),
        time: 'Только что',
        actor: 'Вы',
        areaTitle: area?.title || 'Область',
        action: isNew
          ? `Добавлен элемент «${cardData.title}» (${cardData.kicker}).`
          : `Обновлён элемент «${cardData.title}».`,
      },
      ...state.history,
    ],
  };
  showToast(isNew ? `Элемент «${cardData.title}» добавлен` : 'Изменения сохранены');
}

export function deleteCard(areaId, cardId) {
  const projects = state.projects.map((p) => {
    if (p.id !== state.activeProjectId) return p;
    return {
      ...p,
      areas: p.areas.map((a) =>
        a.id === areaId ? { ...a, cards: a.cards.filter((c) => c.id !== cardId) } : a
      ),
    };
  });
  state = {
    ...state,
    projects,
    selectedCardId: state.selectedCardId === cardId ? null : state.selectedCardId,
    modal: null,
  };
  showToast('Элемент удалён');
}

/* Personal AI Chat, New Chat, Publish Chat to Board, and MCP Simulation */
export function toggleCardInContext(cardId) {
  const area = getActiveArea();
  if (!area) return;
  const projects = state.projects.map((p) => {
    if (p.id !== state.activeProjectId) return p;
    return {
      ...p,
      areas: p.areas.map((a) => {
        if (a.id !== area.id) return a;
        return {
          ...a,
          cards: a.cards.map((c) =>
            c.id === cardId ? { ...c, includedInContext: !c.includedInContext } : c
          ),
        };
      }),
    };
  });
  state = { ...state, projects };
  notify();
}

export function startNewChat({ saveCurrentToBoard = false } = {}) {
  const area = getActiveArea();
  const project = getActiveProject();
  const currentMsgs = area ? area.messages : project.projectMessages || [];

  if (saveCurrentToBoard && area && currentMsgs.length > 0) {
    publishChatToBoard();
  }

  const projects = state.projects.map((p) => {
    if (p.id !== project.id) return p;
    if (!area) return { ...p, projectMessages: [] };
    return {
      ...p,
      areas: p.areas.map((a) => (a.id === area.id ? { ...a, messages: [] } : a)),
    };
  });

  state = { ...state, projects };
  showToast(saveCurrentToBoard ? 'Чат сохранён на доску, открыт новый диалог' : 'Начат новый диалог');
}

export function publishChatToBoard() {
  const project = getActiveProject();
  const area = getActiveArea() || project.areas[0];
  if (!area) return;
  const msgs = getActiveArea() ? area.messages : project.projectMessages || [];
  if (!msgs.length) {
    showToast('Сначала задайте вопрос ИИ, чтобы сохранить диалог на доску');
    return;
  }
  const lastUser = [...msgs].reverse().find((m) => !m.isAi);
  const lastAi = [...msgs].reverse().find((m) => m.isAi);
  const title = (lastUser?.text || 'Диалог с ИИ').slice(0, 28);

  const chatCard = {
    id: uid('card'),
    type: 'chat',
    kicker: `ЧАТ С ИИ · ${state.selectedModel.toUpperCase()}`,
    title,
    userSnippet: lastUser?.text?.slice(0, 48) || '',
    aiSnippet: lastAi?.text?.slice(0, 62) || '',
    messages: [...msgs],
    includedInContext: true,
  };

  const projects = state.projects.map((p) => {
    if (p.id !== project.id) return p;
    return {
      ...p,
      updatedAt: 'только что',
      areas: p.areas.map((a) =>
        a.id === area.id ? { ...a, cards: [...a.cards, chatCard] } : a
      ),
    };
  });

  state = {
    ...state,
    projects,
    activeAreaId: area.id,
    selectedCardId: chatCard.id,
    history: [
      {
        id: uid('hist'),
        time: 'Только что',
        actor: 'Вы',
        areaTitle: area.title,
        action: `Диалог «${title}» опубликован карточкой в область.`,
      },
      ...state.history,
    ],
  };
  showToast(`Чат добавлен в «${area.title}»`);
}

export function loadChatCardIntoPanel(areaId, cardId) {
  const project = getActiveProject();
  const area = project.areas.find((a) => a.id === areaId);
  const card = area?.cards.find((c) => c.id === cardId);
  if (!area || !card) return;
  const loadedMessages =
    card.messages && card.messages.length
      ? card.messages
      : [
          ...(card.userSnippet ? [{ id: uid('m'), author: 'Вы', isAi: false, text: card.userSnippet }] : []),
          ...(card.aiSnippet ? [{ id: uid('m'), author: state.selectedModel, isAi: true, text: card.aiSnippet }] : []),
        ];

  const projects = state.projects.map((p) => {
    if (p.id !== project.id) return p;
    return {
      ...p,
      areas: p.areas.map((a) => (a.id === areaId ? { ...a, messages: loadedMessages } : a)),
    };
  });

  state = {
    ...state,
    projects,
    activeAreaId: areaId,
    selectedCardId: cardId,
  };
  showToast(`Открыт чат «${card.title}»`);
}

export function simulateMcpPush(areaId, clientName, summaryText) {
  const project = getActiveProject();
  const targetArea = project.areas.find((a) => a.id === areaId) || project.areas[0];
  if (!targetArea) return;

  const sourcesRead = targetArea.cards
    .filter((c) => c.includedInContext)
    .map((c) => c.title)
    .slice(0, 4);

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  const mcpCard = {
    id: uid('card'),
    type: 'mcp',
    kicker: `MCP · ${clientName.toUpperCase()}`,
    title: `Результат от ${clientName}`,
    highlight: 'final',
    badge: 'через MCP',
    span: 2,
    sourcesRead: sourcesRead.length ? sourcesRead : ['Контекст области'],
    content:
      summaryText?.trim() ||
      `Внешний агент ${clientName} подключился по MCP к области «${targetArea.title}», учёл актуальные материалы и вернул готовый результат.`,
    timestamp: `${hh}:${mm}`,
    includedInContext: true,
  };

  const projects = state.projects.map((p) => {
    if (p.id !== project.id) return p;
    return {
      ...p,
      updatedAt: 'только что',
      areas: p.areas.map((a) =>
        a.id === targetArea.id ? { ...a, cards: [...a.cards, mcpCard] } : a
      ),
    };
  });

  state = {
    ...state,
    projects,
    activeAreaId: targetArea.id,
    selectedCardId: mcpCard.id,
    modal: null,
    history: [
      {
        id: uid('hist'),
        time: `${hh}:${mm}`,
        actor: `${clientName} · MCP`,
        areaTitle: targetArea.title,
        action: `Внешний агент прислал результат через MCP (прочитано материалов: ${sourcesRead.length}).`,
      },
      ...state.history,
    ],
  };
  showToast(`Результат от ${clientName} получен в область через MCP`);
}

export function toggleChecklistItem(msgId, itemId) {
  const area = getActiveArea();
  const project = getActiveProject();
  const projects = state.projects.map((p) => {
    if (p.id !== project.id) return p;
    if (!area) {
      return {
        ...p,
        projectMessages: (p.projectMessages || []).map((m) =>
          m.id === msgId && m.checklist
            ? { ...m, checklist: m.checklist.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)) }
            : m
        ),
      };
    }
    return {
      ...p,
      areas: p.areas.map((a) => {
        if (a.id !== area.id) return a;
        return {
          ...a,
          messages: a.messages.map((m) => {
            if (m.id !== msgId || !m.checklist) return m;
            return {
              ...m,
              checklist: m.checklist.map((item) =>
                item.id === itemId ? { ...item, done: !item.done } : item
              ),
            };
          }),
        };
      }),
    };
  });
  state = { ...state, projects };
  notify();
}

export function createNoteFromChatText(text) {
  const project = getActiveProject();
  const targetArea = getActiveArea() || project.areas[0];
  if (!targetArea) return;
  const cardId = uid('card');
  const noteCard = {
    id: cardId,
    type: 'note',
    kicker: 'ЗАМЕТКА',
    title: 'Вывод из чата',
    blocks: [
      { id: uid('b'), type: 'h2', text: 'Вывод из чата с ИИ' },
      { id: uid('b'), type: 'text', text: text.slice(0, 220) },
    ],
    includedInContext: true,
  };
  const projects = state.projects.map((p) =>
    p.id === project.id
      ? {
          ...p,
          areas: p.areas.map((a) =>
            a.id === targetArea.id ? { ...a, cards: [...a.cards, noteCard] } : a
          ),
        }
      : p
  );
  state = { ...state, projects, activeAreaId: targetArea.id, selectedCardId: cardId };
  showToast(`Сохранено заметкой в «${targetArea.title}»`);
}

function buildSimulatedAiReply(project, area, promptText, model) {
  if (!area) {
    const areaTitles = project.areas.map((a) => `«${a.title}»`).join(', ');
    return {
      text: `Обзор всего проекта «${project.name}» (${project.areas.length} области: ${areaTitles}): все активные материалы синхронизированы, в «Проработка userflow» уже есть результат внешней проверки через MCP. Могу собрать общий план проекта или сравнить статусы задач.`,
    };
  }

  const includedCards = area.cards.filter((c) => c.includedInContext);
  const contextNames = includedCards.map((c) => c.title).join(', ') || 'без закреплённых материалов';
  const gitCard = includedCards.find((c) => c.type === 'git');

  const lower = promptText.toLowerCase();
  if (lower.includes('чек-лист') || lower.includes('чеклист') || lower.includes('список')) {
    return {
      text: `Собрал шаги с опорой на контекст (${contextNames}):`,
      checklist: [
        { id: uid('chk'), label: 'Сверить требования с заметками области', done: false },
        { id: uid('chk'), label: gitCard ? `Проверить ветку ${gitCard.title}` : 'Создать ветку в Git', done: false },
        { id: uid('chk'), label: 'Отметить итоговую заметку/материал обводкой', done: false },
      ],
    };
  }

  const parts = [`Опираюсь на материалы области «${area.title}»: ${contextNames}.`];
  if (gitCard) {
    parts.push(`Текущая ветка Git: ${gitCard.title} (${gitCard.status}).`);
  }
  if (model === 'Корпоративная модель') {
    parts.push('Запрос обработан в изолированном корпоративном контуре без передачи файлов во внешние API.');
  } else {
    parts.push('Можешь сохранить этот диалог карточкой на доску или вынести вывод в заметку.');
  }
  return { text: parts.join(' ') };
}

export function sendChatMessage(rawText) {
  const text = rawText.trim();
  const project = getActiveProject();
  const area = getActiveArea();
  if (!text || state.isAiThinking) return;

  const targetAreaId = area ? area.id : null;
  const targetProjectId = project.id;
  const modelName = state.selectedModel;

  const userMsg = {
    id: uid('msg'),
    author: 'Вы',
    isAi: false,
    text,
  };

  const projectsWithUser = state.projects.map((p) => {
    if (p.id !== targetProjectId) return p;
    if (!targetAreaId) {
      return {
        ...p,
        updatedAt: 'только что',
        projectMessages: [...(p.projectMessages || []), userMsg],
      };
    }
    return {
      ...p,
      updatedAt: 'только что',
      areas: p.areas.map((a) =>
        a.id === targetAreaId ? { ...a, messages: [...a.messages, userMsg] } : a
      ),
    };
  });

  state = {
    ...state,
    projects: projectsWithUser,
    isAiThinking: true,
  };
  notify();

  setTimeout(() => {
    const currentProj = state.projects.find((p) => p.id === targetProjectId);
    const currentArea = targetAreaId
      ? currentProj?.areas.find((a) => a.id === targetAreaId)
      : null;
    if (!currentProj) {
      state = { ...state, isAiThinking: false };
      notify();
      return;
    }

    const reply = buildSimulatedAiReply(currentProj, currentArea, text, modelName);
    const aiMsg = {
      id: uid('msg'),
      author: modelName,
      isAi: true,
      ...reply,
    };

    const nextProjects = state.projects.map((p) => {
      if (p.id !== targetProjectId) return p;
      if (!targetAreaId) {
        return { ...p, projectMessages: [...(p.projectMessages || []), aiMsg] };
      }
      return {
        ...p,
        areas: p.areas.map((a) =>
          a.id === targetAreaId ? { ...a, messages: [...a.messages, aiMsg] } : a
        ),
      };
    });

    state = {
      ...state,
      projects: nextProjects,
      isAiThinking: false,
      history: [
        {
          id: uid('hist'),
          time: 'Только что',
          actor: modelName,
          areaTitle: currentArea ? currentArea.title : 'Весь проект',
          action: `Ответ в чате по запросу «${text.slice(0, 64)}».`,
        },
        ...state.history,
      ],
    };
    notify();
  }, 400);
}

export function addLibraryItem(category, title, body) {
  if (!title.trim() || !body.trim()) return;
  const item = { id: uid(category.slice(0, 3)), title: title.trim(), body: body.trim() };
  state = {
    ...state,
    library: {
      ...state.library,
      [category]: [item, ...state.library[category]],
    },
  };
  showToast('Сохранено в библиотеку команды');
}
