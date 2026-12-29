import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.greatawakeningfellowship.app',
  appName: 'GA Fellowship',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#070705',
    allowMixedContent: false,
  },
};

export default config;
