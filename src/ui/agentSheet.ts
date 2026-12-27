import {
  ACTION_LABELS,
  ROLE_LABELS,
  ROOM_LABELS,
  formatShortTime,
  isSafeHttpUrl,
  verificationLabel,
} from '../data/labels.ts';
import type { OfficeAgentState, OfficeSnapshot } from '../data/types.ts';

export class AgentBottomSheet {
  private readonly dialog: HTMLDialogElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly roleEl: HTMLParagraphElement;
  private readonly roomEl: HTMLSpanElement;
  private readonly badgeEl: HTMLSpanElement;
  private readonly taskWrap: HTMLDivElement;
  private readonly eventsList: HTMLOListElement;
  private readonly onCloseCallback: () => void;

  public constructor(parent: HTMLElement, onClose: () => void) {
    this.onCloseCallback = onClose;

    const dialog = document.createElement('dialog');
    dialog.className = 'agent-sheet';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'agent-sheet-title');

    const header = document.createElement('div');
    header.className = 'sheet-header';

    const titleGroup = document.createElement('div');
    const titleEl = document.createElement('h1');
    titleEl.id = 'agent-sheet-title';
    titleEl.className = 'sheet-title';

    const roleEl = document.createElement('p');
    roleEl.className = 'sheet-subtitle';
    titleGroup.append(titleEl, roleEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.autofocus = true;
    closeBtn.setAttribute('aria-label', 'إغلاق');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      dialog.close();
    });

    header.append(titleGroup, closeBtn);

    const metaRow = document.createElement('div');
    metaRow.className = 'sheet-meta';
    const roomEl = document.createElement('span');
    roomEl.className = 'pill';
    const badgeEl = document.createElement('span');
    badgeEl.className = 'pill';
    metaRow.append(roomEl, badgeEl);

    const taskWrap = document.createElement('div');
    taskWrap.className = 'sheet-task';

    const historyHeading = document.createElement('h2');
    historyHeading.className = 'sheet-section-title';
    historyHeading.textContent = 'آخر الأحداث';

    const eventsList = document.createElement('ol');
    eventsList.className = 'sheet-events';
    eventsList.setAttribute('role', 'list');

    dialog.append(header, metaRow, taskWrap, historyHeading, eventsList);

    // Fallback light-dismiss for browsers without native dialog closedby support.
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (event: PointerEvent): boolean => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      dialog.addEventListener('pointerdown', (event) => {
        pressedOutside = isOutside(event);
      });
      dialog.addEventListener('pointerup', (event) => {
        if (pressedOutside && isOutside(event)) {
          dialog.close();
        }
      });
    }

    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
      this.onCloseCallback();
    });

    parent.appendChild(dialog);

    this.dialog = dialog;
    this.titleEl = titleEl;
    this.roleEl = roleEl;
    this.roomEl = roomEl;
    this.badgeEl = badgeEl;
    this.taskWrap = taskWrap;
    this.eventsList = eventsList;
  }

  public open(agent: OfficeAgentState, snapshot?: OfficeSnapshot): void {
    this.titleEl.textContent = agent.id;
    this.roleEl.textContent = agent.isHired
      ? `${ROLE_LABELS[agent.role]} · مُعيّن ✓`
      : ROLE_LABELS[agent.role];
    this.roomEl.textContent = ROOM_LABELS[agent.room];

    this.badgeEl.textContent =
      agent.lastAction === 'done' || agent.lastAction === 'hire'
        ? verificationLabel(agent.lastStatus)
        : agent.lastAction !== null
          ? ACTION_LABELS[agent.lastAction]
          : 'هادئ';
    this.badgeEl.dataset['status'] =
      agent.lastAction === 'blocked'
        ? 'blocked'
        : agent.lastStatus === 'unverified' && (agent.lastAction === 'done' || agent.lastAction === 'hire')
          ? 'unverified'
          : 'verified';

    this.taskWrap.replaceChildren();
    if (agent.taskNumber !== null) {
      const matchedTask = snapshot?.tasks.find((task) => task.number === agent.taskNumber);
      const label = document.createElement('strong');
      label.textContent = `مهمة #${String(agent.taskNumber)}: `;
      const text = document.createElement('span');
      text.textContent = agent.taskTitle ?? matchedTask?.title ?? 'بدون عنوان';

      if (matchedTask !== undefined && isSafeHttpUrl(matchedTask.url)) {
        const taskLink = document.createElement('a');
        taskLink.className = 'sheet-task-link';
        taskLink.href = matchedTask.url;
        taskLink.target = '_blank';
        taskLink.rel = 'noopener noreferrer';
        taskLink.append(label, text);
        this.taskWrap.appendChild(taskLink);
      } else {
        this.taskWrap.append(label, text);
      }
    } else {
      this.taskWrap.textContent = 'لا توجد مهمة حالية.';
    }

    this.eventsList.replaceChildren();
    const recent = [...agent.events].reverse().slice(0, 6);
    for (const event of recent) {
      const item = document.createElement('li');
      item.className = 'sheet-event-item';

      const top = document.createElement('div');
      top.className = 'sheet-event-top';

      const actionTag = document.createElement('strong');
      actionTag.textContent = ACTION_LABELS[event.action];

      const eventMeta = document.createElement('div');
      eventMeta.className = 'sheet-event-meta';

      const time = document.createElement('span');
      time.className = 'event-time';
      time.textContent = formatShortTime(event.createdAt);
      eventMeta.appendChild(time);

      if (isSafeHttpUrl(event.url)) {
        const commentLink = document.createElement('a');
        commentLink.className = 'event-link';
        commentLink.href = event.url;
        commentLink.target = '_blank';
        commentLink.rel = 'noopener noreferrer';
        commentLink.textContent = 'فتح التعليق ↗';
        eventMeta.appendChild(commentLink);
      }

      top.append(actionTag, eventMeta);

      const note = document.createElement('p');
      note.textContent = event.note;

      item.append(top, note);

      if (event.action === 'done' || event.action === 'hire') {
        const proofRow = document.createElement('div');
        proofRow.className = 'proof-row';

        const statusBadge = document.createElement('span');
        statusBadge.className = 'pill';
        statusBadge.dataset['status'] = event.status;
        statusBadge.textContent = verificationLabel(event.status);
        proofRow.appendChild(statusBadge);

        if (isSafeHttpUrl(event.proof)) {
          const link = document.createElement('a');
          link.className = 'event-link';
          link.href = event.proof;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'رابط الدليل';
          proofRow.appendChild(link);
        }
        item.appendChild(proofRow);
      }

      this.eventsList.appendChild(item);
    }

    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }
}
