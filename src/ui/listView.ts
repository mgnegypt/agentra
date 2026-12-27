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
    list.setAttribute('role', 'list');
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
      name.textContent = agent.isHired
        ? `${agent.id} — ${ROLE_LABELS[agent.role]} (مُعيّن ✓)`
        : `${agent.id} — ${ROLE_LABELS[agent.role]}`;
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

  // Meetings section
  if (snapshot.meetings.length > 0) {
    const meetingsSection = document.createElement('section');
    meetingsSection.className = 'list-section';
    const meetingsHeading = document.createElement('h2');
    meetingsHeading.textContent = 'الاجتماعات';
    meetingsSection.appendChild(meetingsHeading);

    const meetingList = document.createElement('ul');
    meetingList.className = 'card-list';
    meetingList.setAttribute('role', 'list');

    for (const meeting of snapshot.meetings) {
      const li = document.createElement('li');
      li.className = 'task-row';

      const head = document.createElement('div');
      head.className = 'task-row-head';

      if (isSafeHttpUrl(meeting.url)) {
        const link = document.createElement('a');
        link.href = meeting.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `#${String(meeting.issueNumber)} ${meeting.title}`;
        head.appendChild(link);
      } else {
        const span = document.createElement('span');
        span.textContent = `#${String(meeting.issueNumber)} ${meeting.title}`;
        head.appendChild(span);
      }

      const statePill = document.createElement('span');
      statePill.className = 'pill';
      statePill.textContent = meeting.state === 'open' ? 'جاري' : 'مُقفل بمحضر';
      head.appendChild(statePill);
      li.appendChild(head);

      if (meeting.entries.length === 0) {
        const noEntries = document.createElement('p');
        noEntries.className = 'agent-row-note';
        noEntries.textContent = 'بانتظار مداخلات الفريق (action: say).';
        li.appendChild(noEntries);
      } else {
        const transcript = document.createElement('ol');
        transcript.className = 'meeting-entries';
        transcript.setAttribute('role', 'list');
        for (const entry of meeting.entries) {
          const item = document.createElement('li');
          item.className = 'meeting-entry';
          const speaker = document.createElement('strong');
          if (isSafeHttpUrl(entry.url)) {
            const speakerLink = document.createElement('a');
            speakerLink.className = 'meeting-entry-link';
            speakerLink.href = entry.url;
            speakerLink.target = '_blank';
            speakerLink.rel = 'noopener noreferrer';
            speakerLink.textContent = `${entry.agent} ↗`;
            speaker.append(speakerLink, ': ');
          } else {
            speaker.textContent = `${entry.agent}: `;
          }
          const text = document.createElement('span');
          text.textContent = entry.note;
          item.append(speaker, text);
          transcript.appendChild(item);
        }
        li.appendChild(transcript);
      }

      if (meeting.state === 'closed') {
        const meetingTask = snapshot.tasks.find((task) => task.number === meeting.issueNumber);
        if (
          meetingTask?.lastAction === 'done' &&
          meetingTask.lastNote !== null &&
          meetingTask.lastNote.trim().length > 0
        ) {
          const decision = document.createElement('p');
          decision.className = 'meeting-decision';
          decision.textContent = `القرار: ${meetingTask.lastNote}`;
          li.appendChild(decision);
        }
      }

      meetingList.appendChild(li);
    }

    meetingsSection.appendChild(meetingList);
    container.appendChild(meetingsSection);
  }

  // Tasks section
  const tasksSection = document.createElement('section');
  tasksSection.className = 'list-section';
  const tasksHeading = document.createElement('h2');
  tasksHeading.textContent = 'المهام';
  tasksSection.appendChild(tasksHeading);

  const regularTasks = snapshot.tasks.filter((task) => !task.isMeeting);
  if (regularTasks.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-copy';
    empty.textContent = 'لا توجد مهام مسجلة حالياً.';
    tasksSection.appendChild(empty);
  } else {
    const list = document.createElement('ul');
    list.className = 'card-list';
    list.setAttribute('role', 'list');
    for (const task of regularTasks) {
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

      const badges = document.createElement('div');
      badges.className = 'task-row-badges';

      if (task.assignedAgent !== null) {
        const agentPill = document.createElement('span');
        agentPill.className = 'pill';
        agentPill.textContent = task.assignedAgent;
        badges.appendChild(agentPill);
      }

      const tag = document.createElement('span');
      tag.className = 'pill';
      if (task.lastAction === 'done') {
        tag.dataset['status'] = task.lastStatus ?? 'unverified';
        tag.textContent = verificationLabel(task.lastStatus ?? 'unverified');
      } else {
        tag.textContent = task.state === 'open' ? 'مفتوحة' : 'مغلقة';
      }
      badges.appendChild(tag);
      head.appendChild(badges);

      const sub = document.createElement('p');
      sub.className = 'agent-row-note';
      sub.textContent = task.lastNote ?? `آخر تحديث: ${formatShortTime(task.updatedAt)}`;

      li.append(head, sub);

      if (task.lastAction === 'done' && isSafeHttpUrl(task.lastProof)) {
        const proofRow = document.createElement('div');
        proofRow.className = 'proof-row';
        const proofLink = document.createElement('a');
        proofLink.className = 'event-link';
        proofLink.href = task.lastProof;
        proofLink.target = '_blank';
        proofLink.rel = 'noopener noreferrer';
        proofLink.textContent = 'رابط الدليل';
        proofRow.appendChild(proofLink);
        li.appendChild(proofRow);
      }

      list.appendChild(li);
    }
    tasksSection.appendChild(list);
  }
  container.appendChild(tasksSection);
}
