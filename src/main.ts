import { createDemoSnapshot } from './data/demoSnapshot.ts';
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

function bootstrapOffice(): void {
  const sceneStage = document.getElementById('scene-stage');
  const listStage = document.getElementById('list-stage');
  const toggleBtn = document.getElementById('toggle-view-btn');
  const sourceBadge = document.getElementById('source-badge');
  const zoomInBtn = document.getElementById('zoom-in-btn');
  const zoomOutBtn = document.getElementById('zoom-out-btn');
  const resetViewBtn = document.getElementById('reset-view-btn');

  if (sceneStage === null || listStage === null || toggleBtn === null) {
    return;
  }

  // Phase 3 displays clearly labeled demo data; Phase 4 switches to live snapshot.json.
  const currentSnapshot: OfficeSnapshot = createDemoSnapshot();
  if (sourceBadge !== null) {
    sourceBadge.hidden = currentSnapshot.source !== 'demo';
    sourceBadge.textContent = 'تجريبي';
  }

  let viewMode: ViewMode = '3d';
  let officeScene: OfficeScene | null = null;

  const sheet = new AgentBottomSheet(document.body, () => {
    officeScene?.setSelectedAgent(null);
  });

  const handleSelectAgent = (agentId: string): void => {
    const agent = currentSnapshot.agents.find((item) => item.id === agentId);
    if (agent === undefined) {
      return;
    }
    officeScene?.setSelectedAgent(agent.id);
    sheet.open(agent);
  };

  officeScene = new OfficeScene({
    container: sceneStage,
    onSelectAgent: handleSelectAgent,
  });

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
  };

  if (officeScene.webglAvailable) {
    officeScene.updateSnapshot(currentSnapshot);
    applyViewMode('3d');
  } else {
    applyViewMode('list');
    toggleBtn.hidden = true;
  }

  window.__OFFICE_DEBUG__ = officeScene.getStats();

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
