import React, { useMemo } from 'react';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import type { PastStreak, QuitTracker } from '../types/recovery';
import {
  buildMilestoneList,
  calculateSobrietyMetrics,
  getTrackerHistoryTotals,
} from '../utils/sobriety';
import { getLocalDateKey } from '../utils/storage';

interface MilestonesScreenProps {
  trackers: QuitTracker[];
  activeTracker: QuitTracker;
  streakHistory: PastStreak[];
  onSelectTracker: (id: string) => void;
}

export const MilestonesScreen: React.FC<MilestonesScreenProps> = ({
  trackers,
  activeTracker,
  streakHistory,
  onSelectTracker,
}) => {
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const isCheckedInToday = activeTracker.checkIns.includes(todayKey);
  const { bestPastStreak, totalPastDays } = getTrackerHistoryTotals(
    activeTracker,
    streakHistory
  );

  const metrics = useMemo(
    () =>
      calculateSobrietyMetrics(
        activeTracker.startDateISO,
        now,
        isCheckedInToday,
        bestPastStreak,
        totalPastDays
      ),
    [
      activeTracker.startDateISO,
      bestPastStreak,
      totalPastDays,
      isCheckedInToday,
      todayKey,
    ]
  );

  const milestones = useMemo(
    () => buildMilestoneList(activeTracker.startDateISO, metrics.totalDays),
    [activeTracker.startDateISO, metrics.totalDays]
  );

  const reachedCount = milestones.filter((m) => m.reached).length;

  return (
    <div className="min-h-dvh bg-white pb-24 text-black transition-colors duration-200 dark:bg-black dark:text-white">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur-md dark:border-neutral-900 dark:bg-black/90">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-4 px-5 sm:px-8">
          <h1 className="text-base font-semibold tracking-tight whitespace-nowrap shrink-0">
            Milestones
          </h1>
          <span className="text-xs font-medium text-neutral-500 tabular-nums dark:text-neutral-400">
            {reachedCount} reached
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-5 py-7 sm:px-8 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {/* Vice switcher if user tracks multiple items */}
          {trackers.length > 1 ? (
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Select item milestones"
            >
              {trackers.map((t) => {
                const isSelected = t.id === activeTracker.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onSelectTracker(t.id)}
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
                      isSelected
                        ? 'border-[#FF6B1A] bg-[#FF6B1A]/10 text-black dark:text-white'
                        : 'border-neutral-200 text-neutral-600 hover:border-neutral-400 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-white'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-lg font-semibold tracking-tight text-black dark:text-white">
                {activeTracker.name}
              </p>
              <p className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                {metrics.totalDays} {metrics.totalDays === 1 ? 'day' : 'days'}
              </p>
            </div>
          )}

          {/* Milestones list */}
          <ul className="divide-y divide-neutral-200 rounded-3xl border border-neutral-200 bg-white dark:divide-neutral-900 dark:border-neutral-800 dark:bg-[#0A0A0A]">
            {milestones.map((item) => (
              <li
                key={item.days}
                className="flex min-h-[60px] items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {item.reached ? (
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#FF6B1A]/40 bg-[#FF6B1A]/10 text-[#FF6B1A]"
                      aria-hidden="true"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  ) : (
                    <span
                      className="inline-block h-6 w-6 shrink-0 rounded-full border border-neutral-300 dark:border-neutral-800"
                      aria-hidden="true"
                    />
                  )}

                  <span
                    className={`truncate text-sm font-semibold ${
                      item.reached
                        ? 'text-black dark:text-white'
                        : 'text-neutral-500 dark:text-neutral-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>

                <span
                  className={`text-xs tabular-nums whitespace-nowrap shrink-0 ${
                    item.reached
                      ? 'text-neutral-600 dark:text-neutral-300'
                      : 'text-neutral-500 dark:text-neutral-500'
                  }`}
                >
                  {item.reached
                    ? item.dateReachedFormatted ?? 'Reached'
                    : `${item.daysToGo} ${item.daysToGo === 1 ? 'day' : 'days'} to go`}
                </span>
              </li>
            ))}
          </ul>
        </motion.div>
      </main>
    </div>
  );
};
