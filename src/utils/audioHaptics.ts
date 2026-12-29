import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * تفعيل سياق الصوت عند أول تفاعل من المستخدم (ضروري لمتصفحات الموبايل و Android WebView)
 */
export function unlockAudioEngine(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

/**
 * توليد نفخة صفارة حكم واقعية باستخدام Web Audio API بدون ملفات خارجية (Offline-First)
 * تجمع بين ترددين عاليين (2780Hz + 3120Hz) مع اهتزاز ترددي سريع (34Hz) لمحاكاة كرة الصفارة
 */
function scheduleWhistleBlast(
  ctx: AudioContext,
  startTime: number,
  duration: number,
  peakGain = 0.42
): void {
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, startTime);
  masterGain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.025);
  masterGain.gain.setValueAtTime(peakGain, startTime + Math.max(0.04, duration - 0.05));
  masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  // مرشح تمرير نطاقي لمنح الصفارة حدة واضحة تحت أجواء الملعب
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(2950, startTime);
  bandpass.Q.setValueAtTime(2.8, startTime);

  // المذبذب الأساسي الأول
  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(2760, startTime);
  osc1.frequency.linearRampToValueAtTime(2840, startTime + duration);

  // المذبذب التوافقي الثاني
  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(3110, startTime);
  osc2.frequency.linearRampToValueAtTime(3190, startTime + duration);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.35, startTime);

  // LFO لمحاكاة اهتزاز الكرة داخل الصفارة (Trill)
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(35, startTime);

  const lfoFreqGain = ctx.createGain();
  lfoFreqGain.gain.setValueAtTime(115, startTime);

  const lfoAmpGain = ctx.createGain();
  lfoAmpGain.gain.setValueAtTime(0.14, startTime);

  lfo.connect(lfoFreqGain);
  lfoFreqGain.connect(osc1.frequency);
  lfoFreqGain.connect(osc2.frequency);

  lfo.connect(lfoAmpGain);
  lfoAmpGain.connect(masterGain.gain);

  osc1.connect(bandpass);
  osc2.connect(osc2Gain);
  osc2Gain.connect(bandpass);
  bandpass.connect(masterGain);
  masterGain.connect(ctx.destination);

  osc1.start(startTime);
  osc2.start(startTime);
  lfo.start(startTime);

  const stopAt = startTime + duration + 0.03;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  lfo.stop(stopAt);
}

/**
 * تشغيل صوت صفارة التبديل:
 * - الفريق الأول: نفختان واضحتان (قصيرة ثم طويلة)
 * - الفريق الثاني: 3 نفخات متتالية لتمييزها سمعياً في الملعب
 * - نهاية المباراة: نفخة طويلة مزدوجة
 */
export function playRefereeWhistle(
  variant: 'team1' | 'team2' | 'fulltime' | 'test' = 'team1',
  soundEnabled = true
): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.02;

  if (variant === 'team1') {
    scheduleWhistleBlast(ctx, now, 0.34, 0.45);
    scheduleWhistleBlast(ctx, now + 0.46, 0.55, 0.48);
  } else if (variant === 'team2') {
    scheduleWhistleBlast(ctx, now, 0.24, 0.45);
    scheduleWhistleBlast(ctx, now + 0.34, 0.24, 0.45);
    scheduleWhistleBlast(ctx, now + 0.68, 0.48, 0.48);
  } else if (variant === 'fulltime') {
    scheduleWhistleBlast(ctx, now, 0.35, 0.44);
    scheduleWhistleBlast(ctx, now + 0.48, 0.35, 0.44);
    scheduleWhistleBlast(ctx, now + 0.96, 0.85, 0.5);
  } else {
    scheduleWhistleBlast(ctx, now, 0.4, 0.42);
  }
}

/**
 * اهتزاز قوي لتنبيه التبديل عبر Capacitor Haptics أو Vibration API
 */
export async function triggerSubstitutionHaptics(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.notification({ type: NotificationType.Warning });
      await Haptics.vibrate({ duration: 450 });
      return;
    }
  } catch {
    // fallback below
  }

  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([260, 110, 380]);
    }
  } catch {
    // ignore unsupported browsers
  }
}

/**
 * اهتزاز خفيف عند تسجيل هدف أو الضغط على زر أساسي
 */
export async function triggerLightTapHaptic(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Medium });
      return;
    }
  } catch {
    // fallback below
  }

  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(35);
    }
  } catch {
    // ignore
  }
}

/**
 * إرسال إشعار محلي على أندرويد عند وقت التبديل (يعمل داخل APK عند وجود الصلاحية)
 */
export async function sendLocalSubstitutionNotification(
  teamName: string,
  pairs: Array<{ outName: string; inName: string }>
): Promise<void> {
  if (!Capacitor.isNativePlatform() || pairs.length === 0) return;
  try {
    const perms = await LocalNotifications.checkPermissions();
    if (perms.display !== 'granted') {
      const requested = await LocalNotifications.requestPermissions();
      if (requested.display !== 'granted') return;
    }
    const body =
      pairs.length === 1
        ? `خروج: ${pairs[0].outName} 🔴 | دخول: ${pairs[0].inName} 🟢`
        : pairs
            .map((p) => `🔴 ${p.outName} ⬅️ 🟢 ${p.inName}`)
            .join(' • ');

    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 100000),
          title:
            pairs.length > 1
              ? `تبديل جماعي (${pairs.length}) — ${teamName} ⚽`
              : `وقت التبديل — ${teamName} ⚽`,
          body,
          schedule: { at: new Date(Date.now() + 150) },
        },
      ],
    });
  } catch {
    // تجاهل الأخطاء إن لم تُمنح صلاحية الإشعارات
  }
}
