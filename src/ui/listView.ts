import {
  ACTION_LABELS,
  ROLE_LABELS,
  ROOM_LABELS,
  formatShortTime,
  isSafeHttpUrl,
  verificationLabel,
} from '../data/labels.ts';
import type { OfficeSnapshot } from '../data/types.ts';

export function renderListView(
  container: HTMLElement,
  snapshot: OfficeSnapshot,
  onSelectAgent: (agentId: string) => void,
): void {
  container.replaceChildren();

  const statsGrid = document.createElement('div');
  statsGrid.className = 'stats-grid';

  const statItems: readonly { label: string; value: number; tone?: string }[] = [
    { label: 'مهام مفتوحة', value: snapshot.stats.openTasks },
    { label: 'منجز متحقق', value: snapshot.stats.verifiedDone, tone: 'verified' },
    { label: 'غير متحقق', value: snapshot.stats.unverifiedDone, tone: 'unverified' },
    { label: 'متعطل', value: snapshot.stats.blockedCount, tone: 'blocked' },
  ];

  for (const item of statItems) {
    const card = document.createElement('div');
    card.className = 'stat-card';
    if (item.tone !== undefined) {
      card.dataset['tone'] = item.tone;
    }
    const val = document.createElement('span');
    val.className = 'stat-value';
    val.textContent = String(item.value);
    const lbl = document.createElement('span');
    lbl.className = 'stat-label';
    lbl.textContent = item.label;
    card.append(val, lbl);
    statsGrid.appendChild(card);
  }
  container.appendChild(statsGrid);

  // Agents section
  const agentsSection = document.createElement('section');
  agentsSection.className = 'list-section';
  const agentsHeading = document.createElement('h2');
  agentsHeading.textContent = 'الفريق';
  agentsSection.appendChild(agentsHeading);

  if (snapshot.agents.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-copy';
    empty.textContent = 'مفيش مهام. افتح Issue جديد';
    agentsSection.appendChild(empty);
  } else {
    const list = document.createElement('ul');
    list.className = 'card-list';
    for (const agent of snapshot.agents) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'agent-row';
      btn.addEventListener('click', () => {
        onSelectAgent(agent.id);
      });

      const mainCol = document.createElement('div');
      mainCol.className = 'agent-row-main';

      const name = document.createElement('strong');
      name.textContent = `${agent.id} — ${ROLE_LABELS[agent.role]}`;
      const note = document.createElement('span');
      note.className = 'agent-row-note';
      note.textContent = agent.lastNote;
      mainCol.append(name, note);

      const metaCol = document.createElement('div');
      metaCol.className = 'agent-row-meta';
      const roomPill = document.createElement('span');
      roomPill.className = 'pill';
      roomPill.textContent = ROOM_LABELS[agent.room];
      const actionPill = document.createElement('span');
      actionPill.className = 'pill';
      actionPill.dataset['status'] =
        agent.lastAction === 'blocked'
          ? 'blocked'
          : agent.lastStatus === 'unverified' && (agent.lastAction === 'done' || agent.lastAction === 'hire')
            ? 'unverified'
            : 'verified';
      actionPill.textContent =
        agent.lastAction === 'done' || agent.lastAction === 'hire'
          ? verificationLabel(agent.lastStatus)
          : agent.lastAction !== null
            ? ACTION_LABELS[agent.lastAction]
            : 'هادئ';
      metaCol.append(roomPill, actionPill);

      btn.append(mainCol, metaCol);
      li.appendChild(btn);
      list.appendChild(li);
    }
    agentsSection.appendChild(list);
  }
  container.appendChild(agentsSection);

  // Tasks section
  const tasksSection = document.createElement('section');
  tasksSection.className = 'list-section';
  const tasksHeading = document.createElement('h2');
  tasksHeading.textContent = 'المهام والاجتماعات';
  tasksSection.appendChild(tasksHeading);

  if (snapshot.tasks.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-copy';
    empty.textContent = 'لا توجد مهام مسجلة حالياً.';
    tasksSection.appendChild(empty);
  } else {
    const list = document.createElement('ul');
    list.className = 'card-list';
    for (const task of snapshot.tasks) {
      const li = document.createElement('li');
      li.className = 'task-row';

      const head = document.createElement('div');
      head.className = 'task-row-head';

      if (isSafeHttpUrl(task.url)) {
        const link = document.createElement('a');
        link.href = task.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `#${String(task.number)} ${task.title}`;
        head.appendChild(link);
      } else {
        const span = document.createElement('span');
        span.textContent = `#${String(task.number)} ${task.title}`;
        head.appendChild(span);
      }

      const tag = document.createElement('span');
      tag.className = 'pill';
      tag.textContent = task.isMeeting ? 'اجتماع' : task.state === 'open' ? 'مفتوحة' : 'مغلقة';
      head.appendChild(tag);

      const sub = document.createElement('p');
      sub.className = 'agent-row-note';
      sub.textContent = task.lastNote ?? `آخر تحديث: ${formatShortTime(task.updatedAt)}`;

      li.append(head, sub);
      list.appendChild(li);
    }
    tasksSection.appendChild(list);
  }
  container.appendChild(tasksSection);
}
