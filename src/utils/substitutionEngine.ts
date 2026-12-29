import {
  POSITION_LABELS,
  type MatchPlayer,
  type MatchTeam,
  type PlayerPosition,
  type SubstitutionBatchSize,
  type SubstitutionPair,
  type SubstitutionProposal,
  type SubstitutionSettings,
} from '../types/match';

/**
 * خريطة التقارب بين المناصب للمعالجة الذكية في نظام "منصب بمنصب"
 * كلما قل الرقم، كان المنصب أقرب تكتيكياً داخل الملعب
 */
const POSITION_DISTANCE: Record<PlayerPosition, Record<PlayerPosition, number>> = {
  GK: { GK: 0, DEF: 1, MID: 2, FWD: 3 },
  DEF: { DEF: 0, MID: 1, FWD: 2, GK: 3 },
  MID: { MID: 0, DEF: 1, FWD: 1, GK: 3 },
  FWD: { FWD: 0, MID: 1, DEF: 2, GK: 3 },
};

/**
 * هامش التكافؤ بالثواني عند تساوي مؤقت اللعب الفعلي بين أكثر من لاعب
 * يتيح عشوائية عادلة بين المتساوين دون الإخلال بأولوية الأكثر لعباً والأقل لعباً
 */
const FAIRNESS_TIE_BAND_SECONDS = 15;

function pickRandom<T>(items: T[]): T {
  const index = Math.floor(Math.random() * items.length);
  return items[index];
}

/**
 * اختيار اللاعب الأحق بالخروج بناءً على مؤقت اللعب الفعلي (totalPlaySeconds):
 * 1. حماية اللاعب الذي دخل في الدورة الأخيرة إذا وُجد بديل آخر مؤهل.
 * 2. الأولوية المباشرة لأطول وقت لعب فعلي داخل الملعب (totalPlaySeconds).
 * 3. عند التقارب (ضمن 15 ثانية)، الأولوية لأطول فترة متواصلة حالياً (currentStintSeconds).
 * 4. بين المتساوين تماماً، يتم الاختيار عشوائياً لضمان التدوير العادل.
 */
function selectFairOutgoingPlayer(
  candidates: MatchPlayer[],
  currentCycle: number
): MatchPlayer {
  const notJustEntered = candidates.filter(
    (p) => p.lastSubInCycle < currentCycle - 1
  );
  const pool = notJustEntered.length > 0 ? notJustEntered : candidates;

  const maxTotalPlay = Math.max(...pool.map((p) => p.totalPlaySeconds));
  const topByTotal = pool.filter(
    (p) => maxTotalPlay - p.totalPlaySeconds <= FAIRNESS_TIE_BAND_SECONDS
  );

  const maxStint = Math.max(...topByTotal.map((p) => p.currentStintSeconds));
  const topByStint = topByTotal.filter(
    (p) => maxStint - p.currentStintSeconds <= FAIRNESS_TIE_BAND_SECONDS
  );

  return pickRandom(topByStint);
}

/**
 * اختيار اللاعب الاحتياطي الأحق بالدخول بناءً على مؤقت اللعب الفعلي ومدة الانتظار:
 * 1. الأولوية للاحتياطي الذي لعب أقل وقت فعلي حتى الآن (totalPlaySeconds).
 * 2. عند التقارب، الأولوية لمن انتظر أطول مدة على دكة الاحتياط (benchWaitSeconds).
 * 3. بين المتساوين، يتم الاختيار عشوائياً.
 */
function selectFairIncomingPlayer(candidates: MatchPlayer[]): MatchPlayer {
  const minTotalPlay = Math.min(...candidates.map((p) => p.totalPlaySeconds));
  const topByLeastPlayed = candidates.filter(
    (p) => p.totalPlaySeconds - minTotalPlay <= FAIRNESS_TIE_BAND_SECONDS
  );

  const maxBenchWait = Math.max(
    ...topByLeastPlayed.map((p) => p.benchWaitSeconds)
  );
  const topByLongestWait = topByLeastPlayed.filter(
    (p) => maxBenchWait - p.benchWaitSeconds <= FAIRNESS_TIE_BAND_SECONDS
  );

  return pickRandom(topByLongestWait);
}

/**
 * مطابقة مجموعة الخارجين ومجموعة الداخلين في أزواج منطقية (تطابق المنصب أولاً لتوضيح التنظيم)
 */
function pairSelectedPlayers(
  outPlayers: MatchPlayer[],
  inPlayers: MatchPlayer[]
): SubstitutionPair[] {
  const remainingIn = [...inPlayers];
  const pairs: SubstitutionPair[] = [];

  for (const outP of outPlayers) {
    // نبحث عن أقرب منصب بين الداخلين المختارين فقط ليكون عرض الأزواج مرتباً ومنطقياً
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remainingIn.length; i += 1) {
      const dist = POSITION_DISTANCE[outP.position][remainingIn[i].position];
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const [matchedIn] = remainingIn.splice(bestIdx, 1);
    pairs.push({
      outPlayer: outP,
      inPlayer: matchedIn,
      isExactPositionMatch: outP.position === matchedIn.position,
    });
  }

  return pairs;
}

