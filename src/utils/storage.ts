import type {
  AutoTrackerSettings,
  CongratsEmailSettings,
  PastStreak,
  QuitTracker,
  RecoveryData,
  ThemeMode,
  UserProfile,
} from '../types/recovery';

const STORAGE_KEY = 'daymark_data';
const UPDATED_AT_KEY = 'daymark_updated_at';

const DEFAULT_PROFILE: UserProfile = {
  name: '',
  avatarDataUrl: null,
};

const DEFAULT_AUTO_TRACKER: AutoTrackerSettings = {
  enabled: false,
  scheduleTime: '20:00',
  enabledSinceISO: null,
};

const DEFAULT_CONGRATS_EMAIL: CongratsEmailSettings = {
  enabled: false,
  optedOut: false,
  recipientEmail: '',
  lastSentDateKey: null,
};

const DEFAULT_DATA: RecoveryData = {
  trackers: [],
  activeTrackerId: null,
  theme: 'dark',
  profile: DEFAULT_PROFILE,
  streakHistory: [],
  customNotes: [],
  autoTracker: DEFAULT_AUTO_TRACKER,
  congratsEmail: DEFAULT_CONGRATS_EMAIL,
};

interface LegacyRecoveryData {
  startDateISO?: unknown;
  checkIns?: unknown;
  theme?: unknown;
  trackers?: unknown;
  activeTrackerId?: unknown;
  profile?: unknown;
  streakHistory?: unknown;
  customNotes?: unknown;
  autoTracker?: unknown;
  congratsEmail?: unknown;
}

export function createTrackerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tracker_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function parseProfile(rawProfile: unknown): UserProfile {
  if (!rawProfile || typeof rawProfile !== 'object') {
    return DEFAULT_PROFILE;
  }
  const p = rawProfile as Partial<UserProfile>;
  return {
    name: typeof p.name === 'string' ? p.name : '',
    avatarDataUrl: typeof p.avatarDataUrl === 'string' ? p.avatarDataUrl : null,
  };
}

function parseStreakHistory(rawHistory: unknown): PastStreak[] {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .filter(
      (item): item is PastStreak =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as PastStreak).id === 'string' &&
        typeof (item as PastStreak).trackerId === 'string' &&
        typeof (item as PastStreak).trackerName === 'string' &&
        typeof (item as PastStreak).startDateISO === 'string' &&
        typeof (item as PastStreak).endDateISO === 'string' &&
        typeof (item as PastStreak).lengthDays === 'number'
    )
    .map((item) => ({
      id: item.id,
      trackerId: item.trackerId,
      trackerName: item.trackerName,
      startDateISO: item.startDateISO,
      endDateISO: item.endDateISO,
      lengthDays: Math.max(0, Math.floor(item.lengthDays)),
      trigger: typeof item.trigger === 'string' ? item.trigger : undefined,
      note: typeof item.note === 'string' ? item.note : undefined,
    }));
}

function parseCustomNotes(rawNotes: unknown): string[] {
  if (!Array.isArray(rawNotes)) return [];
  return rawNotes
    .filter((n): n is string => typeof n === 'string')
    .map((n) => n.trim())
    .filter(Boolean);
}

function isValidTimeString(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(value);
}

function parseAutoTracker(rawAuto: unknown): AutoTrackerSettings {
  if (!rawAuto || typeof rawAuto !== 'object') {
    return DEFAULT_AUTO_TRACKER;
  }
  const a = rawAuto as Partial<AutoTrackerSettings>;
  return {
    enabled: Boolean(a.enabled),
    scheduleTime: isValidTimeString(a.scheduleTime)
      ? a.scheduleTime
      : DEFAULT_AUTO_TRACKER.scheduleTime,
    enabledSinceISO: typeof a.enabledSinceISO === 'string' ? a.enabledSinceISO : null,
  };
}

function parseCongratsEmail(rawEmail: unknown): CongratsEmailSettings {
  if (!rawEmail || typeof rawEmail !== 'object') {
    return DEFAULT_CONGRATS_EMAIL;
  }
  const c = rawEmail as Partial<CongratsEmailSettings>;
  return {
    enabled: Boolean(c.enabled),
    optedOut: Boolean(c.optedOut),
    recipientEmail: typeof c.recipientEmail === 'string' ? c.recipientEmail : '',
    lastSentDateKey: typeof c.lastSentDateKey === 'string' ? c.lastSentDateKey : null,
  };
}

export function loadRecoveryData(): RecoveryData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DATA;
    const parsed = JSON.parse(raw) as LegacyRecoveryData;
    const theme: ThemeMode = parsed.theme === 'light' ? 'light' : 'dark';
    const profile = parseProfile(parsed.profile);
    const streakHistory = parseStreakHistory(parsed.streakHistory);
    const customNotes = parseCustomNotes(parsed.customNotes);
    const autoTracker = parseAutoTracker(parsed.autoTracker);
    const congratsEmail = parseCongratsEmail(parsed.congratsEmail);

    // Migrate legacy single-tracker storage if present
    if (!Array.isArray(parsed.trackers) && typeof parsed.startDateISO === 'string') {
      const migratedTracker: QuitTracker = {
        id: 'primary',
        name: 'Recovery',
        startDateISO: parsed.startDateISO,
        checkIns: Array.isArray(parsed.checkIns)
          ? parsed.checkIns.filter((item): item is string => typeof item === 'string')
          : [],
      };
      return {
        trackers: [migratedTracker],
        activeTrackerId: migratedTracker.id,
        theme,
        profile,
        streakHistory,
        customNotes,
        autoTracker,
        congratsEmail,
      };
    }

    const trackers: QuitTracker[] = Array.isArray(parsed.trackers)
      ? parsed.trackers
          .filter(
            (t): t is QuitTracker =>
              Boolean(t) &&
              typeof t === 'object' &&
              typeof (t as QuitTracker).id === 'string' &&
              typeof (t as QuitTracker).name === 'string' &&
              typeof (t as QuitTracker).startDateISO === 'string'
          )
          .map((t) => ({
            id: t.id,
            name: t.name.trim() || 'Recovery',
            startDateISO: t.startDateISO,
            checkIns: Array.isArray(t.checkIns)
              ? t.checkIns.filter((d): d is string => typeof d === 'string')
              : [],
            bestStreakRecorded:
              typeof t.bestStreakRecorded === 'number' ? t.bestStreakRecorded : 0,
            priorSoberDays:
              typeof t.priorSoberDays === 'number' ? t.priorSoberDays : 0,
            acknowledgedMilestone:
              typeof t.acknowledgedMilestone === 'number'
                ? t.acknowledgedMilestone
                : undefined,
          }))
      : [];

    const activeId =
      typeof parsed.activeTrackerId === 'string' &&
      trackers.some((t) => t.id === parsed.activeTrackerId)
        ? parsed.activeTrackerId
        : trackers[0]?.id ?? null;

    return {
      trackers,
      activeTrackerId: activeId,
      theme,
      profile,
      streakHistory,
      customNotes,
      autoTracker,
      congratsEmail,
    };
  } catch {
    return DEFAULT_DATA;
  }
}

export function saveRecoveryData(data: RecoveryData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getLocalUpdatedAtMs(): number {
  try {
    const raw = localStorage.getItem(UPDATED_AT_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveLocalUpdatedAtMs(timestampMs: number): void {
  try {
    localStorage.setItem(UPDATED_AT_KEY, String(Math.max(0, Math.trunc(timestampMs))));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function applyThemeToDocument(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', theme === 'dark' ? '#000000' : '#ffffff');
  }
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function resizeAvatarImage(file: File, size: number = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
