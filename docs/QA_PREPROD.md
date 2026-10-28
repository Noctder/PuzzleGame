# QA pre-producción — Dos a Distancia

Checklist + **dos perfiles de prueba** para validar antes de subir a Render (u otro host).

## Perfiles de prueba

| | **Perfil A — Host** | **Perfil B — Invitado** |
|--|---------------------|-------------------------|
| Nombre en lobby | `Alex` | `Sam` |
| Rol | Crea la sala, comparte código | Se une con el código |
| Dispositivo ideal | PC (Chrome o Edge, ventana ancha) | Móvil (Chrome Android / Safari iOS) o 2.º navegador en portrait |
| Viewport | Landscape ≥ 1200×700 | Portrait 390×844 (o DevTools) |
| Cómo unirse | Crear sala desde el juego | Menú → **Unirme** (rápido) o mismo juego → Unirme |

### Cómo simular dos jugadores en un solo PC

1. Ventana normal = **Alex** (perfil A).
2. Ventana de incógnito / otro navegador = **Sam** (perfil B).
3. En DevTools de Sam: modo dispositivo (iPhone) + portrait.

### Datos de smoke

- Nombre A: `Alex`
- Nombre B: `Sam`
- Imagen puzzle: galería (y una ronda con foto propia si hay tiempo)

---

## Antes de desplegar (automático)

```bash
npm run preprod:check
```

Debe pasar: **build**, **lint** y **smoke de lógica** del rompecabezas.

---

## Smoke manual (≈ 35–45 min)

### Infra / sala

- [ ] `/health` responde OK
- [ ] Crear sala (Alex) → unirse (Sam) con código
- [ ] Unirme rápido desde el menú principal (Sam)
- [ ] Cortar red 5–10 s → reanuda sin sala nueva

### Por juego (Alex + Sam)

| Juego | PC landscape | Móvil portrait |
|-------|--------------|----------------|
| Rompecabezas | [ ] | [ ] |
| Conecta 4 | [ ] | [ ] |
| Batalla naval | [ ] | [ ] |
| ¿Qué prefieres? | [ ] | [ ] |
| ¡Uno! | [ ] | [ ] |
| Epidemia | [ ] | [ ] |
| Ahorcado | [ ] | [ ] |

### Puzzle — casos sensibles

- [ ] Sala **nueva** tras deploy
- [ ] PC: pieza a bandeja → vuelve a su hueco
- [ ] Móvil: grupo unido se arrastra sin apilarse
- [ ] Grupo unido en bandeja sigue unido al agarrarlo
- [ ] Piezas fijadas sin hilitos azules obvios (Fácil / Experto / Insano)

---

## Tras deploy

1. Cold start (~1 min en plan free).
2. Health + 1 ronda puzzle + 1 ronda Uno (Alex/Sam).
