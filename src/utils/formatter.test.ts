import { describe, it, expect, beforeEach } from 'vitest';
import { formatSlot } from './formatter';
import { setLocale } from './locale';
import type { TimeSlot, GridColumn } from '@/types';

/**
 * テスト用 GridColumn の最小ダミー (formatSlot は column を使わないため詳細不要)
 */
const dummyColumn: GridColumn = {
  element: {} as HTMLElement,
  date: new Date(2026, 10, 20),
  dateKey: 'dummy',
  left: 0,
  right: 100,
  width: 100,
  top: 0,
};

function makeSlot(overrides: Partial<TimeSlot> = {}): TimeSlot {
  return {
    date: new Date(2026, 10, 20), // 2026-11-20 (Fri)
    startHour: 14,
    startMin: 0,
    endHour: 15,
    endMin: 30,
    overlay: null,
    column: dummyColumn,
    ...overrides,
  };
}

describe('formatSlot - 日本語', () => {
  beforeEach(() => {
    setLocale('ja');
  });

  it('should format slot in Japanese with date and weekday', () => {
    const slot = makeSlot({ date: new Date(2026, 10, 20) }); // Fri = 金
    expect(formatSlot(slot)).toBe('11月20日(金) 14:00~15:30');
  });

  it('should format slot with 00 minute as h:00 (not just h)', () => {
    const slot = makeSlot({ startHour: 9, startMin: 0, endHour: 10, endMin: 0 });
    expect(formatSlot(slot)).toMatch(/9:00~10:00/);
  });

  it('should format slot with non-zero minutes', () => {
    const slot = makeSlot({ startHour: 14, startMin: 30, endHour: 15, endMin: 45 });
    expect(formatSlot(slot)).toMatch(/14:30~15:45/);
  });
});

describe('formatSlot - 英語', () => {
  beforeEach(() => {
    setLocale('en');
  });

  it('should format slot in English with month abbreviation', () => {
    const slot = makeSlot({ date: new Date(2026, 10, 20) }); // Nov 20 (Fri)
    expect(formatSlot(slot)).toBe('Nov 20 (Fri) 2PM-3:30PM');
  });

  it('should use 12-hour format with AM/PM', () => {
    const slot = makeSlot({ startHour: 0, startMin: 0, endHour: 12, endMin: 0 });
    expect(formatSlot(slot)).toMatch(/12AM-12PM/);
  });

  it('should format 9 AM without minutes when minute is 0', () => {
    const slot = makeSlot({ startHour: 9, startMin: 0, endHour: 10, endMin: 0 });
    expect(formatSlot(slot)).toMatch(/9AM-10AM/);
  });

  it('should format afternoon with PM', () => {
    const slot = makeSlot({ startHour: 13, startMin: 15, endHour: 14, endMin: 45 });
    expect(formatSlot(slot)).toMatch(/1:15PM-2:45PM/);
  });
});
