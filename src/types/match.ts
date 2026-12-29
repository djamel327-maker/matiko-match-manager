export type PlayerPosition = 'GK' | 'DEF' | 'MID' | 'FWD';

export type GameFormat = 5 | 6 | 7;

export type SubstitutionMode = 'fair_rotation' | 'position_for_position';

export type SubstitutionBatchSize = 1 | 2 | 3 | 'ALL';

export type AppScreen = 'teams' | 'setup' | 'live' | 'summary';

export type TimerPhase = 'MAIN_COUNTDOWN' | 'TEAM2_DELAY';

export interface SavedPlayer {
  id: string;
  name: string;
  position: PlayerPosition;
  defaultTeamId?: string;
}

export interface SavedTeam {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface MatchPlayer {
  id: string;
  name: string;
  position: PlayerPosition;
  status: 'ON_PITCH' | 'BENCH';
  goals: number;
  /** إجمالي الثواني الفعلية التي لعبها اللاعب داخل الملعب منذ بداية المباراة */
  totalPlaySeconds: number;
  /** ثواني الفترة الحالية المتواصلة داخل الملعب (لمنع خروج لاعب دخل للتو) */
  currentStintSeconds: number;
  /** ثواني الانتظار المتواصلة على دكة الاحتياط */
  benchWaitSeconds: number;
  /** رقم دورة التبديل التي دخل فيها اللاعب آخر مرة (-1 للأساسي منذ البداية) */
  lastSubInCycle: number;
  /** رقم دورة التبديل التي خرج فيها اللاعب آخر مرة (-1 للاحتياطي منذ البداية) */
  lastSubOutCycle: number;
}

export interface MatchTeam {
  id: string;
  name: string;
  color: string;
  players: MatchPlayer[];
}

export interface SubstitutionSettings {
  mode: SubstitutionMode;
  excludeGoalkeeper: boolean;
  intervalMinutes: number;
  /** عدد اللاعبين المبدّلين في كل دورة: 1 أو 2 أو 3 أو كل الاحتياط دفعة واحدة */
  playersPerSubstitution: SubstitutionBatchSize;
}

export interface SubstitutionPair {
  outPlayer: MatchPlayer;
  inPlayer: MatchPlayer;
  isExactPositionMatch: boolean;
  fallbackNotice?: string;
}

export interface SubstitutionProposal {
  teamIndex: 0 | 1;
  teamId: string;
  teamName: string;
  teamColor: string;
  pairs: SubstitutionPair[];
  requestedCount: number;
  modeUsed: SubstitutionMode;
  reasonLabel: string;
  summaryNotice?: string;
}

export interface SubstitutionLogEntry {
  id: string;
  cycle: number;
  elapsedSeconds: number;
  teamIndex: 0 | 1;
  teamName: string;
  pairs: Array<{ outPlayerName: string; inPlayerName: string }>;
  skipped: boolean;
}

export interface PendingSubAlert {
  token: string;
  teamIndex: 0 | 1;
  cycle: number;
}

export interface ActiveMatch {
  id: string;
  startedAt: number;
  endedAt?: number;
  format: GameFormat;
  settings: SubstitutionSettings;
  teams: [MatchTeam, MatchTeam];
  timerPhase: TimerPhase;
  mainSecondsLeft: number;
  team2DelayLeft: number;
  isRunning: boolean;
  cycle: number;
  elapsedMatchSeconds: number;
  substitutionLog: SubstitutionLogEntry[];
  /** طابور تنبيهات التبديل التلقائية لضمان إطلاقها فور وصول العداد إلى 00:00 */
  pendingSubAlerts?: PendingSubAlert[];
}

export const POSITION_LABELS: Record<PlayerPosition, string> = {
  GK: 'حارس مرمى',
  DEF: 'دفاع',
  MID: 'وسط',
  FWD: 'هجوم',
};

export const POSITION_SHORT_LABELS: Record<PlayerPosition, string> = {
  GK: 'حارس',
  DEF: 'دفاع',
  MID: 'وسط',
  FWD: 'هجوم',
};

export const ALL_POSITIONS: PlayerPosition[] = ['GK', 'DEF', 'MID', 'FWD'];

export const TEAM_COLOR_PALETTE: { name: string; hex: string }[] = [
  { name: 'أحمر ناري', hex: '#EF4444' },
  { name: 'أزرق ملكي', hex: '#3B82F6' },
  { name: 'أخضر ملعب', hex: '#10B981' },
  { name: 'أصفر ذهبي', hex: '#F59E0B' },
  { name: 'برتقالي', hex: '#F97316' },
  { name: 'سماوي', hex: '#06B6D4' },
  { name: 'أبيض ناصع', hex: '#F1F5F9' },
  { name: 'أسود كربوني', hex: '#334155' },
  { name: 'وردي قرمزي', hex: '#EC4899' },
  { name: 'تركوازي', hex: '#14B8A6' },
];
