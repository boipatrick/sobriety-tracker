import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  type User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { RecoveryData, ThemeMode } from '../types/recovery';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isQuotaOrBackoffError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  return (
    code === 'resource-exhausted' ||
    code === 'unavailable' ||
    message.includes('resource-exhausted') ||
    message.includes('exceeded their maximum bandwidth')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function initFirebaseAuth(onUserChange: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    onUserChange(user);
  });
}

export async function signInWithGoogleAccount(): Promise<User | null> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user ?? null;
}

export async function signOutGoogleAccount(): Promise<void> {
  await auth.signOut();
}

export type SanitizedRecoveryPayload = ReturnType<typeof sanitizeRecoveryPayload>;

export function sanitizeRecoveryPayload(data: RecoveryData) {
  const scheduleTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(
    data.autoTracker.scheduleTime
  )
    ? data.autoTracker.scheduleTime
    : '20:00';

  const avatar =
    data.profile.avatarDataUrl && data.profile.avatarDataUrl.length <= 150000
      ? data.profile.avatarDataUrl
      : '';

  return {
    theme: (data.theme === 'light' ? 'light' : 'dark') as ThemeMode,
    activeTrackerId: (data.activeTrackerId ?? '').slice(0, 128),
    profileName: data.profile.name.trim().slice(0, 32),
    avatarDataUrl: avatar,
    autoTracker: {
      enabled: Boolean(data.autoTracker.enabled),
      scheduleTime,
      enabledSinceISO: (data.autoTracker.enabledSinceISO ?? '').slice(0, 40),
    },
    congratsEmail: {
      enabled: Boolean(data.congratsEmail.enabled),
      optedOut: Boolean(data.congratsEmail.optedOut),
      recipientEmail: data.congratsEmail.recipientEmail.trim().slice(0, 254),
      lastSentDateKey: (data.congratsEmail.lastSentDateKey ?? '').slice(0, 16),
    },
    trackers: data.trackers.slice(0, 25).map((t) => ({
      id: t.id.slice(0, 128),
      name: t.name.trim().slice(0, 80) || 'Recovery',
      startDateISO: t.startDateISO.slice(0, 40),
      checkIns: Array.isArray(t.checkIns) ? t.checkIns.slice(-1500) : [],
      bestStreakRecorded: t.bestStreakRecorded ?? 0,
      priorSoberDays: t.priorSoberDays ?? 0,
      acknowledgedMilestone: t.acknowledgedMilestone ?? 0,
    })),
    streakHistory: data.streakHistory.slice(-200).map((entry) => ({
      id: entry.id.slice(0, 128),
      trackerId: entry.trackerId.slice(0, 128),
      trackerName: entry.trackerName.slice(0, 80),
      startDateISO: entry.startDateISO.slice(0, 40),
      endDateISO: entry.endDateISO.slice(0, 40),
      lengthDays: Math.max(0, Math.floor(entry.lengthDays)),
      trigger: (entry.trigger ?? '').slice(0, 60),
      note: (entry.note ?? '').slice(0, 300),
    })),
    customNotes: data.customNotes
      .slice(0, 100)
      .map((n) => n.trim().slice(0, 240))
      .filter(Boolean),
  };
}

export function getCloudSyncSignature(data: RecoveryData): string {
  const sanitized = sanitizeRecoveryPayload(data);
  const { activeTrackerId: _ignored, ...rest } = sanitized;
  return JSON.stringify(rest);
}

function docToRecoveryData(raw: Record<string, unknown>): RecoveryData | null {
  if (!raw || typeof raw !== 'object') return null;
  const auto = (raw.autoTracker ?? {}) as Record<string, unknown>;
  const email = (raw.congratsEmail ?? {}) as Record<string, unknown>;
  const trackersRaw = Array.isArray(raw.trackers) ? raw.trackers : [];
  const historyRaw = Array.isArray(raw.streakHistory) ? raw.streakHistory : [];
  const notesRaw = Array.isArray(raw.customNotes) ? raw.customNotes : [];

  const scheduleTime =
    typeof auto.scheduleTime === 'string' &&
    /^([01]\d|2[0-3]):([0-5]\d)$/.test(auto.scheduleTime)
      ? auto.scheduleTime
      : '20:00';

  const trackers = trackersRaw
    .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === 'object')
    .map((t) => ({
      id: String(t.id ?? ''),
      name: String(t.name ?? 'Recovery'),
      startDateISO: String(t.startDateISO ?? new Date().toISOString()),
      checkIns: Array.isArray(t.checkIns)
        ? t.checkIns.filter((d): d is string => typeof d === 'string')
        : [],
      bestStreakRecorded:
        typeof t.bestStreakRecorded === 'number' ? t.bestStreakRecorded : 0,
      priorSoberDays: typeof t.priorSoberDays === 'number' ? t.priorSoberDays : 0,
      acknowledgedMilestone:
        typeof t.acknowledgedMilestone === 'number'
          ? t.acknowledgedMilestone
          : 0,
    }))
    .filter((t) => t.id.length > 0);

  const activeRaw = typeof raw.activeTrackerId === 'string' ? raw.activeTrackerId : '';
  const activeTrackerId =
    activeRaw && trackers.some((t) => t.id === activeRaw)
      ? activeRaw
      : trackers[0]?.id ?? null;

  return {
    theme: raw.theme === 'light' ? 'light' : 'dark',
    activeTrackerId,
    profile: {
      name: typeof raw.profileName === 'string' ? raw.profileName : '',
      avatarDataUrl:
        typeof raw.avatarDataUrl === 'string' && raw.avatarDataUrl.length > 0
          ? raw.avatarDataUrl
          : null,
    },
    autoTracker: {
      enabled: Boolean(auto.enabled),
      scheduleTime,
      enabledSinceISO:
        typeof auto.enabledSinceISO === 'string' && auto.enabledSinceISO.length > 0
          ? auto.enabledSinceISO
          : null,
    },
    congratsEmail: {
      enabled: Boolean(email.enabled),
      optedOut: Boolean(email.optedOut),
      recipientEmail:
        typeof email.recipientEmail === 'string' ? email.recipientEmail : '',
      lastSentDateKey:
        typeof email.lastSentDateKey === 'string' && email.lastSentDateKey.length > 0
          ? email.lastSentDateKey
          : null,
    },
    trackers,
    streakHistory: historyRaw
      .filter((h): h is Record<string, unknown> => Boolean(h) && typeof h === 'object')
      .map((h) => ({
        id: String(h.id ?? ''),
        trackerId: String(h.trackerId ?? ''),
        trackerName: String(h.trackerName ?? ''),
        startDateISO: String(h.startDateISO ?? ''),
        endDateISO: String(h.endDateISO ?? ''),
        lengthDays: typeof h.lengthDays === 'number' ? h.lengthDays : 0,
        trigger: typeof h.trigger === 'string' && h.trigger ? h.trigger : undefined,
        note: typeof h.note === 'string' && h.note ? h.note : undefined,
      })),
    customNotes: notesRaw.filter((n): n is string => typeof n === 'string' && Boolean(n)),
  };
}

