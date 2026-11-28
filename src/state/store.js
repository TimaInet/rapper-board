import { createSeedState, STORAGE_KEY } from '../data/seed.js';
import { uid } from '../utils/dom.js';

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
      activeProjectId: state.activeProjectId,
      activeAreaId: state.activeAreaId,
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
  const project = getActiveProject(s);
  return project.areas.find((a) => a.id === s.activeAreaId) || project.areas[0] || null;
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

export function selectProject(projectId) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return;
  state = {
    ...state,
    view: 'board',
    activeProjectId: project.id,
    activeAreaId: project.areas[0]?.id || null,
    modal: null,
    viewport: { x: 14, y: 36, zoom: 1 },
  };
  notify();
}

export function createProject(name) {
  const clean = name.trim();
  if (!clean) return;
  const areaId = uid('area');
  const project = {
    id: uid('proj'),
    name: clean,
    updatedAt: 'только что',
    connections: [],
    areas: [
      {
        id: areaId,
        title: 'Стартовая область',
        x: 32,
        y: 42,
        width: 480,
        height: 340,
        participantsCount: 1,
        agentsCount: 1,
        cards: [
          {
            id: uid('card'),
            type: 'note',
            kicker: 'ЗАМЕТКА',
            title: 'Цель проекта',
            content: 'Опишите задачу, критерии готовности и прикрепите исходные материалы.',
            includedInContext: true,
          },
        ],
        messages: [],
      },
    ],
  };
  state = {
    ...state,
    view: 'board',
    projects: [project, ...state.projects],
    activeProjectId: project.id,
    activeAreaId: areaId,
    modal: null,
    viewport: { x: 14, y: 36, zoom: 1 },
  };
  showToast(`Создан проект «${clean}»`);
}

export function selectArea(areaId, { center = false } = {}) {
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
  state = { ...state, activeAreaId: areaId, viewport: nextViewport };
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
  if (persistOnly) {
    persist();
  } else {
    notify();
  }
}

export function createArea(title, pos) {
  const project = getActiveProject();
  const cleanTitle = (title || '').trim() || `Новая область ${project.areas.length + 1}`;
  const last = project.areas[project.areas.length - 1];
  const x = pos?.x ?? (last ? last.x : 24);
  const y = pos?.y ?? (last ? last.y + last.height + 54 : 44);

  const newArea = {
    id: uid('area'),
    title: cleanTitle,
    x: Math.round(x),
    y: Math.round(y),
    width: pos?.width || 440,
    height: pos?.height || 236,
    participantsCount: 1,
    agentsCount: 1,
    cards: [
      {
        id: uid('card'),
        type: 'note',
        kicker: 'ЗАМЕТКА',
        title: 'Вводные задачи',
        content: 'Добавьте сюда требования, файлы или спросите ИИ справа — контекст сохранится в области.',
        includedInContext: true,
      },
    ],
    messages: [],
  };

  const projects = state.projects.map((p) =>
    p.id === project.id ? { ...p, updatedAt: 'только что', areas: [...p.areas, newArea] } : p
  );

  state = {
    ...state,
    projects,
    activeAreaId: newArea.id,
    tool: 'select',
    modal: null,
    history: [
      {
        id: uid('hist'),
        time: 'Только что',
        actor: 'Вы',
        areaTitle: cleanTitle,
        action: `Создана рабочая область «${cleanTitle}».`,
      },
      ...state.history,
    ],
  };
  showToast(`Создана область «${cleanTitle}»`);
}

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
            cards: [
              ...a.cards,
              {
                ...cardData,
                id: uid('card'),
                includedInContext: true,
              },
            ],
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
  state = { ...state, projects, modal: null };
  showToast('Элемент удалён');
}

export function toggleChecklistItem(msgId, itemId) {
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

export function pinDecisionToArea(text) {
  const area = getActiveArea();
  if (!area) return;
  const existing = area.cards.find((c) => c.type === 'decision');
  saveCard(area.id, {
    id: existing?.id,
    type: 'decision',
    kicker: 'РЕШЕНИЕ',
    title: 'Решение',
    content: text.slice(0, 140),
  });
}

function buildSimulatedAiReply(area, promptText, model) {
  const includedCards = area.cards.filter((c) => c.includedInContext);
  const contextNames = includedCards.map((c) => c.title).join(', ') || 'без закреплённых материалов';
  const decisionCard = includedCards.find((c) => c.type === 'decision');
  const gitCard = includedCards.find((c) => c.type === 'git');

  const lower = promptText.toLowerCase();
  if (lower.includes('чек-лист') || lower.includes('чеклист') || lower.includes('список')) {
    return {
      text: `Собрал шаги с опорой на контекст (${contextNames}):`,
      checklist: [
        { id: uid('chk'), label: 'Сверить требования с заметками области', done: false },
        { id: uid('chk'), label: gitCard ? `Проверить ветку ${gitCard.title}` : 'Создать ветку в Git', done: false },
        { id: uid('chk'), label: 'Зафиксировать итог проверки в «Решение»', done: false },
      ],
    };
  }

  const parts = [`Опираюсь на материалы области «${area.title}»: ${contextNames}.`];
  if (decisionCard) {
    parts.push(`Учитываю зафиксированное решение: «${decisionCard.content}».`);
  }
  if (gitCard) {
    parts.push(`Текущая ветка Git: ${gitCard.title} (${gitCard.status}).`);
  }
  if (model === 'Корпоративная модель') {
    parts.push('Запрос обработан в изолированном корпоративном контуре без передачи файлов во внешние API.');
  } else {
    parts.push('Могу превратить этот вывод в новую заметку, чек-лист или обновить блок «Решение» на доске.');
  }
  return { text: parts.join(' ') };
}

export function sendChatMessage(rawText) {
  const text = rawText.trim();
  const area = getActiveArea();
  if (!text || !area || state.isAiThinking) return;

  const targetAreaId = area.id;
  const targetProjectId = state.activeProjectId;
  const modelName = state.selectedModel;

  const userMsg = {
    id: uid('msg'),
    author: 'Вы',
    isAi: false,
    text,
  };

  const projectsWithUser = state.projects.map((p) => {
    if (p.id !== targetProjectId) return p;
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
    const currentArea = currentProj?.areas.find((a) => a.id === targetAreaId);
    if (!currentArea) {
      state = { ...state, isAiThinking: false };
      notify();
      return;
    }

    const reply = buildSimulatedAiReply(currentArea, text, modelName);
    const aiMsg = {
      id: uid('msg'),
      author: modelName,
      isAi: true,
      ...reply,
    };

    const nextProjects = state.projects.map((p) => {
      if (p.id !== targetProjectId) return p;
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
          areaTitle: currentArea.title,
          action: `Ответ в чате области по запросу «${text.slice(0, 64)}».`,
        },
        ...state.history,
      ],
    };
    notify();
  }, 420);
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
