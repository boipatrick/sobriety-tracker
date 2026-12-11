import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { type DecodedIdToken, getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { DAILY_NOTES } from './src/data/dailyNotes.ts';

interface SyncedTracker {
  id: string;
  name: string;
  startDateISO: string;
  checkIns: string[];
}

interface SyncedScheduleRecord {
  uid: string;
  recipientEmail: string;
  userName: string;
  enabled: boolean;
  optedOut: boolean;
  scheduleTime: string;
  timezoneOffsetMinutes: number;
  autoTrackerEnabled: boolean;
  lastSentDateKey: string | null;
  lastError: string | null;
  customNotes: string[];
  trackers: SyncedTracker[];
  updatedAtISO: string;
}

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(process.cwd(), 'data');
const SCHEDULES_FILE = path.join(DATA_DIR, 'schedules.json');

const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function isValidScheduleTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(value);
}

function parseScheduleMinutes(scheduleTime: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(scheduleTime);
  if (!match) return 20 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getUserLocalParts(nowUtc: Date, timezoneOffsetMinutes: number) {
  const safeOffset = Number.isFinite(timezoneOffsetMinutes)
    ? Math.max(-840, Math.min(840, Math.trunc(timezoneOffsetMinutes)))
    : 0;
  const shifted = new Date(nowUtc.getTime() - safeOffset * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    shifted,
    year,
    month,
    day,
    minutesOfDay: hours * 60 + minutes,
    dateKey,
  };
}

function getTrackerDayCount(
  tracker: SyncedTracker,
  nowUtc: Date,
  timezoneOffsetMinutes: number,
  autoTrackerEnabled: boolean,
  scheduleTime: string
): number {
  const start = new Date(tracker.startDateISO);
  if (Number.isNaN(start.getTime())) return 0;

  const localNow = getUserLocalParts(nowUtc, timezoneOffsetMinutes);
  const localStart = getUserLocalParts(start, timezoneOffsetMinutes);

  const startDayUTC = Date.UTC(localStart.year, localStart.month, localStart.day);
  const endDayUTC = Date.UTC(localNow.year, localNow.month, localNow.day);
  const calendarDaysElapsed = Math.round((endDayUTC - startDayUTC) / 86_400_000);

  if (calendarDaysElapsed < 0) return 0;
  if (calendarDaysElapsed === 0 && nowUtc.getTime() < start.getTime()) return 0;

  const scheduleMinutes = parseScheduleMinutes(scheduleTime);
  const startedAfterScheduleToday =
    calendarDaysElapsed === 0 && localStart.minutesOfDay > scheduleMinutes;

  const reachedAutoTime =
    autoTrackerEnabled &&
    localNow.minutesOfDay >= scheduleMinutes &&
    !startedAfterScheduleToday;
  const isCheckedToday =
    reachedAutoTime || tracker.checkIns.includes(localNow.dateKey);
  return Math.max(0, calendarDaysElapsed + (isCheckedToday ? 1 : 0));
}

function getDailyNoteForLocalParts(
  year: number,
  month: number,
  day: number,
  customNotes: string[]
): string {
  const dayIndex = Math.abs(Math.floor(Date.UTC(year, month, day) / 86_400_000));
  if (customNotes.length > 0 && dayIndex % 3 === 0) {
    return customNotes[Math.floor(dayIndex / 3) % customNotes.length];
  }
  return DAILY_NOTES[dayIndex % DAILY_NOTES.length];
}

function buildCongratsEmailContent(
  record: Pick<
    SyncedScheduleRecord,
    | 'userName'
    | 'trackers'
    | 'customNotes'
    | 'timezoneOffsetMinutes'
    | 'autoTrackerEnabled'
    | 'scheduleTime'
  >,
  nowUtc: Date = new Date()
) {
  const local = getUserLocalParts(nowUtc, record.timezoneOffsetMinutes);
  const greetingName = record.userName.trim()
    ? `Hi ${record.userName.trim()},`
    : 'Hi,';

  const summaryLines = record.trackers.map((tracker) => {
    const days = getTrackerDayCount(
      tracker,
      nowUtc,
      record.timezoneOffsetMinutes,
      record.autoTrackerEnabled,
      record.scheduleTime
    );
    const dayWord = days === 1 ? 'day' : 'days';
    return `- ${tracker.name}: ${days} ${dayWord} of abstinence`;
  });

  const leadTracker = record.trackers[0];
  const leadDays = leadTracker
    ? getTrackerDayCount(
        leadTracker,
        nowUtc,
        record.timezoneOffsetMinutes,
        record.autoTrackerEnabled,
        record.scheduleTime
      )
    : 0;

  const subject = leadTracker
    ? `Daymark: ${leadDays} ${leadDays === 1 ? 'day' : 'days'} (${leadTracker.name})`
    : 'Daymark: Daily check-in complete';

  const dailyNote = getDailyNoteForLocalParts(
    local.year,
    local.month,
    local.day,
    record.customNotes
  );

  const formattedDate = new Date(
    Date.UTC(local.year, local.month, local.day)
  ).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const text = [
    greetingName,
    '',
    `Congratulations on another clear day (${formattedDate}).`,
    '',
    ...(summaryLines.length > 0
      ? ['Your current progress:', ...summaryLines, '']
      : []),
    `Today's note: "${dailyNote}"`,
    '',
    'Keep going at your own pace.',
    '— Daymark',
  ].join('\n');

  return { subject, text, dateKey: local.dateKey };
}

const SLIP_ENCOURAGEMENT_LINES = [
  'A slip is a moment of data, not a verdict on your character. Breathe, forgive yourself, and protect the next hour.',
  'Everything you practiced before today is still yours. One stumble does not erase the road behind you.',
  'Honesty with yourself is how real change survives rough days. Put yesterday down and keep going gently.',
  'You do not have to win the whole month tonight—just take care of the next small right choice.',
  'Progress is rarely a straight line. Treat yourself with the patience you would offer a close friend.',
];

function buildSlipEncouragementContent(params: {
  userName: string;
  trackerName: string;
  previousStreakDays: number;
  totalPriorSoberDays: number;
  trigger?: string;
  note?: string;
  otherTrackers: SyncedTracker[];
  customNotes: string[];
  timezoneOffsetMinutes: number;
  autoTrackerEnabled: boolean;
  scheduleTime: string;
}) {
  const nowUtc = new Date();
  const local = getUserLocalParts(nowUtc, params.timezoneOffsetMinutes);
  const greetingName = params.userName.trim()
    ? `Hi ${params.userName.trim()},`
    : 'Hi,';

  const prevWord = params.previousStreakDays === 1 ? 'day' : 'days';
  const totalWord = params.totalPriorSoberDays === 1 ? 'day' : 'days';

  const opener =
    params.previousStreakDays > 0
      ? `A slip does not erase the ${params.previousStreakDays} ${prevWord} you built on ${params.trackerName}. Every clear day you lived is permanently yours (${params.totalPriorSoberDays} total clear ${totalWord} saved in your history).`
      : `Thank you for being honest with yourself about ${params.trackerName}. Logging it and starting fresh takes real courage.`;

  const dayIndex = Math.abs(
    Math.floor(Date.UTC(local.year, local.month, local.day) / 86_400_000)
  );
  const slipLine =
    SLIP_ENCOURAGEMENT_LINES[dayIndex % SLIP_ENCOURAGEMENT_LINES.length];
  const dailyNote = getDailyNoteForLocalParts(
    local.year,
    local.month,
    local.day,
    params.customNotes
  );

  const otherLines = params.otherTrackers.map((t) => {
    const days = getTrackerDayCount(
      t,
      nowUtc,
      params.timezoneOffsetMinutes,
      params.autoTrackerEnabled,
      params.scheduleTime
    );
    const word = days === 1 ? 'day' : 'days';
    return `- ${t.name}: ${days} ${word} still going`;
  });

  const reflectionLines: string[] = [];
  if (params.trigger) {
    reflectionLines.push(`What came up: ${params.trigger}`);
  }
  if (params.note) {
    reflectionLines.push(`Your note to yourself: "${params.note}"`);
  }

  const subject = `Daymark: Keep going — starting fresh on ${params.trackerName}`;
  const text = [
    greetingName,
    '',
    opener,
    '',
    slipLine,
    '',
    ...(reflectionLines.length > 0 ? [...reflectionLines, ''] : []),
    ...(otherLines.length > 0
      ? ['Your other streaks remain intact:', ...otherLines, '']
      : []),
    `Today's note: "${dailyNote}"`,
    '',
    'Be gentle with yourself today. One hour at a time.',
    '— Daymark',
  ].join('\n');

  return { subject, text };
}

function readSchedules(): Record<string, SyncedScheduleRecord> {
  try {
    if (!fs.existsSync(SCHEDULES_FILE)) return {};
    const raw = fs.readFileSync(SCHEDULES_FILE, 'utf8');
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw) as Record<string, SyncedScheduleRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSchedules(schedules: Record<string, SyncedScheduleRecord>): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempFile = `${SCHEDULES_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(schedules, null, 2), 'utf8');
  fs.renameSync(tempFile, SCHEDULES_FILE);
}

const lastGitHubSyncHashByUid = new Map<string, string>();

async function upsertGitHubVariable(
  repo: string,
  token: string,
  name: string,
  value: string
): Promise<void> {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const patchRes = await fetch(
    `https://api.github.com/repos/${repo}/actions/variables/${encodeURIComponent(name)}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ name, value }),
    }
  );
  if (patchRes.status === 404) {
    const postRes = await fetch(`https://api.github.com/repos/${repo}/actions/variables`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name, value }),
    });
    if (!postRes.ok) {
      throw new Error(`GitHub variable create failed (${postRes.status})`);
    }
    return;
  }
  if (!patchRes.ok) {
    throw new Error(`GitHub variable update failed (${patchRes.status})`);
  }
}

