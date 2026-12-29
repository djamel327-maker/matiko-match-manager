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
  return sharedAudioCtx;
}

/**
 * تفعيل وفك قفل محرك الصوت على متصفحات الموبايل و Android WebView عند أول تفاعل
 * تشغيل نبضة صامتة يضمن جاهزية الصوت لإطلاق الصفارة تلقائياً عند 00:00
 */
export function unlockAudioEngine(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const silentBuffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = silentBuffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // تجاهل أي قيود غير مدعومة
  }
}

/**
 * توليد نفخة صفارة حكم واقعية وعالية الوضوح باستخدام Web Audio API (بدون ملفات خارجية)
 * تجمع بين ترددين عاليين (2780Hz + 3140Hz) مع اهتزاز ترددي سريع (36Hz) وضغط صوتي لرفع الوضوح في الملعب
 */
function scheduleWhistleBlast(
  ctx: AudioContext,
  startTime: number,
  duration: number,
  peakGain = 0.72
): void {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-12, startTime);
  compressor.knee.setValueAtTime(18, startTime);
  compressor.ratio.setValueAtTime(6, startTime);
  compressor.attack.setValueAtTime(0.005, startTime);
  compressor.release.setValueAtTime(0.1, startTime);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, startTime);
  masterGain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.02);
  masterGain.gain.setValueAtTime(
    peakGain,
    startTime + Math.max(0.04, duration - 0.045)
  );
  masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(2960, startTime);
  bandpass.Q.setValueAtTime(2.6, startTime);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(2780, startTime);
  osc1.frequency.linearRampToValueAtTime(2860, startTime + duration);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(3140, startTime);
  osc2.frequency.linearRampToValueAtTime(3220, startTime + duration);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.4, startTime);

  // LFO لمحاكاة اهتزاز الكرة داخل الصفارة (Pea Trill)
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(36, startTime);

  const lfoFreqGain = ctx.createGain();
  lfoFreqGain.gain.setValueAtTime(125, startTime);

  const lfoAmpGain = ctx.createGain();
  lfoAmpGain.gain.setValueAtTime(0.18, startTime);

  lfo.connect(lfoFreqGain);
  lfoFreqGain.connect(osc1.frequency);
  lfoFreqGain.connect(osc2.frequency);

  lfo.connect(lfoAmpGain);
  lfoAmpGain.connect(masterGain.gain);

  osc1.connect(bandpass);
  osc2.connect(osc2Gain);
  osc2Gain.connect(bandpass);
  bandpass.connect(masterGain);
  masterGain.connect(compressor);
  compressor.connect(ctx.destination);

  osc1.start(startTime);
  osc2.start(startTime);
  lfo.start(startTime);

  const stopAt = startTime + duration + 0.03;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  lfo.stop(stopAt);
}

function playWhistleSequence(
  ctx: AudioContext,
  variant: 'team1' | 'team2' | 'fulltime' | 'test'
): void {
  const now = ctx.currentTime + 0.02;

  if (variant === 'team1') {
    scheduleWhistleBlast(ctx, now, 0.4, 0.72);
    scheduleWhistleBlast(ctx, now + 0.52, 0.65, 0.76);
  } else if (variant === 'team2') {
    scheduleWhistleBlast(ctx, now, 0.28, 0.72);
    scheduleWhistleBlast(ctx, now + 0.38, 0.28, 0.72);
    scheduleWhistleBlast(ctx, now + 0.76, 0.58, 0.76);
  } else if (variant === 'fulltime') {
    scheduleWhistleBlast(ctx, now, 0.36, 0.7);
    scheduleWhistleBlast(ctx, now + 0.48, 0.36, 0.7);
    scheduleWhistleBlast(ctx, now + 0.96, 0.9, 0.78);
  } else {
    scheduleWhistleBlast(ctx, now, 0.45, 0.7);
  }
}

/**
 * تشغيل صوت صفارة التبديل مع ضمان استئناف AudioContext إن كان معلقاً
 */
export function playRefereeWhistle(
  variant: 'team1' | 'team2' | 'fulltime' | 'test' = 'team1',
  soundEnabled = true
): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        playWhistleSequence(ctx, variant);
      })
      .catch(() => {});
  } else {
    playWhistleSequence(ctx, variant);
  }
}

/**
 * اهتزاز قوي لتنبيه التبديل عبر Capacitor Haptics أو Vibration API
 */
export async function triggerSubstitutionHaptics(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.notification({ type: NotificationType.Warning });
      await Haptics.vibrate({ duration: 550 });
      return;
    }
  } catch {
    // fallback below
  }

  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([300, 120, 420]);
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
        ? `🔴 يخرج: ${pairs[0].outName} | 🟢 يدخل: ${pairs[0].inName}`
        : pairs
            .map((p) => `🔴 ${p.outName} ⬅️ 🟢 ${p.inName}`)
            .join(' • ');

    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 100000),
          title:
            pairs.length > 1
              ? `انتهى الوقت! تبديل (${pairs.length}) — ${teamName} ⚽`
              : `انتهى وقت التبديل — ${teamName} ⚽`,
          body,
          schedule: { at: new Date(Date.now() + 150) },
        },
      ],
    });
  } catch {
    // تجاهل الأخطاء إن لم تُمنح صلاحية الإشعارات
  }
}
