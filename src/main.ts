import { ROLE_LABELS, formatShortTime } from './data/labels.ts';
import { loadSnapshot } from './data/loadSnapshot.ts';
import type { OfficeSnapshot } from './data/types.ts';
import { OfficeScene, type OfficeSceneStats } from './scene/OfficeScene.ts';
import { AgentBottomSheet } from './ui/agentSheet.ts';
import { renderListView } from './ui/listView.ts';
import './styles/main.css';

declare global {
  interface Window {
    __OFFICE_DEBUG__?: OfficeSceneStats;
  }
}

type ViewMode = '3d' | 'list';

const POLL_INTERVAL_MS = 30_000;

function createFallbackEmptySnapshot(): OfficeSnapshot {
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    repository: 'mgnegypt/agentra',
    source: 'empty',
    tasks: [],
    events: [],
    agents: [],
    meetings: [],
    stats: {
      openTasks: 0,
      verifiedDone: 0,
      unverifiedDone: 0,
      blockedCount: 0,
      activeMeetings: 0,
      ignoredComments: 0,
    },
  };
}

function bootstrapOffice(): void {
  const sceneStage = document.getElementById('scene-stage');
  const sceneAgentsBar = document.getElementById('scene-agents-bar');
  const listStage = document.getElementById('list-stage');
  const toggleBtn = document.getElementById('toggle-view-btn');
  const statusPill = document.getElementById('status-pill');
  const emptyBanner = document.getElementById('empty-banner');
  const zoomInBtn = document.getElementById('zoom-in-btn');
  const zoomOutBtn = document.getElementById('zoom-out-btn');
  const resetViewBtn = document.getElementById('reset-view-btn');

  if (sceneStage === null || listStage === null || toggleBtn === null) {
    return;
  }

  let currentSnapshot: OfficeSnapshot = createFallbackEmptySnapshot();
  let selectedAgentId: string | null = null;
  let viewMode: ViewMode = '3d';
  let officeScene: OfficeScene | null = null;

  const setStatusPill = (nextText: string, nextSource: string): void => {
    if (statusPill === null) {
      return;
    }
    if (!statusPill.hasAttribute('aria-live')) {
      statusPill.setAttribute('aria-live', 'polite');
    }
    if (statusPill.textContent !== nextText) {
      statusPill.textContent = nextText;
    }
    if (statusPill.dataset['source'] !== nextSource) {
      statusPill.dataset['source'] = nextSource;
    }
  };

  const syncSceneAgentsSelection = (): void => {
    if (sceneAgentsBar === null) {
      return;
    }
    for (const child of sceneAgentsBar.querySelectorAll<HTMLButtonElement>('button.agent-chip')) {
      const isSelected = child.dataset['agentId'] === selectedAgentId;
      child.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }
  };

  const sheet = new AgentBottomSheet(document.body, () => {
    selectedAgentId = null;
    officeScene?.setSelectedAgent(null);
    syncSceneAgentsSelection();
  });

  const handleSelectAgent = (agentId: string): void => {
    const agent = currentSnapshot.agents.find((item) => item.id === agentId);
    if (agent === undefined) {
      return;
    }
    selectedAgentId = agent.id;
    officeScene?.setSelectedAgent(agent.id);
    syncSceneAgentsSelection();
    sheet.open(agent, currentSnapshot);
  };

  const renderSceneAgentsBar = (): void => {
    if (sceneAgentsBar === null) {
      return;
    }
    const shouldHide = viewMode === 'list' || currentSnapshot.agents.length === 0;
    sceneAgentsBar.hidden = shouldHide;
    if (shouldHide) {
      sceneAgentsBar.replaceChildren();
      return;
    }

    const existingButtons = Array.from(
      sceneAgentsBar.querySelectorAll<HTMLButtonElement>('button.agent-chip'),
    );
    const sameIds =
      existingButtons.length === currentSnapshot.agents.length &&
      existingButtons.every(
        (btn, index) => btn.dataset['agentId'] === currentSnapshot.agents[index]?.id,
      );

    if (!sameIds) {
      sceneAgentsBar.replaceChildren();
      for (const agent of currentSnapshot.agents) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'agent-chip';
        chip.dataset['agentId'] = agent.id;

        const dot = document.createElement('span');
        dot.className = 'agent-chip-dot';
        dot.setAttribute('aria-hidden', 'true');

        const label = document.createElement('span');
        label.className = 'agent-chip-label';

        chip.append(dot, label);
        chip.addEventListener('click', () => {
          handleSelectAgent(agent.id);
        });
        sceneAgentsBar.appendChild(chip);
      }
    }

    const buttons = sceneAgentsBar.querySelectorAll<HTMLButtonElement>('button.agent-chip');
    currentSnapshot.agents.forEach((agent, index) => {
      const chip = buttons[index];
      if (chip === undefined) {
        return;
      }
      const tone =
        agent.lastAction === 'blocked'
          ? 'blocked'
          : agent.lastStatus === 'unverified' &&
              (agent.lastAction === 'done' || agent.lastAction === 'hire')
            ? 'unverified'
            : 'verified';
      chip.dataset['status'] = tone;
      chip.setAttribute('aria-pressed', selectedAgentId === agent.id ? 'true' : 'false');
      const labelEl = chip.querySelector<HTMLSpanElement>('.agent-chip-label');
      const labelText = `${agent.id} · ${ROLE_LABELS[agent.role]}`;
      if (labelEl !== null && labelEl.textContent !== labelText) {
        labelEl.textContent = labelText;
      }
    });
  };

  officeScene = new OfficeScene({
    container: sceneStage,
    onSelectAgent: handleSelectAgent,
  });

  const updateChrome = (): void => {
    const isEmpty = currentSnapshot.tasks.length === 0 && currentSnapshot.events.length === 0;
    if (emptyBanner !== null) {
      emptyBanner.hidden = !isEmpty || viewMode === 'list';
      if (emptyBanner.textContent !== 'مفيش مهام. افتح Issue جديد') {
        emptyBanner.textContent = 'مفيش مهام. افتح Issue جديد';
      }
    }
    const statusText =
      currentSnapshot.source === 'github'
        ? `مباشر · ${formatShortTime(currentSnapshot.generatedAt)}`
        : 'هادئ · بانتظار المهام';
    setStatusPill(statusText, currentSnapshot.source);
    renderSceneAgentsBar();
    window.__OFFICE_DEBUG__ = officeScene.getStats();
  };

  const applyViewMode = (mode: ViewMode): void => {
    viewMode = mode;
    const isList = mode === 'list';
    sceneStage.hidden = isList;
    listStage.hidden = !isList;
    toggleBtn.setAttribute('aria-pressed', isList ? 'true' : 'false');
    toggleBtn.textContent = isList ? 'المكتب 3D' : 'قائمة';
    if (isList) {
      renderListView(listStage, currentSnapshot, handleSelectAgent);
    }
    updateChrome();
  };

  const applySnapshot = (snapshot: OfficeSnapshot): void => {
    currentSnapshot = snapshot;
    if (officeScene.webglAvailable) {
      officeScene.updateSnapshot(currentSnapshot);
    }
    if (viewMode === 'list') {
      renderListView(listStage, currentSnapshot, handleSelectAgent);
    }
    if (selectedAgentId !== null) {
      const updated = currentSnapshot.agents.find((item) => item.id === selectedAgentId);
      if (updated !== undefined) {
        sheet.open(updated, currentSnapshot);
      }
    }
    updateChrome();
  };

  const refreshSnapshot = async (): Promise<void> => {
    try {
      const next = await loadSnapshot('./snapshot.json');
      applySnapshot(next);
    } catch {
      setStatusPill('تعذر تحديث البيانات', 'error');
    }
  };

  if (officeScene.webglAvailable) {
    officeScene.updateSnapshot(currentSnapshot);
    applyViewMode('3d');
  } else {
    applyViewMode('list');
    toggleBtn.hidden = true;
  }

  void refreshSnapshot();

  // Poll snapshot.json every 30s (never calling GitHub API from the browser).
  window.setInterval(() => {
    if (!document.hidden) {
      void refreshSnapshot();
    }
  }, POLL_INTERVAL_MS);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      void refreshSnapshot();
    }
  });

  toggleBtn.addEventListener('click', () => {
    applyViewMode(viewMode === '3d' ? 'list' : '3d');
  });

  zoomInBtn?.addEventListener('click', () => {
    officeScene.zoomIn();
  });

  zoomOutBtn?.addEventListener('click', () => {
    officeScene.zoomOut();
  });

  resetViewBtn?.addEventListener('click', () => {
    officeScene.resetView();
  });
}

bootstrapOffice();
