import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PositionBadge } from '../components/PositionBadge';
import {
  SubstitutionModal,
  type ConfirmedSwapPair,
} from '../components/SubstitutionModal';
import { TeamBadge } from '../components/TeamBadge';
import type {
  ActiveMatch,
  MatchTeam,
  SubstitutionProposal,
} from '../types/match';
import {
  playRefereeWhistle,
  sendLocalSubstitutionNotification,
  triggerLightTapHaptic,
  triggerSubstitutionHaptics,
  unlockAudioEngine,
} from '../utils/audioHaptics';
import {
  clearNativeBackgroundAlerts,
  stopNativeBackgroundTimer,
  syncNativeBackgroundTimer,
} from '../utils/backgroundTimer';
import { generateId } from '../utils/storage';
import {
  applyBatchSubstitutionToTeam,
  formatClock,
  generateSubstitutionProposal,
  getBatchSizeLabel,
  getTeamTotalGoals,
} from '../utils/substitutionEngine';

const TEAM2_STAGGER_SECONDS = 60;

interface LiveMatchScreenProps {
  match: ActiveMatch;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onUpdateMatch: (updater: (prev: ActiveMatch) => ActiveMatch) => void;
  onFinishMatch: () => void;
}

export function LiveMatchScreen({
  match,
  soundEnabled,
  onToggleSound,
  onUpdateMatch,
  onFinishMatch,
}: LiveMatchScreenProps) {
  const [activeProposal, setActiveProposal] =
    useState<SubstitutionProposal | null>(null);
  const [queuedProposal, setQueuedProposal] =
    useState<SubstitutionProposal | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [teamFilter, setTeamFilter] = useState<'BOTH' | 0 | 1>('BOTH');
  // دكة الاحتياط مفتوحة افتراضياً لإظهار مؤقت وقت اللعب الفعلي لجميع اللاعبين (ملعب + احتياط)
  const [expandedBench, setExpandedBench] = useState<Record<0 | 1, boolean>>({
    0: true,
    1: true,
  });
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const soundRef = useRef(soundEnabled);
  const activeProposalRef = useRef(activeProposal);
  const processedAlertTokensRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    activeProposalRef.current = activeProposal;
  }, [activeProposal]);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // إبقاء شاشة الهاتف مضاءة أثناء تشغيل المؤقت لمنع توقف المؤقت في الملعب
  useEffect(() => {
    if (!match.isRunning) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (navWithWakeLock.wakeLock) {
      void navWithWakeLock.wakeLock
        .request('screen')
        .then((sentinel) => {
          wakeLock = sentinel;
        })
        .catch(() => {});
    }
    return () => {
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
      }
    };
  }, [match.isRunning]);

  // إطلاق رسالة التبديل الكاملة مع الصافرة والاهتزاز فور انتهاء الوقت
  const triggerTeamSubstitutionAlert = useCallback(
    (teamIndex: 0 | 1, snapshot: ActiveMatch, alertCycle: number) => {
      const team = snapshot.teams[teamIndex];
      const { proposal, emptyReason } = generateSubstitutionProposal(
        team,
        teamIndex,
        snapshot.settings,
        alertCycle
      );

      playRefereeWhistle(teamIndex === 0 ? 'team1' : 'team2', soundRef.current);
      void triggerSubstitutionHaptics();

      if (!proposal) {
        if (emptyReason) {
          showToast(emptyReason);
        }
        return;
      }

      void sendLocalSubstitutionNotification(
        proposal.teamName,
        proposal.pairs.map((p) => ({
          outName: p.outPlayer.name,
          inName: p.inPlayer.name,
        }))
      );

      if (activeProposalRef.current) {
        setQueuedProposal(proposal);
      } else {
        setActiveProposal(proposal);
      }
    },
    [showToast]
  );

  // استهلاك طابور التنبيهات المولّدة عند 00:00 بشكل مضمون 100% في React 19
  useEffect(() => {
    const pending = match.pendingSubAlerts;
    if (!pending || pending.length === 0) return;

    const toProcess = pending.filter(
      (item) => !processedAlertTokensRef.current.has(item.token)
    );
    if (toProcess.length === 0) return;

    toProcess.forEach((item) => {
      processedAlertTokensRef.current.add(item.token);
      triggerTeamSubstitutionAlert(item.teamIndex, match, item.cycle);
    });

    const consumedTokens = new Set(toProcess.map((item) => item.token));
    onUpdateMatch((prev) => ({
      ...prev,
      pendingSubAlerts: (prev.pendingSubAlerts ?? []).filter(
        (item) => !consumedTokens.has(item.token)
      ),
    }));
  }, [match, onUpdateMatch, triggerTeamSubstitutionAlert]);

  // مزامنة خدمة الخلفية الأصلية في أندرويد (Foreground Service) لتشغيل المؤقت والصفارة والإشعارات عند تصغير التطبيق
  const syncSignature = `${match.isRunning}-${match.timerPhase}-${match.cycle}-${match.settings.intervalMinutes}-${match.settings.mode}-${match.settings.playersPerSubstitution}-${match.settings.excludeGoalkeeper}-${match.substitutionLog.length}-${soundEnabled}`;
  const latestMatchForBgRef = useRef(match);
  useEffect(() => {
    latestMatchForBgRef.current = match;
  }, [match]);

  useEffect(() => {
    const snapshot = latestMatchForBgRef.current;
    if (snapshot.isRunning) {
      void syncNativeBackgroundTimer(snapshot, soundEnabled);
    } else {
      void stopNativeBackgroundTimer();
    }
  }, [syncSignature, soundEnabled]);

  // تنظيف إشعارات الخلفية فور العودة لفتح التطبيق
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void clearNativeBackgroundAlerts();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // محرك المؤقت الدقيق: يزيد وقت اللعب الفعلي للاعبين داخل الملعب فقط ويطلق تنبيه الفريق الأول عند 00:00 ثم الثاني بعد 60 ثانية
  useEffect(() => {
    if (!match.isRunning) return;

    let lastTimestamp = Date.now();

    const intervalId = window.setInterval(() => {
      const now = Date.now();
      const deltaSeconds = Math.floor((now - lastTimestamp) / 1000);
      if (deltaSeconds < 1) return;
      lastTimestamp += deltaSeconds * 1000;

      onUpdateMatch((prev) => {
        if (!prev.isRunning) return prev;

        const current: ActiveMatch = {
          ...prev,
          teams: [
            {
              ...prev.teams[0],
              players: prev.teams[0].players.map((p) => ({ ...p })),
            },
            {
              ...prev.teams[1],
              players: prev.teams[1].players.map((p) => ({ ...p })),
            },
          ],
          pendingSubAlerts: [...(prev.pendingSubAlerts ?? [])],
        };

        const fullInterval = current.settings.intervalMinutes * 60;
        const nextCycleMainSeconds =
          fullInterval > TEAM2_STAGGER_SECONDS
            ? fullInterval - TEAM2_STAGGER_SECONDS
            : fullInterval;

        for (let step = 0; step < deltaSeconds; step += 1) {
          current.elapsedMatchSeconds += 1;

          // تحديث مؤقت وقت اللعب الفعلي (فقط لمن هم داخل الملعب) ووقت الانتظار للاحتياط
          for (let t = 0; t < 2; t += 1) {
            const team = current.teams[t];
            for (let i = 0; i < team.players.length; i += 1) {
              const p = team.players[i];
              if (p.status === 'ON_PITCH') {
                p.totalPlaySeconds += 1;
                p.currentStintSeconds += 1;
              } else {
                p.benchWaitSeconds += 1;
              }
            }
          }

          if (current.timerPhase === 'MAIN_COUNTDOWN') {
            current.mainSecondsLeft -= 1;

            if (current.mainSecondsLeft <= 0) {
              const token = `c${current.cycle}-t0-${current.elapsedMatchSeconds}`;
              // منع تكدّس التبديلات القديمة لنفس الفريق إذا كان التطبيق مصغراً لعدة دورات
              current.pendingSubAlerts = (current.pendingSubAlerts ?? []).filter(
                (a) => a.teamIndex !== 0
              );
              current.pendingSubAlerts.push({
                token,
                teamIndex: 0,
                cycle: current.cycle,
              });

              // فاصل التأخير الذكي: 60 ثانية بالضبط قبل تنبيه الفريق الثاني
              current.timerPhase = 'TEAM2_DELAY';
              current.mainSecondsLeft = 0;
              current.team2DelayLeft = TEAM2_STAGGER_SECONDS;
            }
          } else if (current.timerPhase === 'TEAM2_DELAY') {
            current.team2DelayLeft -= 1;

            if (current.team2DelayLeft <= 0) {
              const token = `c${current.cycle}-t1-${current.elapsedMatchSeconds}`;
              current.pendingSubAlerts = (current.pendingSubAlerts ?? []).filter(
                (a) => a.teamIndex !== 1
              );
              current.pendingSubAlerts.push({
                token,
                teamIndex: 1,
                cycle: current.cycle,
              });

              // العودة تلقائياً للدورة التالية مع خصم الدقيقة التي انقضت بالفعل أثناء انتظار الفريق الثاني
              current.timerPhase = 'MAIN_COUNTDOWN';
              current.mainSecondsLeft = nextCycleMainSeconds;
              current.team2DelayLeft = 0;
              current.cycle += 1;
            }
          }
        }

        return current;
      });
    }, 250);

    return () => window.clearInterval(intervalId);
  }, [match.isRunning, onUpdateMatch]);

  const handleToggleRunning = () => {
    unlockAudioEngine();
    void triggerLightTapHaptic();
    onUpdateMatch((prev) => ({
      ...prev,
      isRunning: !prev.isRunning,
    }));
  };

  const handleConfirmResetTimer = () => {
    setConfirmResetOpen(false);
    setActiveProposal(null);
    setQueuedProposal(null);
    onUpdateMatch((prev) => ({
      ...prev,
      isRunning: false,
      timerPhase: 'MAIN_COUNTDOWN',
      mainSecondsLeft: prev.settings.intervalMinutes * 60,
      team2DelayLeft: 0,
      pendingSubAlerts: [],
    }));
    showToast('تمت إعادة ضبط مؤقت التبديل.');
  };

  const closeCurrentProposalAndDequeue = () => {
    if (queuedProposal) {
      const next = queuedProposal;
      setQueuedProposal(null);
      setActiveProposal(next);
    } else {
      setActiveProposal(null);
    }
  };

  const handleConfirmSubstitution = (confirmedPairs: ConfirmedSwapPair[]) => {
    if (!activeProposal || confirmedPairs.length === 0) return;
    const { teamIndex, teamName } = activeProposal;

    void triggerLightTapHaptic();

    onUpdateMatch((prev) => {
      const targetTeam = prev.teams[teamIndex];
      const loggedPairs = confirmedPairs.map((pair) => {
        const outP = targetTeam.players.find((p) => p.id === pair.outPlayerId);
        const inP = targetTeam.players.find((p) => p.id === pair.inPlayerId);
        return {
          outPlayerName: outP?.name ?? '',
          inPlayerName: inP?.name ?? '',
        };
      });

      const updatedTeam = applyBatchSubstitutionToTeam(
        targetTeam,
        confirmedPairs,
        prev.cycle
      );

      const nextTeams: [MatchTeam, MatchTeam] =
        teamIndex === 0
          ? [updatedTeam, prev.teams[1]]
          : [prev.teams[0], updatedTeam];

      return {
        ...prev,
        teams: nextTeams,
        substitutionLog: [
          {
            id: generateId('sub'),
            cycle: prev.cycle,
            elapsedSeconds: prev.elapsedMatchSeconds,
            teamIndex,
            teamName,
            pairs: loggedPairs,
            skipped: false,
          },
          ...prev.substitutionLog,
        ],
      };
    });

    showToast(
      confirmedPairs.length > 1
        ? `تم تبديل ${confirmedPairs.length} لاعبين لفريق ${teamName} دفعة واحدة.`
        : `تم تأكيد التبديل لفريق ${teamName} بنجاح.`
    );
    closeCurrentProposalAndDequeue();
  };

  const handleSkipSubstitution = () => {
    if (!activeProposal) return;
    const { teamIndex, teamName, pairs } = activeProposal;

    onUpdateMatch((prev) => ({
      ...prev,
      substitutionLog: [
        {
          id: generateId('sub'),
          cycle: prev.cycle,
          elapsedSeconds: prev.elapsedMatchSeconds,
          teamIndex,
          teamName,
          pairs: pairs.map((p) => ({
            outPlayerName: p.outPlayer.name,
            inPlayerName: p.inPlayer.name,
          })),
          skipped: true,
        },
        ...prev.substitutionLog,
      ],
    }));

    showToast(`تم تخطي تبديل فريق ${teamName} لهذه الدورة.`);
    closeCurrentProposalAndDequeue();
  };

  const handleGoalDelta = (
    teamIndex: 0 | 1,
    playerId: string,
    delta: 1 | -1
  ) => {
    void triggerLightTapHaptic();
    onUpdateMatch((prev) => {
      const nextTeams: [MatchTeam, MatchTeam] = [prev.teams[0], prev.teams[1]];
      nextTeams[teamIndex] = {
        ...prev.teams[teamIndex],
        players: prev.teams[teamIndex].players.map((player) => {
          if (player.id !== playerId) return player;
          return {
            ...player,
            goals: Math.max(0, player.goals + delta),
          };
        }),
      };
      return {
        ...prev,
        teams: nextTeams,
      };
    });
  };

  const handleManualSubRequest = (teamIndex: 0 | 1) => {
    unlockAudioEngine();
    const { proposal, emptyReason } = generateSubstitutionProposal(
      match.teams[teamIndex],
      teamIndex,
      match.settings,
      match.cycle
    );
    if (!proposal) {
      showToast(emptyReason ?? 'لا يمكن إجراء تبديل حالياً.');
      return;
    }
    setActiveProposal(proposal);
  };

  const [team1, team2] = match.teams;
  const score1 = getTeamTotalGoals(team1);
  const score2 = getTeamTotalGoals(team2);

  const isTeam2Delay = match.timerPhase === 'TEAM2_DELAY';
  const displayedSeconds = isTeam2Delay
    ? match.team2DelayLeft
    : match.mainSecondsLeft;
  const fullIntervalSeconds = match.settings.intervalMinutes * 60;
  const expectedMainPhaseSeconds =
    match.cycle > 1 && fullIntervalSeconds > TEAM2_STAGGER_SECONDS
      ? fullIntervalSeconds - TEAM2_STAGGER_SECONDS
      : fullIntervalSeconds;
  const totalPhaseSeconds = isTeam2Delay
    ? TEAM2_STAGGER_SECONDS
    : Math.max(match.mainSecondsLeft, expectedMainPhaseSeconds);
  const progressPercent = Math.min(
    100,
    Math.max(0, (displayedSeconds / Math.max(1, totalPhaseSeconds)) * 100)
  );

  const visibleTeamIndices: Array<0 | 1> =
    teamFilter === 'BOTH' ? [0, 1] : [teamFilter];

  const batchSummaryLabel = getBatchSizeLabel(
    match.settings.playersPerSubstitution ?? 1
  );

  return (
    <div className="mx-auto w-full max-w-lg px-3.5 pb-28 pt-3">
      {/* شريط التحكم العلوي */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-slate-200">
            <span
              className={`h-2 w-2 rounded-full ${
                match.isRunning ? 'animate-pulse bg-emerald-400' : 'bg-slate-500'
              }`}
            />
            {match.format}vs{match.format} • الدورة {match.cycle}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              unlockAudioEngine();
              playRefereeWhistle('test', true);
              void triggerLightTapHaptic();
            }}
            title="تجربة صوت الصفارة"
            aria-label="تجربة صوت الصفارة"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-amber-400 hover:bg-slate-800"
          >
            <BellRing size={18} />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'كتم الصفارة' : 'تشغيل الصفارة'}
            aria-label={soundEnabled ? 'كتم الصفارة' : 'تشغيل الصفارة'}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
              soundEnabled
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-800 bg-slate-900 text-slate-500'
            }`}
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>

          <button
            id="btn-end-match"
            type="button"
            onClick={() => setConfirmEndOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600/90 px-3.5 text-xs font-black text-white shadow transition hover:bg-red-500 active:scale-95"
          >
            <Flag size={14} />
            إنهاء المباراة
          </button>
        </div>
      </div>

      {/* إشعار سريع (Toast) */}
      {toastMessage && (
        <div
          role="status"
          className="animate-modal-in mb-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/85 px-4 py-2.5 text-center text-xs font-extrabold text-emerald-200 shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      {/* 1. لوحة النتيجة الإجمالية في الأعلى */}
      <section
        aria-label="لوحة النتيجة"
        className="stadium-card-elevated mb-3.5 rounded-3xl p-4"
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex flex-col items-center text-center">
            <TeamBadge color={team1.color} size="md" className="mb-1.5" />
            <span className="line-clamp-1 text-sm font-black text-white">
              {team1.name}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              الفريق الأول
            </span>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950/90 px-4 py-2.5">
            <span
              id="score-team-1"
              className="min-w-[34px] text-center text-4xl font-black text-white tabular-nums"
            >
              {score1}
            </span>
            <span className="text-xl font-black text-slate-500">:</span>
            <span
              id="score-team-2"
              className="min-w-[34px] text-center text-4xl font-black text-white tabular-nums"
            >
              {score2}
            </span>
          </div>

          <div className="flex flex-col items-center text-center">
            <TeamBadge color={team2.color} size="md" className="mb-1.5" />
            <span className="line-clamp-1 text-sm font-black text-white">
              {team2.name}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              الفريق الثاني
            </span>
          </div>
        </div>
      </section>

      {/* 2. مؤقت التبديلات الوحيد مع نظام تأخير الـ 60 ثانية */}
      <section
        aria-label="مؤقت التبديلات"
        className={`mb-4 rounded-3xl border p-4 transition-all ${
          isTeam2Delay
            ? 'animate-urgent-ring border-amber-500/70 bg-gradient-to-b from-amber-950/50 to-slate-950/95'
            : 'stadium-card'
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${
              isTeam2Delay ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            <Timer size={15} />
            {isTeam2Delay
              ? `تأخير الدقيقة الواحدة — تبديل ${team2.name} قريباً`
              : `مؤقت التبديل القادم (${team1.name})`}
          </span>

          <span className="whitespace-nowrap rounded-lg bg-slate-900/90 px-2 py-0.5 text-[11px] font-extrabold text-slate-300 tabular-nums">
            كل {match.settings.intervalMinutes} د • {batchSummaryLabel}
          </span>
        </div>

        <div className="my-2 text-center">
          <div
            id="substitution-timer-display"
            dir="ltr"
            className={`text-6xl font-black leading-none tracking-tight tabular-nums ${
              isTeam2Delay
                ? 'text-amber-400'
                : displayedSeconds <= 15 && match.isRunning
                  ? 'text-red-400'
                  : 'text-white'
            }`}
          >
            {formatClock(displayedSeconds)}
          </div>
          <p className="mt-2 text-xs font-bold text-slate-300">
            {isTeam2Delay
              ? `انتهى وقت ${team1.name} • سيصدر تنبيه ${team2.name} تلقائياً بعد انتهاء العد`
              : match.isRunning
                ? `التبديل التالي: ${team1.name} ثم ${team2.name} بعد دقيقة واحدة`
                : 'اضغط "بدء المؤقت" لبدء العد التنازلي ومؤقتات لعب اللاعبين'}
          </p>
        </div>

        <div className="mb-4 mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isTeam2Delay ? 'bg-amber-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-2.5">
          <button
            id="btn-timer-toggle"
            type="button"
            onClick={handleToggleRunning}
            className={`flex min-h-[58px] items-center justify-center gap-2.5 rounded-2xl px-5 text-lg font-black shadow-lg transition active:scale-[0.98] ${
              match.isRunning
                ? 'bg-amber-500 text-slate-950 shadow-amber-500/20 hover:bg-amber-400'
                : 'bg-emerald-500 text-slate-950 shadow-emerald-500/25 hover:bg-emerald-400'
            }`}
          >
            {match.isRunning ? (
              <>
                <Pause size={22} fill="currentColor" />
                إيقاف مؤقت
              </>
            ) : (
              <>
                <Play size={22} fill="currentColor" />
                بدء المؤقت
              </>
            )}
          </button>

          <button
            id="btn-timer-reset"
            type="button"
            onClick={() => {
              if (
                match.isRunning ||
                match.mainSecondsLeft !== match.settings.intervalMinutes * 60 ||
                isTeam2Delay
              ) {
                setConfirmResetOpen(true);
              }
            }}
            aria-label="إعادة ضبط المؤقت"
            className="flex min-h-[58px] items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800/90 px-4 text-sm font-extrabold text-slate-200 transition hover:bg-slate-700 active:scale-[0.97]"
          >
            <RotateCcw size={18} />
            إعادة ضبط
          </button>
        </div>
      </section>

      {/* شريط عرض الفريقين أو فريق واحد */}
      <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-1">
        <button
          type="button"
          onClick={() => setTeamFilter('BOTH')}
          className={`min-h-[40px] rounded-xl text-xs font-extrabold transition ${
            teamFilter === 'BOTH'
              ? 'bg-slate-200 text-slate-950'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          الفريقان معاً
        </button>
        <button
          type="button"
          onClick={() => setTeamFilter(0)}
          className={`min-h-[40px] truncate rounded-xl px-2 text-xs font-extrabold transition ${
            teamFilter === 0
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          {team1.name}
        </button>
        <button
          type="button"
          onClick={() => setTeamFilter(1)}
          className={`min-h-[40px] truncate rounded-xl px-2 text-xs font-extrabold transition ${
            teamFilter === 1
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          {team2.name}
        </button>
      </div>

      {/* 3. قوائم لاعبي الفريقين مع مؤقت وقت اللعب الفعلي (MM:SS) وعداد الأهداف */}
      <div className="space-y-4">
        {visibleTeamIndices.map((teamIdx) => {
          const team = match.teams[teamIdx];
          const onPitch = team.players.filter((p) => p.status === 'ON_PITCH');
          const bench = team.players.filter((p) => p.status === 'BENCH');
          const teamGoals = getTeamTotalGoals(team);
          const isBenchOpen = expandedBench[teamIdx];

          return (
            <section
              key={team.id}
              aria-label={`لاعبو ${team.name}`}
              className="stadium-card overflow-hidden rounded-3xl"
            >
              {/* ترويسة الفريق */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/75 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <TeamBadge color={team.color} size="sm" />
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-black text-white">
                      {team.name}
                    </h2>
                    <span className="text-[11px] font-bold text-slate-400">
                      في الملعب: {onPitch.length} • احتياط: {bench.length}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {bench.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleManualSubRequest(teamIdx)}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-extrabold text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      <RefreshCw size={12} />
                      تبديل
                    </button>
                  )}
                  <span className="flex h-9 min-w-[38px] items-center justify-center rounded-xl border border-slate-800 bg-slate-950 px-2.5 text-lg font-black text-white tabular-nums">
                    {teamGoals}
                  </span>
                </div>
              </div>

              {/* اللاعبون داخل الملعب + مؤقت اللعب الفعلي الحي + عداد الأهداف */}
              <div className="divide-y divide-slate-800/75 px-3">
                {onPitch.map((player) => (
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-base font-extrabold text-white">
                          {player.name}
                        </span>
                        {/* مؤقت وقت اللعب الفعلي (يعمل فقط داخل الملعب أثناء تشغيل المؤقت) */}
                        <span
                          data-testid={`playtime-${player.id}`}
                          dir="ltr"
                          title="إجمالي وقت اللعب الفعلي"
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-black tabular-nums ${
                            match.isRunning
                              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-700 bg-slate-800/90 text-slate-300'
                          }`}
                        >
                          <Clock
                            size={11}
                            className={match.isRunning ? 'text-emerald-400' : 'text-slate-400'}
                          />
                          {formatClock(player.totalPlaySeconds)}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center gap-2">
                        <PositionBadge position={player.position} compact />
                        <span className="text-[11px] font-semibold text-slate-400">
                          {match.isRunning ? 'يلعب الآن' : 'متوقف مؤقتاً'}
                        </span>
                      </div>
                    </div>

                    {/* عداد الأهداف (+ كبير و - صغير للتصحيح) */}
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={player.goals === 0}
                        onClick={() => handleGoalDelta(teamIdx, player.id, -1)}
                        aria-label={`إنقاص هدف من ${player.name}`}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95 ${
                          player.goals === 0
                            ? 'cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-600'
                            : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-red-500/20 hover:text-red-300'
                        }`}
                      >
                        <Minus size={15} strokeWidth={2.8} />
                      </button>

                      <span
                        data-testid={`goals-${player.id}`}
                        className={`min-w-[28px] text-center text-2xl font-black tabular-nums ${
                          player.goals > 0 ? 'text-emerald-400' : 'text-slate-300'
                        }`}
                      >
                        {player.goals}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleGoalDelta(teamIdx, player.id, 1)}
                        aria-label={`إضافة هدف لـ ${player.name}`}
                        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-90"
                      >
                        <Plus size={24} strokeWidth={3} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* دكة الاحتياط مع مؤقت اللعب المتوقف لكل لاعب احتياطي */}
              {bench.length > 0 && (
                <div className="border-t border-slate-800/80 bg-slate-950/60">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedBench((prev) => ({
                        ...prev,
                        [teamIdx]: !prev[teamIdx],
                      }))
                    }
                    className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-extrabold text-slate-300 hover:text-white"
                  >
                    <span>دكة الاحتياط ({bench.length}) — المؤقت متوقف</span>
                    {isBenchOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>

                  {isBenchOpen && (
                    <div className="space-y-1.5 px-3 pb-3">
                      {bench.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/75 px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="truncate font-extrabold text-slate-200">
                              {sub.name}
                            </span>
                            {/* مؤقت إجمالي وقت اللعب الفعلي للاعب الاحتياطي (متوقف تلقائياً على الدكة) */}
                            <span
                              data-testid={`playtime-${sub.id}`}
                              dir="ltr"
                              title="إجمالي وقت اللعب الفعلي (متوقف على الدكة)"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 text-[11px] font-black text-amber-300 tabular-nums"
                            >
                              <Clock size={10} className="text-amber-400" />
                              {formatClock(sub.totalPlaySeconds)}
                            </span>
                            <PositionBadge position={sub.position} compact />
                          </div>

                          <div className="flex shrink-0 items-center gap-2 text-[11px] font-semibold text-slate-400 tabular-nums">
                            {sub.goals > 0 && (
                              <span className="font-extrabold text-emerald-400">
                                ⚽ {sub.goals}
                              </span>
                            )}
                            <span>دكة {formatClock(sub.benchWaitSeconds)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* رسالة التبديل الكاملة مع الصافرة (الخارجون بالأحمر والداخلون بالأخضر) */}
      <SubstitutionModal
        key={
          activeProposal
            ? `${activeProposal.teamId}-${activeProposal.pairs
                .map((p) => `${p.outPlayer.id}:${p.inPlayer.id}`)
                .join('|')}`
            : 'closed'
        }
        proposal={activeProposal}
        team={activeProposal ? match.teams[activeProposal.teamIndex] : null}
        excludeGoalkeeper={match.settings.excludeGoalkeeper}
        onConfirm={handleConfirmSubstitution}
        onSkip={handleSkipSubstitution}
        onReplayWhistle={() => {
          unlockAudioEngine();
          playRefereeWhistle(
            activeProposal?.teamIndex === 1 ? 'team2' : 'team1',
            true
          );
          void triggerSubstitutionHaptics();
        }}
        onRerollRandom={
          match.settings.mode === 'fair_rotation' && activeProposal
            ? () => {
                void triggerLightTapHaptic();
                const teamIdx = activeProposal.teamIndex;
                const { proposal } = generateSubstitutionProposal(
                  match.teams[teamIdx],
                  teamIdx,
                  match.settings,
                  match.cycle
                );
                if (proposal) {
                  setActiveProposal(proposal);
                }
              }
            : undefined
        }
      />

      {/* تأكيد إعادة ضبط المؤقت */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="إعادة ضبط المؤقت؟"
        message={`سيتم إيقاف المؤقت وإعادته إلى ${match.settings.intervalMinutes} دقائق دون تغيير النتيجة أو التشكيلة أو أوقات اللعب المسجلة.`}
        confirmLabel="إعادة ضبط"
        onConfirm={handleConfirmResetTimer}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* تأكيد إنهاء المباراة */}
      <ConfirmDialog
        open={confirmEndOpen}
        title="إنهاء المباراة الآن؟"
        message="سيتم إطلاق صافرة النهاية والانتقال إلى شاشة الملخص والهدافين وتقرير أوقات اللعب."
        confirmLabel="نعم، أنهِ المباراة"
        destructive
        onConfirm={() => {
          setConfirmEndOpen(false);
          void stopNativeBackgroundTimer();
          playRefereeWhistle('fulltime', soundEnabled);
          void triggerSubstitutionHaptics();
          onFinishMatch();
        }}
        onCancel={() => setConfirmEndOpen(false)}
      />
    </div>
  );
}
