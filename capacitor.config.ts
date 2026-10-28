import type { CapacitorConfig } from '@capacitor/cli'

/**
 * App nativa Android (APK). El cliente empaquetado habla con el backend en Render;
 * la versión web/PC en el navegador no cambia.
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
}

export default config