function extractUpdatedAtMs(raw: Record<string, unknown>): number {
  const ts = raw.updatedAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (ts && typeof ts.toMillis === 'function') {
    const ms = ts.toMillis();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (ts && typeof ts.seconds === 'number') {
    return ts.seconds * 1000;
  }
  return 0;
}

export type FirestoreLoadResult =
  | { status: 'ok'; data: RecoveryData | null; updatedAtMs: number }
  | { status: 'throttled' };

export async function loadRecoveryFromFirestore(
  uid: string
): Promise<FirestoreLoadResult> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return { status: 'ok', data: null, updatedAtMs: 0 };
    const raw = snap.data() as Record<string, unknown>;
    return {
      status: 'ok',
      data: docToRecoveryData(raw),
      updatedAtMs: extractUpdatedAtMs(raw),
    };
  } catch (error) {
    if (isQuotaOrBackoffError(error)) {
      return { status: 'throttled' };
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function buildPayloadDiff(
  nextPayload: SanitizedRecoveryPayload,
  prevPayload: SanitizedRecoveryPayload
): Record<string, unknown> {
  const diff: Record<string, unknown> = {};
  const keys: (keyof SanitizedRecoveryPayload)[] = [
    'theme',
    'profileName',
    'avatarDataUrl',
    'autoTracker',
    'congratsEmail',
    'trackers',
    'streakHistory',
    'customNotes',
  ];

  for (const key of keys) {
    if (JSON.stringify(nextPayload[key]) !== JSON.stringify(prevPayload[key])) {
      diff[key] = nextPayload[key];
    }
  }

  return diff;
}

export async function saveRecoveryToFirestore(
  uid: string,
  data: RecoveryData,
  previousPayload: SanitizedRecoveryPayload | null,
  knownDocExists: boolean
): Promise<SanitizedRecoveryPayload | null> {
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  const sanitized = sanitizeRecoveryPayload(data);

  try {
    if (!knownDocExists) {
      const existingSnap = await getDoc(docRef);
      if (!existingSnap.exists()) {
        await setDoc(docRef, {
          uid,
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return sanitized;
      }
    }

    const diff = previousPayload ? buildPayloadDiff(sanitized, previousPayload) : null;
    if (diff && Object.keys(diff).length === 0) {
      return sanitized;
    }

    const updateFields = diff ?? {
      theme: sanitized.theme,
      activeTrackerId: sanitized.activeTrackerId,
      profileName: sanitized.profileName,
      avatarDataUrl: sanitized.avatarDataUrl,
      autoTracker: sanitized.autoTracker,
      congratsEmail: sanitized.congratsEmail,
      trackers: sanitized.trackers,
      streakHistory: sanitized.streakHistory,
      customNotes: sanitized.customNotes,
    };

    await updateDoc(docRef, {
      ...updateFields,
      updatedAt: serverTimestamp(),
    });
    return sanitized;
  } catch (error) {
    if (isQuotaOrBackoffError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeRecoveryFromFirestore(
  uid: string,
  onData: (data: RecoveryData, updatedAtMs: number) => void
) {
  const docRef = doc(db, 'users', uid);
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const raw = snapshot.data() as Record<string, unknown>;
      const parsed = docToRecoveryData(raw);
      if (parsed) {
        onData(parsed, extractUpdatedAtMs(raw));
      }
    },
    (error) => {
      if (isQuotaOrBackoffError(error)) {
        return;
      }
      console.warn('Cloud sync listener paused:', error.message);
    }
  );
}
