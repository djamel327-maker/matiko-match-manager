import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  SlidersHorizontal,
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
}

export function SubstitutionModal({
  proposal,
  team,
  excludeGoalkeeper,
  onConfirm,
  onSkip,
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
  const countLabel =
    count === 1 ? 'تبديل لاعب واحد' : count === 2 ? 'تبديل لاعبين' : `تبديل ${count} لاعبين`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 p-3 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sub-modal-team"
    >
      <div className="stadium-card-elevated animate-modal-in max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-3xl p-5">
        {/* ترويسة الفريق */}
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <TeamBadge color={proposal.teamColor} size="lg" />
            <div>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
                <RefreshCw size={12} />
                {countLabel} — {proposal.teamIndex === 0 ? 'الفريق الأول' : 'الفريق الثاني'}
              </span>
              <h2 id="sub-modal-team" className="mt-1 text-2xl font-black text-white">
                {proposal.teamName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="إغلاق وتخطي التبديل"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        {/* سبب الاختيار */}
        <p className="mb-3 rounded-xl bg-slate-900/75 px-3 py-2 text-xs font-semibold text-slate-300">
          {proposal.reasonLabel}
        </p>

        {/* تنبيه عام إن تم تقييد العدد حسب المتاح */}
        {proposal.summaryNotice && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 p-3 text-xs font-bold leading-relaxed text-amber-200"
          >
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-amber-400" />
            <span>{proposal.summaryNotice}</span>
          </div>
        )}

        {/* قائمة أزواج التبديل: الخارج (أحمر) ⬅️ الداخل (أخضر) */}
        <div className="space-y-3" data-testid="substitution-pairs-list">
          {resolvedPairs.map((pair, idx) => (
            <div
              key={`${pair.outPlayer.id}-${pair.inPlayer.id}-${idx}`}
              className="rounded-2xl border border-slate-700/80 bg-slate-950/60 p-2.5"
            >
              {count > 1 && (
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[11px] font-black text-slate-400">
                    التبديل #{idx + 1}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
                {/* اللاعب الخارج (بالأحمر) */}
                <div className="flex flex-col justify-between rounded-xl border-2 border-red-500/65 bg-gradient-to-b from-red-950/80 to-red-900/35 p-3">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-black text-red-400">
                        خارج
                      </span>
                      <PositionBadge position={pair.outPlayer.position} compact />
                    </div>
                    <div className="break-words text-lg font-black leading-snug text-white">
                      {pair.outPlayer.name}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-[11px] font-bold text-red-200/90 tabular-nums">
                    <Clock size={12} />
                    <span>لعب {formatClock(pair.outPlayer.totalPlaySeconds)}</span>
                  </div>
                </div>

                {/* سهم التبديل (في RTL يشير من الخارج يميناً إلى الداخل يساراً) */}
                <div className="flex items-center justify-center">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-emerald-400 shadow">
                    <ArrowLeft size={18} strokeWidth={2.8} />
                  </div>
                </div>

                {/* اللاعب الداخل (بالأخضر) */}
                <div className="flex flex-col justify-between rounded-xl border-2 border-emerald-500/70 bg-gradient-to-b from-emerald-950/85 to-emerald-900/35 p-3">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-black text-emerald-400">
                        داخل
                      </span>
                      <PositionBadge position={pair.inPlayer.position} compact />
                    </div>
                    <div className="break-words text-lg font-black leading-snug text-white">
                      {pair.inPlayer.name}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-[11px] font-bold text-emerald-200/90 tabular-nums">
                    <Clock size={12} />
                    <span>لعب {formatClock(pair.inPlayer.totalPlaySeconds)}</span>
                  </div>
                </div>
              </div>

              {/* تنبيه أقرب منصب لهذا الزوج إن وُجد */}
              {pair.fallbackNotice && (
                <div
                  role="alert"
                  className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-2.5 py-2 text-[11px] font-bold leading-relaxed text-amber-200"
                >
                  <AlertCircle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>{pair.fallbackNotice}</span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* خيار تعديل يدوي للأزواج عند الحاجة */}
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setManualOpen((prev) => !prev)}
            className="flex w-full items-center justify-center gap-1.5 py-2 text-xs font-bold text-slate-400 hover:text-slate-200"
          >
            <SlidersHorizontal size={14} />
            {manualOpen ? 'إخفاء التعديل اليدوي' : 'تعديل اللاعبين يدوياً (اختياري)'}
          </button>

          {manualOpen && (
            <div className="mt-2 space-y-3 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-3">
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
                          الخارج:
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
                          الداخل:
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

        {/* أزرار القرار الكبيرة والواضحة */}
        <div className="mt-5 flex flex-col gap-3">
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
            className="flex min-h-[62px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-5 text-xl font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-[0.98]"
          >
            <CheckCircle2 size={24} strokeWidth={2.7} />
            {count > 1 ? `تأكيد التبديل (${count} لاعبين)` : 'تأكيد التبديل'}
          </button>

          <button
            id="btn-skip-substitution"
            type="button"
            onClick={onSkip}
            className="min-h-[52px] w-full rounded-2xl border border-slate-700 bg-slate-800/90 px-4 text-base font-extrabold text-slate-200 transition hover:bg-slate-700 active:scale-[0.98]"
          >
            تخطي / تأجيل
          </button>
        </div>
      </div>
    </div>
  );
}
