import type { RecoveryData } from '../types/recovery';

export interface EmailServiceStatus {
  configured: boolean;
}

export interface BackendScheduleStatus {
  synced: boolean;
  lastSentDateKey: string | null;
  updatedAtISO?: string | null;
  trackers?: Array<{
    id: string;
    name: string;
    startDateISO: string;
    checkIns: string[];
  }>;
  customNotes?: string[];
  scheduleTime?: string;
  autoTrackerEnabled?: boolean;
  userName?: string;
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export async function fetchEmailServiceStatus(): Promise<EmailServiceStatus> {
  try {
    const res = await fetch('/api/email/status');
    if (!res.ok) return { configured: false };
    return (await res.json()) as EmailServiceStatus;
  } catch {
    return { configured: false };
  }
}

export async function fetchBackendScheduleStatus(
  idToken: string
): Promise<BackendScheduleStatus> {
  try {
    const res = await fetch('/api/email/schedule', {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return { synced: false, lastSentDateKey: null };
    return (await res.json()) as BackendScheduleStatus;
  } catch {
    return { synced: false, lastSentDateKey: null };
  }
}

export async function syncBackendEmailSchedule(
  idToken: string,
  data: RecoveryData
): Promise<BackendScheduleStatus> {
  const res = await fetch('/api/email/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      recipientEmail: data.congratsEmail.recipientEmail.trim(),
      userName: data.profile.name.trim(),
      enabled: data.congratsEmail.enabled && !data.congratsEmail.optedOut,
      optedOut: data.congratsEmail.optedOut,
      scheduleTime: data.autoTracker.scheduleTime,
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
      autoTrackerEnabled: data.autoTracker.enabled,
      lastSentDateKey: data.congratsEmail.lastSentDateKey,
      customNotes: data.customNotes.slice(0, 100),
      trackers: data.trackers.slice(0, 25).map((t) => ({
        id: t.id,
        name: t.name,
        startDateISO: t.startDateISO,
        checkIns: t.checkIns.slice(-60),
      })),
    }),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Could not sync email schedule.');
  }

  return (await res.json()) as BackendScheduleStatus;
}

export async function sendResendCongratsNow(
  idToken: string,
  data: RecoveryData
): Promise<{ ok: boolean; sentDateKey: string }> {
  const res = await fetch('/api/email/send-now', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      recipientEmail: data.congratsEmail.recipientEmail.trim(),
      userName: data.profile.name.trim(),
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
      scheduleTime: data.autoTracker.scheduleTime,
      autoTrackerEnabled: data.autoTracker.enabled,
      customNotes: data.customNotes.slice(0, 100),
      trackers: data.trackers.slice(0, 25).map((t) => ({
        id: t.id,
        name: t.name,
        startDateISO: t.startDateISO,
        checkIns: t.checkIns.slice(-60),
      })),
    }),
  });

  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    sentDateKey?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(body.error || 'Failed to send email via Resend.');
  }

  return {
    ok: Boolean(body.ok),
    sentDateKey: body.sentDateKey || '',
  };
}

export async function sendSlipEncouragementEmail(
  idToken: string,
  params: {
    recipientEmail: string;
    data: RecoveryData;
    trackerName: string;
    previousStreakDays: number;
    totalPriorSoberDays: number;
    trigger?: string;
    note?: string;
    otherTrackers: RecoveryData['trackers'];
  }
): Promise<void> {
  const res = await fetch('/api/email/send-slip-encouragement', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      recipientEmail: params.recipientEmail.trim(),
      userName: params.data.profile.name.trim(),
      trackerName: params.trackerName,
      previousStreakDays: params.previousStreakDays,
      totalPriorSoberDays: params.totalPriorSoberDays,
      trigger: params.trigger,
      note: params.note,
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
      scheduleTime: params.data.autoTracker.scheduleTime,
      autoTrackerEnabled: params.data.autoTracker.enabled,
      customNotes: params.data.customNotes.slice(0, 100),
      otherTrackers: params.otherTrackers.slice(0, 25).map((t) => ({
        id: t.id,
        name: t.name,
        startDateISO: t.startDateISO,
        checkIns: t.checkIns.slice(-60),
      })),
    }),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Could not send slip encouragement email.');
  }
}
