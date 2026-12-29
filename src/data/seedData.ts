import type { SavedPlayer, SavedTeam } from '../types/match';

export const SEED_TEAMS: SavedTeam[] = [
  {
    id: 'team-safra',
    name: 'فريق الصفرة',
    color: '#F59E0B',
    createdAt: 1700000000001,
  },
  {
    id: 'team-sanafir',
    name: 'فريق السنافر',
    color: '#3B82F6',
    createdAt: 1700000000002,
  },
];

export const SEED_PLAYERS: SavedPlayer[] = [
  // فريق الصفرة (6 لاعبين)
  { id: 'safra-1', name: 'حسين بنارة', position: 'GK', defaultTeamId: 'team-safra' },
  { id: 'safra-2', name: 'حسين دباخ', position: 'DEF', defaultTeamId: 'team-safra' },
  { id: 'safra-3', name: 'خالد دباخ', position: 'DEF', defaultTeamId: 'team-safra' },
  { id: 'safra-4', name: 'سفيان دباخ', position: 'MID', defaultTeamId: 'team-safra' },
  { id: 'safra-5', name: 'قدور بلحول', position: 'MID', defaultTeamId: 'team-safra' },
  { id: 'safra-6', name: 'عبد المجيد زغيدي', position: 'FWD', defaultTeamId: 'team-safra' },

  // فريق السنافر (8 لاعبين)
  { id: 'sanafir-1', name: 'زكريا زعبوب', position: 'GK', defaultTeamId: 'team-sanafir' },
  { id: 'sanafir-2', name: 'جهاد دباخ', position: 'DEF', defaultTeamId: 'team-sanafir' },
  { id: 'sanafir-3', name: 'عبد القدوس تيجاني', position: 'DEF', defaultTeamId: 'team-sanafir' },
  { id: 'sanafir-4', name: 'أيوب مرابط', position: 'MID', defaultTeamId: 'team-sanafir' },
  { id: 'sanafir-5', name: 'محمد زعبوب', position: 'MID', defaultTeamId: 'team-sanafir' },
  { id: 'sanafir-6', name: 'عادل العايز', position: 'FWD', defaultTeamId: 'team-sanafir' },
  { id: 'sanafir-7', name: 'فاروق دباخ', position: 'MID', defaultTeamId: 'team-sanafir' },
  { id: 'sanafir-8', name: 'عبد الواحد بورابح', position: 'FWD', defaultTeamId: 'team-sanafir' },
];
