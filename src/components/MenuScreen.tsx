import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronRight,
  Clock,
  LogOut,
  Mail,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  User,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DAILY_NOTES } from '../data/dailyNotes';
import type {
  AutoTrackTime,
  AutoTrackerSettings,
  CongratsEmailSettings,
  PastStreak,
  QuitTracker,
  ThemeMode,
  UserProfile,
} from '../types/recovery';
import { isValidEmail } from '../utils/emailApi';
import { formatScheduleTime, formatStartDateDisplay } from '../utils/sobriety';
import { getLocalDateKey, resizeAvatarImage } from '../utils/storage';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAInstallButton';

interface MenuScreenProps {
  trackers: QuitTracker[];
  streakHistory: PastStreak[];
  customNotes: string[];
  theme: ThemeMode;
  profile: UserProfile;
  autoTracker: AutoTrackerSettings;
  congratsEmail: CongratsEmailSettings;
  userEmail: string | null;
  isSignedIn: boolean;
  isSigningIn: boolean;
  authError: string | null;
  resendConfigured: boolean;
  isSendingEmailNow: boolean;
  sendEmailError: string | null;
  onUpdateProfile: (profile: UserProfile) => void;
  onToggleAutoTracker: () => void;
  onUpdateAutoTracker: (settings: AutoTrackerSettings) => void;
  onUpdateCongratsEmail: (settings: CongratsEmailSettings) => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onSendEmailNow: () => void;
  onAddCustomNote: (note: string) => void;
  onRemoveCustomNote: (index: number) => void;
  onToggleTheme: () => void;
  onOpenAddTracker: () => void;
  onOpenEditTracker: (trackerId: string) => void;
  onOpenSlipScreen: () => void;
}