export function getBatchSizeLabel(size: SubstitutionBatchSize): string {
  if (size === 'ALL') return 'كل الاحتياط';
  if (size === 1) return 'لاعب واحد';
  if (size === 2) return 'لاعبان';
  return `${size} لاعبين`;
}

export interface ProposalResult {
  proposal: SubstitutionProposal | null;
  emptyReason?: string;
}

/**
 * توليد اقتراح التبديل (فردي أو جماعي) لفريق معين بناءً على:
 * - العدد المختار للتبديلة (1، 2، 3، أو كل الاحتياط) مع تقييده بالمتاح فعلياً
 * - مؤقت اللعب الفعلي لكل لاعب (totalPlaySeconds)
 * - النظام المختار (تدوير عادل أو منصب بمنصب) وخيار استثناء حارس المرمى
 */
export function generateSubstitutionProposal(
  team: MatchTeam,
  teamIndex: 0 | 1,
  settings: SubstitutionSettings,
  currentCycle: number
): ProposalResult {
  const onPitchAll = team.players.filter((p) => p.status === 'ON_PITCH');
  const benchAll = team.players.filter((p) => p.status === 'BENCH');

  if (benchAll.length === 0) {
    return {
      proposal: null,
      emptyReason: `لا يوجد لاعبو احتياط متاحون لفريق ${team.name}.`,
    };
  }

  const eligibleOnPitch = settings.excludeGoalkeeper
    ? onPitchAll.filter((p) => p.position !== 'GK')
    : onPitchAll;

  if (eligibleOnPitch.length === 0) {
    return {
      proposal: null,
      emptyReason: `لا يوجد لاعب مؤهل للخروج في فريق ${team.name} (حارس المرمى مستثنى من التبديل).`,
    };
  }

  const nonGkBench = benchAll.filter((p) => p.position !== 'GK');
  const eligibleBench =
    settings.excludeGoalkeeper && nonGkBench.length > 0 ? nonGkBench : benchAll;

  const requestedCount =
    settings.playersPerSubstitution === 'ALL'
      ? eligibleBench.length
      : settings.playersPerSubstitution;

  // ضمان برمجي بعدم تجاوز عدد الاحتياط المتاحين فعلياً أو عدد اللاعبين المؤهلين في الملعب
  const actualSwapCount = Math.min(
    Math.max(1, requestedCount),
    eligibleBench.length,
    eligibleOnPitch.length
  );

  const summaryNotices: string[] = [];
  if (settings.excludeGoalkeeper && nonGkBench.length === 0) {
    summaryNotices.push('تنبيه: الاحتياطي المتاح مسجل كحارس مرمى.');
  }
  if (
    settings.playersPerSubstitution !== 'ALL' &&
    actualSwapCount < settings.playersPerSubstitution
  ) {
    summaryNotices.push(
      `تم ضبط التبديل إلى ${actualSwapCount} ${actualSwapCount === 1 ? 'لاعب' : 'لاعبين'} حسب عدد الاحتياط المؤهلين المتاحين حالياً.`
    );
  }

  // 1) نظام التدوير العادل المرتبط مباشرة بمؤقت اللعب الفعلي
  if (settings.mode === 'fair_rotation') {
    const remainingOut = [...eligibleOnPitch];
    const remainingIn = [...eligibleBench];
    const selectedOut: MatchPlayer[] = [];
    const selectedIn: MatchPlayer[] = [];

    for (let i = 0; i < actualSwapCount; i += 1) {
      const outP = selectFairOutgoingPlayer(remainingOut, currentCycle);
      selectedOut.push(outP);
      const outIdx = remainingOut.findIndex((p) => p.id === outP.id);
      if (outIdx >= 0) remainingOut.splice(outIdx, 1);

      const inP = selectFairIncomingPlayer(remainingIn);
      selectedIn.push(inP);
      const inIdx = remainingIn.findIndex((p) => p.id === inP.id);
      if (inIdx >= 0) remainingIn.splice(inIdx, 1);
    }

    const pairs = pairSelectedPlayers(selectedOut, selectedIn);

    return {
      proposal: {
        teamIndex,
        teamId: team.id,
        teamName: team.name,
        teamColor: team.color,
        pairs,
        requestedCount,
        modeUsed: 'fair_rotation',
        reasonLabel:
          pairs.length > 1
            ? `تدوير عادل جماعي (${pairs.length} لاعبين) — إخراج الأكثر لعباً وإدخال الأقل لعباً`
            : 'تدوير عادل — إخراج الأكثر لعباً وإدخال الأقل لعباً والأطول انتظاراً',
        summaryNotice:
          summaryNotices.length > 0 ? summaryNotices.join(' ') : undefined,
      },
    };
  }

  // 2) نظام منصب بمنصب (فردي أو جماعي) مع المعالجة الذكية لأقرب منصب
  const remainingOut = [...eligibleOnPitch];
  const remainingIn = [...eligibleBench];
  const pairs: SubstitutionPair[] = [];

  // المرحلة أ: إيجاد أزواج التطابق الكامل في المنصب بأولوية مؤقت اللعب الفعلي
  while (pairs.length < actualSwapCount) {
    const exactCandidates: Array<{
      out: MatchPlayer;
      inP: MatchPlayer;
      score: number;
    }> = [];

    for (const outP of remainingOut) {
      for (const inP of remainingIn) {
        if (outP.position !== inP.position) continue;
        const freshnessPenalty =
          outP.lastSubInCycle >= currentCycle - 1 ? -10000 : 0;
        const fairnessScore =
          freshnessPenalty +
          outP.totalPlaySeconds * 2.4 +
          outP.currentStintSeconds * 1.2 -
          inP.totalPlaySeconds * 2.0 +
          inP.benchWaitSeconds * 1.3;
        exactCandidates.push({ out: outP, inP, score: fairnessScore });
      }
    }

    if (exactCandidates.length === 0) break;

    const maxScore = Math.max(...exactCandidates.map((c) => c.score));
    const topExact = exactCandidates.filter((c) => maxScore - c.score <= 35);
    const chosen = pickRandom(topExact);

    pairs.push({
      outPlayer: chosen.out,
      inPlayer: chosen.inP,
      isExactPositionMatch: true,
    });

    const outIdx = remainingOut.findIndex((p) => p.id === chosen.out.id);
    if (outIdx >= 0) remainingOut.splice(outIdx, 1);
    const inIdx = remainingIn.findIndex((p) => p.id === chosen.inP.id);
    if (inIdx >= 0) remainingIn.splice(inIdx, 1);
  }

  // المرحلة ب: المعالجة الذكية لبقية العدد المطلوب باختيار أقرب منصب تكتيكي متاح
  while (
    pairs.length < actualSwapCount &&
    remainingOut.length > 0 &&
    remainingIn.length > 0
  ) {
    const outP = selectFairOutgoingPlayer(remainingOut, currentCycle);
    const minDist = Math.min(
      ...remainingIn.map((b) => POSITION_DISTANCE[outP.position][b.position])
    );
    const closestBench = remainingIn.filter(
      (b) => POSITION_DISTANCE[outP.position][b.position] === minDist
    );
    const inP = selectFairIncomingPlayer(closestBench);

    pairs.push({
      outPlayer: outP,
      inPlayer: inP,
      isExactPositionMatch: false,
      fallbackNotice: `لا يوجد احتياطي في منصب (${POSITION_LABELS[outP.position]})، تم اقتراح أقرب منصب: (${POSITION_LABELS[inP.position]}).`,
    });

    const outIdx = remainingOut.findIndex((p) => p.id === outP.id);
    if (outIdx >= 0) remainingOut.splice(outIdx, 1);
    const inIdx = remainingIn.findIndex((p) => p.id === inP.id);
    if (inIdx >= 0) remainingIn.splice(inIdx, 1);
  }

  const allExact = pairs.every((p) => p.isExactPositionMatch);

  return {
    proposal: {
      teamIndex,
      teamId: team.id,
      teamName: team.name,
      teamColor: team.color,
      pairs,
      requestedCount,
      modeUsed: 'position_for_position',
      reasonLabel: allExact
        ? pairs.length > 1
          ? `تبديل جماعي منصب بمنصب (${pairs.length} أزواج)`
          : `تبديل منصب بمنصب (${POSITION_LABELS[pairs[0].outPlayer.position]})`
        : 'منصب بمنصب — مع اقتراح أقرب منصب متاح',
      summaryNotice:
        summaryNotices.length > 0 ? summaryNotices.join(' ') : undefined,
    },
  };
}

