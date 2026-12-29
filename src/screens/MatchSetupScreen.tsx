import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Clock,
  Minus,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Square,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { PositionBadge } from '../components/PositionBadge';
import { TeamBadge } from '../components/TeamBadge';
import {
  ALL_POSITIONS,
  POSITION_LABELS,
  TEAM_COLOR_PALETTE,
  type ActiveMatch,
  type GameFormat,
  type MatchPlayer,
  type PlayerPosition,
  type SavedPlayer,
  type SavedTeam,
  type SubstitutionBatchSize,
  type SubstitutionMode,
} from '../types/match';
import { unlockAudioEngine } from '../utils/audioHaptics';
import { generateId } from '../utils/storage';

interface MatchSetupScreenProps {
  teams: SavedTeam[];
  players: SavedPlayer[];
  onCreateTeamInline: (team: SavedTeam) => void;
  onCreatePlayerInline: (player: SavedPlayer) => void;
  onStartMatch: (match: ActiveMatch) => void;
}

type LineupRole = 'STARTER' | 'BENCH';

interface LineupEntry {
  playerId: string;
  role: LineupRole;
  position: PlayerPosition;
}

const FORMATS: GameFormat[] = [5, 6, 7];
const INTERVAL_PRESETS = [5, 7, 10];

function buildDefaultLineupForTeam(
  allPlayers: SavedPlayer[],
  teamId: string,
  targetFormat: GameFormat,
  takenPlayerIds: Set<string>
): Record<string, LineupEntry> {
  if (!teamId) return {};
  const teamPlayers = allPlayers.filter(
    (p) => p.defaultTeamId === teamId && !takenPlayerIds.has(p.id)
  );
  const sorted = [...teamPlayers].sort((a, b) => {
    if (a.position === 'GK' && b.position !== 'GK') return -1;
    if (b.position === 'GK' && a.position !== 'GK') return 1;
    return 0;
  });

  const next: Record<string, LineupEntry> = {};
  sorted.forEach((p, idx) => {
    next[p.id] = {
      playerId: p.id,
      role: idx < targetFormat ? 'STARTER' : 'BENCH',
      position: p.position,
    };
  });
  return next;
}

