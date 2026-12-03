import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Mail, RotateCcw, User } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AutoTrackerSettings,
  CongratsEmailSettings,
  PastStreak,
  QuitTracker,
  UserProfile,
} from '../types/recovery';
import { isValidEmail } from '../utils/emailApi';
import {
  calculateSobrietyMetrics,
  formatScheduleTime,
  getDailyEncouragement,
  getTimeGreeting,
  getTrackerHistoryTotals,
} from '../utils/sobriety';
import { getLocalDateKey } from '../utils/storage';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ProgressRing } from './ProgressRing';

interface HomeScreenProps {
  trackers: QuitTracker[];
  activeTracker: QuitTracker;
  streakHistory: PastStreak[];
  customNotes: string[];
  profile: UserProfile;
  autoTracker: AutoTrackerSettings;
  congratsEmail: CongratsEmailSettings;
  isSignedIn: boolean;
  isSigningIn: boolean;
  authError: string | null;
  resendConfigured: boolean;
  isSendingEmailNow: boolean;
  sendEmailError: string | null;
  onSelectTracker: (id: string) => void;
  onToggleCheckInToday: (trackerId: string) => boolean;
  onToggleAutoTracker: () => void;
  onOpenProfile: () => void;
  onOpenSlipScreen: (trackerId: string) => void;
  onGoogleSignIn: () => void;
  onSendEmailNow: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  trackers,
  activeTracker,
  streakHistory,
  customNotes,
  profile,
  autoTracker,
  congratsEmail,
  isSignedIn,
  isSigningIn,
  authError,
  resendConfigured,
  isSendingEmailNow,
  sendEmailError,
  onSelectTracker,
  onToggleCheckInToday,
  onToggleAutoTracker,
  onOpenProfile,
  onOpenSlipScreen,
  onGoogleSignIn,
  onSendEmailNow,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
      }
    };
  }, []);

  const clearPendingAutoAdvance = () => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  };

  const todayKey = getLocalDateKey(now);
  const isCheckedInToday = activeTracker.checkIns.includes(todayKey);
  const { bestPastStreak, totalPastDays } = getTrackerHistoryTotals(
    activeTracker,
    streakHistory
  );
  const metrics = calculateSobrietyMetrics(
    activeTracker.startDateISO,
    now,
    isCheckedInToday,
    bestPastStreak,
    totalPastDays
  );
  const dailyEncouragement = getDailyEncouragement(now, customNotes);
  const greeting = getTimeGreeting(now, profile.name);
  const formattedToday = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const activeIndex = Math.max(
    0,
    trackers.findIndex((t) => t.id === activeTracker.id)
  );
  const hasMultiple = trackers.length > 1;
  const allCheckedInToday = trackers.every((t) => t.checkIns.includes(todayKey));
  const initialLetter = profile.name.trim().charAt(0).toUpperCase();
  const scheduleLabel = formatScheduleTime(autoTracker.scheduleTime);
  const emailSentToday = congratsEmail.lastSentDateKey === todayKey;
  const showEmailAction = congratsEmail.enabled && !congratsEmail.optedOut;
  const hasValidRecipient = isValidEmail(congratsEmail.recipientEmail);

  const navigateToIndex = (nextIndex: number, direction: 1 | -1) => {
    if (!hasMultiple) return;
    clearPendingAutoAdvance();
    const wrapped = (nextIndex + trackers.length) % trackers.length;
    setSlideDirection(direction);
    onSelectTracker(trackers[wrapped].id);
  };

  const handleSelectById = (id: string, targetIndex: number) => {
    if (id === activeTracker.id) return;
    clearPendingAutoAdvance();
    setSlideDirection(targetIndex >= activeIndex ? 1 : -1);
    onSelectTracker(id);
  };

  const handleCheckInClick = () => {
    clearPendingAutoAdvance();
    const wasCheckedIn = isCheckedInToday;
    const triggeredCelebration = onToggleCheckInToday(activeTracker.id);

    if (!wasCheckedIn && hasMultiple && !triggeredCelebration) {
      let nextUnchecked: QuitTracker | undefined;
      for (let offset = 1; offset < trackers.length; offset++) {
        const candidate = trackers[(activeIndex + offset) % trackers.length];
        if (!candidate.checkIns.includes(todayKey)) {
          nextUnchecked = candidate;
          break;
        }
      }

      if (nextUnchecked) {
        const targetId = nextUnchecked.id;
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          setSlideDirection(1);
          onSelectTracker(targetId);
          autoAdvanceTimerRef.current = null;
        }, 550);
      }
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!hasMultiple || touchStartXRef.current === null || touchStartYRef.current === null) {
      return;
    }
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      if (deltaX < 0) {
        navigateToIndex(activeIndex + 1, 1);
      } else {
        navigateToIndex(activeIndex - 1, -1);
      }
    }
  };

  return (
    <div className="min-h-dvh bg-white text-black transition-colors duration-200 dark:bg-black dark:text-white">
      {/* Minimal personalized top bar */}
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur-md dark:border-neutral-900 dark:bg-black/90">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-4 px-5 sm:px-8">
          <p className="truncate text-sm font-semibold tracking-tight text-black dark:text-white sm:text-base">
            {greeting}
          </p>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile in menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] shrink-0"
          >
            <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-neutral-200 bg-neutral-100 transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#141414] dark:hover:border-neutral-600">
              {profile.avatarDataUrl ? (
                <img
                  src={profile.avatarDataUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : initialLetter ? (
                <span className="text-xs font-semibold text-black dark:text-white">
                  {initialLetter}
                </span>
              ) : (
                <User className="h-4 w-4 text-neutral-500 dark:text-neutral-400" aria-hidden="true" />
              )}
            </span>
          </button>
        </div>
      </header>

      {/* Unified single-column calm setup */}
      <main
        className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-xl flex-col justify-center px-5 pb-24 pt-6 sm:px-8 sm:pb-28 sm:pt-10"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="overflow-hidden">
          <AnimatePresence mode="wait" custom={slideDirection}>
            <motion.section
              key={activeTracker.id}
              custom={slideDirection}
              initial={{ opacity: 0, x: slideDirection * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDirection * -40 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center text-center"
            >
              {/* Vice name above the counter */}
              <div className="mb-4 flex w-full max-w-sm items-center justify-center gap-3">
                {hasMultiple && (
                  <button
                    type="button"
                    onClick={() => navigateToIndex(activeIndex - 1, -1)}
                    aria-label="Previous"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}

                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-2xl font-bold tracking-tight text-black dark:text-white sm:text-3xl">
                    {activeTracker.name}
                  </h1>
                  <p className="mt-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    {formattedToday}
                    {hasMultiple && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">
                          {activeIndex + 1} of {trackers.length}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {hasMultiple && (
                  <button
                    type="button"
                    onClick={() => navigateToIndex(activeIndex + 1, 1)}
                    aria-label="Next"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Direct Auto-tracker Toggle above the counter */}
              <div className="mb-6 flex w-full max-w-xs items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 px-4 py-2.5 text-left dark:border-neutral-800 dark:bg-[#0A0A0A]">
                <button
                  type="button"
                  onClick={onOpenProfile}
                  aria-label="Auto-tracker settings in menu"
                  className="min-w-0 flex-1 rounded-lg py-0.5 text-left focus-visible:outline-2 focus-visible:outline-[#FF6B1A]"
                >
                  <p className="text-xs font-semibold text-black dark:text-white">
                    Auto-tracker
                  </p>
                  <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                    {autoTracker.enabled
                      ? `Daily at ${scheduleLabel} · Change`
                      : 'Manual daily check-in'}
                  </p>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoTracker.enabled}
                  aria-label="Toggle auto-tracker"
                  onClick={onToggleAutoTracker}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 before:absolute before:-inset-2 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] ${
                    autoTracker.enabled
                      ? 'border-[#FF6B1A] bg-[#FF6B1A]'
                      : 'border-neutral-300 bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-800'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform duration-200 dark:bg-black ${
                      autoTracker.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Main counter ring */}
              <ProgressRing
                totalDays={metrics.totalDays}
                progress={metrics.progressToNext}
                isFutureStart={metrics.isFutureStart}
              />

              {/* Lifted streak stats right below the counter */}
              <div className="mt-5 grid w-full max-w-md grid-cols-3 divide-x divide-neutral-200 border-y border-neutral-200 py-3.5 dark:divide-neutral-900 dark:border-neutral-900">
                <div className="px-2">
                  <p className="text-lg font-bold tracking-tight text-black tabular-nums dark:text-white sm:text-xl">
                    {metrics.currentStreak}
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 sm:text-xs">
                    Current streak
                  </p>
                </div>

                <div className="px-2">
                  <p className="text-lg font-bold tracking-tight text-black tabular-nums dark:text-white sm:text-xl">
                    {metrics.bestStreak}
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 sm:text-xs">
                    Best streak
                  </p>
                </div>

                <div className="px-2">
                  <p className="text-lg font-bold tracking-tight text-black tabular-nums dark:text-white sm:text-xl">
                    {metrics.totalSoberDays}
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 sm:text-xs">
                    Total sober days
                  </p>
                </div>
              </div>

              {/* Primary Action Area: transitions smoothly when Auto-tracker is toggled */}
              <div className="mt-5 w-full max-w-xs space-y-2.5">
                {autoTracker.enabled ? (
                  <>
                    <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      <Check className="h-3.5 w-3.5 text-[#FF6B1A]" aria-hidden="true" />
                      <span>
                        {isCheckedInToday
                          ? `Auto-checked in today · ${scheduleLabel}`
                          : `Auto check-in set for ${scheduleLabel}`}
                      </span>
                    </div>

                    <motion.button
                      type="button"
                      onClick={() => onOpenSlipScreen(activeTracker.id)}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.12 }}
                      className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-neutral-300 bg-neutral-50 px-6 py-3.5 text-sm font-semibold text-black transition-colors duration-200 hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] dark:border-neutral-800 dark:bg-[#111111] dark:text-white dark:hover:border-neutral-600"
                    >
                      <RotateCcw className="h-4 w-4 text-[#FF6B1A]" aria-hidden="true" />
                      <span>I slipped</span>
                    </motion.button>
                  </>
                ) : (
                  <>
                    <motion.button
                      type="button"
                      onClick={handleCheckInClick}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.12 }}
                      aria-pressed={isCheckedInToday}
                      className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] ${
                        isCheckedInToday
                          ? 'border border-neutral-200 bg-neutral-100 text-black hover:border-neutral-300 dark:border-neutral-800 dark:bg-[#111111] dark:text-white dark:hover:border-neutral-700'
                          : 'bg-[#FF6B1A] text-black hover:opacity-95'
                      }`}
                    >
                      {isCheckedInToday ? (
                        <>
                          <Check className="h-4 w-4 text-[#FF6B1A]" aria-hidden="true" />
                          <span>Checked in ✓</span>
                        </>
                      ) : (
                        <span>Check in today</span>
                      )}
                    </motion.button>

                    <p className="min-h-[18px] text-xs text-neutral-500 dark:text-neutral-500">
                      {isCheckedInToday
                        ? hasMultiple && allCheckedInToday
                          ? 'All checked in for today.'
                          : `Checked in for ${activeTracker.name.toLowerCase()} today.`
                        : hasMultiple && !allCheckedInToday
                          ? 'Tap to check in and move to the next.'
                          : 'One tap to count today.'}
                    </p>
                  </>
                )}

                {/* Daily congratulatory email status on Home when enabled & not opted out */}
                {showEmailAction && (
                  <div className="pt-1.5">
                    {!isSignedIn ? (
                      <div className="flex flex-col items-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50/70 px-4 py-3 dark:border-neutral-800 dark:bg-[#0A0A0A]">
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          Sign in to sync &amp; schedule {scheduleLabel} emails
                        </p>
                        <GoogleSignInButton
                          onClick={onGoogleSignIn}
                          loading={isSigningIn}
                        />
                      </div>
                    ) : !resendConfigured ? (
                      <button
                        type="button"
                        onClick={onOpenProfile}
                        className="text-xs text-neutral-500 underline-offset-4 hover:underline dark:text-neutral-400"
                      >
                        Finish Resend setup in Menu
                      </button>
                    ) : !hasValidRecipient ? (
                      <button
                        type="button"
                        onClick={onOpenProfile}
                        className="text-xs text-[#FF6B1A] underline-offset-4 hover:underline"
                      >
                        Add your email in Menu
                      </button>
                    ) : emailSentToday ? (
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Daily congrats email sent today ✓
                      </p>
                    ) : (
                      <div className="flex flex-col items-center gap-1">
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Automatic email scheduled for {scheduleLabel}
                        </p>
                        <button
                          type="button"
                          onClick={onSendEmailNow}
                          disabled={isSendingEmailNow}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-medium text-[#FF6B1A] transition-opacity hover:opacity-80 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#FF6B1A]"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isSendingEmailNow ? 'Sending...' : 'Send today’s email now'}
                          </span>
                        </button>
                      </div>
                    )}
                    {(authError || sendEmailError) && (
                      <p className="mt-2 text-xs font-medium text-[#FF6B1A]" role="alert">
                        {authError || sendEmailError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Pagination indicators when tracking multiple vices */}
              {hasMultiple && (
                <div
                  className="mt-3 flex items-center justify-center gap-2"
                  role="tablist"
                  aria-label="Tracked items"
                >
                  {trackers.map((t, idx) => {
                    const isCurrent = t.id === activeTracker.id;
                    const isDoneToday = t.checkIns.includes(todayKey);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        aria-label={`${t.name}${isDoneToday ? ', checked in today' : ''}`}
                        onClick={() => handleSelectById(t.id, idx)}
                        className="inline-flex min-h-[44px] items-center justify-center px-1.5 focus-visible:outline-2 focus-visible:outline-[#FF6B1A]"
                      >
                        <span
                          className={`block h-1.5 rounded-full transition-all duration-200 ${
                            isCurrent
                              ? 'w-6 bg-[#FF6B1A]'
                              : isDoneToday
                                ? 'w-1.5 bg-neutral-400 dark:bg-neutral-500'
                                : 'w-1.5 bg-neutral-300 dark:bg-neutral-800'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Today's note unified cleanly into the same layout */}
              <div className="mt-6 w-full max-w-md rounded-3xl border border-neutral-200 bg-neutral-50/70 px-6 py-5 text-left dark:border-neutral-800 dark:bg-[#0A0A0A]">
                <p className="text-xs font-medium text-[#FF6B1A]">Today&apos;s note</p>
                <blockquote className="mt-2 text-base font-medium leading-relaxed text-black text-balance dark:text-white">
                  {dailyEncouragement}
                </blockquote>
              </div>
            </motion.section>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};
