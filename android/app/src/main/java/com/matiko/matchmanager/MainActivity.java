package com.matiko.matchmanager;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    public static volatile boolean isAppInForeground = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(BackgroundTimerPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onResume() {
        super.onResume();
        isAppInForeground = true;
    }

    @Override
    public void onPause() {
        isAppInForeground = false;
        super.onPause();
    }
}
