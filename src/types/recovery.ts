export type ThemeMode = 'dark' | 'light';

export type AppTab = 'home' | 'milestones' | 'menu';

export type AutoTrackTime = string;

export interface AutoTrackerSettings {
  enabled: boolean;
  scheduleTime: AutoTrackTime;
  enabledSinceISO: string | null;
}

export interface CongratsEmailSettings {
  enabled: boolean;
  optedOut: boolean;
  recipientEmail: string;
  lastSentDateKey: string | null;
}

export interface UserProfile {
  name: string;
  avatarDataUrl: string | null;
}

export interface PastStreak {
  id: string;
  trackerId: string;
  trackerName: string;
  startDateISO: string;
  endDateISO: string;
  lengthDays: number;
  trigger?: string;
  note?: string;
}

export interface QuitTracker {
  id: string;
  name: string;
  startDateISO: string;
  checkIns: string[];
  bestStreakRecorded?: number;
  priorSoberDays?: number;
  acknowledgedMilestone?: number;
}

export interface RecoveryData {
  trackers: QuitTracker[];
  activeTrackerId: string | null;
  theme: ThemeMode;
  profile: UserProfile;
  streakHistory: PastStreak[];
  customNotes: string[];
  autoTracker: AutoTrackerSettings;
  congratsEmail: CongratsEmailSettings;
}

export interface SobrietyMetrics {
  totalDays: number;
  nextMilestone: number;
  progressToNext: number;
  isFutureStart: boolean;
  currentStreak: number;
  bestStreak: number;
  totalSoberDays: number;
}

export interface MilestoneItem {
  days: number;
  label: string;
  reached: boolean;
  dateReachedFormatted: string | null;
  daysToGo: number;
}
