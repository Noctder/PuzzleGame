import type { CapacitorConfig } from '@capacitor/cli'

/**
 * App nativa (Android APK / iOS en Xcode). El cliente empaquetado habla con Render;
 * la versión web/PC en el navegador no cambia.
 *
 * iOS: en un Mac → `npm run build:ios` y luego `npm run ios:open` (Xcode).
 * El .ipa requiere cuenta Apple Developer y Archive/Export en Xcode.
 */
const config: CapacitorConfig = {
  appId: 'com.dosadistancia.app',
  appName: 'Dos a Distancia',
  webDir: 'dist',
  server: {
    // Contenido local (dist/); Socket.IO va a Render por VITE_SOCKET_URL / socket.ts
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: 'automatic',
  },
}

export default config