export const MenuScreen: React.FC<MenuScreenProps> = ({
  trackers,
  streakHistory,
  customNotes,
  theme,
  profile,
  autoTracker,
  congratsEmail,
  userEmail,
  isSignedIn,
  isSigningIn,
  authError,
  resendConfigured,
  isSendingEmailNow,
  sendEmailError,
  onUpdateProfile,
  onToggleAutoTracker,
  onUpdateAutoTracker,
  onUpdateCongratsEmail,
  onGoogleSignIn,
  onGoogleSignOut,
  onSendEmailNow,
  onAddCustomNote,
  onRemoveCustomNote,
  onToggleTheme,
  onOpenAddTracker,
  onOpenEditTracker,
  onOpenSlipScreen,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedTimerRef = useRef<number | null>(null);
  const emailSavedTimerRef = useRef<number | null>(null);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftAvatarDataUrl, setDraftAvatarDataUrl] = useState<string | null>(
    profile.avatarDataUrl
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [draftRecipientEmail, setDraftRecipientEmail] = useState(
    congratsEmail.recipientEmail
  );
  const [emailSaved, setEmailSaved] = useState(false);
  const [emailInputError, setEmailInputError] = useState<string | null>(null);
  const [newCustomNote, setNewCustomNote] = useState('');

  useEffect(() => {
    setDraftName(profile.name);
    setDraftAvatarDataUrl(profile.avatarDataUrl);
  }, [profile.name, profile.avatarDataUrl]);

  useEffect(() => {
    setDraftRecipientEmail(congratsEmail.recipientEmail);
  }, [congratsEmail.recipientEmail]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      if (emailSavedTimerRef.current !== null) {
        window.clearTimeout(emailSavedTimerRef.current);
      }
    };
  }, []);

  const hasUnsavedChanges =
    draftName.trim() !== profile.name.trim() ||
    draftAvatarDataUrl !== profile.avatarDataUrl;

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setJustSaved(false);
    try {
      const dataUrl = await resizeAvatarImage(file, 256);
      setDraftAvatarDataUrl(dataUrl);
    } catch {
      setPhotoError('Could not load that image. Please try another photo.');
    }
  };

  const handleRemovePhoto = () => {
    setPhotoError(null);
    setJustSaved(false);
    setDraftAvatarDataUrl(null);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: draftName.trim(),
      avatarDataUrl: draftAvatarDataUrl,
    });
    setJustSaved(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      savedTimerRef.current = null;
    }, 2500);
  };

  const handleSelectScheduleTime = (scheduleTime: AutoTrackTime) => {
    onUpdateAutoTracker({
      ...autoTracker,
      scheduleTime,
    });
  };

  const initialLetter = draftName.trim().charAt(0).toUpperCase();
  const orderedHistory = [...streakHistory].reverse();
  const todayKey = getLocalDateKey(new Date());
  const emailSentToday = congratsEmail.lastSentDateKey === todayKey;

  return (
    <div className="min-h-dvh bg-white pb-24 text-black transition-colors duration-200 dark:bg-black dark:text-white">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur-md dark:border-neutral-900 dark:bg-black/90">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-4 px-5 sm:px-8">
          <h1 className="text-base font-semibold tracking-tight whitespace-nowrap shrink-0">
            Menu
          </h1>
          <PWAInstallButton />
        </div>
      </header>

      <main className="mx-auto max-w-xl px-5 py-7 sm:px-8 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8"
        >
          {/* Profile */}
          <section aria-labelledby="menu-profile-heading" className="space-y-3">
            <h2
              id="menu-profile-heading"
              className="text-xs font-medium text-neutral-500 dark:text-neutral-400"
            >
              Profile
            </h2>

            <form
              onSubmit={handleSaveProfile}
              className="space-y-5 rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0A0A0A]"
            >
              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-[#141414]">
                  {draftAvatarDataUrl ? (
                    <img
                      src={draftAvatarDataUrl}
                      alt={draftName ? `${draftName}'s profile` : 'Profile'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-neutral-500 dark:text-neutral-400">
                      {initialLetter ? (
                        <span className="text-lg font-semibold text-black dark:text-white">
                          {initialLetter}
                        </span>
                      ) : (
                        <User className="h-6 w-6" aria-hidden="true" />
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="hidden"
                    aria-label="Upload profile photo"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-200 px-3.5 py-2 text-xs font-medium text-black transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:border-neutral-800 dark:text-white dark:hover:border-neutral-600"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#FF6B1A]" aria-hidden="true" />
                    <span>{draftAvatarDataUrl ? 'Change photo' : 'Add photo'}</span>
                  </button>

                  {draftAvatarDataUrl && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="min-h-[44px] rounded-xl px-3 py-2 text-xs font-medium text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {photoError && (
                <p className="text-xs text-[#FF6B1A]" role="alert">
                  {photoError}
                </p>
              )}

              <label className="block space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-900">
                <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  What would you like to be called?
                </span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    setJustSaved(false);
                  }}
                  placeholder="Your name or nickname"
                  maxLength={32}
                  className="min-h-[48px] w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-black placeholder:text-neutral-400 transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white dark:placeholder:text-neutral-600"
                />
              </label>

              <div className="flex items-center justify-end pt-1">
                <button
                  type="submit"
                  disabled={!hasUnsavedChanges && !justSaved}
                  className={`inline-flex min-h-[48px] min-w-[112px] items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] ${
                    hasUnsavedChanges
                      ? 'bg-[#FF6B1A] text-black hover:opacity-95 active:scale-[0.98]'
                      : justSaved
                        ? 'border border-neutral-200 bg-neutral-100 text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white'
                        : 'border border-neutral-200 text-neutral-400 opacity-60 cursor-not-allowed dark:border-neutral-800 dark:text-neutral-600'
                  }`}
                >
                  {justSaved && !hasUnsavedChanges ? (
                    <>
                      <Check className="h-4 w-4 text-[#FF6B1A]" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <span>Save</span>
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Auto-tracker */}
          <section aria-labelledby="menu-autotracker-heading" className="space-y-3">
            <h2
              id="menu-autotracker-heading"
              className="text-xs font-medium text-neutral-500 dark:text-neutral-400"
            >
              Auto-tracker
            </h2>

            <div className="space-y-4 rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-black dark:text-white">
                    Automatic daily check-in
                  </p>
                  <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Counts each day automatically even offline or away from your phone. Your Home
                    screen switches to an I slipped button.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoTracker.enabled}
                  aria-label="Toggle automatic daily check-in"
                  onClick={onToggleAutoTracker}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors duration-200 before:absolute before:-inset-2 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] ${
                    autoTracker.enabled
                      ? 'border-[#FF6B1A] bg-[#FF6B1A]'
                      : 'border-neutral-300 bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-800'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 rounded-full bg-white transition-transform duration-200 dark:bg-black ${
                      autoTracker.enabled ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {autoTracker.enabled && (
                <div className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Daily check-in &amp; email time</span>
                    </span>
                    <span className="text-xs font-semibold text-[#FF6B1A] tabular-nums">
                      {formatScheduleTime(autoTracker.scheduleTime)}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                    role="radiogroup"
                    aria-label="Evening presets"
                  >
                    {[
                      { value: '19:00', label: '7:00 PM' },
                      { value: '20:00', label: '8:00 PM' },
                      { value: '21:00', label: '9:00 PM' },
                      { value: '23:59', label: '11:59 PM' },
                    ].map((preset) => {
                      const active = autoTracker.scheduleTime === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleSelectScheduleTime(preset.value)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
                            active
                              ? 'border-[#FF6B1A] bg-[#FF6B1A]/10 text-black dark:text-white'
                              : 'border-neutral-200 text-neutral-600 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-600'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-2.5 dark:border-neutral-800 dark:bg-[#111111]">
                    <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Or choose any time
                    </span>
                    <input
                      type="time"
                      value={autoTracker.scheduleTime}
                      onChange={(e) => {
                        if (e.target.value) {
                          handleSelectScheduleTime(e.target.value);
                        }
                      }}
                      aria-label="Custom daily check-in time"
                      className="min-h-[40px] rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-black tabular-nums focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:[color-scheme:dark]"
                    />
                  </label>
                </div>
              )}
            </div>
          </section>

          {/* Daily congratulatory emails & Database sync */}
          <section aria-labelledby="menu-email-heading" className="space-y-3">
            <h2
              id="menu-email-heading"
              className="text-xs font-medium text-neutral-500 dark:text-neutral-400"
            >
              Sync &amp; daily congratulatory emails
            </h2>

            <div className="space-y-4 rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              {isSignedIn && userEmail ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-neutral-800 dark:bg-[#111111]">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#FF6B1A]">
                      Cloud sync active
                    </p>
                    <p className="truncate text-xs font-medium text-black dark:text-white">
                      {userEmail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Sign in with Google once to sync your streaks to the database and enable
                    hands-off daily emails via Resend.
                  </p>
                  <GoogleSignInButton
                    onClick={onGoogleSignIn}
                    loading={isSigningIn}
                  />
                </div>
              )}

              {authError && (
                <p className="text-xs font-medium text-[#FF6B1A]" role="alert">
                  {authError}
                </p>
              )}

              <div className="flex items-start justify-between gap-4 border-t border-neutral-200 pt-4 dark:border-neutral-900">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-black dark:text-white">
                    Congratulatory emails
                  </p>
                  <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Sends your daily progress recap automatically at{' '}
                    {formatScheduleTime(autoTracker.scheduleTime)} via Resend.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={congratsEmail.enabled && !congratsEmail.optedOut}
                  aria-label="Toggle daily congratulatory emails"
                  onClick={() => {
                    const nextEnabled = !(
                      congratsEmail.enabled && !congratsEmail.optedOut
                    );
                    onUpdateCongratsEmail({
                      ...congratsEmail,
                      enabled: nextEnabled,
                      optedOut: !nextEnabled,
                    });
                  }}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors duration-200 before:absolute before:-inset-2 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] ${
                    congratsEmail.enabled && !congratsEmail.optedOut
                      ? 'border-[#FF6B1A] bg-[#FF6B1A]'
                      : 'border-neutral-300 bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-800'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 rounded-full bg-white transition-transform duration-200 dark:bg-black ${
                      congratsEmail.enabled && !congratsEmail.optedOut
                        ? 'translate-x-7'
                        : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {congratsEmail.optedOut && (
                <p className="text-xs text-neutral-500 dark:text-neutral-500">
                  You opted out of daily congratulatory emails. Turn this switch back on anytime to
                  re-enable them.
                </p>
              )}

              {congratsEmail.enabled && !congratsEmail.optedOut && (
                <div className="space-y-4 border-t border-neutral-200 pt-4 dark:border-neutral-900">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = draftRecipientEmail.trim();
                      if (!isValidEmail(trimmed)) {
                        setEmailInputError('Please enter a valid email address.');
                        return;
                      }
                      setEmailInputError(null);
                      onUpdateCongratsEmail({
                        ...congratsEmail,
                        recipientEmail: trimmed,
                      });
                      setEmailSaved(true);
                      if (emailSavedTimerRef.current !== null) {
                        window.clearTimeout(emailSavedTimerRef.current);
                      }
                      emailSavedTimerRef.current = window.setTimeout(() => {
                        setEmailSaved(false);
                        emailSavedTimerRef.current = null;
                      }, 2500);
                    }}
                    className="space-y-2.5"
                  >
                    <label className="block space-y-2">
                      <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                        Send congratulations to
                      </span>
                      <div className="flex gap-2">
                        <input
                          type="email"
                          value={draftRecipientEmail}
                          onChange={(e) => {
                            setDraftRecipientEmail(e.target.value);
                            setEmailInputError(null);
                            setEmailSaved(false);
                          }}
                          placeholder={userEmail || 'you@example.com'}
                          className="min-h-[48px] min-w-0 flex-1 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-black placeholder:text-neutral-400 transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white dark:placeholder:text-neutral-600"
                        />
                        <button
                          type="submit"
                          disabled={
                            draftRecipientEmail.trim() ===
                              congratsEmail.recipientEmail.trim() && !emailSaved
                          }
                          className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-5 py-2 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
                            draftRecipientEmail.trim() !==
                            congratsEmail.recipientEmail.trim()
                              ? 'bg-[#FF6B1A] text-black hover:opacity-95'
                              : emailSaved
                                ? 'border border-neutral-200 bg-neutral-100 text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white'
                                : 'cursor-not-allowed border border-neutral-200 text-neutral-400 opacity-60 dark:border-neutral-800 dark:text-neutral-600'
                          }`}
                        >
                          {emailSaved &&
                          draftRecipientEmail.trim() ===
                            congratsEmail.recipientEmail.trim() ? (
                            <>
                              <Check
                                className="h-3.5 w-3.5 text-[#FF6B1A]"
                                aria-hidden="true"
                              />
                              <span>Saved</span>
                            </>
                          ) : (
                            <span>Save</span>
                          )}
                        </button>
                      </div>
                    </label>

                    {emailInputError && (
                      <p className="text-xs font-medium text-[#FF6B1A]" role="alert">
                        {emailInputError}
                      </p>
                    )}
                  </form>

                  {!resendConfigured && (
                    <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Email delivery is not configured on the server yet.
                    </p>
                  )}

                  {sendEmailError && (
                    <p className="text-xs font-medium text-[#FF6B1A]" role="alert">
                      {sendEmailError}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      {emailSentToday ? 'Sent today ✓' : 'Automatic daily delivery'}
                    </span>

                    <button
                      type="button"
                      onClick={onSendEmailNow}
                      disabled={isSendingEmailNow || !isSignedIn || !resendConfigured}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#FF6B1A] px-4 py-2 text-xs font-semibold text-black transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#FF6B1A]"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isSendingEmailNow
                          ? 'Sending...'
                          : emailSentToday
                            ? 'Send test again'
                            : 'Send test email now'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Tracked items */}
          <section aria-labelledby="menu-tracked-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="menu-tracked-heading"
                className="text-xs font-medium text-neutral-500 dark:text-neutral-400"
              >
                Tracking
              </h2>
              <button
                type="button"
                onClick={onOpenAddTracker}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-xs font-medium text-[#FF6B1A] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#FF6B1A]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add another</span>
              </button>
            </div>

            <div className="divide-y divide-neutral-200 rounded-3xl border border-neutral-200 bg-white dark:divide-neutral-900 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              {trackers.map((tracker) => (
                <button
                  key={tracker.id}
                  type="button"
                  onClick={() => onOpenEditTracker(tracker.id)}
                  className="flex min-h-[60px] w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:hover:bg-[#111111]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-black dark:text-white">
                      {tracker.name}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                      Started {formatStartDateDisplay(tracker.startDateISO)}
                    </p>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-neutral-400 dark:text-neutral-600"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </section>

          {/* Streak history (never deleted) */}
          <section aria-labelledby="menu-history-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="menu-history-heading"
                className="text-xs font-medium text-neutral-500 dark:text-neutral-400"
              >
                Streak history
              </h2>
              {orderedHistory.length > 0 && (
                <span className="text-xs text-neutral-500 tabular-nums dark:text-neutral-500">
                  {orderedHistory.length}{' '}
                  {orderedHistory.length === 1 ? 'entry' : 'entries'}
                </span>
              )}
            </div>

            {orderedHistory.length === 0 ? (
              <div className="rounded-3xl border border-neutral-200 bg-white px-5 py-5 dark:border-neutral-800 dark:bg-[#0A0A0A]">
                <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Past streaks are saved here if you ever log a slip. Your progress is never
                  erased.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-neutral-200 rounded-3xl border border-neutral-200 bg-white dark:divide-neutral-900 dark:border-neutral-800 dark:bg-[#0A0A0A]">
                {orderedHistory.map((entry) => (
                  <li key={entry.id} className="space-y-1.5 px-5 py-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="truncate text-sm font-semibold text-black dark:text-white">
                        {entry.trackerName}
                      </span>
                      <span className="text-sm font-semibold text-[#FF6B1A] tabular-nums whitespace-nowrap shrink-0">
                        {entry.lengthDays}{' '}
                        {entry.lengthDays === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                      {formatStartDateDisplay(entry.startDateISO)} –{' '}
                      {formatStartDateDisplay(entry.endDateISO)}
                    </p>
                    {(entry.trigger || entry.note) && (
                      <p className="pt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {entry.trigger && <span>{entry.trigger}</span>}
                        {entry.trigger && entry.note && (
                          <span aria-hidden="true"> · </span>
                        )}
                        {entry.note && <span>{entry.note}</span>}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Daily notes */}
          <section aria-labelledby="menu-notes-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="menu-notes-heading"
                className="text-xs font-medium text-neutral-500 dark:text-neutral-400"
              >
                Daily notes
              </h2>
              <span className="text-xs text-neutral-500 tabular-nums dark:text-neutral-500">
                {DAILY_NOTES.length + customNotes.length} rotating daily
              </span>
            </div>

            <div className="space-y-4 rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newCustomNote.trim()) return;
                  onAddCustomNote(newCustomNote);
                  setNewCustomNote('');
                }}
                className="space-y-3"
              >
                <label className="block space-y-2">
                  <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Add your own quote or reminder
                  </span>
                  <input
                    type="text"
                    value={newCustomNote}
                    onChange={(e) => setNewCustomNote(e.target.value)}
                    placeholder="Write a calm reminder for future days..."
                    maxLength={200}
                    className="min-h-[48px] w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-black placeholder:text-neutral-400 transition-colors focus:border-[#FF6B1A] focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-white dark:placeholder:text-neutral-600"
                  />
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!newCustomNote.trim()}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-[#FF6B1A] px-5 py-2 text-xs font-semibold text-black transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#FF6B1A]"
                  >
                    Save
                  </button>
                </div>
              </form>

              {customNotes.length > 0 && (
                <ul className="divide-y divide-neutral-200 border-t border-neutral-200 pt-2 dark:divide-neutral-900 dark:border-neutral-900">
                  {customNotes.map((note, idx) => (
                    <li
                      key={`${idx}-${note.slice(0, 12)}`}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <p className="text-xs leading-relaxed text-black dark:text-neutral-200">
                        {note}
                      </p>
                      <button
                        type="button"
                        onClick={() => onRemoveCustomNote(idx)}
                        aria-label="Remove note"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-neutral-500 transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:text-neutral-400 dark:hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Appearance */}
          <section aria-labelledby="menu-appearance-heading" className="space-y-3">
            <h2
              id="menu-appearance-heading"
              className="text-xs font-medium text-neutral-500 dark:text-neutral-400"
            >
              Appearance
            </h2>

            <div className="rounded-3xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0A0A0A]">
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex min-h-[60px] w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:hover:bg-[#111111]"
              >
                <div className="flex items-center gap-3">
                  {theme === 'dark' ? (
                    <Moon className="h-4 w-4 text-[#FF6B1A]" aria-hidden="true" />
                  ) : (
                    <Sun className="h-4 w-4 text-[#FF6B1A]" aria-hidden="true" />
                  )}
                  <span className="text-sm font-semibold text-black dark:text-white">
                    Theme
                  </span>
                </div>
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {theme === 'dark' ? 'Dark' : 'Light'}
                </span>
              </button>
            </div>
          </section>

          {/* Discreet slip option */}
          <section aria-label="Slip support">
            <button
              type="button"
              onClick={onOpenSlipScreen}
              className="flex min-h-[56px] w-full items-center justify-between gap-4 rounded-3xl border border-neutral-200 bg-white px-5 py-4 text-left transition-colors hover:border-neutral-300 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-[#FF6B1A] dark:border-neutral-900 dark:bg-[#080808] dark:hover:border-neutral-800 dark:hover:bg-[#111111]"
            >
              <div className="flex items-center gap-3">
                <RotateCcw
                  className="h-4 w-4 text-neutral-500 dark:text-neutral-400"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                    I slipped
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-500">
                    Save this streak to history and restart gently
                  </p>
                </div>
              </div>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-neutral-400 dark:text-neutral-600"
                aria-hidden="true"
              />
            </button>
          </section>

          {/* Privacy note */}
          <p className="px-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-500">
            Your entries stay locally on your device by default, with optional private cloud sync
            and scheduled emails when signed in. No tracking, no analytics.
          </p>
        </motion.div>
      </main>
    </div>
  );
};
