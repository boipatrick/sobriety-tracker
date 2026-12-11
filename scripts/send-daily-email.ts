const DAILY_NOTES: string[] = [
  'You only have to stay present for the hour you are in.',
  'Quiet progress still counts, even on ordinary days.',
  'You do not have to solve everything today to keep moving forward.',
  'Rest is part of recovery, not a break from it.',
  'Notice how much clearer the small moments feel.',
  'Your pace belongs to you. Slow and steady is still steady.',
  'Let today be simple: breathe, eat, rest, begin again.',
  'Every hard moment you sit through makes the next one less loud.',
  'Nothing about yesterday gets to decide how gentle you are with yourself today.',
  'Showing up for yourself when nobody is watching is real strength.',
  'Cravings rise and fall like weather. You only need to wait out the squall.',
  'You are allowed to take life one honest conversation at a time.',
  'Even a quiet day with no big breakthroughs is a day you kept your word to yourself.',
  'Give yourself credit for every urge you chose not to follow.',
  'Healing rarely looks dramatic from the inside. Trust the accumulation.',
  'Step away from the noise for five minutes if the day feels heavy.',
  'You are building a life you do not need to numb out from.',
  'Be patient with your energy while your mind and body recalibrate.',
  'Ask for support before you feel like you are out of options.',
  'Today does not need to be inspiring. It just needs to be yours.',
  'Your future self is already grateful for the quiet choices you make right now.',
  'Feeling things clearly can be uncomfortable at first. It also means you are here.',
  'Take a breath before reacting. Space between an urge and a choice is freedom.',
  'You have survived every difficult day up to this one.',
  'Keep your promises small and keep them honestly.',
  'Growth happens in the unglamorous hours between milestones.',
  'You do not have to carry next month today.',
  'Kindness toward yourself is practical, not indulgent.',
  'Notice one thing today that went a little easier than last month.',
  'Stay close to what keeps you grounded.',
  'One clear morning is worth more than any perfection.',
  'You are allowed to outgrow habits that used to feel like survival.',
  'Boredom is often just calm before you get used to it.',
  'Drink a glass of water and change rooms if a moment feels stuck.',
  'You do not owe anyone a dramatic story. Quiet consistency is enough.',
  'The urge is loud because it is losing its hold, not because you are weak.',
  'Sleep, food, and fresh air fix more rough afternoons than willpower alone.',
  'Let uncomfortable feelings pass through without turning them into instructions.',
  'Every evening you finish clear-headed adds real weight to your self-trust.',
  'You can pause a conversation, step outside, and protect your peace.',
  'Not every thought deserves your belief. Some are just tired noise.',
  'What feels ordinary today used to feel impossible.',
  'Protect your mornings. They set the tone for everything after.',
  'Do the next small right thing, even if it is just making tea.',
  'Recovery is built in moments nobody else will ever clap for.',
  'If today feels slow, let it be slow.',
  'You are learning how to be uncomfortable without reaching for an escape.',
  'Check in with your body before you judge your mood.',
  'Hungry, angry, lonely, or tired is worth checking before anything else.',
  'You are not starting from scratch on hard days. You are standing on everything you learned.',
  'Keep the environment around you slightly kinder than your inner critic.',
  'A walk around the block changes more than sitting in your own head.',
  'Notice what actually helps you settle down, and keep more of that close.',
  'You do not have to win the whole week before noon.',
  'Let today be imperfect and still sober.',
  'Silence can feel strange at first when you are used to static.',
  'Your word to yourself becomes more believable every time you keep it.',
  'Leave rooms, apps, or conversations early if they pull you off balance.',
  'Courage sometimes looks like going to bed at a reasonable hour.',
  'Pay attention to what drains you and what quietly restores you.',
  'A craving is a request for relief, not a command.',
  'You are allowed to say no without a long explanation.',
  'Small routines hold you steady when motivation runs thin.',
  'Be honest with one person you trust instead of carrying it alone.',
  'The version of you from six months ago would be amazed at how far you have come.',
  'Even ten minutes of patience can outlast the sharpest urge.',
  'Do not confuse emotional exhaustion with losing your resolve.',
  'Take things off your plate today if staying steady requires it.',
  'Clear eyes let you actually see what needs care in your life.',
  'You are practicing a new default, and new defaults take repetition.',
  'Celebrate quietly when you handle a trigger better than you used to.',
  'Let go of trying to make up for lost time all at once.',
  'Real relief leaves you feeling lighter afterward, not heavier.',
  'You can begin your afternoon fresh, no matter how the morning felt.',
  'Stay curious about your triggers instead of ashamed of them.',
  'Peace is rarely exciting, and that is what makes it sustainable.',
  'Put down the weight of yesterday so your hands are free for today.',
  'Trust the boring days. They are where real stability takes root.',
  'You deserve a steady mind, not just brief escapes.',
  'When everything feels urgent, slow your breathing first.',
  'Your progress does not vanish when you feel discouraged.',
  'Give your nervous system time to learn that calm is safe.',
  'Reach out before the spiral gets loud.',
  'Choose what helps tomorrow morning feel easier.',
  'You are doing real repair work, even when it feels invisible.',
  'Notice who makes you feel safer and spend more time near them.',
  'A hard twenty minutes does not mean a ruined day.',
  'Keep things simple when your mind gets crowded.',
  'Respect your limits before you hit empty.',
  'Every sober night is an investment in how tomorrow feels.',
  'You are not behind. You are right where honest change happens.',
  'It is okay if all you managed today was staying steady.',
  'Do not negotiate with an urge when you are already exhausted.',
  'Let small joys feel like enough today.',
  'Change the scenery, wash your face, take five slow breaths.',
  'Self-respect grows quietly in the decisions nobody sees.',
  'You do not have to feel ready to do the healthy thing.',
  'Keep returning to what makes your life feel livable.',
  'Today is another chance to treat yourself like someone worth protecting.',
  'Notice the difference between wanting numbness and needing rest.',
  'Hold onto what is working, even if it feels small.',
  'Steady beats intense every single time.',
  'Be as patient with yourself today as you would be with a close friend.',
  'Clear thinking takes time to settle in. Give it room.',
  'You do not have to prove anything to anyone today.',
  'Pay attention to the quiet relief of having nothing to hide.',
  'Let today end gently.',
  'You are allowed to rest before you feel completely finished.',
  'One honest day at a time adds up faster than it feels in the moment.',
  'Stay present for what is actually in front of you.',
  'Your effort matters, especially on the days it feels quiet.',
  'Keep choosing the life you want to wake up inside.',
  'Slow down enough to notice you are already doing it.',
  'There is dignity in simply refusing to give up on yourself.',
  'Meet today with steady hands and no unnecessary pressure.',
  'You can carry less today and still move forward.',
  'Trust that ordinary clear days are building something lasting.',
  'Give yourself credit for staying in the room with your own life.',
  'Nothing real is lost when you choose clarity.',
  'Take care of the basics first, and let the rest wait until tomorrow.',
];

