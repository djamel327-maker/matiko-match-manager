import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Copy,
  MessageCircle,
  Play,
  RefreshCw,
  Share2,
  Trophy,
  Users,
} from 'lucide-react';
import { PositionBadge } from '../components/PositionBadge';
import { TeamBadge } from '../components/TeamBadge';
import type { ActiveMatch } from '../types/match';
import {
  buildMatchShareText,
  getMatchScorers,
  getTopScorers,
  getWhatsAppShareUrl,
  shareMatchSummary,
} from '../utils/shareSummary';
import { formatClock, getTeamTotalGoals } from '../utils/substitutionEngine';

interface MatchSummaryScreenProps {
  match: ActiveMatch;
  onStartNewMatch: () => void;
  onGoToTeams: () => void;
}

export function MatchSummaryScreen({
  match,
  onStartNewMatch,
  onGoToTeams,
}: MatchSummaryScreenProps) {
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [previewExpanded, setPreviewExpanded] = useState(false);

  const [team1, team2] = match.teams;
  const score1 = getTeamTotalGoals(team1);
  const score2 = getTeamTotalGoals(team2);

  const scorers = useMemo(() => getMatchScorers(match), [match]);
  const topScorers = useMemo(() => getTopScorers(match), [match]);
  const shareText = useMemo(() => buildMatchShareText(match), [match]);
  const whatsappUrl = useMemo(() => getWhatsAppShareUrl(match), [match]);

  // إجمالي عدد اللاعبين المبدّلين فعلياً في المباراة
  const totalSwappedPlayers = match.substitutionLog
    .filter((entry) => !entry.skipped)
    .reduce((sum, entry) => sum + Math.max(1, entry.pairs.length), 0);

  const maxRecordedPlay = Math.max(
    1,
    match.elapsedMatchSeconds,
    ...match.teams.flatMap((t) => t.players.map((p) => p.totalPlaySeconds))
  );

  let winnerBanner = 'تعادل مثير بين الفريقين';
  if (score1 > score2) {
    winnerBanner = `الفائز: ${team1.name}`;
  } else if (score2 > score1) {
    winnerBanner = `الفائز: ${team2.name}`;
  }

  const handleShare = async () => {
    const result = await shareMatchSummary(match);
    if (result === 'shared') {
      setShareFeedback('تم فتح قائمة المشاركة بنجاح!');
    } else if (result === 'copied') {
      setShareFeedback('تم نسخ ملخص المباراة إلى الحافظة — جاهز للصق في واتساب!');
    } else {
      setShareFeedback('تعذرت المشاركة التلقائية، يمكنك نسخ النص من المعاينة أدناه.');
      setPreviewExpanded(true);
    }
    window.setTimeout(() => setShareFeedback(null), 4000);
  };

  const handleCopyOnly = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setShareFeedback('تم نسخ النص بنجاح!');
    } catch {
      setPreviewExpanded(true);
      setShareFeedback('انسخ النص مباشرة من الصندوق أدناه.');
    }
    window.setTimeout(() => setShareFeedback(null), 3500);
  };

  return (
    <div className="mx-auto w-full max-w-lg px-4 pb-28 pt-5">
      {/* ترويسة نهاية المباراة */}
      <header className="mb-5 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl border border-amber-400/35 bg-amber-500/20 text-amber-400 shadow-lg">
          <Trophy size={34} />
        </div>
        <h1 className="text-2xl font-black text-white">نهاية المباراة</h1>
        <p className="mt-1 text-sm font-bold text-emerald-400">{winnerBanner}</p>
      </header>

      {/* بطاقة النتيجة النهائية */}
      <section
        aria-label="النتيجة النهائية"
        className="stadium-card-elevated mb-4 rounded-3xl p-5"
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex flex-col items-center text-center">
            <TeamBadge color={team1.color} size="lg" className="mb-2" />
            <span className="text-base font-black text-white">{team1.name}</span>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950/90 px-5 py-3">
            <span className="text-5xl font-black text-white tabular-nums">
              {score1}
            </span>
            <span className="text-2xl font-black text-slate-600">-</span>
            <span className="text-5xl font-black text-white tabular-nums">
              {score2}
            </span>
          </div>

          <div className="flex flex-col items-center text-center">
            <TeamBadge color={team2.color} size="lg" className="mb-2" />
            <span className="text-base font-black text-white">{team2.name}</span>
          </div>
        </div>

        {/* إحصائيات سريعة */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-800/90 pt-4 text-center">
          <div className="rounded-xl bg-slate-900/75 py-2">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-slate-400">
              <Clock size={12} />
              مدة اللعب
            </div>
            <div className="mt-0.5 text-sm font-black text-white tabular-nums">
              {formatClock(match.elapsedMatchSeconds)}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/75 py-2">
            <div className="text-[11px] font-bold text-slate-400">النظام</div>
            <div className="mt-0.5 text-sm font-black text-white" dir="ltr">
              {match.format}vs{match.format}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/75 py-2">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-slate-400">
              <RefreshCw size={12} />
              التبديلات
            </div>
            <div className="mt-0.5 text-sm font-black text-white tabular-nums">
              {totalSwappedPlayers}
            </div>
          </div>
        </div>
      </section>

      {/* بطاقة هداف المباراة */}
      <section
        aria-label="هداف المباراة"
        className="mb-4 rounded-3xl border border-amber-500/40 bg-gradient-to-l from-amber-950/45 to-slate-900/90 p-4"
      >
        <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-amber-300">
          <Award size={17} />
          {topScorers.length > 1 ? 'هدافو المباراة (بالشراكة)' : 'هداف المباراة'}
        </div>

        {topScorers.length === 0 ? (
          <p className="text-sm font-bold text-slate-300">
            لم تُسجّل أهداف في هذه المباراة — شباك نظيفة للفريقين! 🧤
          </p>
        ) : (
          <div className="space-y-2">
            {topScorers.map((row) => (
              <div
                key={row.player.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-slate-950/60 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full"
                    style={{ backgroundColor: row.teamColor }}
                  />
                  <div>
                    <div className="text-lg font-black text-white">
                      {row.player.name}
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                      <span>{row.teamName}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-emerald-300 tabular-nums">
                        <Clock size={11} />
                        {formatClock(row.player.totalPlaySeconds)}
                      </span>
                    </div>
                  </div>
                </div>
                <span className="rounded-xl bg-amber-500 px-3 py-1 text-base font-black text-slate-950 tabular-nums">
                  {row.player.goals} ⚽
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* قائمة جميع المسجلين */}
      <section
        aria-label="قائمة المسجلين"
        className="stadium-card mb-4 rounded-3xl p-4"
      >
        <h2 className="mb-3 text-sm font-extrabold text-slate-200">
          قائمة جميع المسجلين ({scorers.length})
        </h2>

        {scorers.length === 0 ? (
          <p className="py-3 text-center text-xs font-semibold text-slate-400">
            لا يوجد مسجلون في هذه المباراة.
          </p>
        ) : (
          <div className="space-y-2">
            {scorers.map((row, idx) => (
              <div
                key={row.player.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-slate-900/75 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-xs font-black text-slate-300 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold text-white">
                        {row.player.name}
                      </span>
                      <PositionBadge position={row.player.position} compact />
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: row.teamColor }}
                        />
                        {row.teamName}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-slate-300 tabular-nums">
                        <Clock size={10} />
                        {formatClock(row.player.totalPlaySeconds)}
                      </span>
                    </div>
                  </div>
                </div>

                <span className="shrink-0 rounded-xl bg-emerald-500/18 px-3 py-1.5 text-sm font-black text-emerald-300 tabular-nums">
                  {row.player.goals}{' '}
                  {row.player.goals === 1
                    ? 'هدف'
                    : row.player.goals === 2
                      ? 'هدفان'
                      : 'أهداف'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* تقرير إجمالي وقت اللعب الفعلي لكل لاعب في الفريقين */}
      <section
        aria-label="تقرير وقت اللعب لكل لاعب"
        className="stadium-card mb-5 rounded-3xl p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-200">
            <Clock size={16} className="text-emerald-400" />
            تقرير وقت اللعب الفعلي لكل لاعب
          </h2>
          <span className="text-[11px] font-bold text-slate-400">
            مؤشر عدالة التدوير
          </span>
        </div>

        <div className="space-y-4">
          {match.teams.map((team) => {
            const sorted = [...team.players].sort(
              (a, b) => b.totalPlaySeconds - a.totalPlaySeconds
            );
            return (
              <div key={team.id}>
                <div className="mb-2 flex items-center gap-2">
                  <TeamBadge color={team.color} size="sm" />
                  <h3 className="text-sm font-black text-white">{team.name}</h3>
                </div>

                <div className="space-y-2">
                  {sorted.map((player) => {
                    const pct = Math.min(
                      100,
                      Math.round((player.totalPlaySeconds / maxRecordedPlay) * 100)
                    );
                    return (
                      <div
                        key={player.id}
                        className="rounded-2xl border border-slate-800/80 bg-slate-900/75 px-3 py-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-sm font-extrabold text-white">
                              {player.name}
                            </span>
                            <PositionBadge position={player.position} compact />
                            {player.goals > 0 && (
                              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-black text-emerald-300 tabular-nums">
                                ⚽ {player.goals}
                              </span>
                            )}
                          </div>

                          <span
                            data-testid={`summary-playtime-${player.id}`}
                            dir="ltr"
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-black text-emerald-300 tabular-nums"
                          >
                            <Clock size={11} className="text-emerald-400" />
                            {formatClock(player.totalPlaySeconds)}
                          </span>
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-500/85"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* أزرار المشاركة والنسخ */}
      <section className="mb-5 space-y-2.5">
        {shareFeedback && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs font-extrabold text-emerald-200"
          >
            <Check size={16} />
            <span>{shareFeedback}</span>
          </div>
        )}

        <button
          id="btn-share-summary"
          type="button"
          onClick={() => void handleShare()}
          className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-5 text-lg font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-[0.98]"
        >
          <Share2 size={22} />
          مشاركة النتيجة
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-950/60 px-3 text-sm font-extrabold text-emerald-300 transition hover:bg-emerald-900/60"
          >
            <MessageCircle size={18} />
            واتساب مباشرة
          </a>

          <button
            id="btn-copy-summary"
            type="button"
            onClick={() => void handleCopyOnly()}
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-800/90 px-3 text-sm font-extrabold text-slate-200 transition hover:bg-slate-700"
          >
            <Copy size={17} />
            نسخ الملخص
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPreviewExpanded((prev) => !prev)}
          className="w-full py-1.5 text-center text-xs font-bold text-slate-400 hover:text-slate-200"
        >
          {previewExpanded ? 'إخفاء معاينة نص المشاركة' : 'عرض معاينة نص المشاركة'}
        </button>

        {previewExpanded && (
          <pre
            dir="rtl"
            className="overflow-x-auto whitespace-pre-wrap rounded-2xl border border-slate-800 bg-slate-950/90 p-4 font-sans text-xs leading-relaxed text-slate-200"
          >
            {shareText}
          </pre>
        )}
      </section>

      {/* التنقل بعد المباراة */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          id="btn-new-match-from-summary"
          type="button"
          onClick={onStartNewMatch}
          className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 text-sm font-black text-white transition hover:bg-slate-800"
        >
          <Play size={16} />
          مباراة جديدة
        </button>

        <button
          type="button"
          onClick={onGoToTeams}
          className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-950 text-sm font-extrabold text-slate-300 transition hover:bg-slate-900"
        >
          <Users size={16} />
          الفرق واللاعبون
        </button>
      </div>
    </div>
  );
}