/**
 * تطبيق التبديل (فردي أو جماعي دفعة واحدة) على قائمة لاعبي الفريق وتحديث سجلات التدوير العادل
 */
export function applyBatchSubstitutionToTeam(
  team: MatchTeam,
  swapPairs: Array<{ outPlayerId: string; inPlayerId: string }>,
  currentCycle: number
): MatchTeam {
  const outIds = new Set(swapPairs.map((p) => p.outPlayerId));
  const inIds = new Set(swapPairs.map((p) => p.inPlayerId));

  return {
    ...team,
    players: team.players.map((player) => {
      if (outIds.has(player.id)) {
        return {
          ...player,
          status: 'BENCH',
          currentStintSeconds: 0,
          benchWaitSeconds: 0,
          lastSubOutCycle: currentCycle,
        };
      }
      if (inIds.has(player.id)) {
        return {
          ...player,
          status: 'ON_PITCH',
          currentStintSeconds: 0,
          benchWaitSeconds: 0,
          lastSubInCycle: currentCycle,
        };
      }
      return player;
    }),
  };
}

/**
 * حساب إجمالي أهداف الفريق من رصيد جميع لاعبيه (داخل الملعب أو الاحتياط)
 */
export function getTeamTotalGoals(team: MatchTeam): number {
  return team.players.reduce((sum, p) => sum + p.goals, 0);
}

/**
 * تنسيق الثواني إلى صيغة MM:SS
 */
export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