export function MatchSetupScreen({
  teams,
  players,
  onCreateTeamInline,
  onCreatePlayerInline,
  onStartMatch,
}: MatchSetupScreenProps) {
  const [format, setFormat] = useState<GameFormat>(5);
  const [team1Id, setTeam1Id] = useState<string>(teams[0]?.id ?? '');
  const [team2Id, setTeam2Id] = useState<string>(teams[1]?.id ?? '');
  const [activeTeamTab, setActiveTeamTab] = useState<0 | 1>(0);

  // تشكيلة الفريقين مهيأة تلقائياً عند أول تحميل من اللاعبين الافتراضيين
  const [lineup1, setLineup1] = useState<Record<string, LineupEntry>>(() =>
    buildDefaultLineupForTeam(players, teams[0]?.id ?? '', 5, new Set())
  );
  const [lineup2, setLineup2] = useState<Record<string, LineupEntry>>(() => {
    const initial1 = buildDefaultLineupForTeam(
      players,
      teams[0]?.id ?? '',
      5,
      new Set()
    );
    return buildDefaultLineupForTeam(
      players,
      teams[1]?.id ?? '',
      5,
      new Set(Object.keys(initial1))
    );
  });

  // إعدادات التبديل
  const [subMode, setSubMode] = useState<SubstitutionMode>('fair_rotation');
  const [excludeGoalkeeper, setExcludeGoalkeeper] = useState<boolean>(true);
  const [intervalMinutes, setIntervalMinutes] = useState<number>(7);
  const [playersPerSub, setPlayersPerSub] = useState<SubstitutionBatchSize>(1);

  // إنشاء فريق سريع داخل شاشة الإعداد
  const [quickTeamSlot, setQuickTeamSlot] = useState<0 | 1 | null>(null);
  const [quickTeamName, setQuickTeamName] = useState('');
  const [quickTeamColor, setQuickTeamColor] = useState(TEAM_COLOR_PALETTE[2].hex);

  // إضافة لاعب سريع مباشرة للتشكيلة
  const [quickPlayerName, setQuickPlayerName] = useState('');
  const [quickPlayerPos, setQuickPlayerPos] = useState<PlayerPosition>('MID');

  const [validationError, setValidationError] = useState('');

  // ضبط عدد الأساسيين تلقائياً عند تغيير نظام اللعب (5v5 -> 6v6 -> 7v7)
  const handleFormatChange = (nextFormat: GameFormat) => {
    setFormat(nextFormat);
    setValidationError('');

    const rebalance = (current: Record<string, LineupEntry>) => {
      const entries = Object.values(current);
      const starters = entries.filter((e) => e.role === 'STARTER');
      const bench = entries.filter((e) => e.role === 'BENCH');
      const updated = { ...current };

      if (starters.length > nextFormat) {
        const overflow = starters.slice(nextFormat);
        overflow.forEach((item) => {
          updated[item.playerId] = { ...item, role: 'BENCH' };
        });
      } else if (starters.length < nextFormat && bench.length > 0) {
        const needed = nextFormat - starters.length;
        bench.slice(0, needed).forEach((item) => {
          updated[item.playerId] = { ...item, role: 'STARTER' };
        });
      }
      return updated;
    };

    setLineup1((prev) => rebalance(prev));
    setLineup2((prev) => rebalance(prev));
  };

  const handleSelectTeam = (slot: 0 | 1, newTeamId: string) => {
    setValidationError('');
    if (slot === 0) {
      setTeam1Id(newTeamId);
      const taken = new Set(Object.keys(lineup2));
      setLineup1(buildDefaultLineupForTeam(players, newTeamId, format, taken));
    } else {
      setTeam2Id(newTeamId);
      const taken = new Set(Object.keys(lineup1));
      setLineup2(buildDefaultLineupForTeam(players, newTeamId, format, taken));
    }
  };

  const handleCreateQuickTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickTeamName.trim();
    if (!cleaned || quickTeamSlot === null) return;

    const newTeam: SavedTeam = {
      id: generateId('team'),
      name: cleaned,
      color: quickTeamColor,
      createdAt: Date.now(),
    };
    onCreateTeamInline(newTeam);

    if (quickTeamSlot === 0) {
      setTeam1Id(newTeam.id);
      setLineup1({});
    } else {
      setTeam2Id(newTeam.id);
      setLineup2({});
    }

    setQuickTeamName('');
    setQuickTeamSlot(null);
  };

  const currentLineup = activeTeamTab === 0 ? lineup1 : lineup2;
  const otherLineup = activeTeamTab === 0 ? lineup2 : lineup1;
  const setCurrentLineup = activeTeamTab === 0 ? setLineup1 : setLineup2;
  const activeTeamId = activeTeamTab === 0 ? team1Id : team2Id;

  const countRoles = (lineup: Record<string, LineupEntry>) => {
    let starters = 0;
    let bench = 0;
    Object.values(lineup).forEach((entry) => {
      if (entry.role === 'STARTER') starters += 1;
      else bench += 1;
    });
    return { starters, bench };
  };

  const counts1 = useMemo(() => countRoles(lineup1), [lineup1]);
  const counts2 = useMemo(() => countRoles(lineup2), [lineup2]);

  const setPlayerRole = (player: SavedPlayer, role: LineupRole | 'NONE') => {
    setValidationError('');
    setCurrentLineup((prev) => {
      const next = { ...prev };
      if (role === 'NONE') {
        delete next[player.id];
        return next;
      }

      const existing = next[player.id];
      const currentStarters = Object.values(next).filter(
        (e) => e.role === 'STARTER' && e.playerId !== player.id
      ).length;

      // منع تجاوز الحد الأقصى للأساسيين (5 أو 6 أو 7)
      if (role === 'STARTER' && currentStarters >= format) {
        setValidationError(
          `اكتمل عدد الأساسيين (${format} لاعبين). أضف اللاعب للاحتياط أو أخرج لاعباً أولاً.`
        );
        return prev;
      }

      next[player.id] = {
        playerId: player.id,
        role,
        position: existing?.position ?? player.position,
      };
      return next;
    });
  };

  const updatePlayerPosition = (playerId: string, position: PlayerPosition) => {
    setCurrentLineup((prev) => {
      const existing = prev[playerId];
      if (!existing) return prev;
      return {
        ...prev,
        [playerId]: { ...existing, position },
      };
    });
  };

  const handleQuickAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickPlayerName.trim();
    if (!cleaned) return;

    const newPlayer: SavedPlayer = {
      id: generateId('player'),
      name: cleaned,
      position: quickPlayerPos,
      defaultTeamId: activeTeamId || undefined,
    };
    onCreatePlayerInline(newPlayer);

    const currentCounts = countRoles(currentLineup);
    const autoRole: LineupRole =
      currentCounts.starters < format ? 'STARTER' : 'BENCH';

    setCurrentLineup((prev) => ({
      ...prev,
      [newPlayer.id]: {
        playerId: newPlayer.id,
        role: autoRole,
        position: quickPlayerPos,
      },
    }));

    setQuickPlayerName('');
    setValidationError('');
  };

  const autoFillCurrentTeam = () => {
    if (!activeTeamId) return;
    const taken = new Set(Object.keys(otherLineup));
    const filled = buildDefaultLineupForTeam(players, activeTeamId, format, taken);
    if (Object.keys(filled).length > 0) {
      setCurrentLineup(filled);
      setValidationError('');
    }
  };

  const team1Obj = teams.find((t) => t.id === team1Id);
  const team2Obj = teams.find((t) => t.id === team2Id);

  // ترتيب اللاعبين المتاحين: المختارون أولاً ثم المنتمون للفريق ثم البقية
  const availablePlayers = useMemo(() => {
    return players
      .filter((p) => !otherLineup[p.id])
      .sort((a, b) => {
        const aIn = currentLineup[a.id];
        const bIn = currentLineup[b.id];
        const rank = (entry?: LineupEntry, p?: SavedPlayer) => {
          if (entry?.role === 'STARTER') return 0;
          if (entry?.role === 'BENCH') return 1;
          if (p?.defaultTeamId === activeTeamId) return 2;
          return 3;
        };
        return rank(aIn, a) - rank(bIn, b);
      });
  }, [players, otherLineup, currentLineup, activeTeamId]);

  const canStart =
    Boolean(team1Obj) &&
    Boolean(team2Obj) &&
    team1Id !== team2Id &&
    counts1.starters === format &&
    counts2.starters === format;

  const handleLaunchMatch = () => {
    if (!team1Obj || !team2Obj) {
      setValidationError('يرجى اختيار الفريقين أولاً.');
      return;
    }
    if (team1Obj.id === team2Obj.id) {
      setValidationError('يرجى اختيار فريقين مختلفين للمباراة.');
      return;
    }
    if (counts1.starters !== format) {
      setValidationError(
        `فريق "${team1Obj.name}" يحتاج بالضبط ${format} لاعبين أساسيين (الحالي: ${counts1.starters}).`
      );
      setActiveTeamTab(0);
      return;
    }
    if (counts2.starters !== format) {
      setValidationError(
        `فريق "${team2Obj.name}" يحتاج بالضبط ${format} لاعبين أساسيين (الحالي: ${counts2.starters}).`
      );
      setActiveTeamTab(1);
      return;
    }

    unlockAudioEngine();

    const buildMatchPlayers = (lineup: Record<string, LineupEntry>): MatchPlayer[] => {
      return Object.values(lineup)
        .map((entry) => {
          const base = players.find((p) => p.id === entry.playerId);
          if (!base) return null;
          return {
            id: base.id,
            name: base.name,
            position: entry.position,
            status: entry.role === 'STARTER' ? 'ON_PITCH' : 'BENCH',
            goals: 0,
            totalPlaySeconds: 0,
            currentStintSeconds: 0,
            benchWaitSeconds: 0,
            lastSubInCycle: -1,
            lastSubOutCycle: -1,
          } satisfies MatchPlayer;
        })
        .filter((x): x is MatchPlayer => x !== null);
    };

    const intervalSeconds = intervalMinutes * 60;

    const newMatch: ActiveMatch = {
      id: generateId('match'),
      startedAt: Date.now(),
      format,
      settings: {
        mode: subMode,
        excludeGoalkeeper,
        intervalMinutes,
        playersPerSubstitution: playersPerSub,
      },
      teams: [
        {
          id: team1Obj.id,
          name: team1Obj.name,
          color: team1Obj.color,
          players: buildMatchPlayers(lineup1),
        },
        {
          id: team2Obj.id,
          name: team2Obj.name,
          color: team2Obj.color,
          players: buildMatchPlayers(lineup2),
        },
      ],
      timerPhase: 'MAIN_COUNTDOWN',
      mainSecondsLeft: intervalSeconds,
      team2DelayLeft: 0,
      isRunning: false,
      cycle: 1,
      elapsedMatchSeconds: 0,
      substitutionLog: [],
      pendingSubAlerts: [],
    };

    onStartMatch(newMatch);
  };

  return (
    <div className="mx-auto w-full max-w-lg px-4 pb-32 pt-5">
      <header className="mb-5">
        <h1 className="text-2xl font-black text-white">إعداد المباراة</h1>
        <p className="mt-0.5 text-xs font-semibold text-slate-400">
          حدد نظام اللعب، التشكيلتين، وقواعد التبديل الذكي قبل صافرة البداية
        </p>
      </header>

      {/* 1. نظام اللعب */}
      <section className="stadium-card mb-4 rounded-3xl p-4">
        <h2 className="mb-3 text-sm font-extrabold text-slate-200">
          1. نظام اللعب
        </h2>
        <div className="grid grid-cols-3 gap-2.5">
          {FORMATS.map((fmt) => {
            const active = format === fmt;
            return (
              <button
                key={fmt}
                id={`btn-format-${fmt}`}
                type="button"
                onClick={() => handleFormatChange(fmt)}
                className={`flex min-h-[58px] flex-col items-center justify-center rounded-2xl border-2 text-lg font-black transition active:scale-[0.98] ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-lg shadow-emerald-500/10'
                    : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span dir="ltr">{fmt} vs {fmt}</span>
                <span className="text-[11px] font-bold opacity-80">
                  {fmt} أساسيين
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. اختيار الفريقين */}
      <section className="stadium-card mb-4 rounded-3xl p-4">
        <h2 className="mb-3 text-sm font-extrabold text-slate-200">
          2. اختيار الفريقين
        </h2>

        <div className="space-y-3">
          {([0, 1] as const).map((slot) => {
            const selectedId = slot === 0 ? team1Id : team2Id;
            const otherId = slot === 0 ? team2Id : team1Id;
            const selectedObj = teams.find((t) => t.id === selectedId);
            return (
              <div key={slot} className="rounded-2xl bg-slate-900/75 p-3 border border-slate-800">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-300">
                    {slot === 0 ? 'الفريق الأول (تنبيه أول)' : 'الفريق الثاني (بعد دقيقة واحدة)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTeamSlot(slot);
                      setQuickTeamName('');
                      setQuickTeamColor(
                        TEAM_COLOR_PALETTE[(teams.length + slot) % TEAM_COLOR_PALETTE.length].hex
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <Plus size={13} />
                    فريق جديد
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <TeamBadge color={selectedObj?.color ?? '#334155'} size="md" />
                  <select
                    id={`select-team-${slot + 1}`}
                    value={selectedId}
                    onChange={(e) => handleSelectTeam(slot, e.target.value)}
                    className="min-h-[48px] flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm font-extrabold text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">-- اختر فريقاً --</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id} disabled={t.id === otherId}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* نموذج إنشاء فريق فوري */}
        {quickTeamSlot !== null && (
          <form
            onSubmit={handleCreateQuickTeam}
            className="mt-3 rounded-2xl border border-emerald-500/40 bg-slate-950/90 p-3.5"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-extrabold text-emerald-300">
                إنشاء فريق فوري ({quickTeamSlot === 0 ? 'الفريق الأول' : 'الفريق الثاني'})
              </span>
              <button
                type="button"
                onClick={() => setQuickTeamSlot(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              value={quickTeamName}
              onChange={(e) => setQuickTeamName(e.target.value)}
              placeholder="اسم الفريق الجديد..."
              className="mb-2.5 min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-bold text-white"
              autoFocus
            />
            <div className="mb-3 flex flex-wrap gap-2">
              {TEAM_COLOR_PALETTE.slice(0, 8).map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => setQuickTeamColor(swatch.hex)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border-2 ${
                    quickTeamColor === swatch.hex ? 'border-white scale-110' : 'border-white/15'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {quickTeamColor === swatch.hex && (
                    <Check size={14} className={swatch.hex === '#F1F5F9' ? 'text-slate-900' : 'text-white'} />
                  )}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-emerald-500 text-sm font-black text-slate-950"
            >
              إنشاء واختيار الفريق
            </button>
          </form>
        )}
      </section>

      {/* 3. تشكيلة الفريقين */}
      <section className="stadium-card mb-4 rounded-3xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-200">
            3. تشكيلة الفريقين (الأساسيون والاحتياط)
          </h2>
          {activeTeamId && (
            <button
              type="button"
              onClick={autoFillCurrentTeam}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 hover:text-emerald-300"
            >
              <Sparkles size={13} />
              تعبئة افتراضية
            </button>
          )}
        </div>

        {/* تبويبا الفريق الأول والثاني */}
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTeamTab(0)}
            className={`rounded-2xl border p-2.5 text-right transition ${
              activeTeamTab === 0
                ? 'border-emerald-500/70 bg-emerald-500/15'
                : 'border-slate-800 bg-slate-900/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: team1Obj?.color ?? '#475569' }}
              />
              <span className="truncate text-sm font-extrabold text-white">
                {team1Obj?.name ?? 'الفريق الأول'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] font-bold">
              <span
                className={
                  counts1.starters === format ? 'text-emerald-400' : 'text-amber-300'
                }
              >
                أساسي: {counts1.starters}/{format}
              </span>
              <span className="text-slate-400">• احتياط: {counts1.bench}</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTeamTab(1)}
            className={`rounded-2xl border p-2.5 text-right transition ${
              activeTeamTab === 1
                ? 'border-emerald-500/70 bg-emerald-500/15'
                : 'border-slate-800 bg-slate-900/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: team2Obj?.color ?? '#475569' }}
              />
              <span className="truncate text-sm font-extrabold text-white">
                {team2Obj?.name ?? 'الفريق الثاني'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] font-bold">
              <span
                className={
                  counts2.starters === format ? 'text-emerald-400' : 'text-amber-300'
                }
              >
                أساسي: {counts2.starters}/{format}
              </span>
              <span className="text-slate-400">• احتياط: {counts2.bench}</span>
            </div>
          </button>
        </div>

        {/* إضافة لاعب سريع للتشكيلة وحفظه */}
        <form
          onSubmit={handleQuickAddPlayer}
          className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-2.5"
        >
          <input
            type="text"
            value={quickPlayerName}
            onChange={(e) => setQuickPlayerName(e.target.value)}
            placeholder="إضافة لاعب جديد سريعاً..."
            className="min-h-[42px] min-w-[130px] flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-bold text-white placeholder:text-slate-500"
          />
          <select
            value={quickPlayerPos}
            onChange={(e) => setQuickPlayerPos(e.target.value as PlayerPosition)}
            aria-label="منصب اللاعب الجديد"
            className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-white"
          >
            {ALL_POSITIONS.map((pos) => (
              <option key={pos} value={pos}>
                {POSITION_LABELS[pos]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="flex min-h-[42px] items-center gap-1 rounded-xl bg-emerald-500/20 px-3 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/30"
          >
            <UserPlus size={15} />
            إضافة
          </button>
        </form>

        {/* قائمة اختيار اللاعبين وتعديل مناصبهم */}
        <div className="max-h-[340px] space-y-2 overflow-y-auto pl-1">
          {availablePlayers.length === 0 ? (
            <p className="py-4 text-center text-xs font-semibold text-slate-400">
              أضف لاعبين من الأعلى لتكوين تشكيلة الفريق.
            </p>
          ) : (
            availablePlayers.map((player) => {
              const entry = currentLineup[player.id];
              const role = entry?.role;
              const displayPos = entry?.position ?? player.position;

              return (
                <div
                  key={player.id}
                  className={`rounded-2xl border p-2.5 transition ${
                    role === 'STARTER'
                      ? 'border-emerald-500/45 bg-emerald-950/30'
                      : role === 'BENCH'
                        ? 'border-amber-500/40 bg-amber-950/25'
                        : 'border-slate-800/80 bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-extrabold text-white">
                          {player.name}
                        </span>
                        {!entry && <PositionBadge position={displayPos} compact />}
                      </div>
                    </div>

                    {/* أزرار أساسي / احتياط */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPlayerRole(player, role === 'STARTER' ? 'NONE' : 'STARTER')
                        }
                        className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold transition ${
                          role === 'STARTER'
                            ? 'bg-emerald-500 text-slate-950 shadow'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        أساسي
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPlayerRole(player, role === 'BENCH' ? 'NONE' : 'BENCH')
                        }
                        className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold transition ${
                          role === 'BENCH'
                            ? 'bg-amber-500 text-slate-950 shadow'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        احتياط
                      </button>
                    </div>
                  </div>

                  {/* تغيير المنصب السريع للاعبين المشاركين */}
                  {entry && (
                    <div className="mt-2 flex items-center gap-1.5 border-t border-white/5 pt-2">
                      <span className="text-[11px] font-bold text-slate-400">المنصب:</span>
                      <div className="flex flex-1 flex-wrap gap-1">
                        {ALL_POSITIONS.map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => updatePlayerPosition(player.id, pos)}
                            className={`rounded-lg px-2 py-1 text-[11px] font-extrabold transition ${
                              displayPos === pos
                                ? 'bg-slate-200 text-slate-950'
                                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {POSITION_LABELS[pos]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 4. إعدادات التبديل */}
      <section className="stadium-card mb-5 rounded-3xl p-4">
        <h2 className="mb-3 text-sm font-extrabold text-slate-200">
          4. إعدادات التبديل التلقائي
        </h2>

        {/* نظام التبديل */}
        <div className="mb-4 grid grid-cols-1 gap-2.5">
          <button
            id="btn-mode-fair"
            type="button"
            onClick={() => setSubMode('fair_rotation')}
            className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-right transition ${
              subMode === 'fair_rotation'
                ? 'border-emerald-400 bg-emerald-500/15'
                : 'border-slate-800 bg-slate-900/75'
            }`}
          >
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                subMode === 'fair_rotation'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              <Shuffle size={20} />
            </div>
            <div>
              <div className="text-base font-black text-white">
                تدوير عادل (عشوائي ذكي)
              </div>
              <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-300">
                يوزع وقت اللعب بالتساوي: الأولوية في الخروج للأكثر لعباً ويمنع خروج من دخل للتو، والأولوية في الدخول للأطول انتظاراً.
              </p>
            </div>
          </button>

          <button
            id="btn-mode-position"
            type="button"
            onClick={() => setSubMode('position_for_position')}
            className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-right transition ${
              subMode === 'position_for_position'
                ? 'border-emerald-400 bg-emerald-500/15'
                : 'border-slate-800 bg-slate-900/75'
            }`}
          >
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                subMode === 'position_for_position'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              <RefreshCw size={20} />
            </div>
            <div>
              <div className="text-base font-black text-white">منصب بمنصب</div>
              <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-300">
                يستبدل اللاعب باحتياطي من نفس المنصب، وفي حال عدم توفره يقترح أقرب منصب تكتيكي مع تنبيه واضح.
              </p>
            </div>
          </button>
        </div>

        {/* خيار استثناء حارس المرمى */}
        <button
          id="checkbox-exclude-gk"
          type="button"
          role="checkbox"
          aria-checked={excludeGoalkeeper}
          onClick={() => setExcludeGoalkeeper((prev) => !prev)}
          className="mb-4 flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/80 px-4 py-3 text-right transition hover:border-slate-600"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              size={20}
              className={excludeGoalkeeper ? 'text-emerald-400' : 'text-slate-500'}
            />
            <div>
              <div className="text-sm font-extrabold text-white">
                استثناء حارس المرمى من التبديل
              </div>
              <div className="text-[11px] font-semibold text-slate-400">
                يبقى الحارس ثابتاً طوال المباراة (مفعل افتراضياً)
              </div>
            </div>
          </div>
          {excludeGoalkeeper ? (
            <CheckSquare size={24} className="shrink-0 text-emerald-400" />
          ) : (
            <Square size={24} className="shrink-0 text-slate-500" />
          )}
        </button>

        {/* عدد اللاعبين في كل تبديلة (فردي أو جماعي) */}
        <div className="mb-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-white">
              <Users size={17} className="text-emerald-400" />
              عدد اللاعبين في كل تبديلة
            </span>
            <span className="rounded-xl bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-emerald-300">
              {playersPerSub === 'ALL'
                ? 'كل الاحتياط دفعة واحدة'
                : playersPerSub === 1
                  ? 'تبديل فردي (1)'
                  : `تبديل جماعي (${playersPerSub})`}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { value: 1, title: '1', sub: 'لاعب' },
                { value: 2, title: '2', sub: 'لاعبان' },
                { value: 3, title: '3', sub: 'لاعبين' },
                { value: 'ALL', title: 'الكل', sub: 'دفعة واحدة' },
              ] as const
            ).map((opt) => {
              const selected = playersPerSub === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  id={`btn-batch-${String(opt.value).toLowerCase()}`}
                  type="button"
                  onClick={() => setPlayersPerSub(opt.value)}
                  className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border-2 px-1 transition active:scale-[0.97] ${
                    selected
                      ? 'border-emerald-400 bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'border-slate-800 bg-slate-800/80 text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span className="text-base font-black leading-tight">
                    {opt.title}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      selected ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {opt.sub}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-2.5 text-[11px] font-semibold leading-relaxed text-slate-400">
            احتياط {team1Obj?.name ?? 'الفريق الأول'}:{' '}
            <strong className="text-slate-200">{counts1.bench}</strong> • احتياط{' '}
            {team2Obj?.name ?? 'الفريق الثاني'}:{' '}
            <strong className="text-slate-200">{counts2.bench}</strong> — يتم
            التقييد تلقائياً بعدد الاحتياط المتاحين فعلياً في كل فريق.
          </p>
        </div>

        {/* مدة التبديل بالدقائق */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-white">
              <Clock size={17} className="text-emerald-400" />
              مدة التبديل
            </span>
            <span className="rounded-xl bg-emerald-500/20 px-3 py-1 text-sm font-black text-emerald-300 tabular-nums">
              كل {intervalMinutes} {intervalMinutes === 1 ? 'دقيقة' : intervalMinutes === 2 ? 'دقيقتين' : intervalMinutes <= 10 ? 'دقائق' : 'دقيقة'}
            </span>
          </div>

          <div className="mb-3 grid grid-cols-3 gap-2">
            {INTERVAL_PRESETS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setIntervalMinutes(mins)}
                className={`min-h-[44px] rounded-xl text-sm font-extrabold transition ${
                  intervalMinutes === mins
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {mins} دقائق
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              aria-label="إنقاص دقيقة"
              onClick={() => setIntervalMinutes((m) => Math.max(1, m - 1))}
              className="flex h-12 w-14 items-center justify-center rounded-xl bg-slate-800 text-white hover:bg-slate-700 active:scale-95"
            >
              <Minus size={20} />
            </button>
            <span className="text-base font-black text-slate-200 tabular-nums">
              {intervalMinutes} دقيقة
            </span>
            <button
              type="button"
              aria-label="زيادة دقيقة"
              onClick={() => setIntervalMinutes((m) => Math.min(30, m + 1))}
              className="flex h-12 w-14 items-center justify-center rounded-xl bg-slate-800 text-white hover:bg-slate-700 active:scale-95"
            >
              <Plus size={20} />
            </button>
          </div>
          <p className="mt-2.5 text-[11px] font-semibold text-slate-400">
            تنبيه ذكي: عند انتهاء الوقت ينبّه الفريق الأول أولاً، وبعد 60 ثانية بالضبط ينبّه الفريق الثاني لمنع التداخل.
          </p>
        </div>
      </section>

      {validationError && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/15 p-3.5 text-xs font-extrabold text-red-200"
        >
          <AlertCircle size={18} className="shrink-0 text-red-400" />
          <span>{validationError}</span>
        </div>
      )}

      {/* زر بدء المباراة الكبير */}
      <button
        id="btn-start-match"
        type="button"
        onClick={handleLaunchMatch}
        className={`flex min-h-[62px] w-full items-center justify-center gap-2.5 rounded-2xl text-xl font-black shadow-xl transition active:scale-[0.98] ${
          canStart
            ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/25 hover:bg-emerald-400'
            : 'bg-slate-800 text-slate-400 border border-slate-700'
        }`}
      >
        <Play size={24} fill="currentColor" />
        بدء المباراة الآن
      </button>
    </div>
  );
}
