import {
  askAiBackend,
  clearRemoteWorkspace,
  isBackendEnabled,
  pushMcpBackend,
  pushWorkspaceToServer,
  syncWorkspaceFromServer,
  uploadFileToServer,
} from '../api/client.js';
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
          activeChatCardId: null,
          aiBurstCardIds: [],
          hasAiSessionGlow: false,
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
let remoteSyncTimer = null;

function buildSnapshot(s = state) {
  return {
    view: s.view,
    openTabIds: s.openTabIds,
    activeProjectId: s.activeProjectId,
    activePageId: s.activePageId,
    activeAreaId: s.activeAreaId,
    activeChatCardId: s.activeChatCardId,
    expandedAreaIds: s.expandedAreaIds,
    selectedModel: s.selectedModel,
    showCursors: s.showCursors,
    showConnectors: s.showConnectors,
    viewport: s.viewport,
    library: s.library,
    history: s.history,
    projects: s.projects,
  };
}

function persist({ skipRemote = false } = {}) {
  const snapshot = buildSnapshot();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }

  if (!skipRemote && isBackendEnabled()) {
    clearTimeout(remoteSyncTimer);
    remoteSyncTimer = setTimeout(() => {
      pushWorkspaceToServer(snapshot);
    }, 260);
  }
}

function notify({ skipRemote = false } = {}) {
  persist({ skipRemote });
  listeners.forEach((fn) => fn(state));
}

async function hydrateFromBackend() {
  if (!isBackendEnabled()) return;
  const remoteState = await syncWorkspaceFromServer();
  if (remoteState && Array.isArray(remoteState.projects) && remoteState.projects.length > 0) {
    state = {
      ...createSeedState(),
      ...remoteState,
      activeChatCardId: null,
      aiBurstCardIds: [],
      hasAiSessionGlow: false,
      isAiThinking: false,
      toast: null,
      modal: null,
    };
    notify({ skipRemote: true });
    return;
  }
  await pushWorkspaceToServer(buildSnapshot());
}

hydrateFromBackend();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return state;
}

export function isCardAiAlive(card) {
  return card.type === 'chat' || card.type === 'mcp';
}

export function isBoardAiLive(s = state) {
  const page = getActivePage(s);
  const hasAiCard =
    page.looseCards.some(isCardAiAlive) ||
    page.areas.some((a) => a.cards.some(isCardAiAlive));
  return Boolean(
    hasAiCard ||
      s.showCursors ||
      s.isAiThinking ||
      s.activeChatCardId ||
      s.hasAiSessionGlow
  );
}

export function getActiveProject(s = state) {
  return s.projects.find((p) => p.id === s.activeProjectId) || s.projects[0];
}

export function getActivePage(s = state) {
  const project = getActiveProject(s);
  return project.pages.find((pg) => pg.id === s.activePageId) || project.pages[0];
}

export function getActiveArea(s = state) {
  if (!s.activeAreaId) return null;
  const page = getActivePage(s);
  return page.areas.find((a) => a.id === s.activeAreaId) || null;
}

export function findCardLocation(cardId, s = state) {
  const page = getActivePage(s);
  const looseIdx = page.looseCards.findIndex((c) => c.id === cardId);
  if (looseIdx !== -1) {
    return { containerType: 'loose', areaId: null, card: page.looseCards[looseIdx] };
  }
  for (const area of page.areas) {
    const c = area.cards.find((item) => item.id === cardId);
    if (c) return { containerType: 'area', areaId: area.id, card: c };
  }
  return null;
}