async function syncGitHubVariables(record: SyncedScheduleRecord): Promise<void> {
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPO?.trim();
  if (!token || !repo || !/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo)) {
    return;
  }

  const trackersPayload = record.trackers.map((t) => {
    const parsed = new Date(t.startDateISO);
    const localDate = Number.isNaN(parsed.getTime())
      ? undefined
      : getUserLocalParts(parsed, record.timezoneOffsetMinutes).dateKey;
    return {
      name: t.name,
      ...(localDate ? { startDate: localDate } : {}),
      startDateISO: t.startDateISO,
      checkIns: t.checkIns.slice(-14),
    };
  });

  const varsToSync: Record<string, string> = {
    USER_NAME: record.userName,
    TIMEZONE_OFFSET_MINUTES: String(record.timezoneOffsetMinutes),
    SCHEDULE_TIME: record.scheduleTime,
    AUTO_TRACKER_ENABLED: String(record.autoTrackerEnabled),
    TRACKERS_JSON: JSON.stringify(trackersPayload),
    CUSTOM_NOTES_JSON: JSON.stringify(record.customNotes),
  };

  const hash = JSON.stringify(varsToSync);
  if (lastGitHubSyncHashByUid.get(record.uid) === hash) {
    return;
  }
  lastGitHubSyncHashByUid.set(record.uid, hash);

  try {
    await Promise.all(
      Object.entries(varsToSync).map(([name, value]) =>
        upsertGitHubVariable(repo, token, name, value)
      )
    );
  } catch (err) {
    lastGitHubSyncHashByUid.delete(record.uid);
    console.error(
      'GitHub variable sync skipped:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ id: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'RESEND_API_KEY is not configured yet. Add it in Secrets to send emails.'
    );
  }

  const from =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Daymark <onboarding@resend.dev>';

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: params.subject,
      text: params.text,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
    name?: string;
  };

  if (!response.ok) {
    throw new Error(
      data.message || `Resend failed to send email (${response.status}).`
    );
  }

  return { id: data.id || '' };
}

