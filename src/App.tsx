import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence } from 'motion/react';
import { BottomNav } from './components/BottomNav';
import { HomeScreen } from './components/HomeScreen';
import { MenuScreen } from './components/MenuScreen';
import { MilestoneCelebration } from './components/MilestoneCelebration';
import { MilestonesScreen } from './components/MilestonesScreen';
import { SlipScreen, type SlipSubmission } from './components/SlipScreen';
import { TrackerSetup, type TrackerDraft } from './components/TrackerSetup';
import type {
  AppTab,
  AutoTrackerSettings,
  CongratsEmailSettings,
  PastStreak,
  QuitTracker,
  RecoveryData,
} from './types/recovery';
import {
  fetchBackendScheduleStatus,
  fetchEmailServiceStatus,
  isValidEmail,
  sendResendCongratsNow,
  sendSlipEncouragementEmail,
  syncBackendEmailSchedule,
} from './utils/emailApi';
import {
  type SanitizedRecoveryPayload,
  getCloudSyncSignature,
  initFirebaseAuth,
  isQuotaOrBackoffError,
  loadRecoveryFromFirestore,
  sanitizeRecoveryPayload,
  saveRecoveryToFirestore,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  subscribeRecoveryFromFirestore,
} from './utils/firebase';
import {
  calculateSobrietyMetrics,
  computeAutoCheckInDates,
  getHighestReachedMilestone,
} from './utils/sobriety';
import {
  applyThemeToDocument,
  createTrackerId,
  getLocalDateKey,
  getLocalUpdatedAtMs,
  loadRecoveryData,
  saveLocalUpdatedAtMs,
  saveRecoveryData,
} from './utils/storage';

interface CelebrationState {
  trackerId: string;
  trackerName: string;
  milestoneDays: number;
  nextTrackerId: string | null;
}

function getInitialAcknowledgedMilestone(startDateISO: string, checkIns: string[]): number {
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const isCheckedToday = checkIns.includes(todayKey);
  const metrics = calculateSobrietyMetrics(startDateISO, now, isCheckedToday);
  return getHighestReachedMilestone(metrics.totalDays);
}

