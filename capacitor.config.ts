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
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['google.com'],
    },
    LocalNotifications: {
      iconColor: '#D4AF37',
      presentationOptions: ['badge', 'sound', 'banner', 'list'],
    },
  },
};

export default config;