interface TrackerConfig {
  name: string;
  startDate?: string;
  startDateISO?: string;
  checkIns?: string[];
}

function parseScheduleMinutes(scheduleTime: string | undefined): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((scheduleTime || '').trim());
  if (!match) return 20 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getLocalDateParts(
  nowUtc: Date,
  timeZone: string | undefined,
  offsetMinutes: number
): { year: number; month: number; day: number; minutesOfDay: number; dateKey: string } {
  if (timeZone) {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(nowUtc);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value) - 1;
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value) % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value);
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { year, month, day, minutesOfDay: hour * 60 + minute, dateKey };
  }

  const safeOffset = Number.isFinite(offsetMinutes)
    ? Math.max(-840, Math.min(840, Math.trunc(offsetMinutes)))
    : 0;
  const shifted = new Date(nowUtc.getTime() - safeOffset * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, minutesOfDay: hours * 60 + minutes, dateKey };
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
  nowUtc: Date,
  localToday: { year: number; month: number; day: number; minutesOfDay: number; dateKey: string },
  timeZone: string | undefined,
  offsetMinutes: number,
  autoTrackerEnabled: boolean,
  scheduleMinutes: number
): number {
  const start = parseStartYMD(tracker, timeZone, offsetMinutes);
  if (!start) return 0;

  if (tracker.startDateISO) {
    const parsedStart = new Date(tracker.startDateISO);
    if (!Number.isNaN(parsedStart.getTime()) && nowUtc.getTime() < parsedStart.getTime()) {
      return 0;
    }
  }

  const startDayUTC = Date.UTC(start.year, start.month, start.day);
  const endDayUTC = Date.UTC(localToday.year, localToday.month, localToday.day);
  const calendarDaysElapsed = Math.round((endDayUTC - startDayUTC) / 86_400_000);
  if (calendarDaysElapsed < 0) return 0;

  const scheduleMinutesForStart = scheduleMinutes;
  const startMinutes =
    tracker.startDateISO && !Number.isNaN(new Date(tracker.startDateISO).getTime())
      ? getLocalDateParts(new Date(tracker.startDateISO), timeZone, offsetMinutes)
          .minutesOfDay
      : 0;
  const startedAfterScheduleToday =
    calendarDaysElapsed === 0 && startMinutes > scheduleMinutesForStart;

  const reachedAutoTime =
    autoTrackerEnabled &&
    localToday.minutesOfDay >= scheduleMinutes &&
    !startedAfterScheduleToday;
  const checkedInToday =
    reachedAutoTime ||
    (Array.isArray(tracker.checkIns) && tracker.checkIns.includes(localToday.dateKey));

  return Math.max(0, calendarDaysElapsed + (checkedInToday ? 1 : 0));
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
  const autoTrackerEnabled =
    (process.env.AUTO_TRACKER_ENABLED ?? 'true').trim().toLowerCase() !== 'false';
  const scheduleMinutes = parseScheduleMinutes(process.env.SCHEDULE_TIME);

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
    const days = getTrackerDayCount(
      tracker,
      nowUtc,
      local,
      timeZone,
      offsetMinutes,
      autoTrackerEnabled,
      scheduleMinutes
    );
    const dayWord = days === 1 ? 'day' : 'days';
    return `- ${tracker.name.trim()}: ${days} ${dayWord} of abstinence`;
  });

  const leadTracker = trackers[0];
  const leadDays = leadTracker
    ? getTrackerDayCount(
        leadTracker,
        nowUtc,
        local,
        timeZone,
        offsetMinutes,
        autoTrackerEnabled,
        scheduleMinutes
      )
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
