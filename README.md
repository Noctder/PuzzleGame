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
Checklist manual con perfiles **Alex / Sam**: ver [`docs/QA_PREPROD.md`](docs/QA_PREPROD.md).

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

## Stack

- **Cliente:** React 19 + TypeScript + Vite
- **Servidor:** Express + Socket.IO
- **Tiempo real:** salas por código, estado sincronizado entre dos jugadores

## Estructura

```
src/          UI y lógica de cada juego
server/       Express + Socket.IO + reglas de sala
public/       Imágenes, cartas, sprites, sonidos
docs/         QA y notas de pre-producción
scripts/      Smokes y utilidades
```

## Créditos de assets

- Cartas de ¡Uno!: pack CC0 ([celsiusnarhwal/uno](https://github.com/celsiusnarhwal/uno) / Wikimedia)
- Batalla naval: sprites propios / recortes del proyecto (ver `public/bn/CREDITS.txt`)
- UNO® y demás marcas son propiedad de sus dueños; esto es una recreación informal para uso personal

## Licencia

Proyecto personal / uso privado entre amigos. Sin garantía.
