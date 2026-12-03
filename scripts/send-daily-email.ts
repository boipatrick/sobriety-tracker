import { DAILY_NOTES } from '../src/data/dailyNotes.ts';

interface TrackerConfig {
  name: string;
  startDate?: string;
  startDateISO?: string;
}

function getLocalDateParts(
  nowUtc: Date,
  timeZone: string | undefined,
  offsetMinutes: number
): { year: number; month: number; day: number; dateKey: string } {
  if (timeZone) {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(nowUtc);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value) - 1;
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { year, month, day, dateKey };
  }

  const safeOffset = Number.isFinite(offsetMinutes)
    ? Math.max(-840, Math.min(840, Math.trunc(offsetMinutes)))
    : 0;
  const shifted = new Date(nowUtc.getTime() - safeOffset * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dateKey };
}

function parseStartYMD(
  tracker: TrackerConfig,
  timeZone: string | undefined,
  offsetMinutes: number
): { year: number; month: number; day: number } | null {
  if (tracker.startDate && /^\d{4}-\d{2}-\d{2}$/.test(tracker.startDate.trim())) {
    const [y, m, d] = tracker.startDate.trim().split('-').map(Number);
    return { year: y, month: m - 1, day: d };
  }
  if (tracker.startDateISO) {
    const parsed = new Date(tracker.startDateISO);
    if (!Number.isNaN(parsed.getTime())) {
      const local = getLocalDateParts(parsed, timeZone, offsetMinutes);
      return { year: local.year, month: local.month, day: local.day };
    }
  }
  return null;
}

function getTrackerDayCount(
  tracker: TrackerConfig,
  localToday: { year: number; month: number; day: number },
  timeZone: string | undefined,
  offsetMinutes: number
): number {
  const start = parseStartYMD(tracker, timeZone, offsetMinutes);
  if (!start) return 0;

  const startDayUTC = Date.UTC(start.year, start.month, start.day);
  const endDayUTC = Date.UTC(localToday.year, localToday.month, localToday.day);
  const calendarDaysElapsed = Math.round((endDayUTC - startDayUTC) / 86_400_000);
  if (calendarDaysElapsed < 0) return 0;

  return calendarDaysElapsed + 1;
}

function parseJsonArray<T>(raw: string | undefined, fallback: T[]): T[] {
  if (!raw || !raw.trim()) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    throw new Error(`Invalid JSON provided: ${raw}`);
  }
}

async function main() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const recipientEmail = process.env.RECIPIENT_EMAIL?.trim();
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Daymark <onboarding@resend.dev>';
  const userName = process.env.USER_NAME?.trim() || '';
  const timeZone = process.env.TIMEZONE?.trim() || undefined;
  const offsetMinutes = Number(process.env.TIMEZONE_OFFSET_MINUTES ?? '0');

  if (!apiKey) {
    throw new Error('Missing RESEND_API_KEY secret.');
  }
  if (!recipientEmail) {
    throw new Error('Missing RECIPIENT_EMAIL secret.');
  }

  const trackers = parseJsonArray<TrackerConfig>(process.env.TRACKERS_JSON, []).filter(
    (t) => typeof t?.name === 'string' && t.name.trim().length > 0
  );
  const customNotes = parseJsonArray<string>(process.env.CUSTOM_NOTES_JSON, [])
    .filter((n) => typeof n === 'string')
    .map((n) => n.trim())
    .filter(Boolean);

  const nowUtc = new Date();
  const local = getLocalDateParts(nowUtc, timeZone, offsetMinutes);

  const dayIndex = Math.abs(
    Math.floor(Date.UTC(local.year, local.month, local.day) / 86_400_000)
  );
  const dailyNote =
    customNotes.length > 0 && dayIndex % 3 === 0
      ? customNotes[Math.floor(dayIndex / 3) % customNotes.length]
      : DAILY_NOTES[dayIndex % DAILY_NOTES.length];

  const greetingName = userName ? `Hi ${userName},` : 'Hi,';
  const summaryLines = trackers.map((tracker) => {
    const days = getTrackerDayCount(tracker, local, timeZone, offsetMinutes);
    const dayWord = days === 1 ? 'day' : 'days';
    return `- ${tracker.name.trim()}: ${days} ${dayWord} of abstinence`;
  });

  const leadTracker = trackers[0];
  const leadDays = leadTracker
    ? getTrackerDayCount(leadTracker, local, timeZone, offsetMinutes)
    : 0;

  const subject = leadTracker
    ? `Daymark: ${leadDays} ${leadDays === 1 ? 'day' : 'days'} (${leadTracker.name.trim()})`
    : 'Daymark: Daily check-in complete';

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

  if (process.argv.includes('--dry-run')) {
    console.log(JSON.stringify({ to: recipientEmail, subject, text }, null, 2));
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [recipientEmail],
      subject,
      text,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
  };

  if (!response.ok) {
    throw new Error(
      data.message || `Resend failed to send email (${response.status}).`
    );
  }

  console.log(`Daily email sent (${local.dateKey}): ${data.id ?? 'ok'}`);
}

void main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
