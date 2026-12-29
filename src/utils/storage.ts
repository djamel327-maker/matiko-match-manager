import { SEED_PLAYERS, SEED_TEAMS } from '../data/seedData';
import type { ActiveMatch, SavedPlayer, SavedTeam } from '../types/match';

const STORAGE_KEYS = {
  TEAMS: 'matiko_saved_teams_v1',
  PLAYERS: 'matiko_saved_players_v1',
  ACTIVE_MATCH: 'matiko_active_match_v1',
  LAST_FINISHED_MATCH: 'matiko_last_finished_match_v1',
  SOUND_ENABLED: 'matiko_sound_enabled_v1',
  INITIALIZED: 'matiko_initialized_v1',
  SEED_VERSION: 'matiko_seed_version',
} as const;

const CURRENT_SEED_VERSION = '2_safra_sanafir';
const LEGACY_DEMO_TEAM_IDS = new Set(['team-nujoom', 'team-suqoor']);
const LEGACY_DEMO_PLAYER_IDS = new Set(
  Array.from({ length: 16 }, (_, i) => `p-${i + 1}`)
);

function safeReadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJSON<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // تجاهل أخطاء امتلاء التخزين بصمت لمنع توقف التطبيق
  }
}

export function ensureInitialData(): void {
  try {
    const currentVersion = localStorage.getItem(STORAGE_KEYS.SEED_VERSION);
    if (currentVersion === CURRENT_SEED_VERSION) {
      return;
    }

    // استبدال البيانات التجريبية القديمة تلقائياً بقائمتي فريق الصفرة وفريق السنافر مع الإبقاء على أي فرق/لاعبين أضافهم المستخدم يدوياً
    const existingTeams = safeReadJSON<SavedTeam[]>(STORAGE_KEYS.TEAMS, []);
    const customTeams = existingTeams.filter(
      (t) =>
        !LEGACY_DEMO_TEAM_IDS.has(t.id) &&
        !SEED_TEAMS.some((seed) => seed.id === t.id)
    );
    safeWriteJSON(STORAGE_KEYS.TEAMS, [...SEED_TEAMS, ...customTeams]);

    const existingPlayers = safeReadJSON<SavedPlayer[]>(STORAGE_KEYS.PLAYERS, []);
    const customPlayers = existingPlayers.filter(
      (p) =>
        !LEGACY_DEMO_PLAYER_IDS.has(p.id) &&
        !SEED_PLAYERS.some((seed) => seed.id === p.id)
    );
    safeWriteJSON(STORAGE_KEYS.PLAYERS, [...SEED_PLAYERS, ...customPlayers]);

    // إذا كانت هناك مباراة جارية بالفرق التجريبية القديمة ننظفها ليبدأ المستخدم بالفرق الجديدة مباشرة
    const active = safeReadJSON<ActiveMatch | null>(
      STORAGE_KEYS.ACTIVE_MATCH,
      null
    );
    if (
      active &&
      active.teams?.some((t) => LEGACY_DEMO_TEAM_IDS.has(t.id))
    ) {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_MATCH);
    }

    localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    localStorage.setItem(STORAGE_KEYS.SEED_VERSION, CURRENT_SEED_VERSION);
  } catch {
    // fallback in restricted environments
  }
}

export function loadSavedTeams(): SavedTeam[] {
  ensureInitialData();
  return safeReadJSON<SavedTeam[]>(STORAGE_KEYS.TEAMS, SEED_TEAMS);
}

export function saveSavedTeams(teams: SavedTeam[]): void {
  safeWriteJSON(STORAGE_KEYS.TEAMS, teams);
}

export function loadSavedPlayers(): SavedPlayer[] {
  ensureInitialData();
  return safeReadJSON<SavedPlayer[]>(STORAGE_KEYS.PLAYERS, SEED_PLAYERS);
}

export function saveSavedPlayers(players: SavedPlayer[]): void {
  safeWriteJSON(STORAGE_KEYS.PLAYERS, players);
}

function normalizeMatch(match: ActiveMatch | null): ActiveMatch | null {
  if (!match) return null;
  return {
    ...match,
    settings: {
      ...match.settings,
      playersPerSubstitution: match.settings?.playersPerSubstitution ?? 1,
    },
    substitutionLog: Array.isArray(match.substitutionLog)
      ? match.substitutionLog.map((entry) => {
          const legacy = entry as unknown as {
            outPlayerName?: string;
            inPlayerName?: string;
            pairs?: Array<{ outPlayerName: string; inPlayerName: string }>;
          };
          return {
            ...entry,
            pairs: Array.isArray(legacy.pairs)
              ? legacy.pairs
              : legacy.outPlayerName && legacy.inPlayerName
                ? [
                    {
                      outPlayerName: legacy.outPlayerName,
                      inPlayerName: legacy.inPlayerName,
                    },
                  ]
                : [],
          };
        })
      : [],
    pendingSubAlerts: Array.isArray(match.pendingSubAlerts)
      ? match.pendingSubAlerts
      : [],
  };
}

export function loadActiveMatch(): ActiveMatch | null {
  ensureInitialData();
  return normalizeMatch(
    safeReadJSON<ActiveMatch | null>(STORAGE_KEYS.ACTIVE_MATCH, null)
  );
}

export function saveActiveMatch(match: ActiveMatch | null): void {
  if (match === null) {
    try {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_MATCH);
    } catch {
      // ignore
    }
    return;
  }
  safeWriteJSON(STORAGE_KEYS.ACTIVE_MATCH, match);
}

export function loadLastFinishedMatch(): ActiveMatch | null {
  return normalizeMatch(
    safeReadJSON<ActiveMatch | null>(STORAGE_KEYS.LAST_FINISHED_MATCH, null)
  );
}

export function saveLastFinishedMatch(match: ActiveMatch | null): void {
  if (match === null) {
    try {
      localStorage.removeItem(STORAGE_KEYS.LAST_FINISHED_MATCH);
    } catch {
      // ignore
    }
    return;
  }
  safeWriteJSON(STORAGE_KEYS.LAST_FINISHED_MATCH, match);
}

export function loadSoundEnabled(): boolean {
  return safeReadJSON<boolean>(STORAGE_KEYS.SOUND_ENABLED, true);
}

export function saveSoundEnabled(enabled: boolean): void {
  safeWriteJSON(STORAGE_KEYS.SOUND_ENABLED, enabled);
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
