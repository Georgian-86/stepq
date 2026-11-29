// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  billingStage,
  dayName,
  dueJobs,
  istDateTime,
  pickMilestone,
  underCap,
  weekLabel,
  winBackBucket,
} from './lifecycle';

/** A time in India (UTC+5:30) on a given date. */
const ist = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+05:30`);

describe('member email schedule', () => {
  it('runs each job only in its window, India time', () => {
    // 2026-11-30 is a Monday.
    expect(dueJobs(ist('2026-11-30', '08:30'))).toEqual(
      expect.arrayContaining(['welcome', 'weeklySummary', 'milestone']),
    );
    expect(dueJobs(ist('2026-12-01', '08:30'))).not.toContain('weeklySummary');
    expect(dueJobs(ist('2026-12-01', '19:00'))).toEqual(
      expect.arrayContaining(['connectSteps', 'findFriends', 'winBack', 'friendRequest']),
    );
    // At night only account emails go out.
    const night = dueJobs(ist('2026-12-01', '23:30'));
    expect(night).toEqual(['accountDeleted', 'welcome', 'planChanges']);
  });

  it('formats weeks, days and times for India', () => {
    expect(weekLabel('2026-11-23')).toBe('23 – 29 Nov 2026');
    expect(weekLabel('2026-10-27')).toBe('27 Oct – 2 Nov 2026');
    expect(weekLabel('2026-12-28')).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(dayName('2026-11-29')).toBe('Sunday');
    expect(istDateTime(new Date('2026-11-28T16:11:00Z'))).toBe('28 Nov 2026, 9:41 pm IST');
  });

  it('picks one milestone: streaks, then totals, then the first 10K day', () => {
    const base = {
      yesterday: 9000,
      bestBefore: 12000,
      totalThroughYesterday: 50_000,
      totalBefore: 41_000,
      streak: 3,
    };
    expect(pickMilestone(base)).toBeNull();
    expect(pickMilestone({ ...base, streak: 30 })).toEqual({ kind: 'streak', value: 30 });
    expect(pickMilestone({ ...base, totalThroughYesterday: 100_500, totalBefore: 99_000 })).toEqual(
      {
        kind: 'lifetime',
        value: 100_000,
      },
    );
    expect(pickMilestone({ ...base, yesterday: 10_200, bestBefore: 9_800 })).toEqual({
      kind: 'first10k',
      value: 10_000,
    });
  });

  it('billing stages, win-back buckets and the frequency cap', () => {
    expect([0, 2, 3, 6, 7, 9].map(billingStage)).toEqual(['d0', 'd0', 'd3', 'd3', 'd7', 'd7']);
    expect([13, 14, 16, 17, 30, 33].map(winBackBucket)).toEqual([null, 14, 14, null, 30, null]);
    expect(underCap(undefined)).toBe(true);
    expect(underCap({ day: 1, week: 1 })).toBe(false);
    expect(underCap({ day: 0, week: 3 })).toBe(false);
    expect(underCap({ day: 0, week: 2 })).toBe(true);
  });
});
