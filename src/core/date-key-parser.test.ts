import { describe, it, expect } from 'vitest';
import { extractDateFromAriaLabel, extractDateFromText } from './date-key-parser';

describe('extractDateFromAriaLabel - 年あり (hasYear: true)', () => {
  it('should extract date from Japanese format with year', () => {
    const result = extractDateFromAriaLabel('2025年1月19日');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(true);
    expect(result!.date.getFullYear()).toBe(2025);
    expect(result!.date.getMonth()).toBe(0); // January
    expect(result!.date.getDate()).toBe(19);
  });

  it('should extract date from English format "January 19, 2025"', () => {
    const result = extractDateFromAriaLabel('January 19, 2025');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(true);
    expect(result!.date.getFullYear()).toBe(2025);
    expect(result!.date.getMonth()).toBe(0);
    expect(result!.date.getDate()).toBe(19);
  });

  it('should extract date from English format "19 January 2025"', () => {
    const result = extractDateFromAriaLabel('19 January 2025');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(true);
    expect(result!.date.getFullYear()).toBe(2025);
  });

  it('should prefer year-info over no-year (when both patterns could match)', () => {
    // 「2025年12月31日 (火)」のような複合パターンで年あり優先
    const result = extractDateFromAriaLabel('2025年12月31日 (火曜日)');
    expect(result!.hasYear).toBe(true);
    expect(result!.date.getFullYear()).toBe(2025);
    expect(result!.date.getMonth()).toBe(11);
    expect(result!.date.getDate()).toBe(31);
  });
});

describe('extractDateFromAriaLabel - 年なし (hasYear: false)', () => {
  it('should extract Japanese date without year, use current year', () => {
    const result = extractDateFromAriaLabel('5月 18日 (月曜日)');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(false);
    expect(result!.date.getFullYear()).toBe(new Date().getFullYear());
    expect(result!.date.getMonth()).toBe(4); // May
    expect(result!.date.getDate()).toBe(18);
  });

  it('should match Japanese date with concatenated spacing', () => {
    const result = extractDateFromAriaLabel('11月16日');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(false);
    expect(result!.date.getMonth()).toBe(10); // November
    expect(result!.date.getDate()).toBe(16);
  });

  it('should handle "今日" suffix in aria-label', () => {
    const result = extractDateFromAriaLabel('5月 22日 (金曜日)、今日');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(false);
    expect(result!.date.getMonth()).toBe(4); // May
    expect(result!.date.getDate()).toBe(22);
  });
});

describe('extractDateFromAriaLabel - エッジケース', () => {
  it('should return null for empty string', () => {
    expect(extractDateFromAriaLabel('')).toBeNull();
  });

  it('should return null for unrelated text', () => {
    expect(extractDateFromAriaLabel('Hello World')).toBeNull();
  });
});

describe('extractDateFromText', () => {
  it('should extract from ISO format YYYY-MM-DD (hasYear: true)', () => {
    const result = extractDateFromText('2026-05-18');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(true);
    expect(result!.date.getFullYear()).toBe(2026);
    expect(result!.date.getMonth()).toBe(4);
    expect(result!.date.getDate()).toBe(18);
  });

  it('should extract from YYYY/MM/DD format (hasYear: true)', () => {
    const result = extractDateFromText('2026/05/18');
    expect(result!.hasYear).toBe(true);
    expect(result!.date.getFullYear()).toBe(2026);
  });

  it('should extract Japanese date format (hasYear: false)', () => {
    const result = extractDateFromText('11月20日 - 何かの予定');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(false);
    expect(result!.date.getMonth()).toBe(10);
    expect(result!.date.getDate()).toBe(20);
  });

  it('should extract English month name (hasYear: false)', () => {
    const result = extractDateFromText('Jan 15 - Meeting');
    expect(result).not.toBeNull();
    expect(result!.hasYear).toBe(false);
    expect(result!.date.getMonth()).toBe(0);
    expect(result!.date.getDate()).toBe(15);
  });

  it('should handle full English month name', () => {
    const result = extractDateFromText('November 20');
    expect(result!.date.getMonth()).toBe(10);
    expect(result!.date.getDate()).toBe(20);
  });

  it('should return null for empty string', () => {
    expect(extractDateFromText('')).toBeNull();
  });

  it('should return null for non-matching text', () => {
    expect(extractDateFromText('foobar')).toBeNull();
  });
});
