import React, { useEffect, useState } from 'react';
import { Calendar, ChevronDown, Clock, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { QuitTracker } from '../types/recovery';
import {
  SLIP_TRIGGERS,
  buildLocalStartDateISO,
  extractDateAndTimeParts,
} from '../utils/sobriety';

export interface SlipSubmission {
  trackerId: string;
  newStartDateISO: string;
  trigger?: string;
  note?: string;
}

interface SlipScreenProps {
  trackers: QuitTracker[];
  initialTrackerId: string;
  willSendEncouragementEmail?: boolean;
  onSubmit: (submission: SlipSubmission) => void;
  onCancel: () => void;
}

export const SlipScreen: React.FC<SlipScreenProps> = ({
  trackers,
  initialTrackerId,
  willSendEncouragementEmail = false,
  onSubmit,
  onCancel,
}) => {
  const nowParts = extractDateAndTimeParts(new Date().toISOString());

  const [selectedTrackerId, setSelectedTrackerId] = useState(initialTrackerId);
  const [selectedTrigger, setSelectedTrigger] = useState<string>('');
  const [note, setNote] = useState('');
  const [dateValue, setDateValue] = useState(nowParts.date);
  const [timeValue, setTimeValue] = useState(nowParts.time);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateValue) return;
    const newStartDateISO = buildLocalStartDateISO(
      dateValue,
      timeValue || '00:00'
    );
    onSubmit({
      trackerId: selectedTrackerId,
      newStartDateISO,
      trigger: selectedTrigger || undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="slip-screen-heading"
      className="fixed inset-0 z-50 overflow-y-auto bg-white text-black dark:bg-black dark:text-white"
    >
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur-md dark:border-neutral-900 dark:bg-black/90">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-5 sm:px-8">
          <span className="text-sm font-semibold tracking-tight text-neutral-600 dark:text-neutral-400">
            Log a slip
          </span>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-5 py-8 sm:px-8 sm:py-12">
        <form onSubmit={handleSubmit} className="space-y-7">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#FF6B1A]">Reset with honesty</p>
            <h1
              id="slip-screen-heading"
              className="text-2xl font-bold leading-snug tracking-tight text-black text-balance dark:text-white sm:text-3xl"
            >
              A slip is not the end of your progress. Be honest with yourself, then keep going.
            </h1>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Your previous streak will be saved to your history so your best streak and total
              sober days are preserved.
            </p>
          </div>

          {trackers.length > 1 && (
            <label className="block space-y-2">
              <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Which item
              </span>
              <div className="relative">
                <select
                  value={selectedTrackerId}
                  onChange={(e) => setSelectedTrackerId(e.target.value)}
                  className="min-h-[48px] w-full appearance-none rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 pr-11 text-sm font-medium text-black transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white"
                >
                  {trackers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500 dark:text-neutral-400"
                  aria-hidden="true"
                />
              </div>
            </label>
          )}

          {/* Optional trigger */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Trigger (optional)
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Trigger">
              {SLIP_TRIGGERS.map((trigger) => {
                const isSelected = selectedTrigger === trigger;
                return (
                  <button
                    key={trigger}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setSelectedTrigger((prev) => (prev === trigger ? '' : trigger))
                    }
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
                      isSelected
                        ? 'border-[#FF6B1A] bg-[#FF6B1A]/10 text-black dark:text-white'
                        : 'border-neutral-200 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600'
                    }`}
                  >
                    {trigger}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional reflection note */}
          <label className="block space-y-2">
            <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              What happened? (optional)
            </span>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write a few honest words for yourself..."
              maxLength={400}
              className="w-full resize-none rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm leading-relaxed text-black placeholder:text-neutral-400 transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white dark:placeholder:text-neutral-600"
            />
          </label>

          {/* New start date & time (defaults to now) */}
          <div className="space-y-3">
            <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              New start date and time
            </span>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-2">
                <span className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Date</span>
                </span>
                <input
                  type="date"
                  required
                  value={dateValue}
                  onChange={(e) => setDateValue(e.target.value)}
                  className="min-h-[48px] w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-black tabular-nums transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white"
                />
              </label>

              <label className="block space-y-2">
                <span className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Time</span>
                </span>
                <input
                  type="time"
                  value={timeValue}
                  onChange={(e) => setTimeValue(e.target.value)}
                  className="min-h-[48px] w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-black tabular-nums transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white"
                />
              </label>
            </div>
          </div>

          {willSendEncouragementEmail && (
            <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
              We&apos;ll send a quiet encouragement note to your inbox to help you keep going.
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[48px] rounded-2xl border border-neutral-200 px-6 py-3 text-sm font-medium text-black transition-colors duration-150 hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:border-neutral-800 dark:text-white dark:hover:border-neutral-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[52px] rounded-2xl bg-[#FF6B1A] px-7 py-3 text-sm font-semibold text-black transition-transform duration-150 hover:opacity-95 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A]"
            >
              Save &amp; keep going
            </button>
          </div>
        </form>
      </main>
    </motion.div>
  );
};