function mapActivePage(updater) {
  return state.projects.map((p) => {
    if (p.id !== state.activeProjectId) return p;
    const activePage = getActivePage();
    return {
      ...p,
      updatedAt: 'только что',
      pages: p.pages.map((pg) => (pg.id === activePage.id ? updater(pg) : pg)),
    };
  });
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
  if (isBackendEnabled()) {
    clearRemoteWorkspace().then(() => pushWorkspaceToServer(buildSnapshot(state)));
  }
  showToast('Демо-данные сброшены');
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
  const next = !state.showCursors;
  state = {
    ...state,
    showCursors: next,
  };
  showToast(next ? 'Курсоры ИИ показаны на доске' : 'Курсоры ИИ скрыты');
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
  const firstPage = project.pages[0];
  state = {
    ...state,
    view: 'board',
    openTabIds,
    activeProjectId: project.id,
    activePageId: firstPage?.id || null,
    activeAreaId: firstPage?.areas[0]?.id || null,
    selectedCardIds: [],
    activeChatCardId: null,
    modal: null,
    viewport: { x: 20, y: 38, zoom: 1 },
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
  const nextProj = state.projects.find((p) => p.id === nextActiveId);
  const nextPage = nextProj?.pages[0];
  state = {
    ...state,
    openTabIds: nextTabs,
    activeProjectId: nextActiveId,
    activePageId: nextPage?.id || null,
    activeAreaId: nextPage?.areas[0]?.id || null,
    selectedCardIds: [],
    activeChatCardId: null,
    view: nextView,
  };
  notify();
}

export function createProjectInstant() {
  const idx = state.projects.length + 1;
  const name = `Новый проект ${idx}`;
  const pageId = uid('page');
  const areaId = uid('area');
  const project = {
    id: uid('proj'),
    name,
    updatedAt: 'только что',
    pages: [
      {
        id: pageId,
        name: 'Page 1',
        connections: [],
        pageMessages: [],
        looseCards: [],
        areas: [
          {
            id: areaId,
            title: 'Новая задача 1',
            x: 24,
            y: 38,
            width: 454,
            height: 290,
            participantsCount: 1,
            agentsCount: 1,
            messages: [],
            groups: [],
            cards: [
              {
                id: uid('card'),
                type: 'note',
                kicker: 'ЗАМЕТКА',
                title: 'Заметка',
                x: 14,
                y: 14,
                width: 424,
                height: 150,
                blocks: [
                  { id: uid('b'), type: 'h1', text: 'Цель и вводные' },
                  { id: uid('b'), type: 'text', text: 'Пишите здесь или нажмите / для выбора блока...' },
                ],
                includedInContext: true,
              },
            ],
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
    activePageId: pageId,
    activeAreaId: areaId,
    expandedAreaIds: [...state.expandedAreaIds, areaId],
    selectedCardIds: [],
    activeChatCardId: null,
    modal: null,
    viewport: { x: 20, y: 38, zoom: 1 },
  };
  showToast(`Открыт «${name}»`);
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

/* Pages inside a Project (like Figma Pages) */
export function selectPage(pageId) {
  const project = getActiveProject();
  const page = project.pages.find((pg) => pg.id === pageId);
  if (!page) return;
  state = {
    ...state,
    activePageId: page.id,
    activeAreaId: page.areas[0]?.id || null,
    selectedCardIds: [],
    activeChatCardId: null,
    viewport: { x: 20, y: 38, zoom: 1 },
  };
  notify();
}

export function createPageInstant() {
  const project = getActiveProject();
  const num = project.pages.length + 1;
  const pageId = uid('page');
  const newPage = {
    id: pageId,
    name: `Page ${num}`,
    connections: [],
    pageMessages: [],
    looseCards: [
      {
        id: uid('card'),
        type: 'note',
        kicker: 'ЗАМЕТКА',
        title: 'Идеи страницы',
        x: 36,
        y: 44,
        width: 300,
        height: 140,
        blocks: [
          { id: uid('b'), type: 'h1', text: `Страница ${num}` },
          { id: uid('b'), type: 'text', text: 'Добавляйте сюда задачи, свободные заметки или чаты.' },
        ],
        includedInContext: true,
      },
    ],
    areas: [],
  };

  state = {
    ...state,
    projects: state.projects.map((p) =>
      p.id === project.id ? { ...p, pages: [...p.pages, newPage] } : p
    ),
    activePageId: pageId,
    activeAreaId: null,
    selectedCardIds: [],
    activeChatCardId: null,
    viewport: { x: 20, y: 38, zoom: 1 },
  };
  showToast(`Создана «Page ${num}»`);
}

export function renamePage(pageId, newName) {
  const clean = newName.trim();
  if (!clean) return;
  state = {
    ...state,
    projects: state.projects.map((p) =>
      p.id === state.activeProjectId
        ? {
            ...p,
            pages: p.pages.map((pg) => (pg.id === pageId ? { ...pg, name: clean } : pg)),
          }
        : p
    ),
  };
  notify();
}

/* Areas (Frames), Groups & Free Selection */
export function selectArea(areaId, { center = false, cardId = null, additive = false } = {}) {
  if (areaId === null) {
    state = {
      ...state,
      activeAreaId: null,
      selectedCardIds: [],
      activeChatCardId: null,
      aiBurstCardIds: [],
      hasAiSessionGlow: false,
    };
    notify();
    return;
  }
  const page = getActivePage();
  const area = page.areas.find((a) => a.id === areaId);
  if (!area) return;

  let nextViewport = state.viewport;
  if (center) {
    nextViewport = {
      ...state.viewport,
      x: Math.round(48 - area.x * state.viewport.zoom),
      y: Math.round(44 - area.y * state.viewport.zoom),
    };
  }

  let nextSelected = cardId ? [cardId] : [];
  if (cardId && additive) {
    nextSelected = state.selectedCardIds.includes(cardId)
      ? state.selectedCardIds.filter((id) => id !== cardId)
      : [...state.selectedCardIds, cardId];
  }

  const expandedAreaIds = state.expandedAreaIds.includes(areaId)
    ? state.expandedAreaIds
    : [...state.expandedAreaIds, areaId];

  state = {
    ...state,
    activeAreaId: areaId,
    selectedCardIds: nextSelected,
    expandedAreaIds,
    viewport: nextViewport,
  };
  notify();
}

export function selectCard(areaId, cardId, { additive = false } = {}) {
  let nextSelected = [cardId];
  if (additive) {
    nextSelected = state.selectedCardIds.includes(cardId)
      ? state.selectedCardIds.filter((id) => id !== cardId)
      : [...state.selectedCardIds, cardId];
  }
  state = {
    ...state,
    activeAreaId: areaId,
    selectedCardIds: nextSelected,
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

export function createAreaInstant(pos) {
  const page = getActivePage();
  const num = page.areas.length + 1;
  const title = `Новая задача ${num}`;
  const last = page.areas[page.areas.length - 1];
  const x = pos?.x ?? (last ? last.x : 24);
  const y = pos?.y ?? (last ? last.y + last.height + 54 : 38);

  const noteId = uid('card');
  const newArea = {
    id: uid('area'),
    title,
    x: Math.round(x),
    y: Math.round(y),
    width: pos?.width || 440,
    height: pos?.height || 236,
    participantsCount: 1,
    agentsCount: 1,
    messages: [],
    groups: [],
    cards: [
      {
        id: noteId,
        type: 'note',
        kicker: 'ЗАМЕТКА',
        title: 'Заметка',
        x: 14,
        y: 14,
        width: 410,
        height: 140,
        blocks: [{ id: uid('b'), type: 'text', text: '' }],
        includedInContext: true,
      },
    ],
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => ({ ...pg, areas: [...pg.areas, newArea] })),
    activeAreaId: newArea.id,
    expandedAreaIds: [...state.expandedAreaIds, newArea.id],
    selectedCardIds: [noteId],
    tool: 'select',
    modal: null,
    history: [
      {
        id: uid('hist'),
        time: 'Только что',
        actor: 'Вы',
        areaTitle: title,
        action: `Создана задача «${title}».`,
      },
      ...state.history,
    ],
  };
  showToast(`Создана «${title}»`);
}

export function renameArea(areaId, newTitle) {
  const clean = newTitle.trim();
  if (!clean) return;
  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      areas: pg.areas.map((a) => (a.id === areaId ? { ...a, title: clean } : a)),
    })),
  };
  notify();
}

export function getAreaMinBounds(area, domHeights = {}) {
  const items = [...(area?.cards || []), ...(area?.groups || [])];
  if (!items.length) return { minWidth: 240, minHeight: 160 };
  let maxRight = 240;
  let maxBottom = 160;
  items.forEach((item) => {
    const renderedH = domHeights[item.id] || item.height || 0;
    maxRight = Math.max(maxRight, (item.x || 0) + (item.width || 0) + 12);
    maxBottom = Math.max(maxBottom, (item.y || 0) + renderedH + 14);
  });
  return { minWidth: Math.ceil(maxRight), minHeight: Math.ceil(maxBottom) };
}

export function updateAreaGeometry(areaId, patch, { persistOnly = false } = {}) {
  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      areas: pg.areas.map((a) => {
        if (a.id !== areaId) return a;
        const { minWidth, minHeight } = getAreaMinBounds(a);
        const next = { ...a, ...patch };
        if (patch.width !== undefined) next.width = Math.max(minWidth, Math.round(patch.width));
        if (patch.height !== undefined) next.height = Math.max(minHeight, Math.round(patch.height));
        return next;
      }),
    })),
  };
  if (persistOnly) persist();
  else notify();
}

