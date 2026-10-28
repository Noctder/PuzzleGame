# Dos a Distancia

Juegos online para **dos personas**, pensados para jugar a distancia (misma sala, código corto, tiempo real).

Ideal para pasar el rato con tu pareja, un amigo o quien sea: creas una sala, compartes el código y listo.

## Juegos

| Juego | Descripción |
|--------|-------------|
| **Rompecabezas** | Puzzle cooperativo con imagen (galería o foto propia) |
| **Conecta 4** | Clásico 4 en línea |
| **Batalla naval** | Coloca barcos y dispara por turnos |
| **Qué prefieres** | Preguntas A/B para ver si coinciden |
| **¡Uno!** | Cartas a dos, con reglas extras opcionales |
| **Epidemia** | Órganos, virus y medicinas: completa tu cuerpo e infecta al rival |
| **Ahorcado** | Cooperativo (misma palabra) o versus con cartas ilustradas |

### Reglas extras de ¡Uno!

Se activan desde el botón **Reglas** durante la partida (reinician la ronda, no el marcador):

- **Defensa contra cartas +** — puedes responder +2/+4 y acumular la pena
- **Modo insano** — varias cartas del mismo número en un turno
- **Carta intercambio** — comodín que cambia las manos (si es la última, solo elige color)

## Cómo jugar

1. Entra a la app y elige un juego.
2. Escribe tu nombre y **crea una sala**.
3. Comparte el **código** con la otra persona.
4. La otra persona puede unirse así:
   - **Rápido:** en el menú principal, **Unirme** (al lado de Cómo jugar) → nombre + código. El servidor detecta el juego solo.
   - **Clásico:** elige el mismo juego → **Unirme** → escribe el código.
5. ¡A jugar!

## Desarrollo local

Requisitos: **Node.js 20+**

```bash
npm install
npm run dev
```

- Cliente: [http://localhost:5173](http://localhost:5173)
- Servidor Socket.IO: puerto `3001`

## Pre-producción

Antes de subir a producción:

```bash
npm run preprod:check
```

Ejecuta build, lint y un smoke de lógica del rompecabezas.

## Producción

Un solo proceso sirve el frontend, la API y los WebSockets:

```bash
npm install
npm run build
npm start
```

Abre `http://localhost:3001` (o el puerto que defina `PORT`).

### Despliegue (Render)

1. Sube este repositorio a GitHub.
2. En [render.com](https://render.com) crea un **Web Service** (o usa el `render.yaml`).
3. Build: `npm ci && npm run build`
4. Start: `npm start`
5. Health check: `/health`

También hay un `Dockerfile` listo si prefieres Railway, Fly.io, etc.

> En planes gratuitos el servicio puede “dormirse”; la primera carga tras un rato puede tardar ~1 minuto.

## App Android (APK)

La **versión web/PC** (navegador + Render) sigue igual. Además puedes generar un **APK real** (Capacitor) que instala “Dos a Distancia” como app; por dentro usa el mismo cliente y se conecta a tu servidor en Render.

### Requisitos (solo para generar el APK)

- [Android Studio](https://developer.android.com/studio) (incluye JDK + SDK)
- Tras instalarlo, abre el proyecto al menos una vez para que descargue el SDK

### Generar / actualizar el APK (después de cambios)

1. Sube/despliega el backend a Render si hubo cambios de servidor.
2. En esta carpeta:

```bash
npm run build:android
npm run android:open
```

3. En Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. El `.apk` queda en algo como `android/app/build/outputs/apk/debug/app-debug.apk`.
5. Pásalo al móvil (hay que permitir instalar apps de fuentes desconocidas).

Para un APK firmado de “release” (recomendado si lo repartes seguido): **Build → Generate Signed Bundle / APK** en Android Studio.

> El APK **necesita internet**. Sin el servidor en Render no hay salas multijugador.

### iPhone

No hay un equivalente “te mando el archivo y listo” como el APK. Para una app propia instalable por otras personas hace falta **cuenta de Apple Developer de pago** (~99 USD/año), Mac y Xcode (TestFlight / App Store). Con cuenta gratis solo pruebas limitadas en **tu** dispositivo.

## Stack

- **Cliente:** React 19 + TypeScript + Vite
- **Servidor:** Express + Socket.IO
- **Tiempo real:** salas por código, estado sincronizado entre dos jugadores
- **Android:** Capacitor (APK opcional; la web sigue siendo la principal)

## Estructura

```
src/          UI y lógica de cada juego
server/       Express + Socket.IO + reglas de sala
public/       Imágenes, cartas, sprites, sonidos
scripts/      Smokes y utilidades
android/      Proyecto nativo Capacitor (generar APK)
```

## Créditos de assets

- Cartas de ¡Uno!: pack CC0 ([celsiusnarhwal/uno](https://github.com/celsiusnarhwal/uno) / Wikimedia)
- Batalla naval: sprites propios / recortes del proyecto (ver `public/bn/CREDITS.txt`)
- UNO® y demás marcas son propiedad de sus dueños; esto es una recreación informal para uso personal

## Licencia

Proyecto personal / uso privado entre amigos. Sin garantía.
