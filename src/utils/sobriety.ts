import { DAILY_NOTES } from '../data/dailyNotes';
import type { MilestoneItem, SobrietyMetrics } from '../types/recovery';
import { getLocalDateKey } from './storage';

export const MILESTONES = [1, 3, 7, 14, 30, 60, 90, 180, 365];

export const QUIT_OPTIONS = [
  'Alcohol',
  'Weed',
  'Cigarettes',
  'Vaping / Nicotine',
  'Opioids',
  'Stimulants',
  'Gambling',
  'Masturbation',
  'Pornography',
  'Social media',
  'Caffeine',
] as const;

export const DEFAULT_START_DATE = '2026-11-01';
export const DEFAULT_START_TIME = '00:00';

export function buildLocalStartDateISO(dateStr: string, timeStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hours, minutes] = timeStr.split(':').map(Number);
  const localDate = new Date(
    year || 2026,
    (month || 11) - 1,
    day || 1,
    hours || 0,
    minutes || 0,
    0,
    0
  );
  return localDate.toISOString();
}

export function extractDateAndTimeParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date: DEFAULT_START_DATE, time: DEFAULT_START_TIME };
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}`,
  };
}

export function getNextMilestone(totalDays: number): number {
  for (let i = 0; i < MILESTONES.length; i++) {
    if (totalDays < MILESTONES[i]) {
      return MILESTONES[i];
    }
  }
  const years = Math.floor(totalDays / 365);
  return (years + 1) * 365;
}

export function formatMilestoneLabel(days: number): string {
  if (days === 1) return '1 day';
  if (days === 365) return '1 year';
  if (days > 365 && days % 365 === 0) return `${days / 365} years`;
  if (days === 540) return '18 months';
  return `${days} days`;
}

function getCalendarDaysBetween(start: Date, end: Date): number {
  const startDayUTC = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endDayUTC = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((endDayUTC - startDayUTC) / 86400000);
}

export function calculateSobrietyMetrics(
  startDateISO: string,
  now: Date = new Date(),
  isCheckedInToday: boolean = false,
  bestStreakRecorded: number = 0,
  priorSoberDays: number = 0
): SobrietyMetrics {
  const start = new Date(startDateISO);
  if (Number.isNaN(start.getTime())) {
    return {
      totalDays: 0,
      nextMilestone: 1,
      progressToNext: 0,
      isFutureStart: false,
      currentStreak: 0,
      bestStreak: bestStreakRecorded,
      totalSoberDays: priorSoberDays,
    };
  }

  const diffMs = now.getTime() - start.getTime();
  const calendarDaysElapsed = getCalendarDaysBetween(start, now);

  if (calendarDaysElapsed < 0 || (calendarDaysElapsed === 0 && diffMs < 0)) {
    return {
      totalDays: 0,
      nextMilestone: 1,
      progressToNext: 0,
      isFutureStart: true,
      currentStreak: 0,
      bestStreak: bestStreakRecorded,
      totalSoberDays: priorSoberDays,
    };
  }

  const totalHours = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60)));

  // Completed calendar days prior to today, plus today once checked in
  const totalDays = Math.max(0, calendarDaysElapsed + (isCheckedInToday ? 1 : 0));

  const nextMilestone = getNextMilestone(totalDays);
  const progressToNext =
    totalDays === 0 && nextMilestone === 1
      ? Math.max(0, Math.min(0.95, totalHours / 24))
      : Math.max(0, Math.min(1, totalDays / nextMilestone));

  const currentStreak = totalDays;
  const bestStreak = Math.max(bestStreakRecorded, currentStreak);
  const totalSoberDays = priorSoberDays + currentStreak;

  return {
    totalDays,
    nextMilestone,
    progressToNext,
    isFutureStart: false,
    currentStreak,
    bestStreak,
    totalSoberDays,
  };
}

export function formatStartDateDisplay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'November 1, 2026';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getDailyEncouragement(
  date: Date = new Date(),
  customNotes: string[] = []
): string {
  const dayIndex = Math.abs(
    Math.floor(
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
    )
  );

  if (customNotes.length > 0 && dayIndex % 3 === 0) {
    const customIndex = Math.floor(dayIndex / 3) % customNotes.length;
    return customNotes[customIndex];
  }

  const index = dayIndex % DAILY_NOTES.length;
  return DAILY_NOTES[index];
}

export function getMilestoneThresholds(totalDays: number): number[] {
  const maxYears = Math.max(2, Math.floor(totalDays / 365) + 2);
  const yearly: number[] = [];
  for (let y = 2; y <= maxYears; y++) {
    yearly.push(y * 365);
  }
  return [...MILESTONES, ...yearly];
}

export function getHighestReachedMilestone(totalDays: number): number {
  const thresholds = getMilestoneThresholds(totalDays);
  let highest = 0;
  for (const m of thresholds) {
    if (totalDays >= m) {
      highest = m;
    } else {
      break;
    }
  }
  return highest;
}

export function buildMilestoneList(
  startDateISO: string,
  totalDays: number
): MilestoneItem[] {
  const start = new Date(startDateISO);
  const hasValidStart = !Number.isNaN(start.getTime());
  const thresholds = getMilestoneThresholds(totalDays);

  return thresholds.map((days) => {
    const reached = totalDays >= days;
    let dateReachedFormatted: string | null = null;
    if (reached && hasValidStart) {
      const reachedDate = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + (days - 1)
      );
      dateReachedFormatted = reachedDate.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }

    return {
      days,
      label: formatMilestoneLabel(days),
      reached,
      dateReachedFormatted,
      daysToGo: Math.max(0, days - totalDays),
    };
  });
}

export function getMilestoneMessage(days: number): string {
  if (days === 1) return 'One day. You chose yourself today, and that is where everything begins.';
  if (days === 3) return 'Three days in. The hardest edge of starting is already behind you.';
  if (days === 7) return 'One full week. Seven quiet mornings you kept your promise.';
  if (days === 14) return 'Two weeks. New rhythms are starting to hold.';
  if (days === 30) return 'Thirty days of clarity, built one ordinary hour at a time.';
  if (days === 60) return 'Sixty days. Steady ground beneath your feet.';
  if (days === 90) return 'Ninety days. Ninety proofs that you can sit with discomfort and stay free.';
  if (days === 180) return 'Half a year of showing up with honesty.';
  if (days === 365) return 'One full year. Every season faced with clear eyes.';
  if (days > 365 && days % 365 === 0) {
    const years = days / 365;
    return `${years} years. Quiet, steady, and yours.`;
  }
  return 'Another quiet marker reached. Keep going at your own pace.';
}

export function getTimeGreeting(date: Date = new Date(), name?: string): string {
  const hour = date.getHours();
  let base = 'Good evening';
  if (hour < 12) {
    base = 'Good morning';
  } else if (hour < 17) {
    base = 'Good afternoon';
  }
  const trimmed = name?.trim();
  return trimmed ? `${base}, ${trimmed}` : base;
}

export const SLIP_TRIGGERS = [
  'Stress',
  'Boredom',
  'People',
  'Place',
  'Emotion',
  'Other',
] as const;

export function getTrackerHistoryTotals(
  tracker: { id: string; bestStreakRecorded?: number; priorSoberDays?: number },
  streakHistory: { trackerId: string; lengthDays: number }[]
): { bestPastStreak: number; totalPastDays: number } {
  const matching = streakHistory.filter((entry) => entry.trackerId === tracker.id);
  const bestFromHistory = matching.reduce(
    (max, entry) => Math.max(max, entry.lengthDays),
    0
  );
  const sumFromHistory = matching.reduce(
    (sum, entry) => sum + entry.lengthDays,
    0
  );
  return {
    bestPastStreak: Math.max(tracker.bestStreakRecorded ?? 0, bestFromHistory),
    totalPastDays: Math.max(tracker.priorSoberDays ?? 0, sumFromHistory),
  };
}

export function parseScheduleMinutes(scheduleTime: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(scheduleTime);
  if (!match) return 20 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatScheduleTime(scheduleTime: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(scheduleTime);
  const hours = match ? Number(match[1]) : 20;
  const minutes = match ? Number(match[2]) : 0;
  const d = new Date(2026, 0, 1, hours, minutes, 0, 0);
  return d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function hasReachedAutoTime(
  scheduleTime: string,
  now: Date = new Date()
): boolean {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes >= parseScheduleMinutes(scheduleTime);
}

export function computeAutoCheckInDates(
  trackerStartISO: string,
  enabledSinceISO: string | null,
  scheduleTime: string,
  existingCheckIns: string[],
  now: Date = new Date()
): string[] {
  const trackerStart = new Date(trackerStartISO);
  if (Number.isNaN(trackerStart.getTime())) return existingCheckIns;

  const enabledSince = enabledSinceISO ? new Date(enabledSinceISO) : now;
  const effectiveStart =
    !Number.isNaN(enabledSince.getTime()) && enabledSince > trackerStart
      ? enabledSince
      : trackerStart;

  const cursor = new Date(
    effectiveStart.getFullYear(),
    effectiveStart.getMonth(),
    effectiveStart.getDate()
  );
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const includeToday = hasReachedAutoTime(scheduleTime, now);

  const todayKey = getLocalDateKey(now);
  const trackerStartKey = getLocalDateKey(trackerStart);
  const trackerStartMinutes =
    trackerStart.getHours() * 60 + trackerStart.getMinutes();
  const startedAfterScheduleToday =
    trackerStartKey === todayKey &&
    trackerStartMinutes > parseScheduleMinutes(scheduleTime);

  const merged = new Set(existingCheckIns);

  while (cursor <= todayMidnight) {
    const isToday =
      cursor.getFullYear() === todayMidnight.getFullYear() &&
      cursor.getMonth() === todayMidnight.getMonth() &&
      cursor.getDate() === todayMidnight.getDate();

    if (!isToday || (includeToday && !startedAfterScheduleToday)) {
      merged.add(getLocalDateKey(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return Array.from(merged).sort();
}