/* Free 2D Moving & Reparenting of Cards (Between Frames & Loose Canvas!) */
export function moveOrReparentCard(cardId, targetAreaId, newX, newY, { persistOnly = false } = {}) {
  const page = getActivePage();
  const loc = findCardLocation(cardId);
  if (!loc) return;

  const movedCard = {
    ...loc.card,
    x: Math.round(newX),
    y: Math.round(newY),
  };

  // Same container -> just update x, y
  if (loc.areaId === targetAreaId) {
    state = {
      ...state,
      projects: mapActivePage((pg) => {
        if (!targetAreaId) {
          return {
            ...pg,
            looseCards: pg.looseCards.map((c) => (c.id === cardId ? movedCard : c)),
          };
        }
        return {
          ...pg,
          areas: pg.areas.map((a) => {
            if (a.id !== targetAreaId) return a;
            const nextCards = a.cards.map((c) => (c.id === cardId ? movedCard : c));
            const { minWidth, minHeight } = getAreaMinBounds({ ...a, cards: nextCards });
            return {
              ...a,
              width: Math.max(a.width, minWidth),
              height: Math.max(a.height, minHeight),
              cards: nextCards,
            };
          }),
        };
      }),
    };
    if (persistOnly) persist();
    else notify();
    return;
  }

  // Reparenting across containers (frame -> frame, frame -> loose, loose -> frame)
  delete movedCard.groupId;
  state = {
    ...state,
    projects: mapActivePage((pg) => {
      // Remove from old container
      let nextLoose = pg.looseCards.filter((c) => c.id !== cardId);
      let nextAreas = pg.areas.map((a) => ({
        ...a,
        cards: a.cards.filter((c) => c.id !== cardId),
      }));

      // Add to new container
      if (!targetAreaId) {
        nextLoose = [...nextLoose, movedCard];
      } else {
        nextAreas = nextAreas.map((a) => {
          if (a.id !== targetAreaId) return a;
          // Auto-grow frame if card lands near bottom/right edge
          const minW = Math.max(a.width, movedCard.x + movedCard.width + 16);
          const minH = Math.max(a.height, movedCard.y + movedCard.height + 16);
          return {
            ...a,
            width: minW,
            height: minH,
            cards: [...a.cards, movedCard],
          };
        });
      }

      return { ...pg, looseCards: nextLoose, areas: nextAreas };
    }),
    activeAreaId: targetAreaId,
    selectedCardIds: [cardId],
  };
  const targetTitle = targetAreaId
    ? page.areas.find((a) => a.id === targetAreaId)?.title
    : 'Свободная доска';
  showToast(`Блок перенесён → ${targetTitle}`);
}