let isProcessingDueEmails = false;

async function processDueEmails(): Promise<{
  checked: number;
  sent: number;
  errors: number;
}> {
  if (isProcessingDueEmails) {
    return { checked: 0, sent: 0, errors: 0 };
  }
  if (!process.env.RESEND_API_KEY?.trim()) {
    return { checked: 0, sent: 0, errors: 0 };
  }

  isProcessingDueEmails = true;
  let checked = 0;
  let sent = 0;
  let errors = 0;

  try {
    const schedules = readSchedules();
    const entries = Object.values(schedules);
    const nowUtc = new Date();
    let changed = false;

    for (const record of entries) {
      if (!record.enabled || record.optedOut || !isValidEmail(record.recipientEmail)) {
        continue;
      }

      checked += 1;
      const local = getUserLocalParts(nowUtc, record.timezoneOffsetMinutes);
      if (record.lastSentDateKey === local.dateKey) {
        continue;
      }
      if (local.minutesOfDay < parseScheduleMinutes(record.scheduleTime)) {
        continue;
      }

      try {
        const email = buildCongratsEmailContent(record, nowUtc);
        await sendViaResend({
          to: record.recipientEmail,
          subject: email.subject,
          text: email.text,
        });
        schedules[record.uid] = {
          ...record,
          lastSentDateKey: email.dateKey,
          lastError: null,
          updatedAtISO: nowUtc.toISOString(),
        };
        sent += 1;
        changed = true;
      } catch (err) {
        errors += 1;
        schedules[record.uid] = {
          ...record,
          lastError: err instanceof Error ? err.message : 'Email send failed.',
          updatedAtISO: nowUtc.toISOString(),
        };
        changed = true;
      }
    }

    if (changed) {
      writeSchedules(schedules);
    }
  } catch (err) {
    console.error('Scheduled email check error:', err);
  } finally {
    isProcessingDueEmails = false;
  }

  return { checked, sent, errors };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in with Google to sync your schedule.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in token.' });
  }
}

