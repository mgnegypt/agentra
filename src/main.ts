import { formatShortTime } from './data/labels.ts';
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

  const sheet = new AgentBottomSheet(document.body, () => {
    selectedAgentId = null;
    officeScene?.setSelectedAgent(null);
  });

  const handleSelectAgent = (agentId: string): void => {
    const agent = currentSnapshot.agents.find((item) => item.id === agentId);
    if (agent === undefined) {
      return;
    }
    selectedAgentId = agent.id;
    officeScene?.setSelectedAgent(agent.id);
    sheet.open(agent);
  };

  officeScene = new OfficeScene({
    container: sceneStage,
    onSelectAgent: handleSelectAgent,
  });

  const updateChrome = (): void => {
    const isEmpty = currentSnapshot.tasks.length === 0 && currentSnapshot.events.length === 0;
    if (emptyBanner !== null) {
      emptyBanner.hidden = !isEmpty || viewMode === 'list';
      emptyBanner.textContent = 'مفيش مهام. افتح Issue جديد';
    }
    if (statusPill !== null) {
      if (currentSnapshot.source === 'github') {
        statusPill.textContent = `مباشر · ${formatShortTime(currentSnapshot.generatedAt)}`;
      } else {
        statusPill.textContent = 'هادئ · بانتظار المهام';
      }
      statusPill.dataset['source'] = currentSnapshot.source;
    }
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
        sheet.open(updated);
      }
    }
    updateChrome();
  };

  const refreshSnapshot = async (): Promise<void> => {
    try {
      const next = await loadSnapshot('./snapshot.json');
      applySnapshot(next);
    } catch {
      if (statusPill !== null) {
        statusPill.textContent = 'تعذر تحديث البيانات';
        statusPill.dataset['source'] = 'error';
      }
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
