package com.matiko.matchmanager;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class MatchTimerService extends Service {

    public static final String ACTION_SYNC = "com.matiko.matchmanager.ACTION_SYNC";
    public static final String ACTION_STOP = "com.matiko.matchmanager.ACTION_STOP";
    public static final String ACTION_CLEAR_ALERTS = "com.matiko.matchmanager.ACTION_CLEAR_ALERTS";

    public static final String EXTRA_PHASE = "phase";
    public static final String EXTRA_REMAINING_MS = "remainingMs";
    public static final String EXTRA_INTERVAL_MS = "intervalMs";
    public static final String EXTRA_TEAM1_NAME = "team1Name";
    public static final String EXTRA_TEAM2_NAME = "team2Name";
    public static final String EXTRA_TEAM1_SUMMARY = "team1Summary";
    public static final String EXTRA_TEAM2_SUMMARY = "team2Summary";
    public static final String EXTRA_SOUND_ENABLED = "soundEnabled";

    private static final String CHANNEL_ONGOING_ID = "matiko_timer_ongoing_v1";
    private static final String CHANNEL_ALERT_ID = "matiko_sub_alerts_v2";
    private static final int ONGOING_NOTIF_ID = 4101;
    private static final int TEAM1_ALERT_NOTIF_ID = 4201;
    private static final int TEAM2_ALERT_NOTIF_ID = 4202;
    private static final long TEAM2_DELAY_MS = 60_000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private boolean running = false;

    private String phase = "MAIN_COUNTDOWN";
    private long nextFireAtMs = 0L;
    private long intervalMs = 420_000L;
    private String team1Name = "الفريق الأول";
    private String team2Name = "الفريق الثاني";
    private String team1Summary = "حان وقت التبديل";
    private String team2Summary = "حان وقت التبديل";
    private boolean soundEnabled = true;

    private final Runnable tickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!running) return;

            long now = System.currentTimeMillis();
            if (now >= nextFireAtMs) {
                if ("MAIN_COUNTDOWN".equals(phase)) {
                    // انتهى الوقت -> تنبيه الفريق الأول إذا كان التطبيق مصغراً
                    if (!MainActivity.isAppInForeground) {
                        triggerBackgroundAlert(0, team1Name, team1Summary);
                    }
                    // بدء فاصل الـ 60 ثانية للفريق الثاني
                    phase = "TEAM2_DELAY";
                    nextFireAtMs = now + TEAM2_DELAY_MS;
                    updateOngoingNotification();
                } else {
                    // انتهت الدقيقة الواحدة -> تنبيه الفريق الثاني إذا كان التطبيق مصغراً
                    if (!MainActivity.isAppInForeground) {
                        triggerBackgroundAlert(1, team2Name, team2Summary);
                    }
                    // العودة تلقائياً للدورة التالية مع خصم الدقيقة التي انقضت بالفعل أثناء انتظار الفريق الثاني
                    phase = "MAIN_COUNTDOWN";
                    long nextMainMs = intervalMs > TEAM2_DELAY_MS
                        ? (intervalMs - TEAM2_DELAY_MS)
                        : Math.max(60_000L, intervalMs);
                    nextFireAtMs = now + nextMainMs;
                    updateOngoingNotification();
                }
            }

            long remaining = Math.max(250L, Math.min(1000L, nextFireAtMs - System.currentTimeMillis()));
            handler.postDelayed(this, remaining);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopTimerService();
            return START_NOT_STICKY;
        }

        if (ACTION_CLEAR_ALERTS.equals(action)) {
            clearAlertNotifications();
            return running ? START_STICKY : START_NOT_STICKY;
        }

        if (ACTION_SYNC.equals(action)) {
            phase = intent.getStringExtra(EXTRA_PHASE);
            if (phase == null) phase = "MAIN_COUNTDOWN";
            long remainingMs = Math.max(1000L, intent.getLongExtra(EXTRA_REMAINING_MS, 60_000L));
            intervalMs = Math.max(60_000L, intent.getLongExtra(EXTRA_INTERVAL_MS, 420_000L));

            String t1 = intent.getStringExtra(EXTRA_TEAM1_NAME);
            String t2 = intent.getStringExtra(EXTRA_TEAM2_NAME);
            String s1 = intent.getStringExtra(EXTRA_TEAM1_SUMMARY);
            String s2 = intent.getStringExtra(EXTRA_TEAM2_SUMMARY);

            if (t1 != null && !t1.isEmpty()) team1Name = t1;
            if (t2 != null && !t2.isEmpty()) team2Name = t2;
            if (s1 != null && !s1.isEmpty()) team1Summary = s1;
            if (s2 != null && !s2.isEmpty()) team2Summary = s2;
            soundEnabled = intent.getBooleanExtra(EXTRA_SOUND_ENABLED, true);

            nextFireAtMs = System.currentTimeMillis() + remainingMs;
            running = true;

            acquireWakeLock();
            startOrUpdateForeground();

            handler.removeCallbacks(tickRunnable);
            handler.postDelayed(tickRunnable, 500L);
        }

        return START_STICKY;
    }

    private void startOrUpdateForeground() {
        Notification notification = buildOngoingNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                ONGOING_NOTIF_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            );
        } else {
            startForeground(ONGOING_NOTIF_ID, notification);
        }
    }

    private void updateOngoingNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(ONGOING_NOTIF_ID, buildOngoingNotification());
        }
    }

    private Notification buildOngoingNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            100,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        boolean isTeam2Delay = "TEAM2_DELAY".equals(phase);
        String title = isTeam2Delay
            ? "فاصل الدقيقة • تبديل " + team2Name + " قريباً"
            : "ماتيكو • التبديل القادم: " + team1Name;
        String text = isTeam2Delay
            ? "المؤقت يعمل في الخلفية — سيصدر التنبيه والصفارة تلقائياً"
            : "المباراة جارية — اضغط للعودة إلى شاشة المباراة";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ONGOING_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pendingIntent)
            .setShowWhen(true)
            .setWhen(nextFireAtMs)
            .setUsesChronometer(true);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder.setChronometerCountDown(true);
        }

        return builder.build();
    }

    private void triggerBackgroundAlert(int teamIndex, String teamName, String summaryText) {
        if (soundEnabled) {
            playNativeRefereeWhistle(teamIndex == 1);
        }
        vibrateDevice();

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            200 + teamIndex,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String teamOrder = teamIndex == 0 ? "الفريق الأول" : "الفريق الثاني";
        String title = "انتهى وقت التبديل! — " + teamName + " (" + teamOrder + ")";

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ALERT_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(summaryText)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(summaryText + "\nاضغط لفتح شاشة التأكيد"))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build();

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(teamIndex == 0 ? TEAM1_ALERT_NOTIF_ID : TEAM2_ALERT_NOTIF_ID, notification);
        }
    }

    private void clearAlertNotifications() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(TEAM1_ALERT_NOTIF_ID);
            nm.cancel(TEAM2_ALERT_NOTIF_ID);
        }
    }

    /**
     * توليد وتشغيل صفارة حكم واقعية عبر AudioTrack في الخلفية بدون الحاجة لملفات صوتية خارجية
     */
    private void playNativeRefereeWhistle(boolean tripleBlast) {
        new Thread(() -> {
            AudioTrack track = null;
            try {
                final int sampleRate = 44100;
                double[] pattern = tripleBlast
                    ? new double[]{0.26, 0.10, 0.26, 0.10, 0.55}
                    : new double[]{0.38, 0.12, 0.62};

                double totalSec = 0;
                for (double d : pattern) totalSec += d;
                int totalSamples = (int) (totalSec * sampleRate);
                short[] pcm = new short[totalSamples];

                int cursor = 0;
                for (int seg = 0; seg < pattern.length; seg++) {
                    int segSamples = (int) (pattern[seg] * sampleRate);
                    boolean isTone = (seg % 2 == 0);
                    if (isTone) {
                        for (int i = 0; i < segSamples && (cursor + i) < totalSamples; i++) {
                            double t = i / (double) sampleRate;
                            double progress = i / (double) Math.max(1, segSamples);
                            double env = 1.0;
                            if (progress < 0.06) env = progress / 0.06;
                            else if (progress > 0.90) env = (1.0 - progress) / 0.10;

                            double trill = 0.80 + 0.20 * Math.sin(2.0 * Math.PI * 36.0 * t);
                            double fm = 110.0 * Math.sin(2.0 * Math.PI * 36.0 * t);
                            double s1 = Math.sin(2.0 * Math.PI * (2780.0 + fm) * t);
                            double s2 = 0.42 * Math.sin(2.0 * Math.PI * (3140.0 + fm) * t);
                            double sample = (s1 + s2) * 0.62 * env * trill;
                            sample = Math.max(-1.0, Math.min(1.0, sample));
                            pcm[cursor + i] = (short) (sample * Short.MAX_VALUE * 0.92);
                        }
                    }
                    cursor += segSamples;
                }

                int minBuf = AudioTrack.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                );
                int bufferSize = Math.max(minBuf, pcm.length * 2);

                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();

                AudioFormat format = new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build();

                track = new AudioTrack.Builder()
                    .setAudioAttributes(attrs)
                    .setAudioFormat(format)
                    .setBufferSizeInBytes(bufferSize)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build();

                track.write(pcm, 0, pcm.length);
                track.play();
                Thread.sleep((long) (totalSec * 1000) + 150L);
            } catch (Throwable ignored) {
                // تجاهل أي أخطاء صوتية منعاً لإيقاف الخدمة
            } finally {
                if (track != null) {
                    try {
                        track.stop();
                        track.release();
                    } catch (Throwable ignored) {
                    }
                }
            }
        }, "MatikoWhistleThread").start();
    }

    private void vibrateDevice() {
        try {
            long[] pattern = new long[]{0, 320, 120, 460};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) {
                    vm.getDefaultVibrator().vibrate(VibrationEffect.createWaveform(pattern, -1));
                }
            } else {
                @SuppressWarnings("deprecation")
                Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (vibrator != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
                    } else {
                        @SuppressWarnings("deprecation")
                        long[] legacy = pattern;
                        vibrator.vibrate(legacy, -1);
                    }
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel ongoingChannel = new NotificationChannel(
            CHANNEL_ONGOING_ID,
            "مؤقت المباراة المباشر",
            NotificationManager.IMPORTANCE_LOW
        );
        ongoingChannel.setDescription("يعرض العد التنازلي للتبديل أثناء عمل التطبيق في الخلفية");
        ongoingChannel.setShowBadge(false);
        nm.createNotificationChannel(ongoingChannel);

        NotificationChannel alertChannel = new NotificationChannel(
            CHANNEL_ALERT_ID,
            "تنبيهات وقت التبديل",
            NotificationManager.IMPORTANCE_HIGH
        );
        alertChannel.setDescription("إشعار فوري منبثق عند انتهاء وقت التبديل في الخلفية");
        alertChannel.enableVibration(true);
        alertChannel.setVibrationPattern(new long[]{0, 300, 120, 420});
        alertChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alertChannel);
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "matiko:MatchTimerWakeLock"
                    );
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                // مدة أقصاها 3 ساعات لحماية البطارية إذا نسي المستخدم إيقاف المؤقت
                wakeLock.acquire(3 * 60 * 60 * 1000L);
            }
        } catch (Throwable ignored) {
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Throwable ignored) {
        }
    }

    private void stopTimerService() {
        running = false;
        handler.removeCallbacks(tickRunnable);
        releaseWakeLock();
        clearAlertNotifications();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(tickRunnable);
        releaseWakeLock();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
