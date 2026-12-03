import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronDown, Clock, Plus, Trash2, X } from 'lucide-react';
import {
  DEFAULT_START_DATE,
  QUIT_OPTIONS,
  buildLocalStartDateISO,
  calculateSobrietyMetrics,
  extractDateAndTimeParts,
  formatStartDateDisplay,
} from '../utils/sobriety';
import { getLocalDateKey } from '../utils/storage';

export interface TrackerDraft {
  name: string;
  startDateISO: string;
}

interface TrackerSetupProps {
  mode: 'onboarding' | 'add' | 'edit';
  initialName?: string;
  initialISO?: string | null;
  onSaveSingle?: (draft: TrackerDraft) => void;
  onFinishOnboarding?: (drafts: TrackerDraft[]) => void;
  onDelete?: () => void;
  onCancel?: () => void;
}

const OTHER_OPTION = '__other__';

function resolveSelectState(name?: string): { selected: string; custom: string } {
  if (!name) return { selected: QUIT_OPTIONS[0], custom: '' };
  if ((QUIT_OPTIONS as readonly string[]).includes(name)) {
    return { selected: name, custom: '' };
  }
  return { selected: OTHER_OPTION, custom: name };
}

export const TrackerSetup: React.FC<TrackerSetupProps> = ({
  mode,
  initialName,
  initialISO,
  onSaveSingle,
  onFinishOnboarding,
  onDelete,
  onCancel,
}) => {
  const todayStr = getLocalDateKey(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = getLocalDateKey(yesterdayDate);

  const initialParts = useMemo(() => {
    if (initialISO) {
      return extractDateAndTimeParts(initialISO);
    }
    return { date: todayStr, time: '00:00' };
  }, [initialISO, todayStr]);

  const initialSelect = useMemo(() => resolveSelectState(initialName), [initialName]);

  const [selectedOption, setSelectedOption] = useState<string>(initialSelect.selected);
  const [customName, setCustomName] = useState<string>(initialSelect.custom);
  const [dateValue, setDateValue] = useState<string>(initialParts.date);
  const [timeValue, setTimeValue] = useState<string>(initialParts.time);
  const [queuedDrafts, setQueuedDrafts] = useState<TrackerDraft[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (mode === 'onboarding' || !onCancel) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, onCancel]);

  const resolvedName =
    selectedOption === OTHER_OPTION ? customName.trim() : selectedOption;

  const previewISO = useMemo(
    () => buildLocalStartDateISO(dateValue, timeValue || '00:00'),
    [dateValue, timeValue]
  );

  const previewMetrics = useMemo(
    () => calculateSobrietyMetrics(previewISO),
    [previewISO]
  );

  const handleAddAnother = () => {
    if (!resolvedName || !dateValue) return;
    const draft: TrackerDraft = {
      name: resolvedName,
      startDateISO: buildLocalStartDateISO(dateValue, timeValue || '00:00'),
    };
    setQueuedDrafts((prev) => [...prev, draft]);

    // Pick next unused option for convenience
    const usedNames = new Set([...queuedDrafts.map((d) => d.name), draft.name]);
    const nextUnused = QUIT_OPTIONS.find((opt) => !usedNames.has(opt));
    if (nextUnused) {
      setSelectedOption(nextUnused);
      setCustomName('');
    } else {
      setSelectedOption(OTHER_OPTION);
      setCustomName('');
    }
    setDateValue(todayStr);
    setTimeValue('00:00');
  };

  const handleRemoveQueued = (index: number) => {
    setQueuedDrafts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'onboarding' && onFinishOnboarding) {
      const hasCurrentInput = Boolean(resolvedName && dateValue);
      const currentDraft: TrackerDraft | null = hasCurrentInput
        ? {
            name: resolvedName,
            startDateISO: buildLocalStartDateISO(dateValue, timeValue || '00:00'),
          }
        : null;

      if (queuedDrafts.length > 0) {
        // Avoid accidental duplicate if the user just clicked "+ Add another" and didn't change custom input
        const finalDrafts = currentDraft ? [...queuedDrafts, currentDraft] : queuedDrafts;
        onFinishOnboarding(finalDrafts);
      } else if (currentDraft) {
        onFinishOnboarding([currentDraft]);
      }
      return;
    }

    if (onSaveSingle && resolvedName && dateValue) {
      onSaveSingle({
        name: resolvedName,
        startDateISO: buildLocalStartDateISO(dateValue, timeValue || '00:00'),
      });
    }
  };

  const applyPreset = (dateStr: string, timeStr: string = '00:00') => {
    setDateValue(dateStr);
    setTimeValue(timeStr);
  };

  const canSubmitCurrent = Boolean(resolvedName && dateValue);
  const canFinish =
    mode === 'onboarding'
      ? queuedDrafts.length > 0 || canSubmitCurrent
      : canSubmitCurrent;

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#FF6B1A]">
          {mode === 'onboarding'
            ? 'Welcome to Daymark'
            : mode === 'add'
              ? 'Add tracker'
              : 'Edit tracker'}
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-black text-balance dark:text-white sm:text-3xl">
          {mode === 'onboarding'
            ? 'Set up what you are quitting'
            : mode === 'add'
              ? 'Track something else'
              : 'Update tracker details'}
        </h1>
        <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
          Everything stays private on this device. You can add more or adjust dates anytime.
        </p>
      </div>

      {/* Queued trackers list during onboarding */}
      {mode === 'onboarding' && queuedDrafts.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Ready to track ({queuedDrafts.length})
          </p>
          <div className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {queuedDrafts.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-black dark:text-white">
                    {item.name}
                  </p>
                  <p className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                    Starting {formatStartDateDisplay(item.startDateISO)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveQueued(idx)}
                  aria-label={`Remove ${item.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Question 1: What are you quitting? */}
      <div className="space-y-3">
        <label className="block space-y-2">
          <span className="block text-sm font-medium text-black dark:text-white">
            What are you quitting?
          </span>
          <div className="relative">
            <select
              value={selectedOption}
              onChange={(e) => setSelectedOption(e.target.value)}
              className={`min-h-[48px] w-full appearance-none rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 pr-11 text-base font-medium transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] ${
                selectedOption
                  ? 'text-black dark:text-white'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              <option value="">
                {queuedDrafts.length > 0
                  ? 'Select another (optional)...'
                  : 'Select an option...'}
              </option>
              {QUIT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
              <option value={OTHER_OPTION}>Other (write my own)</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500 dark:text-neutral-400"
              aria-hidden="true"
            />
          </div>
        </label>

        {selectedOption === OTHER_OPTION && (
          <label className="block space-y-2">
            <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Specify what you are quitting
            </span>
            <input
              type="text"
              required={queuedDrafts.length === 0 || mode !== 'onboarding'}
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g., Kratom, Sugar, Energy drinks"
              maxLength={40}
              className="min-h-[48px] w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-base font-medium text-black placeholder:text-neutral-400 transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white dark:placeholder:text-neutral-600"
            />
          </label>
        )}
      </div>

      {/* Question 2: When are you starting? */}
      <div className="space-y-3">
        <span className="block text-sm font-medium text-black dark:text-white">
          When are you starting?
        </span>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick start date presets">
          <button
            type="button"
            onClick={() => applyPreset(todayStr, '00:00')}
            className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
              dateValue === todayStr
                ? 'border-[#FF6B1A] bg-[#FF6B1A]/10 text-black dark:text-white'
                : 'border-neutral-200 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => applyPreset(yesterdayStr, '00:00')}
            className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
              dateValue === yesterdayStr
                ? 'border-[#FF6B1A] bg-[#FF6B1A]/10 text-black dark:text-white'
                : 'border-neutral-200 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600'
            }`}
          >
            Yesterday
          </button>
          <button
            type="button"
            onClick={() => applyPreset(DEFAULT_START_DATE, '00:00')}
            className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
              dateValue === DEFAULT_START_DATE
                ? 'border-[#FF6B1A] bg-[#FF6B1A]/10 text-black dark:text-white'
                : 'border-neutral-200 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600'
            }`}
          >
            Nov 1, 2026
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Start date</span>
            </span>
            <input
              type="date"
              required
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-base font-medium text-black tabular-nums transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white"
            />
          </label>

          <label className="block space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Time (optional)</span>
            </span>
            <input
              type="time"
              value={timeValue}
              onChange={(e) => setTimeValue(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-base font-medium text-black tabular-nums transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white"
            />
          </label>
        </div>
      </div>

      {/* Live preview */}
      <div className="rounded-2xl border border-neutral-200 px-4 py-3.5 dark:border-neutral-800">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-xs text-neutral-600 dark:text-neutral-400">Day count</span>
          <span className="text-sm font-semibold text-black tabular-nums dark:text-white">
            {previewMetrics.isFutureStart
              ? 'Starts on selected date'
              : `Day ${previewMetrics.totalDays + 1} today (${previewMetrics.totalDays} completed ${
                  previewMetrics.totalDays === 1 ? 'day' : 'days'
                })`}
          </span>
        </div>
      </div>

      {/* Add another during onboarding */}
      {mode === 'onboarding' && (
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={!canSubmitCurrent}
            onClick={handleAddAnother}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-200 px-4 py-2 text-xs font-medium text-black transition-colors duration-150 hover:border-neutral-400 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:border-neutral-800 dark:text-white dark:hover:border-neutral-600"
          >
            <Plus className="h-3.5 w-3.5 text-[#FF6B1A]" aria-hidden="true" />
            <span>Add another</span>
          </button>
          <span className="text-xs text-neutral-500 dark:text-neutral-500">
            Track multiple things at once
          </span>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        {mode === 'edit' && onDelete ? (
          confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onDelete}
                className="min-h-[44px] rounded-xl border border-[#FF6B1A] px-3.5 py-2 text-xs font-semibold text-[#FF6B1A] transition-colors hover:bg-[#FF6B1A]/10 focus-visible:outline-2 focus-visible:outline-[#FF6B1A]"
              >
                Confirm remove
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] rounded-xl px-3 py-2 text-xs font-medium text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 self-start rounded-xl px-2 py-2 text-xs font-medium text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove tracker</span>
            </button>
          )
        ) : (
          <div />
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
          {mode !== 'onboarding' && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[48px] rounded-2xl border border-neutral-200 px-6 py-3 text-sm font-medium text-black transition-colors duration-150 hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:border-neutral-800 dark:text-white dark:hover:border-neutral-600"
            >
              Cancel
            </button>
          )}

          <button
            type="submit"
            disabled={!canFinish}
            className="min-h-[52px] w-full rounded-2xl bg-[#FF6B1A] px-7 py-3 text-sm font-semibold text-black transition-transform duration-150 hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] sm:w-auto sm:min-w-[160px]"
          >
            {mode === 'onboarding' ? 'Finish' : 'Save'}
          </button>
        </div>
      </div>
    </form>
  );

  if (mode !== 'onboarding') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'add' ? 'Add tracker' : 'Edit tracker'}
      >
        <div className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-neutral-200 bg-white p-6 text-black dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white sm:p-8">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close"
              className="absolute right-4 top-4 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          )}
          {formContent}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-white px-5 py-8 text-black dark:bg-black dark:text-white sm:px-8 sm:py-12">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between">
        <span className="text-base font-semibold tracking-tight">Daymark</span>
        <span className="text-xs text-neutral-500 dark:text-neutral-500">Private · On-device</span>
      </header>

      <main className="mx-auto my-auto w-full max-w-xl py-8">
        <div className="rounded-3xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0A0A0A] sm:p-8">
          {formContent}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-xl text-center text-xs text-neutral-500 dark:text-neutral-500">
        No accounts, no tracking. Your data never leaves this browser.
      </footer>
    </div>
  );
};