/* Groups (Subtasks inside Frame) & Wrapping Loose Cards into a Frame */
export function groupSelectedCards() {
  const ids = state.selectedCardIds;
  if (ids.length < 2) {
    showToast('Выделите 2+ блока через Shift+клик, чтобы объединить в группу');
    return;
  }

  const locs = ids.map((id) => findCardLocation(id)).filter(Boolean);
  if (locs.length < 2) return;

  const firstAreaId = locs[0].areaId;
  const sameContainer = locs.every((l) => l.areaId === firstAreaId);
  if (!sameContainer) {
    showToast('Для группы выберите блоки внутри одной задачи или на доске');
    return;
  }

  // If loose cards -> wrap into a new Frame (Задача)
  if (!firstAreaId) {
    wrapSelectedLooseIntoFrame();
    return;
  }

  const area = getActivePage().areas.find((a) => a.id === firstAreaId);
  if (!area) return;

  const minX = Math.min(...locs.map((l) => l.card.x)) - 10;
  const minY = Math.min(...locs.map((l) => l.card.y)) - 12;
  const maxX = Math.max(...locs.map((l) => l.card.x + l.card.width)) + 10;
  const maxY = Math.max(...locs.map((l) => l.card.y + l.card.height)) + 10;

  const grpId = uid('grp');
  const grpNum = (area.groups?.length || 0) + 1;
  const newGroup = {
    id: grpId,
    title: `Подзадача ${grpNum}`,
    x: Math.max(8, minX),
    y: Math.max(8, minY),
    width: maxX - Math.max(8, minX),
    height: maxY - Math.max(8, minY),
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      areas: pg.areas.map((a) =>
        a.id === firstAreaId
          ? {
              ...a,
              groups: [...(a.groups || []), newGroup],
              cards: a.cards.map((c) => (ids.includes(c.id) ? { ...c, groupId: grpId } : c)),
            }
          : a
      ),
    })),
  };
  showToast(`Создана группа «${newGroup.title}»`);
}

export function ungroupGroup(areaId, groupId) {
  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      areas: pg.areas.map((a) =>
        a.id === areaId
          ? {
              ...a,
              groups: (a.groups || []).filter((g) => g.id !== groupId),
              cards: a.cards.map((c) =>
                c.groupId === groupId ? { ...c, groupId: undefined } : c
              ),
            }
          : a
      ),
    })),
  };
  showToast('Группа расформирована');
}

export function wrapSelectedLooseIntoFrame() {
  const page = getActivePage();
  const ids = state.selectedCardIds;
  const looseSelected = page.looseCards.filter((c) => ids.includes(c.id));
  if (!looseSelected.length) return;

  const minX = Math.min(...looseSelected.map((c) => c.x)) - 18;
  const minY = Math.min(...looseSelected.map((c) => c.y)) - 18;
  const maxX = Math.max(...looseSelected.map((c) => c.x + c.width)) + 18;
  const maxY = Math.max(...looseSelected.map((c) => c.y + c.height)) + 18;

  const areaId = uid('area');
  const title = `Новая задача ${page.areas.length + 1}`;
  const movedCards = looseSelected.map((c) => ({
    ...c,
    x: c.x - minX,
    y: c.y - minY,
  }));

  const newArea = {
    id: areaId,
    title,
    x: minX,
    y: minY,
    width: Math.max(320, maxX - minX),
    height: Math.max(200, maxY - minY),
    participantsCount: 1,
    agentsCount: 1,
    messages: [],
    groups: [],
    cards: movedCards,
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      looseCards: pg.looseCards.filter((c) => !ids.includes(c.id)),
      areas: [...pg.areas, newArea],
    })),
    activeAreaId: areaId,
    expandedAreaIds: [...state.expandedAreaIds, areaId],
  };
  showToast(`Собрано в задачу «${title}»`);
}

