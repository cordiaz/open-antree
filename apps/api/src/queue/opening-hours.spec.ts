import { describe, expect, it } from 'vitest';
import { formatHours, isOpen, minuteOfDay } from './opening-hours.js';

const JAKARTA = 'Asia/Jakarta';
// 2026-12-04 at the given Jakarta (UTC+7) time.
const at = (time: string) => new Date(`2026-12-04T${time}:00+07:00`);

describe('opening hours', () => {
  it('reads the minute of the day in the tenant timezone', () => {
    expect(minuteOfDay(JAKARTA, at('06:30'))).toBe(390);
    expect(minuteOfDay('Asia/Jayapura', at('23:30'))).toBe(90);
  });

  it('is always open without hours', () => {
    expect(isOpen(null, JAKARTA, at('03:00'))).toBe(true);
  });

  it('opens at opensAt and takes the last order at closesAt', () => {
    const hours = { opensAt: '06:00', closesAt: '22:00' };
    expect(isOpen(hours, JAKARTA, at('05:59'))).toBe(false);
    expect(isOpen(hours, JAKARTA, at('06:00'))).toBe(true);
    expect(isOpen(hours, JAKARTA, at('22:00'))).toBe(true);
    expect(isOpen(hours, JAKARTA, new Date('2026-12-04T22:00:59+07:00'))).toBe(
      true,
    );
    expect(isOpen(hours, JAKARTA, at('22:01'))).toBe(false);
  });

  it('runs past midnight when closing comes before opening', () => {
    const hours = { opensAt: '18:00', closesAt: '02:00' };
    expect(isOpen(hours, JAKARTA, at('17:59'))).toBe(false);
    expect(isOpen(hours, JAKARTA, at('23:00'))).toBe(true);
    expect(isOpen(hours, JAKARTA, at('01:30'))).toBe(true);
    expect(isOpen(hours, JAKARTA, at('02:01'))).toBe(false);
  });

  it('formats hours the Indonesian way', () => {
    expect(formatHours({ opensAt: '06:00', closesAt: '22:00' })).toBe(
      '06.00-22.00',
    );
  });
});
