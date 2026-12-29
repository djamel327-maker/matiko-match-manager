import { SEED_PLAYERS, SEED_TEAMS } from '../data/seedData';
import type { ActiveMatch, SavedPlayer, SavedTeam } from '../types/match';

const STORAGE_KEYS = {
  TEAMS: 'matiko_saved_teams_v1',
  PLAYERS: 'matiko_saved_players_v1',
  ACTIVE_MATCH: 'matiko_active_match_v1',
  LAST_FINISHED_MATCH: 'matiko_last_finished_match_v1',
  SOUND_ENABLED: 'matiko_sound_enabled_v1',
  INITIALIZED: 'matiko_initialized_v1',
} as const;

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
    const initialized = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
    if (!initialized) {
      if (!localStorage.getItem(STORAGE_KEYS.TEAMS)) {
        safeWriteJSON(STORAGE_KEYS.TEAMS, SEED_TEAMS);
      }
      if (!localStorage.getItem(STORAGE_KEYS.PLAYERS)) {
        safeWriteJSON(STORAGE_KEYS.PLAYERS, SEED_PLAYERS);
      }
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    }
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
