import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.matiko.matchmanager',
  appName: 'ماتيكو',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0A1017',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      style: 'DARK',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#10B981',
    },
  },
};

export default config;
