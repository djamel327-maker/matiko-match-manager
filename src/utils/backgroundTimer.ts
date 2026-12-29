import { Capacitor, registerPlugin } from '@capacitor/core';
import type { ActiveMatch } from '../types/match';
import { generateSubstitutionProposal } from './substitutionEngine';

interface BackgroundTimerPluginInterface {
  syncTimer(options: {
    phase: 'MAIN_COUNTDOWN' | 'TEAM2_DELAY';
    remainingMs: number;
    intervalMs: number;
    team1Name: string;
    team2Name: string;
    team1Summary: string;
    team2Summary: string;
    soundEnabled: boolean;
  }): Promise<void>;
  stopTimer(): Promise<void>;
  clearAlerts(): Promise<void>;
}

const BackgroundTimer =
  registerPlugin<BackgroundTimerPluginInterface>('BackgroundTimer');

function buildPreviewSummary(match: ActiveMatch, teamIndex: 0 | 1): string {
  const { proposal } = generateSubstitutionProposal(
    match.teams[teamIndex],
    teamIndex,
    match.settings,
    match.cycle
  );

  if (!proposal || proposal.pairs.length === 0) {
    return `حان وقت التبديل لفريق ${match.teams[teamIndex].name}`;
  }

  return proposal.pairs
    .map((pair) => `🔴 ${pair.outPlayer.name} ⬅️ 🟢 ${pair.inPlayer.name}`)
    .join('\n');
}

/**
 * مزامنة المؤقت الحالي مع خدمة الخلفية الأصلية في أندرويد (Foreground Service)
 * ليواصل المؤقت العدّ وتنطلق الصفارة والإشعار المنبثق بالأسماء حتى عند تصغير التطبيق أو قفل الشاشة
 */
export async function syncNativeBackgroundTimer(
  match: ActiveMatch,
  soundEnabled: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  const remainingSeconds =
    match.timerPhase === 'TEAM2_DELAY'
      ? Math.max(1, match.team2DelayLeft)
      : Math.max(1, match.mainSecondsLeft);

  try {
    await BackgroundTimer.syncTimer({
      phase: match.timerPhase,
      remainingMs: remainingSeconds * 1000,
      intervalMs: match.settings.intervalMinutes * 60 * 1000,
      team1Name: match.teams[0].name,
      team2Name: match.teams[1].name,
      team1Summary: buildPreviewSummary(match, 0),
      team2Summary: buildPreviewSummary(match, 1),
      soundEnabled,
    });
  } catch {
    // تجاهل الخطأ في بيئات الويب
  }
}

export async function stopNativeBackgroundTimer(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await BackgroundTimer.stopTimer();
  } catch {
    // ignore
  }
}

export async function clearNativeBackgroundAlerts(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await BackgroundTimer.clearAlerts();
  } catch {
    // ignore
  }
}
