import { describe, it, expect } from 'vitest';
import { roundToInterval, snapToGrid, clampHour, clampMinute } from './time';

describe('roundToInterval', () => {
  it('should round 23 minutes to 15-min interval', () => {
    expect(roundToInterval(23, 15)).toBe(30);
  });

  it('should round 7 minutes to nearest 15-min', () => {
    expect(roundToInterval(7, 15)).toBe(0);
  });

  it('should round 8 minutes to 15', () => {
    expect(roundToInterval(8, 15)).toBe(15);
  });

  it('should round exactly to interval boundary', () => {
    expect(roundToInterval(15, 15)).toBe(15);
    expect(roundToInterval(30, 15)).toBe(30);
  });

  it('should handle zero', () => {
    expect(roundToInterval(0, 15)).toBe(0);
  });
});

describe('snapToGrid', () => {
  it('should snap to 15-minute grid (using CONFIG.SNAP_MINUTES = 15)', () => {
    expect(snapToGrid(0)).toBe(0);
    expect(snapToGrid(7)).toBe(0);
    expect(snapToGrid(8)).toBe(15);
    expect(snapToGrid(15)).toBe(15);
    expect(snapToGrid(22)).toBe(15);
    expect(snapToGrid(23)).toBe(30);
    expect(snapToGrid(60)).toBe(60);
  });
});

describe('clampHour', () => {
  it('should clamp to 0 when below range', () => {
    expect(clampHour(-1)).toBe(0);
    expect(clampHour(-100)).toBe(0);
  });

  it('should clamp to 23 when above range', () => {
    expect(clampHour(24)).toBe(23);
    expect(clampHour(100)).toBe(23);
  });

  it('should keep valid values', () => {
    expect(clampHour(0)).toBe(0);
    expect(clampHour(12)).toBe(12);
    expect(clampHour(23)).toBe(23);
  });
});

describe('clampMinute', () => {
  it('should clamp to 0 when below range', () => {
    expect(clampMinute(-1)).toBe(0);
  });

  it('should clamp to 59 when above range', () => {
    expect(clampMinute(60)).toBe(59);
    expect(clampMinute(100)).toBe(59);
  });

  it('should keep valid values', () => {
    expect(clampMinute(0)).toBe(0);
    expect(clampMinute(30)).toBe(30);
    expect(clampMinute(59)).toBe(59);
  });
});