/* Creating / Editing Cards */
export function addInstantNoteCard(areaId) {
  const page = getActivePage();
  const targetArea = areaId ? page.areas.find((a) => a.id === areaId) : getActiveArea();
  const cardId = uid('card');

  const baseCount = targetArea ? targetArea.cards.length : page.looseCards.length;
  const noteCard = {
    id: cardId,
    type: 'note',
    kicker: 'ЗАМЕТКА',
    title: 'Новая заметка',
    x: targetArea ? 16 + (baseCount % 2) * 214 : 80 + baseCount * 24,
    y: targetArea ? 16 + Math.floor(baseCount / 2) * 124 : 80 + baseCount * 24,
    width: 210,
    height: 126,
    blocks: [{ id: uid('b'), type: 'text', text: '' }],
    includedInContext: true,
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => {
      if (!targetArea) {
        return { ...pg, looseCards: [...pg.looseCards, noteCard] };
      }
      return {
        ...pg,
        areas: pg.areas.map((a) => {
          if (a.id !== targetArea.id) return a;
          const minH = Math.max(a.height, noteCard.y + noteCard.height + 16);
          return { ...a, height: minH, cards: [...a.cards, noteCard] };
        }),
      };
    }),
    activeAreaId: targetArea ? targetArea.id : null,
    selectedCardIds: [cardId],
  };
  notify();
  return cardId;
}

export function updateNoteBlocks(cardId, blocks, { persistOnly = false } = {}) {
  const firstHeading = blocks.find((b) => (b.type === 'h1' || b.type === 'h2') && b.text.trim());
  const firstLine = blocks.find((b) => b.text.trim());
  const derivedTitle = (firstHeading?.text || firstLine?.text || 'Заметка').trim().slice(0, 32);

  const patchCard = (c) => (c.id === cardId ? { ...c, title: derivedTitle, blocks } : c);

  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      looseCards: pg.looseCards.map(patchCard),
      areas: pg.areas.map((a) => ({ ...a, cards: a.cards.map(patchCard) })),
    })),
  };

  if (persistOnly) persist();
  else notify();
}

export function updateCardPatch(cardId, patch, { persistOnly = false } = {}) {
  const patchCard = (c) => (c.id === cardId ? { ...c, ...patch } : c);

  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      looseCards: pg.looseCards.map(patchCard),
      areas: pg.areas.map((a) => ({ ...a, cards: a.cards.map(patchCard) })),
    })),
  };
  if (persistOnly) persist();
  else notify();
}

export function cycleCardHighlight(cardId) {
  const loc = findCardLocation(cardId);
  if (!loc) return;
  const presets = [
    { highlight: null, badge: null },
    { highlight: 'final', badge: 'Итоговый материал' },
    { highlight: 'blue', badge: 'Утверждено' },
    { highlight: 'amber', badge: 'На проверке' },
  ];
  const currIdx = presets.findIndex((p) => p.highlight === (loc.card.highlight || null));
  const next = presets[(currIdx + 1) % presets.length];
  updateCardPatch(cardId, next);
  showToast(next.badge ? `Метка: «${next.badge}»` : 'Метка снята');
}

export function attachNativeFiles(areaId, fileList) {
  if (!fileList?.length) return;
  const page = getActivePage();
  const targetArea = areaId ? page.areas.find((a) => a.id === areaId) : getActiveArea();

  Array.from(fileList).forEach((file, idx) => {
    const isImage = file.type.startsWith('image/');
    const isText =
      file.type.startsWith('text/') ||
      /\.(md|txt|json|js|ts|css|html|csv|py)$/i.test(file.name);

    const finalize = (extra = {}) => {
      const baseCount = (targetArea ? targetArea.cards.length : page.looseCards.length) + idx;
      const card = {
        id: uid('card'),
        type: 'file',
        kicker: 'ФАЙЛ',
        title: file.name,
        fileKind: isImage ? 'image' : 'doc',
        fileSize: formatBytes(file.size),
        x: targetArea ? 16 + (baseCount % 2) * 200 : 120 + baseCount * 24,
        y: targetArea ? 16 + Math.floor(baseCount / 2) * 100 : 120 + baseCount * 24,
        width: 196,
        height: 82,
        content: extra.snippet || `${file.type || 'Файл'} · ${formatBytes(file.size)}`,
        previewUrl: extra.previewUrl || null,
        fileUrl: extra.fileUrl || null,
        includedInContext: true,
      };

      state = {
        ...state,
        projects: mapActivePage((pg) => {
          if (!targetArea) return { ...pg, looseCards: [...pg.looseCards, card] };
          return {
            ...pg,
            areas: pg.areas.map((a) =>
              a.id === targetArea.id
                ? {
                    ...a,
                    height: Math.max(a.height, card.y + card.height + 16),
                    cards: [...a.cards, card],
                  }
                : a
            ),
          };
        }),
        selectedCardIds: [card.id],
        history: [
          {
            id: uid('hist'),
            time: 'Только что',
            actor: 'Вы',
            areaTitle: targetArea ? targetArea.title : 'Доска',
            action: `Прикреплён файл «${file.name}» (${formatBytes(file.size)}).`,
          },
          ...state.history,
        ],
      };
      showToast(`Файл «${file.name}» добавлен`);
    };

    const handleLocalFallback = () => {
      if (isImage && file.size < 450 * 1024) {
        const reader = new FileReader();
        reader.onload = () => finalize({ previewUrl: reader.result });
        reader.readAsDataURL(file);
      } else if (isText && file.size < 120 * 1024) {
        const reader = new FileReader();
        reader.onload = () => finalize({ snippet: String(reader.result || '').slice(0, 100) });
        reader.readAsText(file);
      } else {
        finalize();
      }
    };

    if (isBackendEnabled() && file.size < 15 * 1024 * 1024) {
      uploadFileToServer(file)
        .then((uploaded) => {
          if (!uploaded) {
            handleLocalFallback();
            return;
          }
          finalize({
            fileUrl: uploaded.url,
            previewUrl: isImage ? uploaded.url : null,
            snippet: `Сохранено на сервере · ${formatBytes(file.size)}`,
          });
        })
        .catch(handleLocalFallback);
    } else {
      handleLocalFallback();
    }
  });
}

