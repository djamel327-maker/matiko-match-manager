import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import {
  POSITION_SHORT_LABELS,
  type ActiveMatch,
  type MatchPlayer,
} from '../types/match';
import { formatClock, getTeamTotalGoals } from './substitutionEngine';

export interface ScorerRow {
  player: MatchPlayer;
  teamIndex: 0 | 1;
  teamName: string;
  teamColor: string;
}

export function getMatchScorers(match: ActiveMatch): ScorerRow[] {
  const rows: ScorerRow[] = [];
  match.teams.forEach((team, idx) => {
    const teamIndex = idx as 0 | 1;
    team.players.forEach((player) => {
      if (player.goals > 0) {
        rows.push({
          player,
          teamIndex,
          teamName: team.name,
          teamColor: team.color,
        });
      }
    });
  });

  return rows.sort((a, b) => b.player.goals - a.player.goals);
}

export function getTopScorers(match: ActiveMatch): ScorerRow[] {
  const scorers = getMatchScorers(match);
  if (scorers.length === 0) return [];
  const maxGoals = scorers[0].player.goals;
  return scorers.filter((row) => row.player.goals === maxGoals);
}

export function buildMatchShareText(match: ActiveMatch): string {
  const [team1, team2] = match.teams;
  const score1 = getTeamTotalGoals(team1);
  const score2 = getTeamTotalGoals(team2);
  const scorers = getMatchScorers(match);
  const topScorers = getTopScorers(match);

  let outcomeLine = '🤝 انتهت المباراة بالتعادل المثير!';
  if (score1 > score2) {
    outcomeLine = `🏆 الفائز: ${team1.name}`;
  } else if (score2 > score1) {
    outcomeLine = `🏆 الفائز: ${team2.name}`;
  }

  const lines: string[] = [
    `⚽ ملخص مباراة الماتيكو (${match.format}vs${match.format}) ⚽`,
    '━━━━━━━━━━━━━━━━━━━━',
    `🏟️ ${team1.name}  ${score1} - ${score2}  ${team2.name}`,
    outcomeLine,
    `⏱️ مدة المباراة: ${formatClock(match.elapsedMatchSeconds)}`,
  ];

  if (topScorers.length > 0) {
    const names = topScorers
      .map((t) => `${t.player.name} (${t.teamName})`)
      .join('، ');
    const goalCount = topScorers[0].player.goals;
    const goalWord =
      goalCount === 1
        ? 'هدف واحد'
        : goalCount === 2
          ? 'هدفان'
          : `${goalCount} أهداف`;
    lines.push('');
    lines.push(`🥇 هداف المباراة: ${names} — ${goalWord} 🔥`);
  }

  if (scorers.length > 0) {
    lines.push('');
    lines.push('📋 قائمة المسجلين:');
    scorers.forEach((row) => {
      const balls = '⚽'.repeat(Math.min(row.player.goals, 5));
      lines.push(
        `• ${row.player.name} (${row.teamName}): ${row.player.goals} ${balls} | ⏱️ ${formatClock(row.player.totalPlaySeconds)}`
      );
    });
  } else {
    lines.push('');
    lines.push('🧤 شباك نظيفة للفريقين (0 - 0)');
  }

  // إضافة تقرير وقت اللعب الفعلي لكل لاعب في الفريقين
  lines.push('');
  lines.push('⏱️ وقت اللعب الفعلي لكل لاعب:');
  match.teams.forEach((team) => {
    lines.push(`▪ ${team.name}:`);
    const sortedPlayers = [...team.players].sort(
      (a, b) => b.totalPlaySeconds - a.totalPlaySeconds
    );
    sortedPlayers.forEach((p) => {
      const goalsSuffix = p.goals > 0 ? ` | ⚽ ${p.goals}` : '';
      lines.push(
        `  - ${p.name} (${POSITION_SHORT_LABELS[p.position]}): ${formatClock(p.totalPlaySeconds)}${goalsSuffix}`
      );
    });
  });

  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push('📱 أُديرت المباراة عبر تطبيق ماتيكو');

  return lines.join('\n');
}

export async function shareMatchSummary(
  match: ActiveMatch
): Promise<'shared' | 'copied' | 'failed'> {
  const text = buildMatchShareText(match);
  const title = `نتيجة مباراة ${match.teams[0].name} ضد ${match.teams[1].name}`;

  // 1) Capacitor Share (Android APK)
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({
        title,
        text,
        dialogTitle: 'مشاركة نتيجة المباراة',
      });
      return 'shared';
    }
  } catch {
    // متابعة للخيار التالي
  }

  // 2) Web Share API
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
  }

  // 3) Clipboard Fallback
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // fallback via textarea
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok ? 'copied' : 'failed';
  } catch {
    return 'failed';
  }
}

export function getWhatsAppShareUrl(match: ActiveMatch): string {
  const text = buildMatchShareText(match);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
