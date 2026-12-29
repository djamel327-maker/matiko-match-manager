import { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Clock,
  Dices,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import {
  POSITION_LABELS,
  type MatchTeam,
  type SubstitutionProposal,
} from '../types/match';
import { formatClock } from '../utils/substitutionEngine';
import { PositionBadge } from './PositionBadge';
import { TeamBadge } from './TeamBadge';

export interface ConfirmedSwapPair {
  outPlayerId: string;
  inPlayerId: string;
}

interface SubstitutionModalProps {
  proposal: SubstitutionProposal | null;
  team: MatchTeam | null;
  excludeGoalkeeper: boolean;
  onConfirm: (pairs: ConfirmedSwapPair[]) => void;
  onSkip: () => void;
  onReplayWhistle: () => void;
  onRerollRandom?: () => void;
}

export function SubstitutionModal({
  proposal,
  team,
  excludeGoalkeeper,
  onConfirm,
  onSkip,
  onReplayWhistle,
  onRerollRandom,
}: SubstitutionModalProps) {
  const [editablePairs, setEditablePairs] = useState<ConfirmedSwapPair[]>(() =>
    proposal
      ? proposal.pairs.map((pair) => ({
          outPlayerId: pair.outPlayer.id,
          inPlayerId: pair.inPlayer.id,
        }))
      : []
  );
  const [manualOpen, setManualOpen] = useState(false);

  if (!proposal || !team) return null;

  const onPitchPlayers = team.players.filter((p) => p.status === 'ON_PITCH');
  const benchPlayers = team.players.filter((p) => p.status === 'BENCH');

  const resolvedPairs = editablePairs.map((pair, idx) => {
    const fallbackPair = proposal.pairs[idx] ?? proposal.pairs[0];
    const outPlayer =
      onPitchPlayers.find((p) => p.id === pair.outPlayerId) ??
      fallbackPair.outPlayer;
    const inPlayer =
      benchPlayers.find((p) => p.id === pair.inPlayerId) ??
      fallbackPair.inPlayer;
    return {
      outPlayer,
      inPlayer,
      fallbackNotice: fallbackPair?.fallbackNotice,
    };
  });

  const handleChangePairPlayer = (
    pairIndex: number,
    side: 'outPlayerId' | 'inPlayerId',
    nextId: string
  ) => {
    setEditablePairs((prev) =>
      prev.map((item, idx) =>
        idx === pairIndex ? { ...item, [side]: nextId } : item
      )
    );
  };

  const count = resolvedPairs.length;
  const isFairRandom = proposal.modeUsed === 'fair_rotation';
  const fallbackNotices = resolvedPairs
    .map((p) => p.fallbackNotice)
    .filter((n): n is string => Boolean(n));

  return (
    <div
      id="fullscreen-substitution-alert"
      className="fixed inset-0 z-50 flex flex-col bg-[#070C12] text-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sub-modal-team"
    >
      {/* شريط التنبيه العلوي الكامل مع صافرة */}
      <div className="border-b border-amber-500/35 bg-gradient-to-b from-amber-500/22 via-amber-500/10 to-transparent px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/20 px-3 py-1 text-xs font-black text-amber-300">
            <BellRing size={14} className="animate-bounce" />
            <span>
              انتهى الوقت! — {proposal.teamIndex === 0 ? 'الفريق الأول' : 'الفريق الثاني'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              id="btn-replay-whistle"
              type="button"
              onClick={onReplayWhistle}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/20 px-3 text-xs font-black text-amber-200 transition hover:bg-amber-500/30 active:scale-95"
            >
              <Volume2 size={16} />
              إعادة الصفارة
            </button>

            <button
              type="button"
              onClick={onSkip}
              aria-label="إغلاق وتخطي التبديل"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* اسم الفريق ونظام الاختيار التلقائي */}
        <div className="mx-auto mt-3 flex w-full max-w-lg items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <TeamBadge color={proposal.teamColor} size="lg" />
            <div className="min-w-0">
              <h2
                id="sub-modal-team"
                className="truncate text-3xl font-black tracking-tight text-white"
              >
                {proposal.teamName}
              </h2>
              <p className="mt-0.5 text-xs font-bold text-slate-300">
                {isFairRandom
                  ? '🎲 تم تحديد الخارجين تلقائياً بنظام التدوير العشوائي العادل'
                  : proposal.reasonLabel}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* محتوى الرسالة الكاملة: الخارجون بالأحمر + الداخلون بالأخضر */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto w-full max-w-lg space-y-3" data-testid="substitution-pairs-list">
          {/* تنبيه عام إن وُجد */}
          {proposal.summaryNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 p-3 text-xs font-bold leading-relaxed text-amber-200"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0 text-amber-400" />
              <span>{proposal.summaryNotice}</span>
            </div>
          )}

          {/* القسم الأحمر الكبير: الأسماء الخارجة من الملعب */}
          <section
            aria-label="اللاعبون الخارجون"
            data-testid="outgoing-players-section"
            className="rounded-3xl border-2 border-red-500/80 bg-gradient-to-b from-red-950/90 via-red-950/60 to-red-900/35 p-4 shadow-xl shadow-red-950/40"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-black text-red-400">
                <ArrowUpRight size={22} strokeWidth={3} />
                يخرج من الملعب ({count})
              </span>
              {isFairRandom && onRerollRandom && (
                <button
                  id="btn-reroll-random"
                  type="button"
                  onClick={onRerollRandom}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-extrabold text-red-100 transition hover:bg-red-500/30 active:scale-95"
                >
                  <Dices size={14} />
                  قرعة عشوائية أخرى
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {resolvedPairs.map((pair, idx) => (
                <div
                  key={`out-${pair.outPlayer.id}-${idx}`}
                  data-testid="outgoing-player-row"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/45 bg-red-950/75 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-500 text-xs font-black text-white">
                        {idx + 1}
                      </span>
                      <span className="truncate text-2xl font-black tracking-tight text-white">
                        {pair.outPlayer.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 pr-9">
                      <PositionBadge position={pair.outPlayer.position} compact />
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-200 tabular-nums">
                        <Clock size={12} />
                        لعب {formatClock(pair.outPlayer.totalPlaySeconds)}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-red-500/25 px-2.5 py-1 text-xs font-black text-red-300">
                    خارج
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* فاصل السهم الوسطي */}
          <div className="flex items-center justify-center gap-2 py-0.5">
            <div className="h-px flex-1 bg-slate-800" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3.5 py-1 text-xs font-black text-emerald-400">
              <ArrowDown size={15} strokeWidth={3} />
              يدخل مكانهم
              <ArrowDown size={15} strokeWidth={3} />
            </span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>

          {/* القسم الأخضر الكبير: الأسماء الداخلة إلى الملعب */}
          <section
            aria-label="اللاعبون الداخلون"
            data-testid="incoming-players-section"
            className="rounded-3xl border-2 border-emerald-500/85 bg-gradient-to-b from-emerald-950/90 via-emerald-950/60 to-emerald-900/35 p-4 shadow-xl shadow-emerald-950/40"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-black text-emerald-400">
                <ArrowDownLeft size={22} strokeWidth={3} />
                يدخل إلى الملعب ({count})
              </span>
              <span className="text-xs font-bold text-emerald-200/80">
                من دكة الاحتياط
              </span>
            </div>

            <div className="space-y-2.5">
              {resolvedPairs.map((pair, idx) => (
                <div
                  key={`in-${pair.inPlayer.id}-${idx}`}
                  data-testid="incoming-player-row"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/45 bg-emerald-950/75 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-xs font-black text-slate-950">
                        {idx + 1}
                      </span>
                      <span className="truncate text-2xl font-black tracking-tight text-white">
                        {pair.inPlayer.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 pr-9">
                      <PositionBadge position={pair.inPlayer.position} compact />
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-200 tabular-nums">
                        <Clock size={12} />
                        لعب {formatClock(pair.inPlayer.totalPlaySeconds)}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-300/85">
                        • مكان: {pair.outPlayer.name}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-emerald-500/25 px-2.5 py-1 text-xs font-black text-emerald-300">
                    داخل
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* تنبيهات أقرب منصب إن وُجدت */}
          {fallbackNotices.length > 0 && (
            <div
              role="alert"
              className="space-y-1.5 rounded-2xl border border-amber-500/40 bg-amber-500/12 p-3 text-xs font-bold leading-relaxed text-amber-200"
            >
              {fallbackNotices.map((notice, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>{notice}</span>
                </div>
              ))}
            </div>
          )}

          {/* خيار تعديل يدوي عند الحاجة */}
          <div>
            <button
              type="button"
              onClick={() => setManualOpen((prev) => !prev)}
              className="flex w-full items-center justify-center gap-1.5 py-2 text-xs font-bold text-slate-400 hover:text-slate-200"
            >
              <SlidersHorizontal size={14} />
              {manualOpen ? 'إخفاء التعديل اليدوي' : 'تعديل اللاعبين يدوياً (اختياري)'}
            </button>

            {manualOpen && (
              <div className="mt-2 space-y-3 rounded-2xl border border-slate-700/80 bg-slate-900/90 p-3">
                {editablePairs.map((pair, idx) => {
                  const usedOtherOut = new Set(
                    editablePairs
                      .filter((_, i) => i !== idx)
                      .map((p) => p.outPlayerId)
                  );
                  const usedOtherIn = new Set(
                    editablePairs
                      .filter((_, i) => i !== idx)
                      .map((p) => p.inPlayerId)
                  );

                  return (
                    <div
                      key={idx}
                      className="space-y-2 border-b border-slate-800 pb-2.5 last:border-b-0 last:pb-0"
                    >
                      {count > 1 && (
                        <div className="text-[11px] font-extrabold text-slate-400">
                          الزوج #{idx + 1}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-red-300">
                            الخارج (أحمر):
                          </label>
                          <select
                            value={pair.outPlayerId}
                            onChange={(e) =>
                              handleChangePairPlayer(
                                idx,
                                'outPlayerId',
                                e.target.value
                              )
                            }
                            className="w-full rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-bold text-white"
                          >
                            {onPitchPlayers.map((p) => (
                              <option
                                key={p.id}
                                value={p.id}
                                disabled={usedOtherOut.has(p.id)}
                              >
                                {p.name} ({POSITION_LABELS[p.position]} -{' '}
                                {formatClock(p.totalPlaySeconds)})
                                {excludeGoalkeeper && p.position === 'GK'
                                  ? ' [حارس]'
                                  : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-emerald-300">
                            الداخل (أخضر):
                          </label>
                          <select
                            value={pair.inPlayerId}
                            onChange={(e) =>
                              handleChangePairPlayer(
                                idx,
                                'inPlayerId',
                                e.target.value
                              )
                            }
                            className="w-full rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-bold text-white"
                          >
                            {benchPlayers.map((p) => (
                              <option
                                key={p.id}
                                value={p.id}
                                disabled={usedOtherIn.has(p.id)}
                              >
                                {p.name} ({POSITION_LABELS[p.position]} -{' '}
                                {formatClock(p.totalPlaySeconds)})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* أزرار التأكيد والتخطي المثبتة في الأسفل */}
      <div className="border-t border-slate-800 bg-[#0A1017]/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-2.5">
          <button
            id="btn-confirm-substitution"
            type="button"
            onClick={() =>
              onConfirm(
                resolvedPairs.map((p) => ({
                  outPlayerId: p.outPlayer.id,
                  inPlayerId: p.inPlayer.id,
                }))
              )
            }
            className="flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-5 text-xl font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-[0.98]"
          >
            <CheckCircle2 size={25} strokeWidth={2.8} />
            {count > 1 ? `تأكيد التبديل الآن (${count} لاعبين)` : 'تأكيد التبديل الآن'}
          </button>

          <button
            id="btn-skip-substitution"
            type="button"
            onClick={onSkip}
            className="min-h-[50px] w-full rounded-2xl border border-slate-700 bg-slate-800/90 px-4 text-base font-extrabold text-slate-200 transition hover:bg-slate-700 active:scale-[0.98]"
          >
            تخطي / تأجيل
          </button>
        </div>
      </div>
    </div>
  );
}