export function saveCard(areaId, cardData) {
  const isNew = !cardData.id;
  if (!isNew) {
    updateCardPatch(cardData.id, cardData);
    state = { ...state, modal: null };
    showToast('Изменения сохранены');
    return;
  }

  const page = getActivePage();
  const targetArea = areaId ? page.areas.find((a) => a.id === areaId) : getActiveArea();
  const newCard = {
    ...cardData,
    id: uid('card'),
    x: 16,
    y: targetArea ? Math.max(16, targetArea.height - 110) : 100,
    width: 210,
    height: 98,
    includedInContext: true,
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => {
      if (!targetArea) return { ...pg, looseCards: [...pg.looseCards, newCard] };
      return {
        ...pg,
        areas: pg.areas.map((a) =>
          a.id === targetArea.id ? { ...a, cards: [...a.cards, newCard] } : a
        ),
      };
    }),
    modal: null,
  };
  showToast(`Добавлен элемент «${cardData.title}»`);
}

export function deleteCard(cardId) {
  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      looseCards: pg.looseCards.filter((c) => c.id !== cardId),
      areas: pg.areas.map((a) => ({
        ...a,
        cards: a.cards.filter((c) => c.id !== cardId),
      })),
    })),
    selectedCardIds: state.selectedCardIds.filter((id) => id !== cardId),
    activeChatCardId: state.activeChatCardId === cardId ? null : state.activeChatCardId,
    modal: null,
  };
  showToast('Элемент удалён');
}

/* Personal AI Chat (Synced directly to Chat Card or Area/Page) */
export function toggleCardInContext(cardId) {
  const loc = findCardLocation(cardId);
  if (!loc) return;
  updateCardPatch(cardId, { includedInContext: !loc.card.includedInContext });
}

export function openChatCardInPanel(cardId) {
  const loc = findCardLocation(cardId);
  if (!loc) return;
  state = {
    ...state,
    activeAreaId: loc.areaId,
    selectedCardIds: [cardId],
    activeChatCardId: cardId,
  };
  showToast(`Чат «${loc.card.title}» открыт справа (автосохранение)`);
}

export function startNewChat() {
  const area = getActiveArea();
  state = {
    ...state,
    activeChatCardId: null,
    hasAiSessionGlow: false,
    projects: mapActivePage((pg) => {
      if (!area) return { ...pg, pageMessages: [] };
      return {
        ...pg,
        areas: pg.areas.map((a) => (a.id === area.id ? { ...a, messages: [] } : a)),
      };
    }),
  };
  showToast('Открыт новый чистый диалог');
}

export function publishChatToBoard() {
  const page = getActivePage();
  const area = getActiveArea();
  const activeChatCard = state.activeChatCardId ? findCardLocation(state.activeChatCardId)?.card : null;

  if (activeChatCard) {
    showToast(`Диалог уже синхронизирован с карточкой «${activeChatCard.title}»`);
    return;
  }

  const msgs = area ? area.messages : page.pageMessages || [];
  if (!msgs.length) {
    showToast('Сначала отправьте сообщение, чтобы вынести чат на доску');
    return;
  }

  const lastUser = [...msgs].reverse().find((m) => !m.isAi);
  const lastAi = [...msgs].reverse().find((m) => m.isAi);
  const title = (lastUser?.text || 'Диалог с ИИ').slice(0, 26);

  const chatCard = {
    id: uid('card'),
    type: 'chat',
    kicker: `ЧАТ · ${state.selectedModel.toUpperCase()}`,
    title,
    x: area ? 16 : 80,
    y: area ? Math.max(16, area.height - 120) : 140,
    width: 210,
    height: 102,
    userSnippet: lastUser?.text?.slice(0, 44) || '',
    aiSnippet: lastAi?.text?.slice(0, 56) || '',
    messages: [...msgs],
    includedInContext: true,
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => {
      if (!area) return { ...pg, pageMessages: [], looseCards: [...pg.looseCards, chatCard] };
      return {
        ...pg,
        areas: pg.areas.map((a) =>
          a.id === area.id ? { ...a, messages: [], cards: [...a.cards, chatCard] } : a
        ),
      };
    }),
    activeChatCardId: chatCard.id,
    selectedCardIds: [chatCard.id],
    aiBurstCardIds: [...(state.aiBurstCardIds || []), chatCard.id],
    hasAiSessionGlow: true,
    history: [
      {
        id: uid('hist'),
        time: 'Только что',
        actor: 'Вы',
        areaTitle: area ? area.title : 'Доска',
        action: `Чат «${title}» вынесен на доску.`,
      },
      ...state.history,
    ],
  };
  showToast(`Чат добавлен на доску («${title}»)`);
}

