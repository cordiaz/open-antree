import { describe, expect, it } from 'vitest';
import {
  estimateWaitMinutes,
  remainingMinutes,
  serviceMinutes,
} from './wait-estimate.js';

describe('wait estimate', () => {
  it('is the sum of everyone ahead with one counter', () => {
    expect(
      estimateWaitMinutes({ counters: 1, busy: [], ahead: [10, 10, 30] }),
    ).toBe(50);
  });

  it('shares the line between counters', () => {
    // Four tables, eight people ahead of an hour each: two rounds.
    expect(
      estimateWaitMinutes({ counters: 4, busy: [], ahead: Array(8).fill(60) }),
    ).toBe(120);
    // Fewer people ahead than free counters: no wait.
    expect(
      estimateWaitMinutes({ counters: 3, busy: [], ahead: [15, 15] }),
    ).toBe(0);
  });

  it('waits for the first busy counter to free up', () => {
    expect(
      estimateWaitMinutes({ counters: 2, busy: [40, 10], ahead: [] }),
    ).toBe(10);
    // The next ticket goes to the counter free at 10, then this one waits
    // until the other frees at 25.
    expect(
      estimateWaitMinutes({ counters: 2, busy: [25, 10], ahead: [30] }),
    ).toBe(25);
  });

  it('treats a branch without counters as having one', () => {
    expect(estimateWaitMinutes({ counters: 0, busy: [], ahead: [10] })).toBe(
      10,
    );
  });

  it('rounds partial minutes up', () => {
    expect(estimateWaitMinutes({ counters: 1, busy: [4.2], ahead: [] })).toBe(
      5,
    );
  });

  it('uses a fixed session length over the average', () => {
    expect(serviceMinutes({ avgServiceMinutes: 15, sessionMinutes: 60 })).toBe(
      60,
    );
    expect(
      serviceMinutes({ avgServiceMinutes: 15, sessionMinutes: null }),
    ).toBe(15);
  });

  it('counts down the time left once service starts', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    expect(remainingMinutes(60, null, now)).toBe(60);
    expect(remainingMinutes(60, new Date('2026-12-11T09:20:00Z'), now)).toBe(
      20,
    );
    // Running over: the counter could free up any moment.
    expect(remainingMinutes(60, new Date('2026-12-11T08:00:00Z'), now)).toBe(0);
  });
});
