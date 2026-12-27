import type { AgentRole, OfficeAction, OfficeRoomId, VerificationStatus } from './types.ts';

export const ACTION_LABELS: Readonly<Record<OfficeAction, string>> = {
  start: 'بدأ المهمة',
  progress: 'تقدّم',
  blocked: 'متعطل',
  review: 'طلب مراجعة',
  say: 'مداخلة اجتماع',
  done: 'خلص',
  hire: 'توظيف جديد',
};

export const ROLE_LABELS: Readonly<Record<AgentRole, string>> = {
  ceo: 'المالك (CEO)',
  manager: 'مدير العمليات',
  hr: 'الموارد البشرية (HR)',
  dev: 'مطوّر',
  designer: 'مصمّم',
  qa: 'مراجع جودة (QA)',
  guest: 'عضو جديد',
};

export const ROOM_LABELS: Readonly<Record<OfficeRoomId, string>> = {
  ceo: 'مكتب CEO',
  meeting: 'غرفة اجتماعات',
  dev: 'مكاتب dev',
  design: 'استوديو تصميم',
  qa: 'غرفة QA',
  hr: 'HR + استراحة',
};

export function verificationLabel(status: VerificationStatus): string {
  return status === 'verified' ? 'متحقق' : 'غير متحقق';
}

export function isSafeHttpUrl(url: string | null): url is string {
  if (url === null) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatShortTime(iso: string | null): string {
  if (iso === null) {
    return '—';
  }
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) {
    return '—';
  }
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    }).format(new Date(timestamp));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}