export function simulateMcpPush(areaId, clientName, summaryText) {
  const page = getActivePage();
  const targetArea = page.areas.find((a) => a.id === areaId) || page.areas[0];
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
    x: 14,
    y: targetArea.height - 10,
    width: Math.max(260, targetArea.width - 28),
    height: 108,
    sourcesRead: sourcesRead.length ? sourcesRead : ['Контекст области'],
    content:
      summaryText?.trim() ||
      `Внешний агент ${clientName} подключился по MCP к области «${targetArea.title}», учёл актуальные материалы и вернул готовый результат.`,
    timestamp: `${hh}:${mm}`,
    includedInContext: true,
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => ({
      ...pg,
      areas: pg.areas.map((a) =>
        a.id === targetArea.id
          ? {
              ...a,
              height: a.height + 124,
              cards: [...a.cards, mcpCard],
            }
          : a
      ),
    })),
    activeAreaId: targetArea.id,
    selectedCardIds: [mcpCard.id],
    aiBurstCardIds: [...(state.aiBurstCardIds || []), mcpCard.id],
    hasAiSessionGlow: true,
    modal: null,
    history: [
      {
        id: uid('hist'),
        time: `${hh}:${mm}`,
        actor: `${clientName} · MCP`,
        areaTitle: targetArea.title,
        action: `Внешний агент прислал результат через MCP.`,
      },
      ...state.history,
    ],
  };
  if (isBackendEnabled()) {
    pushMcpBackend({
      areaId: targetArea.id,
      clientName,
      summary: mcpCard.content,
      sources: mcpCard.sourcesRead,
    });
  }
  showToast(`Результат от ${clientName} получен в задачу по MCP`);
}

export function toggleChecklistItem(msgId, itemId) {
  const area = getActiveArea();
  const activeChatId = state.activeChatCardId;

  const mapChecklist = (msgs) =>
    msgs.map((m) =>
      m.id === msgId && m.checklist
        ? {
            ...m,
            checklist: m.checklist.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)),
          }
        : m
    );

  if (activeChatId) {
    const loc = findCardLocation(activeChatId);
    if (loc) updateCardPatch(activeChatId, { messages: mapChecklist(loc.card.messages || []) });
    return;
  }

  state = {
    ...state,
    projects: mapActivePage((pg) => {
      if (!area) return { ...pg, pageMessages: mapChecklist(pg.pageMessages || []) };
      return {
        ...pg,
        areas: pg.areas.map((a) =>
          a.id === area.id ? { ...a, messages: mapChecklist(a.messages || []) } : a
        ),
      };
    }),
  };
  notify();
}

export function createNoteFromChatText(text) {
  const page = getActivePage();
  const targetArea = getActiveArea();
  const cardId = uid('card');
  const noteCard = {
    id: cardId,
    type: 'note',
    kicker: 'ЗАМЕТКА',
    title: 'Вывод из чата',
    x: targetArea ? 16 : 120,
    y: targetArea ? Math.max(16, targetArea.height - 130) : 140,
    width: 240,
    height: 120,
    blocks: [
      { id: uid('b'), type: 'h2', text: 'Вывод из чата с ИИ' },
      { id: uid('b'), type: 'text', text: text.slice(0, 220) },
    ],
    includedInContext: true,
  };

  state = {
    ...state,
    projects: mapActivePage((pg) => {
      if (!targetArea) return { ...pg, looseCards: [...pg.looseCards, noteCard] };
      return {
        ...pg,
        areas: pg.areas.map((a) =>
          a.id === targetArea.id ? { ...a, cards: [...a.cards, noteCard] } : a
        ),
      };
    }),
    selectedCardIds: [cardId],
  };
  showToast('Сохранено заметкой на доску');
}

