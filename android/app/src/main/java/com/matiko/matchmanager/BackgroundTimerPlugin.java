package com.matiko.matchmanager;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BackgroundTimer")
public class BackgroundTimerPlugin extends Plugin {

    private static final int REQ_POST_NOTIFICATIONS = 9104;
    private static final int TEAM1_ALERT_NOTIF_ID = 4201;
    private static final int TEAM2_ALERT_NOTIF_ID = 4202;

    private void ensureNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        if (getActivity() == null) return;
        if (
            ContextCompat.checkSelfPermission(
                getContext(),
                Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(
                getActivity(),
                new String[]{Manifest.permission.POST_NOTIFICATIONS},
                REQ_POST_NOTIFICATIONS
            );
        }
    }

    @PluginMethod
    public void syncTimer(PluginCall call) {
        ensureNotificationPermissionIfNeeded();

        Context ctx = getContext();
        Intent intent = new Intent(ctx, MatchTimerService.class);
        intent.setAction(MatchTimerService.ACTION_SYNC);
        intent.putExtra(
            MatchTimerService.EXTRA_PHASE,
            call.getString("phase", "MAIN_COUNTDOWN")
        );

        Number remainingNum = call.getDouble("remainingMs");
        long remainingMs = remainingNum != null ? remainingNum.longValue() : 60_000L;
        Number intervalNum = call.getDouble("intervalMs");
        long intervalMs = intervalNum != null ? intervalNum.longValue() : 420_000L;

        intent.putExtra(MatchTimerService.EXTRA_REMAINING_MS, remainingMs);
        intent.putExtra(MatchTimerService.EXTRA_INTERVAL_MS, intervalMs);
        intent.putExtra(MatchTimerService.EXTRA_TEAM1_NAME, call.getString("team1Name", ""));
        intent.putExtra(MatchTimerService.EXTRA_TEAM2_NAME, call.getString("team2Name", ""));
        intent.putExtra(MatchTimerService.EXTRA_TEAM1_SUMMARY, call.getString("team1Summary", ""));
        intent.putExtra(MatchTimerService.EXTRA_TEAM2_SUMMARY, call.getString("team2Summary", ""));
        intent.putExtra(
            MatchTimerService.EXTRA_SOUND_ENABLED,
            Boolean.TRUE.equals(call.getBoolean("soundEnabled", true))
        );

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
            call.resolve();
        } catch (Throwable err) {
            call.reject("Failed to start background timer service: " + err.getMessage());
        }
    }

    @PluginMethod
    public void stopTimer(PluginCall call) {
        try {
            Context ctx = getContext();
            ctx.stopService(new Intent(ctx, MatchTimerService.class));
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(TEAM1_ALERT_NOTIF_ID);
                nm.cancel(TEAM2_ALERT_NOTIF_ID);
            }
        } catch (Throwable ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void clearAlerts(PluginCall call) {
        try {
            Context ctx = getContext();
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(TEAM1_ALERT_NOTIF_ID);
                nm.cancel(TEAM2_ALERT_NOTIF_ID);
            }
        } catch (Throwable ignored) {
        }
        call.resolve();
    }
}
