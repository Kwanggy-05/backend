import { AppError } from '../../shared/errors';
import { text } from '../../shared/input';

export type Urgency = 'normal' | 'urgent' | 'critical';

const URGENCY_TO_THAI = { normal: 'ปกติ', urgent: 'เร่งด่วน', critical: 'วิกฤต' } as const;

export function urgencyInThai(urgency: string) {
  return URGENCY_TO_THAI[urgency as Urgency] ?? 'ปกติ';
}

/** Accepts the Thai label or the stored value. Empty means normal. */
export function parseUrgency(value: unknown): Urgency {
  const wanted = text(value) || 'normal';
  const match = (Object.keys(URGENCY_TO_THAI) as Urgency[]).find(
    (key) => key === wanted || URGENCY_TO_THAI[key] === wanted
  );
  if (!match) throw new AppError('ระดับความเร่งด่วนไม่ถูกต้อง');
  return match;
}

const CATEGORY_SHORT_BY_CODE: Record<string, string> = {
  'JOB-EL': 'ไฟ',
  'JOB-IT': 'ไอ',
  'JOB-GEN': 'ซ่',
  'JOB-UTIL': 'สา',
  'JOB-ASRS': 'AS',
  'JOB-PM-ASRS': 'PM',
};

export const categoryShort = (category: { code: string; name: string }) =>
  CATEGORY_SHORT_BY_CODE[category.code] ?? category.name.slice(0, 2);