function buildSimulatedAiReply(page, area, promptText, model) {
  if (!area) {
    const areaTitles = page.areas.map((a) => `«${a.title}»`).join(', ') || 'нет выделенных задач';
    return {
      text: `Обзор страницы «${page.name}» (${page.areas.length} задачи: ${areaTitles}; свободных блоков: ${page.looseCards.length}). Могу собрать общий план или сравнить статусы.`,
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
        { id: uid('chk'), label: 'Сверить требования с заметками', done: false },
        { id: uid('chk'), label: gitCard ? `Проверить ветку ${gitCard.title}` : 'Создать ветку в Git', done: false },
        { id: uid('chk'), label: 'Пометить итоговый блок обводкой', done: false },
      ],
    };
  }

  const parts = [`Опираюсь на материалы «${area.title}»: ${contextNames}.`];
  if (gitCard) parts.push(`Ветка Git: ${gitCard.title} (${gitCard.status}).`);
  if (model === 'Корпоративная модель') {
    parts.push('Обработано в изолированном корпоративном контуре.');
  } else {
    parts.push('Диалог автоматически сохранён; можно вынести вывод в заметку.');
  }
  return { text: parts.join(' ') };
}

export function sendChatMessage(rawText) {
  const text = rawText.trim();
  const page = getActivePage();
  const area = getActiveArea();
  const chatCardId = state.activeChatCardId;
  if (!text || state.isAiThinking) return;

  const targetPageId = page.id;
  const targetAreaId = area ? area.id : null;
  const modelName = state.selectedModel;

  const userMsg = { id: uid('msg'), author: 'Вы', isAi: false, text };

  // Append user message to synced Chat Card OR Area OR Page
  const appendMsg = (msg) => {
    if (chatCardId) {
      const loc = findCardLocation(chatCardId);
      if (loc) {
        const nextMsgs = [...(loc.card.messages || []), msg];
        updateCardPatch(chatCardId, {
          messages: nextMsgs,
          userSnippet: !msg.isAi ? msg.text.slice(0, 44) : loc.card.userSnippet,
          aiSnippet: msg.isAi ? msg.text.slice(0, 56) : loc.card.aiSnippet,
        }, { persistOnly: true });
      }
      return;
    }
    state = {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== state.activeProjectId) return p;
        return {
          ...p,
          updatedAt: 'только что',
          pages: p.pages.map((pg) => {
            if (pg.id !== targetPageId) return pg;
            if (!targetAreaId) return { ...pg, pageMessages: [...(pg.pageMessages || []), msg] };
            return {
              ...pg,
              areas: pg.areas.map((a) =>
                a.id === targetAreaId ? { ...a, messages: [...(a.messages || []), msg] } : a
              ),
            };
          }),
        };
      }),
    };
  };

  appendMsg(userMsg);
  state = { ...state, isAiThinking: true };
  notify();

  const finishReply = (reply) => {
    const currentPage = getActiveProject().pages.find((pg) => pg.id === targetPageId) || getActivePage();
    const currentArea = targetAreaId ? currentPage.areas.find((a) => a.id === targetAreaId) : null;
    const aiMsg = { id: uid('msg'), author: reply.author || modelName, isAi: true, ...reply };

    appendMsg(aiMsg);
    state = {
      ...state,
      isAiThinking: false,
      hasAiSessionGlow: true,
      ...(chatCardId
        ? {
            aiBurstCardIds: state.aiBurstCardIds?.includes(chatCardId)
              ? state.aiBurstCardIds
              : [...(state.aiBurstCardIds || []), chatCardId],
          }
        : {}),
      history: [
        {
          id: uid('hist'),
          time: 'Только что',
          actor: modelName,
          areaTitle: currentArea ? currentArea.title : currentPage.name,
          action: `Ответ в чате по запросу «${text.slice(0, 60)}».`,
        },
        ...state.history,
      ],
    };
    notify();
  };

  if (isBackendEnabled()) {
    const contextCards = (area ? area.cards : [...page.looseCards, ...page.areas.flatMap((a) => a.cards)])
      .filter((c) => c.includedInContext)
      .slice(0, 12)
      .map((c) => ({
        type: c.type,
        title: c.title,
        snippet: c.aiSnippet || c.content || (c.blocks || []).map((b) => b.text).join(' '),
      }));

    askAiBackend({
      model: modelName,
      prompt: text,
      scopeType: chatCardId ? 'card' : targetAreaId ? 'area' : 'page',
      scopeId: chatCardId || targetAreaId || targetPageId,
      areaTitle: area?.title || null,
      pageName: page.name,
      contextCards,
    })
      .then((serverReply) => {
        if (serverReply) {
          finishReply(serverReply);
        } else {
          finishReply(buildSimulatedAiReply(page, area, text, modelName));
        }
      })
      .catch(() => {
        finishReply(buildSimulatedAiReply(page, area, text, modelName));
      });
    return;
  }

  setTimeout(() => {
    const currentPage = getActiveProject().pages.find((pg) => pg.id === targetPageId) || getActivePage();
    const currentArea = targetAreaId ? currentPage.areas.find((a) => a.id === targetAreaId) : null;
    finishReply(buildSimulatedAiReply(currentPage, currentArea, text, modelName));
  }, 380);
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
  showToast('Сохранено в библиотеку');
}