function verifyCronSecret(req: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return false;

  const headerBearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice('Bearer '.length).trim()
    : '';
  const headerCustom =
    typeof req.headers['x-cron-secret'] === 'string'
      ? req.headers['x-cron-secret'].trim()
      : '';
  const candidate = headerBearer || headerCustom;

  if (!candidate) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeTrackers(rawTrackers: unknown): SyncedTracker[] {
  if (!Array.isArray(rawTrackers)) return [];
  return rawTrackers
    .slice(0, 25)
    .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === 'object')
    .map((t) => ({
      id: typeof t.id === 'string' ? t.id.slice(0, 128) : '',
      name:
        typeof t.name === 'string' && t.name.trim()
          ? t.name.trim().slice(0, 80)
          : 'Recovery',
      startDateISO:
        typeof t.startDateISO === 'string'
          ? t.startDateISO.slice(0, 40)
          : new Date().toISOString(),
      checkIns: Array.isArray(t.checkIns)
        ? t.checkIns
            .filter((d): d is string => typeof d === 'string')
            .slice(-60)
        : [],
    }))
    .filter((t) => t.id.length > 0);
}

function sanitizeNotes(rawNotes: unknown): string[] {
  if (!Array.isArray(rawNotes)) return [];
  return rawNotes
    .filter((n): n is string => typeof n === 'string')
    .map((n) => n.trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, 100);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/email/status', (_req, res) => {
    res.json({
      configured: Boolean(process.env.RESEND_API_KEY?.trim()),
    });
  });

  app.get('/api/email/schedule', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const schedules = readSchedules();
    const record = schedules[uid];
    res.json({
      synced: Boolean(record),
      lastSentDateKey: record?.lastSentDateKey ?? null,
      updatedAtISO: record?.updatedAtISO ?? null,
      trackers: record?.trackers ?? [],
      customNotes: record?.customNotes ?? [],
      scheduleTime: record?.scheduleTime ?? null,
      autoTrackerEnabled: record?.autoTrackerEnabled ?? null,
      userName: record?.userName ?? null,
    });
  });

  app.post('/api/email/sync', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const recipientEmail =
      typeof body.recipientEmail === 'string'
        ? body.recipientEmail.trim().slice(0, 254)
        : '';

    if (body.enabled === true && !isValidEmail(recipientEmail)) {
      res.status(400).json({ error: 'Please enter a valid recipient email address.' });
      return;
    }

    const scheduleTime = isValidScheduleTime(body.scheduleTime)
      ? body.scheduleTime
      : '20:00';

    const timezoneOffsetMinutes =
      typeof body.timezoneOffsetMinutes === 'number' &&
      Number.isFinite(body.timezoneOffsetMinutes)
        ? Math.max(-840, Math.min(840, Math.trunc(body.timezoneOffsetMinutes)))
        : 0;

    const schedules = readSchedules();
    const existing = schedules[uid];
    const clientLastSent =
      typeof body.lastSentDateKey === 'string' && body.lastSentDateKey
        ? body.lastSentDateKey.slice(0, 16)
        : null;

    const mergedLastSent =
      existing?.lastSentDateKey && clientLastSent
        ? existing.lastSentDateKey > clientLastSent
          ? existing.lastSentDateKey
          : clientLastSent
        : existing?.lastSentDateKey || clientLastSent;

    const nextRecord: SyncedScheduleRecord = {
      uid,
      recipientEmail,
      userName:
        typeof body.userName === 'string' ? body.userName.trim().slice(0, 32) : '',
      enabled: Boolean(body.enabled) && !Boolean(body.optedOut),
      optedOut: Boolean(body.optedOut),
      scheduleTime,
      timezoneOffsetMinutes,
      autoTrackerEnabled: Boolean(body.autoTrackerEnabled),
      lastSentDateKey: mergedLastSent,
      lastError: existing?.lastError ?? null,
      customNotes: sanitizeNotes(body.customNotes),
      trackers: sanitizeTrackers(body.trackers),
      updatedAtISO: new Date().toISOString(),
    };

    schedules[uid] = nextRecord;
    writeSchedules(schedules);
    void syncGitHubVariables(nextRecord);

    res.json({
      synced: true,
      lastSentDateKey: nextRecord.lastSentDateKey,
    });
  });

  app.post(
    '/api/email/send-now',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const uid = req.user?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const recipientEmail =
        typeof body.recipientEmail === 'string'
          ? body.recipientEmail.trim().slice(0, 254)
          : '';

      if (!isValidEmail(recipientEmail)) {
        res.status(400).json({ error: 'Please enter a valid recipient email address.' });
        return;
      }

      const timezoneOffsetMinutes =
        typeof body.timezoneOffsetMinutes === 'number' &&
        Number.isFinite(body.timezoneOffsetMinutes)
          ? Math.max(-840, Math.min(840, Math.trunc(body.timezoneOffsetMinutes)))
          : 0;

      const scheduleTime = isValidScheduleTime(body.scheduleTime)
        ? body.scheduleTime
        : '20:00';

      const recordDraft: Pick<
        SyncedScheduleRecord,
        | 'userName'
        | 'trackers'
        | 'customNotes'
        | 'timezoneOffsetMinutes'
        | 'autoTrackerEnabled'
        | 'scheduleTime'
      > = {
        userName:
          typeof body.userName === 'string' ? body.userName.trim().slice(0, 32) : '',
        trackers: sanitizeTrackers(body.trackers),
        customNotes: sanitizeNotes(body.customNotes),
        timezoneOffsetMinutes,
        autoTrackerEnabled: Boolean(body.autoTrackerEnabled),
        scheduleTime,
      };

      const nowUtc = new Date();
      const emailContent = buildCongratsEmailContent(recordDraft, nowUtc);

      try {
        const result = await sendViaResend({
          to: recipientEmail,
          subject: emailContent.subject,
          text: emailContent.text,
        });

        const schedules = readSchedules();
        if (schedules[uid]) {
          schedules[uid] = {
            ...schedules[uid],
            lastSentDateKey: emailContent.dateKey,
            lastError: null,
            updatedAtISO: nowUtc.toISOString(),
          };
          writeSchedules(schedules);
        }

        res.json({
          ok: true,
          id: result.id,
          sentDateKey: emailContent.dateKey,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not send email via Resend.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/email/send-slip-encouragement',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const uid = req.user?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const recipientEmail =
        typeof body.recipientEmail === 'string'
          ? body.recipientEmail.trim().slice(0, 254)
          : '';

      if (!isValidEmail(recipientEmail)) {
        res.status(400).json({ error: 'Please enter a valid recipient email address.' });
        return;
      }

      const trackerName =
        typeof body.trackerName === 'string' && body.trackerName.trim()
          ? body.trackerName.trim().slice(0, 80)
          : 'Recovery';

      const previousStreakDays =
        typeof body.previousStreakDays === 'number' &&
        Number.isFinite(body.previousStreakDays)
          ? Math.max(0, Math.floor(body.previousStreakDays))
          : 0;

      const totalPriorSoberDays =
        typeof body.totalPriorSoberDays === 'number' &&
        Number.isFinite(body.totalPriorSoberDays)
          ? Math.max(previousStreakDays, Math.floor(body.totalPriorSoberDays))
          : previousStreakDays;

      const timezoneOffsetMinutes =
        typeof body.timezoneOffsetMinutes === 'number' &&
        Number.isFinite(body.timezoneOffsetMinutes)
          ? Math.max(-840, Math.min(840, Math.trunc(body.timezoneOffsetMinutes)))
          : 0;

      const trigger =
        typeof body.trigger === 'string' && body.trigger.trim()
          ? body.trigger.trim().slice(0, 60)
          : undefined;

      const note =
        typeof body.note === 'string' && body.note.trim()
          ? body.note.trim().slice(0, 300)
          : undefined;

      const emailContent = buildSlipEncouragementContent({
        userName:
          typeof body.userName === 'string' ? body.userName.trim().slice(0, 32) : '',
        trackerName,
        previousStreakDays,
        totalPriorSoberDays,
        trigger,
        note,
        otherTrackers: sanitizeTrackers(body.otherTrackers),
        customNotes: sanitizeNotes(body.customNotes),
        timezoneOffsetMinutes,
        autoTrackerEnabled: Boolean(body.autoTrackerEnabled),
        scheduleTime: isValidScheduleTime(body.scheduleTime)
          ? body.scheduleTime
          : '20:00',
      });

      try {
        const result = await sendViaResend({
          to: recipientEmail,
          subject: emailContent.subject,
          text: emailContent.text,
        });
        res.json({ ok: true, id: result.id });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not send email via Resend.';
        res.status(502).json({ error: message });
      }
    }
  );

  const handleCronTrigger = async (req: Request, res: Response) => {
    if (!process.env.CRON_SECRET?.trim()) {
      res.status(503).json({
        error: 'CRON_SECRET is not configured in Secrets.',
      });
      return;
    }
    if (!verifyCronSecret(req)) {
      res.status(401).json({ error: 'Invalid cron authorization.' });
      return;
    }

    const summary = await processDueEmails();
    res.json({ ok: true, ...summary });
  };

  app.get('/api/cron/send-emails', handleCronTrigger);
  app.post('/api/cron/send-emails', handleCronTrigger);

  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const noop = () => {};
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      })
    );

    app.use((req, res, next) => {
      vitePromise
        .then((vite) => {
          vite.middlewares(req, res, next);
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Daymark server listening on port ${PORT}`);
  });

  setTimeout(() => {
    void processDueEmails();
  }, 5000);
  setInterval(() => {
    void processDueEmails();
  }, 60_000);
}

void startServer().catch((err) => {
  console.error('Failed to start Daymark server:', err);
  process.exit(1);
});
