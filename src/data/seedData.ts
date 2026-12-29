import type { SavedPlayer, SavedTeam } from '../types/match';

export const SEED_TEAMS: SavedTeam[] = [
  {
    id: 'team-nujoom',
    name: 'نجوم الحي',
    color: '#EF4444',
    createdAt: 1700000000001,
  },
  {
    id: 'team-suqoor',
    name: 'صقور الملعب',
    color: '#3B82F6',
    createdAt: 1700000000002,
  },
];

export const SEED_PLAYERS: SavedPlayer[] = [
  // نجوم الحي (8 لاعبين)
  { id: 'p-1', name: 'ياسين بونو', position: 'GK', defaultTeamId: 'team-nujoom' },
  { id: 'p-2', name: 'أمين بن علي', position: 'DEF', defaultTeamId: 'team-nujoom' },
  { id: 'p-3', name: 'كريم منصور', position: 'DEF', defaultTeamId: 'team-nujoom' },
  { id: 'p-4', name: 'رياض محرزي', position: 'MID', defaultTeamId: 'team-nujoom' },
  { id: 'p-5', name: 'بلال السعيدي', position: 'MID', defaultTeamId: 'team-nujoom' },
  { id: 'p-6', name: 'سفيان حليمي', position: 'FWD', defaultTeamId: 'team-nujoom' },
  { id: 'p-7', name: 'عمر الزهراني', position: 'MID', defaultTeamId: 'team-nujoom' },
  { id: 'p-8', name: 'مهدي شاكر', position: 'FWD', defaultTeamId: 'team-nujoom' },

  // صقور الملعب (8 لاعبين)
  { id: 'p-9', name: 'رايس مبولحي', position: 'GK', defaultTeamId: 'team-suqoor' },
  { id: 'p-10', name: 'وليد عيسى', position: 'DEF', defaultTeamId: 'team-suqoor' },
  { id: 'p-11', name: 'نبيل طاهر', position: 'DEF', defaultTeamId: 'team-suqoor' },
  { id: 'p-12', name: 'إسماعيل ناصر', position: 'MID', defaultTeamId: 'team-suqoor' },
  { id: 'p-13', name: 'حسام الدين', position: 'MID', defaultTeamId: 'team-suqoor' },
  { id: 'p-14', name: 'آدم العلمي', position: 'FWD', defaultTeamId: 'team-suqoor' },
  { id: 'p-15', name: 'طارق جابر', position: 'DEF', defaultTeamId: 'team-suqoor' },
  { id: 'p-16', name: 'أنس الخطيب', position: 'FWD', defaultTeamId: 'team-suqoor' },
];