export default function App() {
  const [data, setData] = useState<RecoveryData>(() => loadRecoveryData());
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [modalState, setModalState] = useState<
    { type: 'closed' } | { type: 'add' } | { type: 'edit'; trackerId: string }
  >({ type: 'closed' });
  const [slipTargetId, setSlipTargetId] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<CelebrationState | null>(null);

  // Firebase Auth & Resend email backend state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [resendConfigured, setResendConfigured] = useState(false);
  const [isSendingEmailNow, setIsSendingEmailNow] = useState(false);
  const [sendEmailError, setSendEmailError] = useState<string | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;
  const cloudReadyUidRef = useRef<string | null>(null);
  const lastRemoteSigRef = useRef<string | null>(null);
  const lastSyncedPayloadRef = useRef<SanitizedRecoveryPayload | null>(null);
  const knownDocExistsRef = useRef<boolean>(false);
  const firestoreBackoffUntilRef = useRef<number>(0);
  const firestoreBackoffMsRef = useRef<number>(60_000);
  const hydratingFromRemoteRef = useRef<boolean>(false);
  const prevSavedSigRef = useRef<string>(getCloudSyncSignature(data));

  useEffect(() => {
    applyThemeToDocument(data.theme);
    saveRecoveryData(data);
    const nextSig = getCloudSyncSignature(data);
    if (hydratingFromRemoteRef.current) {
      hydratingFromRemoteRef.current = false;
      prevSavedSigRef.current = nextSig;
      return;
    }
    if (nextSig !== prevSavedSigRef.current) {
      prevSavedSigRef.current = nextSig;
      saveLocalUpdatedAtMs(Date.now());
    }
  }, [data]);

  // Check whether Resend is configured on the backend
  useEffect(() => {
    void fetchEmailServiceStatus().then((status) => {
      setResendConfigured(status.configured);
    });
  }, []);

  // Listen to Firebase Auth state and hydrate/subscribe Firestore sync
  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;
    let cancelled = false;

    const unsubscribeAuth = initFirebaseAuth((user) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      setAuthUser(user);
      cloudReadyUidRef.current = null;
      knownDocExistsRef.current = false;
      lastSyncedPayloadRef.current = null;
      lastRemoteSigRef.current = null;
      firestoreBackoffUntilRef.current = 0;
      firestoreBackoffMsRef.current = 60_000;

      if (!user) {
        return;
      }

      void (async () => {
        try {
          const [loadResult, idToken] = await Promise.all([
            loadRecoveryFromFirestore(user.uid),
            user.getIdToken(),
          ]);
          if (cancelled) return;

          const backendStatus = await fetchBackendScheduleStatus(idToken);
          if (cancelled) return;

          const currentLocal = dataRef.current;
          const localUpdatedMs = getLocalUpdatedAtMs();
          const backendUpdatedMs = backendStatus.updatedAtISO
            ? Date.parse(backendStatus.updatedAtISO) || 0
            : 0;

          const mergeWithBackendIfNewer = (
            base: RecoveryData,
            baseUpdatedMs: number
          ): { data: RecoveryData; usedBackend: boolean } => {
            if (
              !backendStatus.synced ||
              backendUpdatedMs <= baseUpdatedMs + 1000 ||
              !Array.isArray(backendStatus.trackers) ||
              backendStatus.trackers.length === 0
            ) {
              return { data: base, usedBackend: false };
            }

            const existingById = new Map(base.trackers.map((t) => [t.id, t]));
            const mergedTrackers: QuitTracker[] = backendStatus.trackers.map((bt) => {
              const prev = existingById.get(bt.id);
              const combinedCheckIns = Array.from(
                new Set([...(prev?.checkIns ?? []), ...bt.checkIns])
              ).sort();
              return {
                id: bt.id,
                name: bt.name,
                startDateISO: bt.startDateISO,
                checkIns: prev && prev.startDateISO !== bt.startDateISO ? bt.checkIns : combinedCheckIns,
                bestStreakRecorded: prev?.bestStreakRecorded ?? 0,
                priorSoberDays: prev?.priorSoberDays ?? 0,
                acknowledgedMilestone: prev?.acknowledgedMilestone,
              };
            });

            const nextActiveId =
              base.activeTrackerId &&
              mergedTrackers.some((t) => t.id === base.activeTrackerId)
                ? base.activeTrackerId
                : mergedTrackers[0]?.id ?? null;

            return {
              usedBackend: true,
              data: {
                ...base,
                trackers: mergedTrackers,
                activeTrackerId: nextActiveId,
                customNotes:
                  Array.isArray(backendStatus.customNotes) &&
                  backendStatus.customNotes.length > 0
                    ? backendStatus.customNotes
                    : base.customNotes,
                profile: {
                  ...base.profile,
                  name: backendStatus.userName || base.profile.name,
                },
                autoTracker: {
                  ...base.autoTracker,
                  scheduleTime:
                    backendStatus.scheduleTime || base.autoTracker.scheduleTime,
                  enabled:
                    typeof backendStatus.autoTrackerEnabled === 'boolean'
                      ? backendStatus.autoTrackerEnabled
                      : base.autoTracker.enabled,
                },
              },
            };
          };

          if (loadResult.status === 'throttled') {
            firestoreBackoffUntilRef.current = Date.now() + firestoreBackoffMsRef.current;
            const { data: recovered } = mergeWithBackendIfNewer(
              currentLocal,
              localUpdatedMs
            );
            const mergedLocal: RecoveryData = {
              ...recovered,
              congratsEmail: {
                ...recovered.congratsEmail,
                recipientEmail:
                  recovered.congratsEmail.recipientEmail || user.email || '',
                lastSentDateKey:
                  backendStatus.lastSentDateKey ||
                  recovered.congratsEmail.lastSentDateKey,
              },
            };
            lastRemoteSigRef.current = null;
            hydratingFromRemoteRef.current = true;
            setData(mergedLocal);
          } else if (loadResult.data && loadResult.data.trackers.length > 0) {
            knownDocExistsRef.current = true;
            const remoteData = loadResult.data;
            const remoteUpdatedMs = loadResult.updatedAtMs;
            const localIsNewer =
              localUpdatedMs > remoteUpdatedMs + 1000 &&
              currentLocal.trackers.length > 0;

            const chosenBase = localIsNewer ? currentLocal : remoteData;
            const chosenMs = localIsNewer ? localUpdatedMs : remoteUpdatedMs;
            const { data: reconciled, usedBackend } = mergeWithBackendIfNewer(
              chosenBase,
              chosenMs
            );

            const mergedLastSent =
              backendStatus.lastSentDateKey &&
              (!reconciled.congratsEmail.lastSentDateKey ||
                backendStatus.lastSentDateKey >
                  reconciled.congratsEmail.lastSentDateKey)
                ? backendStatus.lastSentDateKey
                : reconciled.congratsEmail.lastSentDateKey;

            const hydrated: RecoveryData = {
              ...reconciled,
              activeTrackerId:
                currentLocal.activeTrackerId &&
                reconciled.trackers.some((t) => t.id === currentLocal.activeTrackerId)
                  ? currentLocal.activeTrackerId
                  : reconciled.activeTrackerId,
              congratsEmail: {
                ...reconciled.congratsEmail,
                recipientEmail:
                  reconciled.congratsEmail.recipientEmail || user.email || '',
                lastSentDateKey: mergedLastSent,
              },
            };

            const remoteSig = getCloudSyncSignature(remoteData);
            lastSyncedPayloadRef.current = sanitizeRecoveryPayload(remoteData);
            lastRemoteSigRef.current =
              localIsNewer || usedBackend ? remoteSig : getCloudSyncSignature(hydrated);
            if (!localIsNewer && !usedBackend) {
              saveLocalUpdatedAtMs(remoteUpdatedMs || Date.now());
              hydratingFromRemoteRef.current = true;
            }
            setData(hydrated);
          } else {
            const { data: recovered } = mergeWithBackendIfNewer(
              currentLocal,
              localUpdatedMs
            );
            const mergedLocal: RecoveryData = {
              ...recovered,
              congratsEmail: {
                ...recovered.congratsEmail,
                recipientEmail:
                  recovered.congratsEmail.recipientEmail || user.email || '',
                lastSentDateKey:
                  backendStatus.lastSentDateKey ||
                  recovered.congratsEmail.lastSentDateKey,
              },
            };
            lastRemoteSigRef.current = getCloudSyncSignature(mergedLocal);
            hydratingFromRemoteRef.current = true;
            setData(mergedLocal);
            const saved = await saveRecoveryToFirestore(
              user.uid,
              mergedLocal,
              null,
              false
            );
            if (saved) {
              knownDocExistsRef.current = true;
              lastSyncedPayloadRef.current = saved;
            }
          }

          if (cancelled) return;
          cloudReadyUidRef.current = user.uid;

          unsubscribeSnapshot = subscribeRecoveryFromFirestore(
            user.uid,
            (snapshotData, snapshotUpdatedMs) => {
              knownDocExistsRef.current = true;
              const sig = getCloudSyncSignature(snapshotData);
              if (
                sig === lastRemoteSigRef.current ||
                sig === getCloudSyncSignature(dataRef.current)
              ) {
                lastSyncedPayloadRef.current = sanitizeRecoveryPayload(snapshotData);
                return;
              }
              if (
                snapshotUpdatedMs > 0 &&
                getLocalUpdatedAtMs() > snapshotUpdatedMs + 1000 &&
                dataRef.current.trackers.length > 0
              ) {
                return;
              }
              lastSyncedPayloadRef.current = sanitizeRecoveryPayload(snapshotData);
              lastRemoteSigRef.current = sig;
              saveLocalUpdatedAtMs(snapshotUpdatedMs || Date.now());
              hydratingFromRemoteRef.current = true;
              setData((prev) => ({
                ...snapshotData,
                activeTrackerId:
                  prev.activeTrackerId &&
                  snapshotData.trackers.some((t) => t.id === prev.activeTrackerId)
                    ? prev.activeTrackerId
                    : snapshotData.activeTrackerId,
              }));
            }
          );
        } catch (err) {
          if (isQuotaOrBackoffError(err)) {
            firestoreBackoffUntilRef.current = Date.now() + firestoreBackoffMsRef.current;
          } else {
            console.error('Could not initialize cloud sync:', err);
          }
          cloudReadyUidRef.current = user.uid;
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubscribeAuth();
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
      }
    };
  }, []);

  // Sync email schedule quickly to local Express backend
  useEffect(() => {
    if (!authUser || cloudReadyUidRef.current !== authUser.uid) return;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const idToken = await authUser.getIdToken();
          await syncBackendEmailSchedule(idToken, data);
        } catch {
          // Ignore transient backend sync pauses
        }
      })();
    }, 450);

    return () => window.clearTimeout(timer);
  }, [authUser, data]);

  // Sync meaningful state changes to Firestore with a 2s debounce and quota backoff
  useEffect(() => {
    if (!authUser || cloudReadyUidRef.current !== authUser.uid) return;

    const currentSig = getCloudSyncSignature(data);
    if (currentSig === lastRemoteSigRef.current) return;

    const now = Date.now();
    const waitMs = Math.max(2000, firestoreBackoffUntilRef.current - now);

    const timer = window.setTimeout(() => {
      void (async () => {
        if (Date.now() < firestoreBackoffUntilRef.current) return;
        const latestData = dataRef.current;
        const latestSig = getCloudSyncSignature(latestData);
        if (latestSig === lastRemoteSigRef.current) return;

        try {
          const saved = await saveRecoveryToFirestore(
            authUser.uid,
            latestData,
            lastSyncedPayloadRef.current,
            knownDocExistsRef.current
          );
          if (saved) {
            knownDocExistsRef.current = true;
            lastSyncedPayloadRef.current = saved;
            lastRemoteSigRef.current = latestSig;
          }
          firestoreBackoffUntilRef.current = 0;
          firestoreBackoffMsRef.current = 60_000;
        } catch (err) {
          if (isQuotaOrBackoffError(err)) {
            const delay = firestoreBackoffMsRef.current;
            firestoreBackoffUntilRef.current = Date.now() + delay;
            firestoreBackoffMsRef.current = Math.min(delay * 2, 300_000);
          } else {
            console.error('Sync update paused:', err);
          }
        }
      })();
    }, waitMs);

    return () => window.clearTimeout(timer);
  }, [authUser, data]);

  // Periodically check if backend scheduler already sent today's email automatically
  useEffect(() => {
    if (
      !authUser ||
      !data.congratsEmail.enabled ||
      data.congratsEmail.optedOut ||
      !resendConfigured
    ) {
      return;
    }

    const pollBackendSent = async () => {
      try {
        const idToken = await authUser.getIdToken();
        const status = await fetchBackendScheduleStatus(idToken);
        if (
          status.lastSentDateKey &&
          status.lastSentDateKey !== dataRef.current.congratsEmail.lastSentDateKey
        ) {
          setData((prev) => ({
            ...prev,
            congratsEmail: {
              ...prev.congratsEmail,
              lastSentDateKey: status.lastSentDateKey,
            },
          }));
        }
      } catch {
        // Ignore transient network errors while polling status
      }
    };

    const timer = window.setInterval(() => {
      void pollBackendSent();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [authUser, data.congratsEmail.enabled, data.congratsEmail.optedOut, resendConfigured]);

  // Run auto-tracker check-ins on load and every 30 seconds (backfills offline/missed days)
  const syncAutoCheckIns = useCallback(() => {
    setData((prev) => {
      if (!prev.autoTracker.enabled || prev.trackers.length === 0) return prev;
      const now = new Date();
      let changed = false;

      const updatedTrackers = prev.trackers.map((t) => {
        const nextCheckIns = computeAutoCheckInDates(
          t.startDateISO,
          prev.autoTracker.enabledSinceISO,
          prev.autoTracker.scheduleTime,
          t.checkIns,
          now
        );
        if (
          nextCheckIns.length !== t.checkIns.length ||
          nextCheckIns.some((d, i) => d !== t.checkIns[i])
        ) {
          changed = true;
          return { ...t, checkIns: nextCheckIns };
        }
        return t;
      });

      if (!changed) return prev;
      return {
        ...prev,
        trackers: updatedTrackers,
      };
    });
  }, []);

  useEffect(() => {
    if (!data.autoTracker.enabled) return;
    syncAutoCheckIns();
    const timer = window.setInterval(syncAutoCheckIns, 30000);
    return () => window.clearInterval(timer);
  }, [data.autoTracker.enabled, data.autoTracker.scheduleTime, syncAutoCheckIns]);

  // Detect any newly reached milestone on mount or day rollover
  useEffect(() => {
    if (celebration || slipTargetId !== null || data.trackers.length === 0) return;

    const now = new Date();
    const todayKey = getLocalDateKey(now);

    for (const tracker of data.trackers) {
      const isCheckedToday = tracker.checkIns.includes(todayKey);
      const metrics = calculateSobrietyMetrics(tracker.startDateISO, now, isCheckedToday);
      const highestReached = getHighestReachedMilestone(metrics.totalDays);

      if (tracker.acknowledgedMilestone === undefined) {
        setData((prev) => ({
          ...prev,
          trackers: prev.trackers.map((t) =>
            t.id === tracker.id
              ? { ...t, acknowledgedMilestone: highestReached }
              : t
          ),
        }));
        return;
      }

      if (highestReached > tracker.acknowledgedMilestone) {
        setCelebration({
          trackerId: tracker.id,
          trackerName: tracker.name,
          milestoneDays: highestReached,
          nextTrackerId: null,
        });
        return;
      }
    }
  }, [data.trackers, celebration, slipTargetId]);

  const handleFinishOnboarding = (drafts: TrackerDraft[]) => {
    const newTrackers: QuitTracker[] = drafts.map((draft) => ({
      id: createTrackerId(),
      name: draft.name,
      startDateISO: draft.startDateISO,
      checkIns: [],
      acknowledgedMilestone: getInitialAcknowledgedMilestone(draft.startDateISO, []),
    }));
    setData((prev) => ({
      ...prev,
      trackers: newTrackers,
      activeTrackerId: newTrackers[0]?.id ?? null,
    }));
    setActiveTab('home');
  };

  const handleAddTracker = (draft: TrackerDraft) => {
    const now = new Date();
    const initialCheckIns = data.autoTracker.enabled
      ? computeAutoCheckInDates(
          draft.startDateISO,
          data.autoTracker.enabledSinceISO,
          data.autoTracker.scheduleTime,
          [],
          now
        )
      : [];

    const created: QuitTracker = {
      id: createTrackerId(),
      name: draft.name,
      startDateISO: draft.startDateISO,
      checkIns: initialCheckIns,
      acknowledgedMilestone: getInitialAcknowledgedMilestone(
        draft.startDateISO,
        initialCheckIns
      ),
    };
    setData((prev) => ({
      ...prev,
      trackers: [...prev.trackers, created],
      activeTrackerId: created.id,
    }));
    setModalState({ type: 'closed' });
  };

  const handleUpdateTracker = (trackerId: string, draft: TrackerDraft) => {
    setData((prev) => ({
      ...prev,
      trackers: prev.trackers.map((t) =>
        t.id === trackerId
          ? {
              ...t,
              name: draft.name,
              startDateISO: draft.startDateISO,
              acknowledgedMilestone: getInitialAcknowledgedMilestone(
                draft.startDateISO,
                t.checkIns
              ),
            }
          : t
      ),
    }));
    setModalState({ type: 'closed' });
  };

  const handleDeleteTracker = (trackerId: string) => {
    setData((prev) => {
      const remaining = prev.trackers.filter((t) => t.id !== trackerId);
      const nextActive =
        prev.activeTrackerId === trackerId
          ? remaining[0]?.id ?? null
          : prev.activeTrackerId;
      return {
        ...prev,
        trackers: remaining,
        activeTrackerId: nextActive,
      };
    });
    setModalState({ type: 'closed' });
  };

  const handleToggleCheckInToday = (trackerId: string): boolean => {
    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const target = data.trackers.find((t) => t.id === trackerId);
    if (!target) return false;

    const wasCheckedIn = target.checkIns.includes(todayKey);
    const updatedCheckIns = wasCheckedIn
      ? target.checkIns.filter((d) => d !== todayKey)
      : [...target.checkIns, todayKey];

    let triggeredCelebration = false;
    if (!wasCheckedIn) {
      const nextMetrics = calculateSobrietyMetrics(target.startDateISO, now, true);
      const highestReached = getHighestReachedMilestone(nextMetrics.totalDays);
      const prevAcknowledged = target.acknowledgedMilestone ?? 0;

      if (highestReached > prevAcknowledged) {
        triggeredCelebration = true;

        const currentIdx = data.trackers.findIndex((t) => t.id === trackerId);
        let nextTrackerId: string | null = null;
        if (data.trackers.length > 1) {
          for (let offset = 1; offset < data.trackers.length; offset++) {
            const candidate =
              data.trackers[(currentIdx + offset) % data.trackers.length];
            if (!candidate.checkIns.includes(todayKey)) {
              nextTrackerId = candidate.id;
              break;
            }
          }
        }

        setCelebration({
          trackerId: target.id,
          trackerName: target.name,
          milestoneDays: highestReached,
          nextTrackerId,
        });
      }
    }

    setData((prev) => ({
      ...prev,
      trackers: prev.trackers.map((t) =>
        t.id === trackerId ? { ...t, checkIns: updatedCheckIns } : t
      ),
    }));

    return triggeredCelebration;
  };

  const handleContinueCelebration = () => {
    if (!celebration) return;
    const { trackerId, milestoneDays, nextTrackerId } = celebration;
    setData((prev) => ({
      ...prev,
      activeTrackerId: nextTrackerId ?? prev.activeTrackerId,
      trackers: prev.trackers.map((t) =>
        t.id === trackerId
          ? {
              ...t,
              acknowledgedMilestone: Math.max(
                t.acknowledgedMilestone ?? 0,
                milestoneDays
              ),
            }
          : t
      ),
    }));
    setCelebration(null);
  };

  const handleLogSlip = ({
    trackerId,
    newStartDateISO,
    trigger,
    note,
  }: SlipSubmission) => {
    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const currentSnapshot = dataRef.current;
    const target = currentSnapshot.trackers.find((t) => t.id === trackerId);

    if (target) {
      const wasCheckedToday = target.checkIns.includes(todayKey);
      const prevMetrics = calculateSobrietyMetrics(
        target.startDateISO,
        now,
        wasCheckedToday
      );
      const lengthDays = prevMetrics.totalDays;
      const totalPriorSoberDays = (target.priorSoberDays ?? 0) + lengthDays;
      const otherTrackers = currentSnapshot.trackers.filter(
        (t) => t.id !== trackerId
      );
      const recipientEmail =
        currentSnapshot.congratsEmail.recipientEmail.trim() ||
        authUser?.email ||
        '';

      const historyEntry: PastStreak = {
        id: createTrackerId(),
        trackerId: target.id,
        trackerName: target.name,
        startDateISO: target.startDateISO,
        endDateISO: newStartDateISO,
        lengthDays,
        trigger,
        note,
      };

      const nextAcknowledged = getInitialAcknowledgedMilestone(newStartDateISO, []);

      setData((prev) => ({
        ...prev,
        activeTrackerId: target.id,
        streakHistory: [...prev.streakHistory, historyEntry],
        trackers: prev.trackers.map((t) =>
          t.id === trackerId
            ? {
                ...t,
                startDateISO: newStartDateISO,
                checkIns: [],
                bestStreakRecorded: Math.max(t.bestStreakRecorded ?? 0, lengthDays),
                priorSoberDays: totalPriorSoberDays,
                acknowledgedMilestone: nextAcknowledged,
              }
            : t
        ),
      }));

      if (
        authUser &&
        resendConfigured &&
        !currentSnapshot.congratsEmail.optedOut &&
        isValidEmail(recipientEmail)
      ) {
        void authUser
          .getIdToken()
          .then((idToken) =>
            sendSlipEncouragementEmail(idToken, {
              recipientEmail,
              data: currentSnapshot,
              trackerName: target.name,
              previousStreakDays: lengthDays,
              totalPriorSoberDays,
              trigger,
              note,
              otherTrackers,
            })
          )
          .catch(() => {
            // Do not interrupt slip logging if email delivery is temporarily unavailable
          });
      }
    }

    setSlipTargetId(null);
    setActiveTab('home');
  };

  const handleToggleTheme = () => {
    setData((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleUpdateProfile = (profile: RecoveryData['profile']) => {
    setData((prev) => ({
      ...prev,
      profile,
    }));
  };

  const handleUpdateAutoTracker = (autoTracker: AutoTrackerSettings) => {
    setData((prev) => ({
      ...prev,
      autoTracker,
    }));
  };

  const handleToggleAutoTracker = () => {
    setData((prev) => {
      const nextEnabled = !prev.autoTracker.enabled;
      return {
        ...prev,
        autoTracker: {
          ...prev.autoTracker,
          enabled: nextEnabled,
          enabledSinceISO: nextEnabled
            ? prev.autoTracker.enabledSinceISO ?? new Date().toISOString()
            : null,
        },
        congratsEmail:
          nextEnabled && !prev.congratsEmail.optedOut
            ? { ...prev.congratsEmail, enabled: true }
            : !nextEnabled
              ? { ...prev.congratsEmail, enabled: false }
              : prev.congratsEmail,
      };
    });
  };

  const handleUpdateCongratsEmail = (congratsEmail: CongratsEmailSettings) => {
    setSendEmailError(null);
    setData((prev) => ({
      ...prev,
      congratsEmail,
    }));
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithGoogleAccount();
    } catch {
      setAuthError('Sign-in was canceled or could not complete. Please try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthError(null);
    await signOutGoogleAccount();
  };

  const handleSendEmailNow = async () => {
    setSendEmailError(null);
    if (!authUser) {
      setSendEmailError('Please sign in with Google first.');
      return;
    }
    if (!isValidEmail(data.congratsEmail.recipientEmail)) {
      setSendEmailError('Save a valid recipient email address in Menu first.');
      setActiveTab('menu');
      return;
    }

    setIsSendingEmailNow(true);
    try {
      const idToken = await authUser.getIdToken();
      await syncBackendEmailSchedule(idToken, data);
      const res = await sendResendCongratsNow(idToken, data);
      if (res.sentDateKey) {
        setData((prev) => ({
          ...prev,
          congratsEmail: {
            ...prev.congratsEmail,
            lastSentDateKey: res.sentDateKey,
          },
        }));
      }
    } catch (err) {
      setSendEmailError(
        err instanceof Error ? err.message : 'Could not send email via Resend.'
      );
    } finally {
      setIsSendingEmailNow(false);
    }
  };

  const handleAddCustomNote = (note: string) => {
    const trimmed = note.trim();
    if (!trimmed) return;
    setData((prev) => ({
      ...prev,
      customNotes: [...prev.customNotes, trimmed],
    }));
  };

  const handleRemoveCustomNote = (index: number) => {
    setData((prev) => ({
      ...prev,
      customNotes: prev.customNotes.filter((_, i) => i !== index),
    }));
  };

  if (data.trackers.length === 0) {
    return (
      <TrackerSetup
        mode="onboarding"
        onFinishOnboarding={handleFinishOnboarding}
      />
    );
  }

  const activeTracker =
    data.trackers.find((t) => t.id === data.activeTrackerId) ?? data.trackers[0];

  const editingTracker =
    modalState.type === 'edit'
      ? data.trackers.find((t) => t.id === modalState.trackerId) ?? null
      : null;

  return (
    <>
      {activeTab === 'home' && (
        <HomeScreen
          trackers={data.trackers}
          activeTracker={activeTracker}
          streakHistory={data.streakHistory}
          customNotes={data.customNotes}
          profile={data.profile}
          autoTracker={data.autoTracker}
          congratsEmail={data.congratsEmail}
          isSignedIn={Boolean(authUser)}
          isSigningIn={isSigningIn}
          authError={authError}
          resendConfigured={resendConfigured}
          isSendingEmailNow={isSendingEmailNow}
          sendEmailError={sendEmailError}
          onSelectTracker={(id) =>
            setData((prev) => ({ ...prev, activeTrackerId: id }))
          }
          onToggleCheckInToday={handleToggleCheckInToday}
          onToggleAutoTracker={handleToggleAutoTracker}
          onOpenProfile={() => setActiveTab('menu')}
          onOpenSlipScreen={(trackerId) => setSlipTargetId(trackerId)}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onSendEmailNow={() => void handleSendEmailNow()}
        />
      )}

      {activeTab === 'milestones' && (
        <MilestonesScreen
          trackers={data.trackers}
          activeTracker={activeTracker}
          streakHistory={data.streakHistory}
          onSelectTracker={(id) =>
            setData((prev) => ({ ...prev, activeTrackerId: id }))
          }
        />
      )}

      {activeTab === 'menu' && (
        <MenuScreen
          trackers={data.trackers}
          streakHistory={data.streakHistory}
          customNotes={data.customNotes}
          theme={data.theme}
          profile={data.profile}
          autoTracker={data.autoTracker}
          congratsEmail={data.congratsEmail}
          userEmail={authUser?.email ?? null}
          isSignedIn={Boolean(authUser)}
          isSigningIn={isSigningIn}
          authError={authError}
          resendConfigured={resendConfigured}
          isSendingEmailNow={isSendingEmailNow}
          sendEmailError={sendEmailError}
          onUpdateProfile={handleUpdateProfile}
          onToggleAutoTracker={handleToggleAutoTracker}
          onUpdateAutoTracker={handleUpdateAutoTracker}
          onUpdateCongratsEmail={handleUpdateCongratsEmail}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onGoogleSignOut={() => void handleGoogleSignOut()}
          onSendEmailNow={() => void handleSendEmailNow()}
          onAddCustomNote={handleAddCustomNote}
          onRemoveCustomNote={handleRemoveCustomNote}
          onToggleTheme={handleToggleTheme}
          onOpenAddTracker={() => setModalState({ type: 'add' })}
          onOpenEditTracker={(trackerId) =>
            setModalState({ type: 'edit', trackerId })
          }
          onOpenSlipScreen={() => setSlipTargetId(activeTracker.id)}
        />
      )}

      <BottomNav activeTab={activeTab} onChangeTab={setActiveTab} />

      {modalState.type === 'add' && (
        <TrackerSetup
          mode="add"
          onSaveSingle={handleAddTracker}
          onCancel={() => setModalState({ type: 'closed' })}
        />
      )}

      {modalState.type === 'edit' && editingTracker && (
        <TrackerSetup
          mode="edit"
          initialName={editingTracker.name}
          initialISO={editingTracker.startDateISO}
          onSaveSingle={(draft) => handleUpdateTracker(editingTracker.id, draft)}
          onDelete={() => handleDeleteTracker(editingTracker.id)}
          onCancel={() => setModalState({ type: 'closed' })}
        />
      )}

      <AnimatePresence>
        {slipTargetId !== null && (
          <SlipScreen
            trackers={data.trackers}
            initialTrackerId={slipTargetId}
            willSendEncouragementEmail={
              Boolean(authUser) &&
              resendConfigured &&
              !data.congratsEmail.optedOut &&
              isValidEmail(
                data.congratsEmail.recipientEmail.trim() || authUser?.email || ''
              )
            }
            onSubmit={handleLogSlip}
            onCancel={() => setSlipTargetId(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {celebration && (
          <MilestoneCelebration
            trackerName={celebration.trackerName}
            milestoneDays={celebration.milestoneDays}
            onContinue={handleContinueCelebration}
          />
        )}
      </AnimatePresence>
    </>
  );
}
