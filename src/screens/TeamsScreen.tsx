import { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PositionBadge } from '../components/PositionBadge';
import { TeamBadge } from '../components/TeamBadge';
import {
  ALL_POSITIONS,
  POSITION_LABELS,
  TEAM_COLOR_PALETTE,
  type PlayerPosition,
  type SavedPlayer,
  type SavedTeam,
} from '../types/match';
import { generateId } from '../utils/storage';

interface TeamsScreenProps {
  teams: SavedTeam[];
  players: SavedPlayer[];
  onSaveTeams: (teams: SavedTeam[]) => void;
  onSavePlayers: (players: SavedPlayer[]) => void;
  onGoToSetup: () => void;
}

export function TeamsScreen({
  teams,
  players,
  onSaveTeams,
  onSavePlayers,
  onGoToSetup,
}: TeamsScreenProps) {
  const [activeTab, setActiveTab] = useState<'teams' | 'players'>('teams');

  // حالة نموذج الفريق
  const [teamFormOpen, setTeamFormOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamColor, setTeamColor] = useState(TEAM_COLOR_PALETTE[0].hex);
  const [teamError, setTeamError] = useState('');

  // حالة نموذج اللاعب
  const [playerFormOpen, setPlayerFormOpen] = useState(false);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('');
  const [playerPosition, setPlayerPosition] = useState<PlayerPosition>('MID');
  const [playerTeamId, setPlayerTeamId] = useState<string>('');
  const [playerError, setPlayerError] = useState('');

  // فلترة وبحث اللاعبين
  const [posFilter, setPosFilter] = useState<PlayerPosition | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // حوار تأكيد الحذف
  const [deleteTarget, setDeleteTarget] = useState<
    { type: 'team'; id: string; name: string } | { type: 'player'; id: string; name: string } | null
  >(null);

  const teamMap = useMemo(() => {
    const map = new Map<string, SavedTeam>();
    teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [teams]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return players.filter((p) => {
      if (posFilter !== 'ALL' && p.position !== posFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [players, posFilter, searchQuery]);

  const openCreateTeam = () => {
    setEditingTeamId(null);
    setTeamName('');
    setTeamColor(TEAM_COLOR_PALETTE[teams.length % TEAM_COLOR_PALETTE.length].hex);
    setTeamError('');
    setTeamFormOpen(true);
  };

  const openEditTeam = (team: SavedTeam) => {
    setEditingTeamId(team.id);
    setTeamName(team.name);
    setTeamColor(team.color);
    setTeamError('');
    setTeamFormOpen(true);
  };

  const handleSaveTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = teamName.trim();
    if (!cleaned) {
      setTeamError('يرجى إدخال اسم الفريق.');
      return;
    }

    if (editingTeamId) {
      onSaveTeams(
        teams.map((t) =>
          t.id === editingTeamId ? { ...t, name: cleaned, color: teamColor } : t
        )
      );
    } else {
      const created: SavedTeam = {
        id: generateId('team'),
        name: cleaned,
        color: teamColor,
        createdAt: Date.now(),
      };
      onSaveTeams([created, ...teams]);
    }

    setTeamFormOpen(false);
    setEditingTeamId(null);
    setTeamName('');
  };

  const openCreatePlayer = () => {
    setEditingPlayerId(null);
    setPlayerName('');
    setPlayerPosition('MID');
    setPlayerTeamId(teams[0]?.id ?? '');
    setPlayerError('');
    setPlayerFormOpen(true);
  };

  const openEditPlayer = (player: SavedPlayer) => {
    setEditingPlayerId(player.id);
    setPlayerName(player.name);
    setPlayerPosition(player.position);
    setPlayerTeamId(player.defaultTeamId ?? '');
    setPlayerError('');
    setPlayerFormOpen(true);
  };

  const handleSavePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = playerName.trim();
    if (!cleaned) {
      setPlayerError('يرجى إدخال اسم اللاعب.');
      return;
    }

    if (editingPlayerId) {
      onSavePlayers(
        players.map((p) =>
          p.id === editingPlayerId
            ? {
                ...p,
                name: cleaned,
                position: playerPosition,
                defaultTeamId: playerTeamId || undefined,
              }
            : p
        )
      );
    } else {
      const created: SavedPlayer = {
        id: generateId('player'),
        name: cleaned,
        position: playerPosition,
        defaultTeamId: playerTeamId || undefined,
      };
      onSavePlayers([created, ...players]);
    }

    setPlayerFormOpen(false);
    setEditingPlayerId(null);
    setPlayerName('');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'team') {
      onSaveTeams(teams.filter((t) => t.id !== deleteTarget.id));
      onSavePlayers(
        players.map((p) =>
          p.defaultTeamId === deleteTarget.id ? { ...p, defaultTeamId: undefined } : p
        )
      );
    } else {
      onSavePlayers(players.filter((p) => p.id !== deleteTarget.id));
    }
    setDeleteTarget(null);
  };

  return (
    <div className="mx-auto w-full max-w-lg px-4 pb-28 pt-5">
      {/* الترويسة */}
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="./matiko-logo.png"
            alt="شعار تطبيق ماتيكو"
            className="h-12 w-12 shrink-0 rounded-2xl border border-emerald-500/35 object-cover shadow-lg shadow-emerald-500/15"
          />
          <div className="min-w-0">
            <h1 className="text-2xl font-black tracking-tight text-white">
              ماتيكو
            </h1>
            <p className="mt-0.5 truncate text-xs font-semibold text-slate-400">
              إدارة مباريات الملاعب الجوارية
            </p>
          </div>
        </div>

        <button
          id="btn-quick-setup-match"
          type="button"
          onClick={onGoToSetup}
          className="inline-flex min-h-[46px] shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl bg-emerald-500 px-4 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.98]"
        >
          <Play size={16} fill="currentColor" />
          مباراة جديدة
        </button>
      </header>

      {/* شريط التبديل بين الفرق واللاعبين */}
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-900/90 p-1.5 border border-slate-800">
        <button
          id="tab-saved-teams"
          type="button"
          onClick={() => setActiveTab('teams')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition ${
            activeTab === 'teams'
              ? 'bg-emerald-500 text-slate-950 shadow'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Users size={17} />
          الفرق ({teams.length})
        </button>
        <button
          id="tab-saved-players"
          type="button"
          onClick={() => setActiveTab('players')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition ${
            activeTab === 'players'
              ? 'bg-emerald-500 text-slate-950 shadow'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <UserPlus size={17} />
          اللاعبون ({players.length})
        </button>
      </div>

      {/* محتوى تبويب الفرق */}
      {activeTab === 'teams' && (
        <section aria-label="الفرق المحفوظة">
          <button
            id="btn-add-team"
            type="button"
            onClick={openCreateTeam}
            className="mb-4 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-500/50 bg-emerald-500/10 text-base font-extrabold text-emerald-300 transition hover:bg-emerald-500/15 active:scale-[0.99]"
          >
            <Plus size={20} strokeWidth={2.6} />
            إنشاء فريق جديد
          </button>

          {/* نموذج إضافة / تعديل فريق */}
          {teamFormOpen && (
            <form
              onSubmit={handleSaveTeam}
              className="stadium-card-elevated animate-modal-in mb-5 rounded-3xl p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-white">
                  {editingTeamId ? 'تعديل بيانات الفريق' : 'إضافة فريق جديد'}
                </h2>
                <button
                  type="button"
                  onClick={() => setTeamFormOpen(false)}
                  aria-label="إغلاق النموذج"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="mb-4 flex items-center gap-3">
                <TeamBadge color={teamColor} size="lg" />
                <div className="flex-1">
                  <label htmlFor="input-team-name" className="mb-1 block text-xs font-bold text-slate-300">
                    اسم الفريق
                  </label>
                  <input
                    id="input-team-name"
                    type="text"
                    value={teamName}
                    onChange={(e) => {
                      setTeamName(e.target.value);
                      setTeamError('');
                    }}
                    placeholder="مثلاً: نجوم الحي"
                    className="min-h-[48px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-base font-bold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    autoFocus
                  />
                </div>
              </div>

              <div className="mb-4">
                <span className="mb-2 block text-xs font-bold text-slate-300">
                  اختر لون القميص المميز:
                </span>
                <div className="grid grid-cols-5 gap-2.5">
                  {TEAM_COLOR_PALETTE.map((swatch) => {
                    const selected = teamColor === swatch.hex;
                    const isLight = swatch.hex === '#F1F5F9' || swatch.hex === '#F59E0B';
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.name}
                        onClick={() => setTeamColor(swatch.hex)}
                        className={`flex h-11 items-center justify-center rounded-xl border-2 transition ${
                          selected
                            ? 'scale-105 border-white shadow-md'
                            : 'border-white/15 opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && (
                          <Check
                            size={18}
                            strokeWidth={3}
                            className={isLight ? 'text-slate-900' : 'text-white'}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {teamError && (
                <p className="mb-3 text-xs font-bold text-red-400">{teamError}</p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTeamFormOpen(false)}
                  className="min-h-[48px] rounded-xl bg-slate-800 text-sm font-bold text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  id="btn-save-team"
                  type="submit"
                  className="min-h-[48px] rounded-xl bg-emerald-500 text-sm font-black text-slate-950"
                >
                  {editingTeamId ? 'حفظ التعديل' : 'حفظ الفريق'}
                </button>
              </div>
            </form>
          )}

          {/* قائمة الفرق */}
          {teams.length === 0 ? (
            <div className="stadium-card rounded-3xl p-8 text-center">
              <p className="text-base font-bold text-slate-300">
                لا توجد فرق محفوظة بعد
              </p>
              <p className="mt-1 text-xs text-slate-400">
                أنشئ فريقك الأول لتسهيل اختياره في المباريات القادمة
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {teams.map((team) => {
                const rosterCount = players.filter(
                  (p) => p.defaultTeamId === team.id
                ).length;
                return (
                  <div
                    key={team.id}
                    className="stadium-card flex items-center justify-between gap-3 rounded-2xl p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <TeamBadge color={team.color} size="lg" />
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-extrabold text-white">
                          {team.name}
                        </h3>
                        <p className="text-xs font-semibold text-slate-400">
                          {rosterCount === 0
                            ? 'لا يوجد لاعبون مرتبطون افتراضياً'
                            : `${rosterCount} لاعب في القائمة الافتراضية`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditTeam(team)}
                        aria-label={`تعديل فريق ${team.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800/90 text-slate-300 transition hover:bg-slate-700 hover:text-white"
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'team',
                            id: team.id,
                            name: team.name,
                          })
                        }
                        aria-label={`حذف فريق ${team.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/15 text-red-400 transition hover:bg-red-500/25"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* محتوى تبويب اللاعبين */}
      {activeTab === 'players' && (
        <section aria-label="قائمة اللاعبين المحفوظين">
          <button
            id="btn-add-player"
            type="button"
            onClick={openCreatePlayer}
            className="mb-4 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-500/50 bg-emerald-500/10 text-base font-extrabold text-emerald-300 transition hover:bg-emerald-500/15 active:scale-[0.99]"
          >
            <UserPlus size={20} strokeWidth={2.4} />
            إضافة لاعب جديد
          </button>

          {/* نموذج إضافة / تعديل لاعب */}
          {playerFormOpen && (
            <form
              onSubmit={handleSavePlayer}
              className="stadium-card-elevated animate-modal-in mb-5 rounded-3xl p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-white">
                  {editingPlayerId ? 'تعديل بيانات اللاعب' : 'حفظ لاعب جديد'}
                </h2>
                <button
                  type="button"
                  onClick={() => setPlayerFormOpen(false)}
                  aria-label="إغلاق"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="mb-3">
                <label htmlFor="input-player-name" className="mb-1 block text-xs font-bold text-slate-300">
                  اسم اللاعب
                </label>
                <input
                  id="input-player-name"
                  type="text"
                  value={playerName}
                  onChange={(e) => {
                    setPlayerName(e.target.value);
                    setPlayerError('');
                  }}
                  placeholder="مثلاً: كريم منصور"
                  className="min-h-[48px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-base font-bold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="mb-3">
                <span className="mb-2 block text-xs font-bold text-slate-300">
                  المنصب الأساسي:
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_POSITIONS.map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setPlayerPosition(pos)}
                      className={`min-h-[44px] rounded-xl border text-sm font-extrabold transition ${
                        playerPosition === pos
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300'
                      }`}
                    >
                      {POSITION_LABELS[pos]}
                    </button>
                  ))}
                </div>
              </div>

              {teams.length > 0 && (
                <div className="mb-4">
                  <label htmlFor="select-player-team" className="mb-1 block text-xs font-bold text-slate-300">
                    الفريق الافتراضي (اختياري):
                  </label>
                  <select
                    id="select-player-team"
                    value={playerTeamId}
                    onChange={(e) => setPlayerTeamId(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-bold text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">بدون فريق محدد (لاعب حر)</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {playerError && (
                <p className="mb-3 text-xs font-bold text-red-400">{playerError}</p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPlayerFormOpen(false)}
                  className="min-h-[48px] rounded-xl bg-slate-800 text-sm font-bold text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  id="btn-save-player"
                  type="submit"
                  className="min-h-[48px] rounded-xl bg-emerald-500 text-sm font-black text-slate-950"
                >
                  {editingPlayerId ? 'حفظ التعديل' : 'حفظ اللاعب'}
                </button>
              </div>
            </form>
          )}

          {/* البحث وتصفية المناصب */}
          <div className="mb-3 space-y-2.5">
            <div className="relative">
              <Search
                size={17}
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن اسم لاعب..."
                className="min-h-[46px] w-full rounded-2xl border border-slate-800 bg-slate-900/90 pl-4 pr-10 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => setPosFilter('ALL')}
                className={`rounded-xl px-1.5 py-2 text-xs font-extrabold transition ${
                  posFilter === 'ALL'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-900 text-slate-300 border border-slate-800'
                }`}
              >
                الكل
              </button>
              {ALL_POSITIONS.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`rounded-xl px-1.5 py-2 text-xs font-extrabold transition ${
                    posFilter === pos
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 border border-slate-800'
                  }`}
                >
                  {pos === 'GK' ? 'حارس' : POSITION_LABELS[pos]}
                </button>
              ))}
            </div>
          </div>

          {/* قائمة اللاعبين */}
          {filteredPlayers.length === 0 ? (
            <div className="stadium-card rounded-3xl p-8 text-center">
              <p className="text-sm font-bold text-slate-300">
                لا يوجد لاعبون مطابقون للبحث
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredPlayers.map((player) => {
                const defaultTeam = player.defaultTeamId
                  ? teamMap.get(player.defaultTeamId)
                  : undefined;
                return (
                  <div
                    key={player.id}
                    className="stadium-card flex items-center justify-between gap-2.5 rounded-2xl p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-base font-extrabold text-white">
                          {player.name}
                        </span>
                        <PositionBadge position={player.position} compact />
                      </div>
                      {defaultTeam && (
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: defaultTeam.color }}
                          />
                          <span>{defaultTeam.name}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditPlayer(player)}
                        aria-label={`تعديل ${player.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800/90 text-slate-300 hover:text-white"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'player',
                            id: player.id,
                            name: player.name,
                          })
                        }
                        aria-label={`حذف ${player.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/15 text-red-400 hover:bg-red-500/25"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'team' ? 'حذف الفريق؟' : 'حذف اللاعب؟'}
        message={
          deleteTarget?.type === 'team'
            ? `هل أنت متأكد من حذف فريق "${deleteTarget.name}"؟ لن يتم حذف اللاعبين المحفوظين، لكن سيُزال ارتباطهم بهذا الفريق.`
            : `هل أنت متأكد من حذف اللاعب "${deleteTarget?.name ?? ''}" من القائمة المحفوظة؟`
        }
        confirmLabel="نعم، احذف"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
