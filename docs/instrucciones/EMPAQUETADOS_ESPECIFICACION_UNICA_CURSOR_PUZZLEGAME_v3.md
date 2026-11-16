# EMPAQUETADOS — Especificación ÚNICA para Cursor integrada en PuzzleGame

**Versión:** 3.0 · Integración con `Noctder/PuzzleGame` · 15 de noviembre de 2026  
**Repositorio destino:** https://github.com/Noctder/PuzzleGame · rama actual `master`  
**Juego nuevo dentro de la plataforma existente:** `Empaquetados` (ID interno recomendado: `empaquetados`)  
**Jugadores aprobados definitivamente:** **2, 3 o 4 personas ONLINE**, desde dispositivos individuales; **no 5–8**.  
**Mazo aprobado:** **64 cartas únicas: 24 paquetes + 40 acciones**.  
**Estado:** especificación de implementación; **no** implica que Empaquetados ya esté programado. El equilibrio se verificará con partidas reales.

> **ORDEN PRINCIPAL A CURSOR:** NO crear una segunda web/app, NO reemplazar el juego Rompecabezas ni el menú de la plataforma y NO implementar modo hot-seat/pasar dispositivo. Integra **Empaquetados como un minijuego adicional** de **2 a 4 jugadores online** en la plataforma ya existente **Dos a Distancia/PuzzleGame**, reutilizando React + TypeScript + Vite, la infraestructura Express + Socket.IO, salas mediante código, reconexiones y componentes comunes. Preserva todos los otros juegos. Mantén las **reglas y exactamente las 64 cartas** de este archivo. El **servidor es la única autoridad** sobre mazos, turnos, manos y efectos. La imagen aprobada «Mesa Arcade» es referencia visual, no fuente de reglas. Trabaja sobre una rama nueva y valida antes de integrar.

**PRECEDENCIA cuando existan contradicciones:** 1) este archivo v3 y su catálogo JSON §13; 2) reglas precisas §§3–8; 3) seguridad de servidor y pruebas §§10–11; 4) visual §9 e imagen aprobada. Sustituye íntegramente todas las versiones anteriores del `.md`, especialmente `docs/instrucciones/EMPAQUETADOS_ESPECIFICACION_UNICA_CURSOR_v2_2.md`, que especificaba **2–8 jugadores en un solo dispositivo**. NO combinar ambos modelos.

## 0. Situación REAL del repositorio y recursos existentes

### 0.1 Auditoría realizada de `Noctder/PuzzleGame` (rama `master`)

- Es una plataforma multijuego denominada **Dos a Distancia**, no un repositorio nuevo dedicado solo a este juego.
- Stack verificado: **React 19, TypeScript, Vite, Express 5, Socket.IO 4, Capacitor**; scripts `npm run dev`, `npm run build`, `npm run lint`, `npm run preprod:check`, `npm run build:android`.
- El menú lee `src/games/catalog.ts`; `src/components/MainMenu.tsx` presenta las tarjetas del catálogo; `src/App.tsx` monta cada `*App.tsx` y gestiona la navegación/unión rápida.
- Los minijuegos online usan `src/games/MiniLobby.tsx`, `src/games/minitypes.ts`, `src/games/playerId.ts`, `src/games/useMiniResume.ts`, `src/components/WaitingRoom.tsx` y `src/components/MiniToolbar.tsx`.
- `src/socket.ts` mantiene la conexión y el retorno del cliente móvil; `src/types.ts` tipa eventos Socket.IO.
- `server/index.ts` crea/une salas, enruta eventos y publica cambios; `server/mini.ts` modela estados y adapta el snapshot a cada espectador/jugador. **UNO** y **Epidemia** muestran el patrón correcto: `server/uno.ts`/`server/epidemia.ts` conservan manos completas; `publicUno`/`publicEpidemia` revelan solo la mano propia.
- El código actual permite **UNO 2–4** y Epidemia 2–3; **no ampliar el límite global a ocho** ni cambiar los cupos de otros juegos. Empaquetados usa exactamente **[2,3,4]**.
- Hay renderizado web/PC y empaquetado móvil con Capacitor; la app móvil usa Socket.IO y **necesita conexión al servidor**. No programar servidores alternativos.

### 0.2 Archivos de Empaquetados YA PRESENTES EN GITHUB

El repo incluye estos recursos en la propia rama `master`:

```text
docs/
  imagenes juegos/
    Empaquetados/
      package_01_pizza_explosiva.png ... package_24_caja_inspeccionada.png
      robbery_25_ladron_de_paquetes.png ... robbery_32_caza_de_paquetes.png
      loss_33_paquete_perdido.png ... loss_40_desvio_de_ruta.png
      express_41_entrega_expres.png ... express_46_reparto_disfrazado.png
      protection_47_seguro_de_envio.png ... protection_54_seguro_total.png
      event_55_dia_de_ofertas.png ... event_60_ruta_alternativa.png
      01_reten_de_aduana.png
      02_semaforo_rojo.png
      03_trafico_infernal.png
      04_inspeccion_sorpresa.png
  instrucciones/
    EMPAQUETADOS_ESPECIFICACION_UNICA_CURSOR_v2_2.md
  propuesta_Tablero/
    Propuesta de interfaz de Empaquetados.png
```

**Inventario:** 24 paquetes + 8 robos + 8 extravíos + 6 exprés + 8 protecciones + 6 eventos + 4 reacciones = **64 PNG**. El archivo gráfico aprobado también está en `docs/propuesta_Tablero/`.

**IMPORTANTE:** los archivos en `docs/` **no son rutas públicas de Vite**, salvo que se haga algo explícito. Copiarlos (sin eliminarlos del historial de diseño) a `public/assets/cartas/` para que `/assets/cartas/<archivo>.png` resuelva correctamente. **No hay necesidad de pedir los ZIP de nuevo.**

Mapeo exacto de los cuatro archivos cuyo nombre difiere del catálogo:

| Origen en `docs/imagenes juegos/Empaquetados/` | Destino en `public/assets/cartas/` |
|---|---|
| `01_reten_de_aduana.png` | `reaction_01_reten_de_aduana.png` |
| `02_semaforo_rojo.png` | `reaction_02_semaforo_rojo.png` |
| `03_trafico_infernal.png` | `reaction_03_trafico_infernal.png` |
| `04_inspeccion_sorpresa.png` | `reaction_04_inspeccion_sorpresa.png` |

Las otras 60 cartas mantienen su nombre idéntico. Todos los PNG individuales aprobados tienen objetivo de tamaño 700×980 píxeles / proporción 5:7: validar con script y reportar anomalías en lugar de deformarlos. No usar láminas completas como si fueran cartas.

### 0.3 Alcance y restricciones de integración

1. Añadir solamente **una nueva tarjeta de Empaquetados** en el menú de Dos a Distancia; conservar la identidad global «Dos a Distancia». Dentro del minijuego, mostrar logo/título **Empaquetados** y el estilo Mesa Arcade.
2. Añadir solo las entradas/ramas necesarias a la plataforma y nuevos módulos aislados (`empaquetadosLogic.ts`, `server/empaquetados.ts`, `EmpaquetadosApp.tsx`, CSS). **NO** copiar todo `UnoApp.tsx` ni editar la lógica de UNO/Epidemia para reciclarla.
3. Utilizar la infraestructura existente de sala de código corto, login sin cuentas, reconexión, envío de snapshots por jugador, chat/emoji solo si ya es compartido y no impone complejidad.
4. Conservar despliegue Render, Docker, web y el proyecto Capacitor. **No cambiar** `appId`, nombre global del APK, servidor web ni variables de entorno para añadir un solo juego.
5. Cada jugada es validada por el servidor, jamás por confianza en datos del navegador. La UI muestra opciones y manda intenciones, no modifica el estado final unilateralmente.
6. Implementar online para **2/3/4 jugadores**, empezando por probar dos y extendiendo la misma lógica a tres y cuatro. No agregar juego local compartiendo móvil, IA ni 5–8 jugadores.

## 1. Resumen y objetivo del juego

- **Nombre:** Empaquetados; juego de cartas competitivo de paquetería cómica.
- **Personas por partida:** **2, 3 o 4**; cada una puede utilizar su propio navegador o móvil conectado a la misma sala por código.
- **Duración objetivo:** 15–25 minutos por validar; número de rondas variable.
- **Objetivo:** ser el primero que alcance o supere **12 monedas**.
- **Turnos:** una acción principal, más defensas o reacciones fuera del turno sin gastar la próxima acción principal.
- **Zona pública:** tres paquetes disponibles, un paquete pendiente máximo por jugador, monedas/12 y acciones públicas ya realizadas.
- **Zona privada:** cada persona ve sus propias cartas de acción; nunca las cartas de la mano rival.
- **Diseño:** Mesa Arcade limpia, vibrante, morados/turquesas, ilustraciones chibi; interacción directa tocando cartas, sin barra fija «Recoger/Jugar/Cambiar/Pasar».
- **Seis Eventos únicos:** tienen efectos individuales; los demás tipos de acción comparten efecto por categoría.
- **No inventar:** poderes, dinero para comprar, bots, nuevos tipos de cartas ni mecánicas basadas en iconos del arte.
## 2. Composición exacta del mazo aprobado: 64 cartas

Hay **dos mazos separados** que jamás se mezclan.

| Mazo | Categoría | Cantidad de cartas | Regla |
|---|---|---:|---|
| Paquetes | Paquete de 1 moneda | 8 | Entra como pendiente; entrega al empezar el siguiente turno del dueño |
| Paquetes | Paquete de 2 monedas | 10 | Igual; otorga 2 monedas |
| Paquetes | Paquete de 3 monedas | 6 | Igual; otorga 3 monedas |
| Acciones | Robo | 8 | Roba **un** paquete pendiente rival |
| Acciones | Extravío | 8 | Descarta **un** paquete pendiente rival |
| Acciones | Entrega Exprés | 6 | Entrega al instante un paquete del mercado, salvo reacción |
| Acciones | Protección | 8 | Cancela Robo o Extravío contra tu pendiente |
| Acciones | Evento | 6 | **Cada una tiene un efecto diferente** |
| Acciones | Reacción Rápida | 4 | Todas frenan Entrega Exprés del mismo modo |
| **TOTAL** | **24 paquetes + 40 acciones** | **64** | **Definitivo para el MVP** |

**No generar ni agregar más cartas** para esta versión. Los 24 paquetes se distribuyen exactamente como **8 de valor 1, 10 de valor 2 y 6 de valor 3**.
## 3. Área de juego y visibilidad

1. **Mazo de paquetes (oculto):** 24 cartas al inicio; sirve para revelar productos en el mercado.
2. **Mercado central (público):** hasta **3 paquetes boca arriba**. Es el único sitio donde se toman paquetes con la acción Recoger o Entrega Exprés.
3. **Mazo de acciones (oculto):** 40 cartas al inicio; de este se roban las manos de los jugadores.
4. **Mano (privada) de cada jugador:** normalmente **3 acciones al finalizar su propio turno**. Puede tener menos entre turnos si gastó una Protección o Reacción; esas cartas **NO se reponen hasta finalizar su próximo turno**. Ningún paquete va a la mano.
5. **Paquete pendiente de cada jugador (público):** máximo **uno**, boca arriba, separado de su mano. Puede ser recogido, robado o recibido por un Evento o una Exprés interrumpida.
6. **Marcador de monedas (público):** inicia en 0; nunca baja por un robo/extravío. La puntuación no es un recurso que se gaste.
7. **Descarte de acciones**, **pila de paquetes entregados/descartados**, **registro del turno**: visibles sin revelar cartas todavía en mazos o manos privadas.

**Aclaración explícita:** Seguros/Protecciones y Reacciones Rápidas se conservan **en la mano oculta** hasta dispararse; **no** se dejan sobre la mesa boca arriba ni boca abajo, ni se colocan físicamente encima de un paquete. Se descartan cuando se juegan. Solo las cartas de paquete pendiente permanecen boca arriba ante los demás.
## 4. Preparación de partida ONLINE para 2–4 personas

1. Desde el menú general de Dos a Distancia, seleccionar **Empaquetados**. Mostrar `MiniLobby` con nombre y selector de capacidad exactamente **2, 3 o 4** participantes (valor predeterminado 2). El anfitrión crea sala; los invitados se unen con código o mediante «Unirme» desde el menú principal.
2. El servidor **no inicia** el juego hasta alcanzar el cupo elegido. Si el host seleccionó cuatro, con tres se muestra «Esperando 1 jugador» y nadie puede mover cartas. Una vez completo el cupo, se inicia siguiendo el mecanismo de `admitMiniPlayer`. Si existe un evento de inicio manual `miniStart`, para este tipo rechazar el inicio antes de completar el cupo.
3. Los `playerId` estables, nombres y colores proceden del sistema de salas. Seleccionar y fijar un orden circular de asientos entre los participantes; anunciar quién empieza (azar de servidor) y no reordenarlo durante la ronda.
4. Inicializar desde cero: todas las monedas a 0; manos vacías; ningún pendiente; sin ventanas de respuesta; historial vacío.
5. Barajar por separado los **24 paquetes** y las **40 acciones**, con RNG del servidor; cada carta tiene ID único. Repartir **3 acciones privadas a cada uno** (con 4 jugadores: 12 repartidas y **28 acciones en mazo**). Revelar tres paquetes en el mercado.
6. Distribuir el estado **filtrado individualmente por conexión**: cada cliente recibe su propia mano y solo `handCount` de rivales, nunca manos ajenas ni orden de mazos. El mercado y pendientes sí son públicos para todos.
7. Preparar el primer turno: resolver la entrega automática si aplica (en el primero no hay pendientes), permitir una acción principal, atender defensas/reacciones y pasar al siguiente jugador conectado. Cuando haya desconexión, PAUSAR sin consumir acciones o pasar por otro jugador automáticamente, siguiendo la lógica de reconexión existente.
8. Una **Revancha** exige reinicializar manos, puntuaciones, mazos, descartes, eventos y turnos usando de nuevo las 64 cartas; puede conservarse el mismo código de sala y la lista/orden de asientos según el patrón de los otros minijuegos.
## 5. Secuencia completa de turno (regla principal)

### Fase A — Entrega automática de paquete pendiente

Al **iniciar** un turno, comprobar si el jugador actual tiene un paquete pendiente:

- Si lo tiene, **lo entrega automáticamente**: sumarle `monedas` (1–3), retirar el paquete pendiente y enviarlo a la pila de paquetes entregados.
- Verificar victoria **de inmediato**: si la puntuación alcanza **12 o más**, terminar el juego antes de continuar la fase B.
- Si un paquete cambió de dueño por Robo/Evento en otro turno, cuenta como pendiente del **nuevo dueño** y se entrega al inicio del **siguiente turno de ese dueño**. No se entrega al recibirlo, no importa que ese turno llegue enseguida.
- Una Exprés frenada en tu turno también deja un paquete pendiente que solo se entrega al empezar **tu siguiente turno** (si sobrevive).
- No se otorgan monedas por recoger ni por tener un paquete: únicamente por **entregar**.

### Fase B — Exactamente una acción principal

En su turno el jugador elige **una** entre:

1. **Recoger paquete.** Requiere espacio de pendiente vacío y un paquete visible en el mercado. Mover **uno** del mercado a su zona de pendiente boca arriba. No suma monedas. No consume carta de acción de la mano (sí consume la acción principal).
2. **Jugar Robo.** Requiere carta Robo en mano, un rival con paquete pendiente y espacio propio vacío. Elegir **uno** de los paquetes rivales. Abrir ventana de Protección. Si nadie lo protege, mover el paquete al espacio propio. El paquete se entregará al inicio del siguiente turno del nuevo dueño.
3. **Jugar Extravío.** Requiere carta Extravío en mano y rival con paquete pendiente. Elegir **uno**. Abrir ventana de Protección. Si nadie lo protege, enviar ese paquete al descarte de paquetes; el defensor conserva sus monedas acumuladas.
4. **Jugar Entrega Exprés.** Requiere carta de ese tipo, espacio propio pendiente vacío y un paquete visible del mercado. Elegir paquete. Antes de sumar monedas, abrir ventana de Reacción Rápida. Si todos pasan, entregar el paquete en ese momento y sumar monedas, comprobando victoria. Si alguien reacciona, trasladar ese paquete a pendiente propio y **no sumar monedas**. La carta Exprés se gasta en ambos casos.
5. **Jugar un Evento.** Requiere carta Evento con efecto legal. Gastar la acción principal y resolver el efecto **específico** de la carta, detallado en §7.
6. **Cambiar carta.** Elegir **una** carta de acción cualquiera de tu mano (incluso una Protección/Reacción que ahora no sirva), descartarla sin su efecto y consumir la acción principal; así dejarás sitio para otra durante la reposición.
7. **Pasar.** Consumir la acción principal sin cambiar el tablero. Disponible como mecanismo de salida para no bloquear la partida; si hay cartas útiles, la interfaz puede recomendar una jugada pero no obligarla.

**Protección** y **Reacción Rápida** no son acciones principales jugables voluntariamente durante el propio turno: se emplean **como respuesta**, en una ventana habilitada por otro jugador. Como cualquier otra acción, pueden descartarse con «Cambiar carta» sin activar su efecto.

**Operación atómica:** seleccionar carta/objetivo no descarta ni mueve nada hasta validar la jugada completa. Cuando se confirma una acción legal, la carta de acción jugada se consume y se marca la acción principal como realizada. Si el adversario la contrarresta, el atacante **no** recupera su carta ni su acción.

### Fase C — Reponer y cerrar turno

1. Completar de nuevo el mercado a **3 paquetes**, si existen paquetes disponibles.
2. Robar acciones del mazo de acciones hasta tener **3 cartas en mano** (si hay acciones disponibles). No robar si ya tiene 3; tras un Evento «Ruta Alternativa» pueden existir cartas temporales adicionales que deben descartarse hasta 3.
3. Descartar las cartas activadas durante la acción al descarte de acciones si todavía estaban «en resolución».
4. Guardar estado, registrar un mensaje breve, ocultar la mano privada y avanzar al siguiente jugador en orden.

Solo **una** acción principal por turno. Una respuesta fuera de turno nunca consume la futura acción principal de quien la jugó.
## 6. Defensas, ventanas de reacción y prioridades

### 6.1 Protección (8 cartas; todas hacen exactamente lo mismo)

- **Tipo interno:** `protection`; **efecto interno:** `cancel_attack`.
- **Texto común de regla:** «Cancela un Robo o Extravío contra tu paquete.»
- **Disparador:** un rival juega Robo o Extravío y el objetivo es **tu paquete pendiente**.
- **Quién puede responder:** únicamente **el dueño del paquete atacado**, si tiene al menos una Protección en su mano.
- **Momento:** después de anunciar el atacante su carta y objetivo, y **antes** de mover/descartar el paquete.
- **Respuesta:** **Jugar una Protección** para cancelar el ataque; el atacante descarta su acción sin resultado, el defensor descarta su Protección; el atacante ya gastó su acción principal. O bien «Dejar pasar» para permitir el ataque.
- **Límite:** una Protección por ataque; sin respuesta a respuesta ni cadena.
- **No protege contra:** Entrega Exprés, Reacción Rápida ni Evento.
- **No se repone al instante:** el defensor robará hasta 3 al final de su siguiente turno propio.

### 6.2 Reacción Rápida (4 cartas; todas hacen exactamente lo mismo)

- **Tipo interno:** `quick_reaction`; **efecto interno:** `delay_express_delivery`.
- **Encabezado común:** `REACCIÓN RÁPIDA`; **símbolo idéntico en las 4:** ⚡ **rayo amarillo**; marco **turquesa**.
- **Texto exacto compartido por las 4 cartas:** «Cuando un rival juegue Entrega Exprés, detén la entrega inmediata. Ese paquete queda pendiente en su zona de juego.»
- **Disparador ÚNICO:** un **rival** intenta entregar un paquete del mercado con Entrega Exprés.
- **Momento:** DESPUÉS de que el rival elige el paquete, pero ANTES de sumar sus monedas.
- **Quién puede responder:** cualquier rival que tenga al menos una carta de Reacción Rápida en la mano.
- **Efecto:** se **interrumpe solo la inmediatez** de la Entrega Exprés: el paquete pasa del mercado a la zona **pendiente boca arriba del jugador que jugó la Exprés**. **No** se entregan monedas todavía. El jugador debe protegerlo hasta su siguiente turno.
- **Coste:** se descartan **tanto la carta de Entrega Exprés como la Reacción Rápida**; la acción principal del jugador activo queda consumida.
- **Límite:** **una única Reacción Rápida por Entrega Exprés**, sin contrarreacciones. No se permite una Protección para cancelar la Reacción Rápida.
- **No sirve contra:** Robo, Extravío ni Evento.
- **No se repone al instante**: el reactor recarga su mano al final de su siguiente turno.

### 6.3 Prioridad cuando reaccionan varios jugadores

- Tras una Entrega Exprés, abrir una ventana de respuesta **en orden de asientos**, empezando por el **siguiente jugador en la dirección de turnos** y recorriendo circularmente a todos los rivales, excluyendo al activo.
- En salas ONLINE, el servidor consulta **secuencialmente**, por orden de asientos, a cada rival en su propio dispositivo. Mientras espera, el resto ve «Esperando respuesta de [alias]» sin conocer su mano. **Solo la persona a la que le toca responder** recibe un snapshot con su mano y puede optar por «Usar Reacción Rápida» (si tiene una) o «Dejar pasar». Incluso si no posee reacción debe poder enviar «Dejar pasar»; el servidor no anuncia quién tiene carta. No saltar públicamente a alguien por carecer de reacción.
- En cuanto alguien juega la primera Reacción Rápida, **cerrar** la ventana; los restantes no pueden responder a esa misma entrega.
- Si **todos pasan**, la Entrega Exprés se completa normalmente, suma monedas y puede dar la victoria. La interfaz nunca debe adjudicar monedas antes de cerrar la ventana.
- Para una acción Robo/Extravío solo se ofrece respuesta al jugador cuyo paquete es objetivo.

### 6.4 Ejemplo

Ana tiene 9 monedas, juega Entrega Exprés para un paquete de 3. Carlos, en su ventana de respuesta, juega Retén de Aduana. Ana sigue con 9; su paquete de 3 queda pendiente. Si nadie se lo roba ni extravía, al comenzar el próximo turno de Ana gana esas 3 monedas (llega a 12). Si todos los rivales pasan en la ventana, Ana obtiene las 3 monedas en el mismo turno y gana.
## 7. Los SEIS Eventos: nombre y efecto de cada uno

**Los Eventos son la excepción** a la regla de «un efecto por categoría»: estas 6 cartas tienen **efectos diferentes**. Se juegan solo como acción principal durante tu turno. No se bloquean con Protección ni Reacción Rápida.

| Nombre | `efectoId` | Resolución exacta |
|---|---|---|
| **Día de Ofertas** | `change_market_one` | Elegir **uno** de los paquetes del mercado; enviarlo al descarte de paquetes y reemplazarlo por **uno** obtenido del mazo de paquetes. No se toca el paquete pendiente de nadie. Solo habilitarlo si existe reemplazo posible. |
| **Huelga General** | `pause_robo` | Hasta el **inicio del siguiente turno de quien jugó el Evento**, ninguna persona puede jugar cartas **Robo**. Extravío, Exprés, Reacción y demás sí son posibles. El efecto termina al comenzar dicho turno, antes de la entrega automática. |
| **Error del Sistema** | `swap_two_pending` | Elegir **dos jugadores distintos** e intercambiar sus espacios de paquete pendiente, **aunque uno esté vacío**. Solo válida si entre ambos hay al menos un paquete. No se apilan cartas, no se entregan monedas inmediatamente. |
| **Intercambio Masivo** | `rotate_pending` | Rotar **simultáneamente** el paquete pendiente (o vacío) de **todos** los jugadores **una posición hacia su derecha**. La aplicación debe fijar el orden visual de asientos: si el orden horario de turnos es A→B→C, entonces hacia la derecha se define **A→C, B→A, C→B**. En 2 jugadores simplemente se intercambian. Solo habilitar si existe al menos un pendiente. |
| **Cambio de Bodega** | `refresh_market` | Mover al descarte de paquetes todo el mercado actual y revelar hasta **tres paquetes nuevos** de la pila de paquetes (reciclando descartes si hace falta). No toca pendientes. Inhabilitar si no puede existir ningún reemplazo. |
| **Ruta Alternativa** | `draw_two_actions` | Robar **hasta 2 acciones adicionales** después de gastar esta carta, y elegir descartes de tu mano **hasta conservar como máximo 3**. Después, al cierre del turno, completar hasta 3 si hubiera menos. La carta Evento en resolución **no puede reciclarse ni robarse a sí misma** durante este efecto. |

**Regla común de Eventos:** si no hay una manera legal de producir su efecto, no se activa; la carta permanece en mano y el jugador elige otra acción o usa «Cambiar carta». El título artístico de un Evento nunca da poderes adicionales.
## 8. Casos límite y reglas sin ambigüedad

- **Capacidad:** nadie puede tener más de un paquete pendiente; Robo requiere que el atacante tenga espacio vacío, Exprés también. Los intercambios/rotaciones reemplazan el contenido de los espacios sin acumular más de uno.
- **Puntaje:** solo se ganan monedas cuando la carta llega a «entregada»; ningún ataque reduce las monedas ya obtenidas. Gana el primer jugador que alcance **12 o más**, sin empates en el juego secuencial.
- **Una misma acción no se resuelve dos veces.** Los movimientos de cartas se confirman una sola vez, al cerrar la ventana de respuesta correspondiente.
- **Descartes:** Robo, Extravío y Exprés se gastan tanto si funcionan como si son frenados. La Protección y la Reacción que se jugaron también se gastan. «Pasar» no descarta nada. «Cambiar carta» descarta solo una acción.
- **Sin objetivos válidos:** deshabilitar Robo si todos los rivales carecen de pendiente o el atacante ya tiene uno; deshabilitar Extravío sin rivales con paquete; deshabilitar Exprés si el activo tiene pendiente o no hay mercado; deshabilitar eventos según §7.
- **Huelga General:** durante su vigencia deshabilitar la acción Robo para todos; no afecta a Extravío ni Entrega Exprés.
- **Mazo de acciones vacío:** mezclar el descarte de acciones para crear un nuevo mazo, **excluyendo cartas en manos y cartas en resolución**; no duplicar IDs. Si aun así no hay cartas, dejar la mano por debajo de 3.
- **Mazo de paquetes vacío:** mezclar los paquetes ya entregados/descartados para reponer, **excluyendo mercado y pendientes**. No duplicar cartas. Si todavía no hay, mercado temporalmente incompleto.
- **Fin de partida:** al ganar, dejar de procesar turnos, respuestas o reposición. Mostrar ganador y puntaje; permitir reiniciar.
- **Eventos y nuevos dueños:** recibir un paquete de Robo o Evento nunca suma monedas en ese momento. Solo cuenta cuando se entregue al inicio de la próxima oportunidad de turno de su nuevo dueño.
- **Privacidad online:** el estado completo y las manos permanecen únicamente en el servidor; `miniRoomUpdated` se construye individualmente para cada `playerId`. El cliente recibe su propia mano y solo la cantidad de cartas ajenas. No enviar manos rivales, orden de mazos ni semillas aleatorias, aunque estén ocultos por CSS. Los descartes son públicos.
- **Mensaje de ilustración:** el efecto **estructurado** del catálogo manda sobre variantes gráficas o erratas en PNG. Si una carta dibujada tiene un texto distinto, **no** implementar una nueva regla por ello.
## 9. Interfaz y UX de Empaquetados dentro de PuzzleGame

### 9.1 Pantallas y navegación dentro de la plataforma

- **Hub existente:** nueva tarjeta «Empaquetados», con un banner para el hub. La imagen de propuesta de tablero no es necesariamente adecuada como banner; crear recorte o banner derivado SIN modificar las cartas aprobadas.
- **MiniLobby:** la pantalla existente de creación/unión de sala con código, campo de nombre y capacidad **2/3/4**. Enviar `kind: 'empaquetados'` y `maxPlayers` solo en este juego; no introducir un segundo sistema de salas.
- **WaitingRoom:** mostrar código, copiar y participantes conectados `[N/cupo]`; esperar que entren exactamente los cupos elegidos.
- **Tablero Mesa Arcade:** mercado 3 paquetes; paneles públicos de 2–4 jugadores; monedas; pendientes asociados a dueño; mano privada del cliente; mazo de paquetes, mazo de acciones, `DESC.`, historial y botón pequeño de pasar turno.
- **Ventana de respuesta:** para Robo/Extravío, solo al defensor; para Entrega Exprés, a los demás en orden de asiento. Otros jugadores ven espera con alias de quien responde; cada uno interactúa desde su dispositivo.
- **Victoria/Revancha:** marcador y ganador; nueva ronda desde el mismo lobby/sala si todas las personas siguen presentes.
- **Menú principal y retorno:** usar el `onBack`, `MiniToolbar` y flujo de `leaveMiniRoom` ya existentes; confirmar abandono, permitir reconexión por `useMiniResume`.

### 9.2 Estética aprobada

La imagen normativa como **referencia estética** es `docs/propuesta_Tablero/Propuesta de interfaz de Empaquetados.png`. Diseño **limpio y ordenado**, fondo azul petróleo/turquesa, acentos neón/morado, bordes redondeados, tipografía clara y cartas cómic saturadas. El tablero debe parecerse a esta imagen **sin sacrificar capacidad de lectura**, y sin copiar nombres, puntuaciones o contadores ficticios de la imagen.

- Color por tipo: Paquete morado; Robo rojo; Extravío azul; Entrega Exprés amarillo; Protección verde; Evento magenta; Reacción Rápida turquesa con el **mismo rayo amarillo en las cuatro**.
- Las 64 ilustraciones van sin distorsión: `aspect-ratio:5/7`, `object-fit:contain`. Al tocar una carta, ampliarla y mostrar su nombre, efecto normativo y valor en texto HTML accesible.
- No colocar botones permanentes de «Recoger», «Jugar» o «Cambiar». Solo controles contextuales y botón discreto «Pasar turno» (si es tu turno).
- Respetar la interfaz global, pero aislar CSS dentro de una clase raíz (`.empaquetados`) o fichero propio para que no cambien pantallas de UNO/Epidemia.

### 9.3 Comportamiento de cada elemento

| Elemento | Qué muestra | Al pulsar / interacción | Condiciones |
|---|---|---|---|
| Tarjeta del juego en menú | «Empaquetados», imagen, etiqueta «Cartas · 2–4» | Abre minijuego y `MiniLobby` | No alterar los otros juegos |
| Código de sala | 5 caracteres del sistema actual | Copiar código / compartir | No revelar tarjetas privadas |
| Jugadores `[N/4]` (u otro cupo) | Contador real conectados/cupo | Lista de usuarios en sala | No iniciar hasta llenar cupo seleccionado |
| Logo Empaquetados | Nombre e identidad propia del juego | Decorativo; salir solo mediante menú con confirmación | No reiniciar por toque inadvertido |
| Estado de red | «En línea», «Reconectando…», «Esperando a [alias]» | Solo lectura | La pérdida de red pausa acciones |
| Turno: alias | Nombre de quien tiene la acción principal | Solo lectura | Durante respuesta, «Responde: alias» y «Acción de: alias» |
| Objetivo: 12 monedas | Meta pública | Solo lectura | No cambia con número de jugadores |
| Ficha propia / rival | Avatar, nombre, monedas/12, estado conexión, paquete propio | Ampliar detalle público; con Robo/Extravío/Evento permite seleccionar objetivo válido | No revelar manos del rival |
| Paquete pendiente de jugador | Máximo uno por persona, boca arriba, nombre y valor 1–3 | Zoom + propietario; objetivo legal de Robo/Extravío | El valor `2` significa **2 monedas**, no `2 paquetes` |
| Mercado (hasta 3 paquetes) | Tres cartas públicas con nombre/valor | Toque sin modo seleccionado propone Recoger; con Exprés seleccionada propone Exprés; con Evento se usa como objetivo de dicho evento | Primer toque previsualiza; confirmar aplica efecto |
| Mazo de paquetes | Dorso, contador de paquetes aún por revelar | Tocar abre información; NO robar manualmente | Su orden es secreto |
| Mazo de acciones | Dorso, contador de cartas restantes | Tocar abre información; roba únicamente al finalizar turnos/por efectos | Al empezar con 4 jugadores quedan 28 |
| DESC. | Cantidad actual de acciones en descarte | Modal con «Historial» y «Descarte actual» | Reciclar descarte no borra historial |
| Mano `N/3` | Cartas SOLO del cliente con sesión de jugador que corresponde | Tocar carta abre preview y «Usar» si legal, «Cambiar carta» si es tu turno, «Cancelar» | No renderizar manos rivales en el DOM |
| Pasar turno | Botón secundario accesible | Confirmación; consume acción principal y avanza al finalizar | No equivale a «Dejar pasar» una reacción |
| Reaccionar/Proteger | Modal para cliente respondiente | «Usar»/«Dejar pasar» | Solo en ventana autorizada por el servidor |
| Ayuda `?` | Reglas de cartas, turnos, 12 monedas, reacción | Modal no destructivo | No consume turno |
| Ajustes / ☰ | Sonido, animaciones, abandonar sala, reconexión | Modales con confirmación | No editar mazos, efecto, jugadores o puntajes |
| Resultado | Ganador, puntos, historial y revancha | Nueva ronda / regreso a menú | Bloquear cartas y efectos tras GAME_OVER |

### 9.4 Disposición PC y móvil (2, 3 o 4 jugadores)

**PC horizontal 16:9:** barra superior con sala/turno/objetivo, hasta 4 paneles de jugador distribuidos por arriba y lados sin solaparse; mercado de 3 cartas grande en el centro; mazos y DESC. como iconos compactos con contador; en la zona inferior mano **privada del cliente conectado**, no de «la persona a quien le toque» si se comparte pantalla. Cuando no es tu turno puedes ver tu mano, pero no jugar cartas principales; solo usar Protección o Reacción cuando el servidor te habilite.

**Móvil vertical:** barra superior corta, hasta 4 fichas de jugadores en banda de dos o cuatro posiciones, al tocar muestra el pendiente del propietario; mercado con vista compacta de 3 cartas y zoom al tocar; mano privada desplazable horizontalmente y botones contextuales no fijos. Respetar safe areas, controles ≥44px, zoom legible, scroll vertical en pantallas pequeñas. Integrar con `PortraitLock` actual: móviles compactos en vertical. No imponer una segunda lógica de rotación en el juego.

**En ambos:** hasta cuatro jugadores con paquetitos **independientes** en su ficha. No acumular pendientes en una zona central. Contadores se calculan del snapshot, nunca del mockup. No hay pantalla de «Pasar dispositivo».

### 9.5 Interacciones directas, paso a paso

1. **Recoger:** si no hay modo de carta seleccionado y el jugador activo no tiene pendiente, toca paquete del mercado → previa «Recoger [nombre]» → Confirmar → el servidor retira paquete, lo pone en su zona pendiente, gasta acción y pasa fase. Cancelar no altera nada.
2. **Jugar una carta:** tocando Robo, Extravío, Exprés o Evento en mano, abrir panel «Usar / Cambiar carta / Cancelar». «Usar» preselecciona efecto; el usuario toca jugador/paquete objetivo si hace falta → Confirmar. Validación final en servidor.
3. **Exprés:** elegir primero carta Exprés y luego un paquete del mercado → confirmar → servidor abre ventanas de Reacción Rápida antes de dar monedas; si no hay reacción, entregar +monedas y detectar victoria; si hay reacción, paquete pendiente propio, 0 monedas ahora.
4. **Cambiar:** cualquier carta propia puede descartarse de a UNA durante su turno → confirmación «Cambiar carta»; consumes acción principal, y su mano se repone al finalizar su turno, no en el primer toque. No juega su efecto.
5. **Pasar turno:** botón pequeño «Pasar turno» → confirmar → cerrar turno sin alterar voluntariamente mano/paquete. Si ya gastó acción, el cierre es automático, no se presenta segunda acción.
6. **Protección:** el servidor envía solamente al dueño atacado la opción «Usar Protección / Dejar pasar» con detalle del ataque, con `reactionWindowId`; el resto ve espera. Las defensas se gastan y cancelan ataque según §6.1. No consume acción principal futura.
7. **Reacción Rápida:** la Exprés abre consulta en orden circular de asientos; cada rival al que le toca puede «Usar Reacción» si tiene o «Dejar pasar» sin revelar si tiene. Solo una Reacción válida por Exprés. Sin contra-reacciones. La intención final se valida en servidor.
8. **Inspección:** al tocar una carta pública o propia sin elegir acción válida, abrir zoom/ayuda. Nunca gastar carta por un simple toque, ni convertir una acción ya confirmada en doble jugada.
9. **Cancelaciones:** cancelación de previa solo afecta a estado visual local; nunca a la baraja, puntos ni orden. Si el snapshot cambió, invalidar preview y explicar por qué.
10. **Fin:** bloquear acciones, mostrar ganador y puntuación, permitir revancha/menú; a los 12 puntos se gana inmediatamente después de cerrar ventanas pendientes.

### 9.6 DESC., historial y pilas

- `DESC.` abre **dos pestañas**: «Historial» (jugadas públicas de toda la partida, última primera) y «Descarte actual» (solo las cartas realmente descartadas actualmente, último descarte arriba).
- Cada entrada de historial incluye `eventSeq`, `turnNumber`, actor, carta ya hecha pública, destinatario, resultado y cambio de monedas. No revelar manos, semillas ni mazos ocultos.
- Cuando se termina el mazo de acciones, el servidor **baraja las cartas del descarte actual y reconstruye el mazo**; nunca incluir manos ni cartas en resolución. Cuando se acaba el mazo de paquetes, reutilizar entregados/descartados, no los que estén en mercado o pendientes.
- El historial **no se borra al rebarajar**; sí el descarte actual se vacía al reciclarse. La partida continúa hasta la victoria y no se bloquea por agotar un mazo reciclable.
- Historial y descarte son de solo lectura, abrirlos no consume turno y pueden consultarse desde PC y móvil.
## 10. Arquitectura exacta para integrar en `PuzzleGame` (sin reinventar su stack)

### 10.1 Archivos nuevos recomendados

```text
src/games/empaquetadosLogic.ts       # Tipos, dataset, helpers y validaciones puras compartibles
src/games/EmpaquetadosApp.tsx        # React + MiniLobby/WaitingRoom/MiniToolbar + tablero, modales
src/games/empaquetados.css           # CSS namespaced, PC 16:9 + móvil retrato
server/empaquetados.ts              # Motor autoritativo y proyección pública por jugador
scripts/smoke-empaquetados.ts       # Pruebas programáticas críticas de 2/3/4 jugadores
public/assets/cartas/              # Copia de los 64 PNG originales desde docs
public/hub/empaquetados.jpg         # Banner ajustado al hub (no usar un PNG de carta como banner)
```

Si el patrón real del repo sugiere otro nombre o separación, adaptar nombres **sin cambiar la semántica**. No meter 64 objetos de dataset dentro de la vista React; extraerlos de §13.

### 10.2 Archivos existentes que deben ampliarse de forma mínima

| Archivo existente | Modificación necesaria | Qué preservar |
|---|---|---|
| `src/games/catalog.ts` | Agregar `GameId: 'empaquetados'` y una entrada `GAMES` con `ready: true` al estar implementado, `banner`, etiqueta «Cartas · 2–4». | Todas las entradas y rutas existentes |
| `src/App.tsx` | Importar y montar `EmpaquetadosApp`; agregar `empaquetados` a `KIND_TO_GAME`; pasar `socket`, `connected`, `onBack`, `initialRoom`, `initialPlayerName`. | Navegación, otros miniApps, boot de puzzle |
| `src/components/MainMenu.tsx` | Agregar `empaquetados` a `KIND_TO_GAME`, para que «Unirme» identifique la sala y «Regresar» reabra correctamente el minijuego. | Hub y sus flujos de unión |
| `src/games/minitypes.ts` | Incluir `MiniKind: 'empaquetados'`; `MiniRoomSnapshot` con `empaquetados?: EmpaquetadosPublicState`; definir 4–6 eventos Socket.IO propios; permitir `maxPlayers` 2, 3, 4 sin cambiar otros tipos de minijuegos. | Otros tipos y eventos intactos |
| `src/games/MiniLobby.tsx` | Reutilizar `maxPlayerOptions={[2,3,4]}`; no refactor global si no hace falta. | UNO/Epidemia y su selector |
| `server/mini.ts` | `MiniRoom` con `empaquetadosFull?: EmpaquetadosState`; `initKindState('empaquetados', players)`; `publicMini` con vista filtrada por `viewerId`; excluir `empaquetadosFull` en TODOS los spreads de snapshots. | Estados y proyecciones de los demás juegos |
| `server/index.ts` | Añadir `empaquetados` a allowlist de `createMiniRoom`, capacidad 2–4 solo de ese tipo, primer inicio, acciones/defensas, replay; `emitMiniRoom` debe enviar snapshots individuales a cada socket para evitar fugas de mano. | Salas, códigos, reconexiones, límites de UNO/Epidemia |
| `src/App.css` | Solo si es imprescindible para la tarjeta del hub; preferir CSS aislado del nuevo juego. | Estilo de juegos existentes |
| `scripts/preprod-check.mjs` | Incluir `npx tsx scripts/smoke-empaquetados.ts` junto a build, lint y puzzle smoke. | Pipeline actual |
| `README.md` | Agregar entrada de Empaquetados y regla online 2–4; documentar desarrollo, assets y QA. | Documentación de los otros juegos |

**No tocar `src/socket.ts` ni `capacitor.config.ts`** salvo que una necesidad real lo exija; ya funcionan para navegador y Capacitor. No agregar Supabase, base de datos, otro backend, otra app Android o nuevo dominio.

### 10.3 Estructura de estado sugerida (conceptual)

```ts
type EmpaquetadosState = {
  phase: 'playing' | 'awaiting_protection' | 'awaiting_reaction' | 'finished';
  seatOrder: string[];               // ids estables 2/3/4; orden circular
  turnPlayerId: string | null;
  turnNumber: number;
  mainActionConsumed: boolean;
  winnerId: string | null;
  coins: Record<string, number>;    // cada uno empieza en 0, objetivo 12
  pendingByPlayer: Record<string, string | null>; // max 1 paquete por ID
  hands: Record<string, string[]>;  // SECRETO (solo servidor)
  packageDrawIds: string[];         // SECRETO
  packageMarketIds: string[];       // 0–3, público
  packageDiscardIds: string[];
  actionDrawIds: string[];          // SECRETO
  actionDiscardIds: string[];
  resolvingActionIds: string[];
  lockRobberyUntilPlayerTurnId: string | null; // Huelga General
  pendingResolution: null | {
    id: string;                     // nonce de ventana para impedir respuestas obsoletas
    kind: 'protection' | 'quick_reaction';
    actorPlayerId: string;
    respondingPlayerId: string;
    responderOrder: string[];       // orden de prioridad online
    responderIndex: number;
    actionCardId: string;
    targetPackageId: string | null;
    targetPlayerId: string | null;
  };
  history: Array<{ seq: number; turn: number; actorId: string | null;
                   action: string; targetIds?: string[]; result: string; coinDelta?: number }>;
};
```

Para estados de carta, puede utilizarse `Record` de instancias indexadas por id y arrays ordenados de ids. No hay necesidad de almacenar 64 PNG en el estado, solo sus IDs/paths. Comprobar unicidad y pertenencia de los IDs después de cada mutación.

**Snapshot específico para cada cliente (`publicEmpaquetados(full, viewerId)`):**

- `myHand` = solo `hands[viewerId]` y metadatos de las cartas propias.
- `opponents` = solo `playerId`, `name`, `coins`, `pendingPackageId`, `handCount`, `connected` (sin sus cartas).
- `myCoins`, `myPendingPackageId`, mercado, descartes, `actionDrawCount`, `packageDrawCount`, turno y fases son públicos.
- `responseWindow` = quién debe responder, qué acción pública fue anunciada, objetivo y **solo al `viewerId` autorizado** el indicador `canRespond` y sus opciones válidas. Nunca publicar `hand` o ids de cartas que el rival NO jugó.
- `history` solo de acciones **ya públicas**. El orden secreto del mazo, semillas y cartas de la mano del rival JAMÁS salen al cliente.
- En `server/mini.ts`, **desestructurar `empaquetadosFull` antes de hacer `{...rest}`**, tanto en el caso especial de Empaquetados como en ramas existentes. Probar con `JSON.stringify` de snapshots para los 2/3/4 participantes.

### 10.4 Comandos Socket.IO recomendados y validaciones

**Cliente → Servidor** (respetar estructura actual de `MiniClientToServer`):

```ts
empaquetadosTakePackage(payload: { packageId: string; expectedSeq?: number }): void;
empaquetadosPlay(payload: { cardId: string; targetPlayerId?: string;
                              targetPlayerIds?: string[]; targetPackageId?: string;
                              expectedSeq?: number }): void;
empaquetadosChange(payload: { cardId: string; expectedSeq?: number }): void;
empaquetadosPass(payload?: { expectedSeq?: number }): void;
empaquetadosRespond(payload: { windowId: string; response: 'use' | 'pass';
                                 cardId?: string }): void;
empaquetadosRematch(): void;
```

Se pueden ajustar nombres y tipos para encajar con el código del repo, **sin cambiar el contrato lógico**. El servidor identifica al actor por `currentPlayerId`, obtenido del socket unido a la sala, **no de un campo `playerId` arbitrario en el payload**. Debe validar en cada mutación:

1. Sala activa correcta, `room.kind === 'empaquetados'`, `room.started`, participantes 2–4 y conexión/autorización válida.
2. Estado `phase`, `turnPlayerId` correcto o `respondingPlayerId` correcto si se responde; rechazar acciones normales mientras hay ventana abierta.
3. La carta está en la mano del actor, la categoría corresponde y el objetivo existe y es legal **en el estado del servidor**.
4. `windowId` coincide con la ventana activa; solo se procesa una respuesta por ventana. Doble clic o reintento tras reconectar **no** duplica una acción, reparto, descarte ni puntos.
5. Cada transición produce una sola actualización atómica, registra evento público y envía snapshots diferenciados a los clientes. Animaciones solo representan estado ya aceptado.
6. Si un cliente intenta robar/mostrar manos ajenas, enviar comandos fuera de turno o repetir un `windowId` expirado: ignorar/rechazar sin cambiar el estado.

### 10.5 Prioridad, desconexiones y ventanas online

- **No usar cambio de dispositivo**: el defensor/responder ve su propia mano en su navegador/móvil; el atacante ve espera. Al terminar la respuesta, la partida sigue sin intercambiar control físico de pantallas.
- Si hay varios posibles reactores a una Exprés, el servidor establece **orden fijo circular** empezando por quien sigue al activo y consulta **uno a uno** hasta hallar una Reacción Rápida usada o recibir todos los «Dejar pasar». Este flujo nunca revela una mano ni si alguien posee reacción.
- Si el respondiente no tiene una Reacción Rápida, solo habilitar «Dejar pasar»; debe poder avanzar. Quien responda Protección usa el mismo esquema, pero solo la persona atacada tiene prioridad.
- Si un rival cierra el navegador, pierde Socket.IO o la app va al fondo, **pausar** el juego hasta la reconexión; reutilizar `useMiniResume`, ID estable y los mecanismos de gracia/`waitingRejoin` del servidor. Mantener `pendingResolution`, prioridad y carta en resolución; NO convertir desconexión en «Dejar pasar» y NO sumar monedas prematuramente.
- No introducir temporizador ni «autopass» en MVP porque puede revelar posibilidades o alterar el balance sin autorización. La falta de respuesta se ve como «Esperando [nombre]».
- `maxPlayers` es el **cupo fijado al crear la sala**. No permitir un quinto participante ni que una sala de cuatro empiece con tres sin consentimiento/regla distinta.
- Cuando el servidor se reinicia, las salas en memoria de la plataforma pueden perderse; no prometer persistencia fuera de proceso ni montar base de datos por iniciativa propia.

### 10.6 Reglas de integración y mantenimiento

- Extender el array `PLAYER_COLORS` solo si fuese necesario para dar 4 colores diferenciados: ya ofrece cuatro colores. No modificar los colores de juegos previos.
- No modificar `connect4`, UNO, Epidemia u otros para corregir una regla de Empaquetados; motor completamente independiente.
- Usar `src/games/useMiniResume.ts` y `src/games/playerId.ts` para identidad/reenganche como el resto de minijuegos.
- El logo global «Dos a Distancia» permanece; la pantalla interna y portada del juego tienen marca «Empaquetados».
- La nueva funcionalidad debe ejecutarse en `npm run dev`, `npm run build`, `npm run lint` y `npm run preprod:check` sin romper rutas existentes.
## 11. Pruebas obligatorias y criterios de aceptación (ONLINE 2–4)

Crear `scripts/smoke-empaquetados.ts` (o tests equivalentes) y probar el motor sin navegador; añadir integración real de dos/cuatro sockets y smoke manual web/móvil.

**Inventario, assets y arranque:**

1. Catálogo con **64 IDs únicos**; 24 paquetes, 40 acciones.
2. Acciones exactamente 8 Robo, 8 Extravío, 6 Exprés, 8 Protecciones, 6 Eventos, 4 Reacciones.
3. Paquetes exactamente 8×1, 10×2, 6×3 monedas.
4. Imágenes referenciadas existen en `public/assets/cartas`, proporción 5:7 y tamaño esperado 700×980; los 4 nombres de reacciones ya se mapearon.
5. Seleccionar sala de **2, 3 o 4 jugadores** es válido; cupo 1 o 5+ es rechazado (incluido intentar por socket). Rechazar quinto usuario en sala de cuatro.
6. Un anfitrión no puede iniciar sala de 4 con 3; 4 conectados la inician. Dos en sala de 2 y tres en sala de 3 arrancan correctamente.
7. Al iniciar con 4, el mazo de acciones marca **28** (40−3×4), y mercado revela tres paquetes.
8. Hub muestra Empaquetados y mantiene el resto; enlace «Unirme con código» detecta el juego correcto.

**Motor y efectos:**

9. Una sola acción principal por turno, garantizada por servidor; doble clic no duplica jugadas.
10. Recoger coloca pendiente sin sumar dinero; solo uno pendiente por jugador.
11. Al llegar al siguiente turno del dueño, pendiente superviviente se entrega, suma 1–3 y puede ganar.
12. Robo/Extravío requieren objetivo legal y consumen carta aunque se bloqueen.
13. Una Protección del atacado cancela Robo/Extravío, no cancela Evento ni Exprés.
14. Exprés completa solo tras cerrar ventana; no anticipar monedas ni victoria.
15. Una Reacción consume carta propia, convierte exprés en paquete pendiente y detiene ventana restante.
16. No se permite segunda reacción a la misma Exprés ni respuestas a respuestas.
17. La prioridad de reacción funciona para **2, 3 y 4 jugadores** en orden circular.
18. Día de Ofertas cambia exactamente un paquete mercado, sin tocar pendientes.
19. Huelga General impide Robo y termina en el inicio del siguiente turno del autor.
20. Error del Sistema intercambia dos pendientes, incluidos espacios vacíos.
21. Intercambio Masivo rota simultáneamente pendientes sin duplicaciones.
22. Cambio de Bodega refresca mercado hasta tres cartas sin tocar pendientes.
23. Ruta Alternativa roba hasta dos acciones y obliga a terminar con ≤3, sin reciclar la propia carta en resolución.
24. Mazo de acciones vacío recicla descarte sin manos/en resolución; paquetes reciclan entregados/descartados sin mercado/pendientes; ningún ID duplicado.
25. Se gana al llegar a **12 o más**, no antes de cerrar una reacción; revancha inicia todas las 64 cartas, puntos 0 y los mismos jugadores.

**Seguridad y red:**

26. Con 4 jugadores conectados, cada snapshot contiene solo la mano propia y los **recuentos** de las otras tres; escanear recursivamente la respuesta para asegurar que no contiene `hands`, `actionDrawIds`, semillas o `empaquetadosFull`.
27. Un jugador no puede ejecutar jugadas de otro alterando `targetPlayerId` o enviando `playerId` falso; el servidor usa la identidad vinculada al socket.
28. Mensajes fuera de turno o enviados durante ventana de respuesta se rechazan sin cambios.
29. Responder `windowId` equivocado, repetido o vencido nunca descarta dos veces ni concede monedas extra.
30. Un jugador sin reacción puede «Dejar pasar» sin que se publique su mano o el hecho de no tener carta.
31. Un jugador desconectado pausa la partida; al reingresar conserva mano, monedas, pendiente y cualquier ventana de reacción en curso.
32. Reconectar durante una Exprés pendiente no permite marcar entrega prematuramente; el servidor sigue esperando su respuesta.
33. La unión rápida «Unirme» y «Regresar a la sala» funcionan para `kind='empaquetados'` y no alteran sesiones de UNO/Epidemia.
34. Regresar al menú tras una pausa pide confirmación. El estado de una sala se mantiene conforme a la política de la plataforma.

**UX y accesibilidad:**

35. Tocar mercado sin carta activa abre Recoger; con Exprés activa selecciona objetivo Exprés, no Recoger.
36. Tocar carta propia muestra previsualización; solo Confirmar consume carta/acción. Cancelar no cambia nada.
37. «Cambiar carta» descartará una sola acción y repone al final, no inmediatamente.
38. No se muestra barra fija Recoger/Jugar/Cambiar; «Pasar turno» sigue visible como secundario.
39. Un paquete pendiente se ve dentro del panel de su propietario y muestra valor en monedas.
40. «DESC.» abre Historial y Descarte actual, con más reciente primero y no borra historial al reciclar.
41. «Mazo» solo consulta restantes, nunca roba manualmente; los contadores corresponden al snapshot.
42. Móvil vertical y PC con 2, 3 y 4 usuarios mantienen imagen 5:7, botones ≥44px, sin solapamientos.
43. Durante respuesta se ve «Esperando [alias]» para los otros, y solo al respondiente le aparecen botones activos.
44. «Dejar pasar» en reacción no consume turno principal; «Pasar turno» sí. Ayuda/ajustes/descarte nunca gastan acción.
45. `GAME_OVER` bloquea cartas pero deja resultados y el historial accesibles.

**Regresiones y compilación:**

46. `npm run build` finaliza sin errores de tipos ni Vite.
47. `npm run lint` sin errores nuevos.
48. `npm run preprod:check` incluye smoke de Empaquetados y conserva los checks previos.
49. UNO, Epidemia, Ahorcado, Conecta 4, demás minijuegos y rompecabezas siguen abriendo salas y funcionando.
50. En navegador y APK/Capacitor (cuando se pruebe) se puede crear sala, compartir código, jugar, reconectar y regresar sin romper la navegación general.

**Invariantes tras cualquier transición:** cada carta ID ocupa una única zona; nunca >1 pendiente/jugador ni >3 mercado; manos solo de acciones; puntaje entero ≥0; máximo una acción principal por turno; ventanas de respuesta únicas y autorizadas; ninguna victoria antes de respuesta final; siempre 64 IDs repartidos en todas las zonas del servidor (ni ganadas ni destruidas definitivamente).
## 12. Plan de implementación por etapas para Cursor

**Etapa 0 — Auditoría y rama segura.** Revisar `src/App.tsx`, `src/games/catalog.ts`, `src/games/MiniLobby.tsx`, `src/games/minitypes.ts`, `server/mini.ts`, `server/index.ts` y ejemplos UNO/Epidemia. Crear rama `feature/empaquetados` desde `master`. No reescribir componentes sin necesidad. Registrar el estado actual de build/lint.

**Etapa 1 — Assets y dataset.** Copiar los **64 PNG** desde `docs/imagenes juegos/Empaquetados/` a `public/assets/cartas/` aplicando la tabla de 4 renombres. Parsear §13 hacia un archivo tipado, validar IDs, conteos y `imagen`. Preparar un banner de hub y preservar diseño del tablero en `docs/`.

**Etapa 2 — Motor autoritativo.** Implementar reglas §§2–8 como funciones testeables en `server/empaquetados.ts` y tipos compartidos, con barajado, ventanas y eventos. El cliente nunca debe ser fuente de verdad de cartas ni puntos. Añadir smoke automatizado.

**Etapa 3 — Integración de salas.** Añadir GameId/MiniKind, conexión de rutas/menú, cupos **2–4**, reconexión, snapshot privado por jugador, eventos socket y seguridad. Probar 2, luego 3 y 4 dispositivos/emuladores/navegadores.

**Etapa 4 — Mesa Arcade responsive.** Construir UI para PC y móvil con el mockup aprobado y reglas §9. Reutilizar MiniLobby/WaitingRoom/MiniToolbar, control contextual al tocar cartas, paneles de dueño, DESC./historial y espera por respuesta. Sin botón de «pasar dispositivo».

**Etapa 5 — QA sin regresiones y despliegue.** Ejecutar `npm run build`, `npm run lint`, `npm run preprod:check` y pruebas manuales multijugador; verificar web de PC, navegador móvil y luego Android/Capacitor con servidor existente. Documentar pasos de deploy/rollback de la rama en README.

**Fuera del alcance:** 5–8 jugadores, hot-seat, bots, nuevas cartas, efectos inventados, Supabase/DB, un segundo backend, multijugador anónimo fuera del sistema de salas, renombrar la app global Dos a Distancia, cambios en otros juegos por motivos estéticos. Mejoras de equilibrio solo tras pruebas y nueva aprobación.
## 13. Catálogo definitivo, integrado y completo (64 cartas)

**Éste es el dataset autoritativo.** Copiar el siguiente arreglo JSON a la aplicación (por ejemplo, `src/data/cards.ts` o `cards.json`). Cada entrada representa **una única carta**. La propiedad `imagen` apunta a los archivos que Cursor debe copiar **desde** `docs/imagenes juegos/Empaquetados/` **hacia** `public/assets/cartas/` sin cambiar sus nombres. Las cuatro reacciones ya están en `docs/` con nombres cortos y se deben mapear como se detalla en §0; no editar los paths del JSON salvo que se cambie toda la estrategia de assets consistentemente. El texto de `Reacción Rápida` es **idéntico en los cuatro casos**; lo mismo sucede en Robo, Extravío, Exprés y Protección. Los Eventos tienen seis efectos distintos.

```json

[
  {
    "id": "package_01_pizza_explosiva",
    "nombre": "Pizza Explosiva",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 3,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 3 monedas.",
    "imagen": "/assets/cartas/package_01_pizza_explosiva.png"
  },
  {
    "id": "package_02_dinosaurio_de_juguete",
    "nombre": "Dinosaurio de Juguete",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_02_dinosaurio_de_juguete.png"
  },
  {
    "id": "package_03_caja_misteriosa",
    "nombre": "Caja Misteriosa",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_03_caja_misteriosa.png"
  },
  {
    "id": "package_04_helado_gigante",
    "nombre": "Helado Gigante",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_04_helado_gigante.png"
  },
  {
    "id": "package_05_control_remoto",
    "nombre": "Control Remoto",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 3,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 3 monedas.",
    "imagen": "/assets/cartas/package_05_control_remoto.png"
  },
  {
    "id": "package_06_robot_asistente",
    "nombre": "Robot Asistente",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 3,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 3 monedas.",
    "imagen": "/assets/cartas/package_06_robot_asistente.png"
  },
  {
    "id": "package_07_planta_carnivora",
    "nombre": "Planta Carnívora",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_07_planta_carnivora.png"
  },
  {
    "id": "package_08_gato_ninja",
    "nombre": "Gato Ninja",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_08_gato_ninja.png"
  },
  {
    "id": "package_09_pocion_brillante",
    "nombre": "Poción Brillante",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_09_pocion_brillante.png"
  },
  {
    "id": "package_10_arte_mistico",
    "nombre": "Arte Místico",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 3,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 3 monedas.",
    "imagen": "/assets/cartas/package_10_arte_mistico.png"
  },
  {
    "id": "package_11_equipo_gamer",
    "nombre": "Equipo Gamer",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_11_equipo_gamer.png"
  },
  {
    "id": "package_12_mascota_sorpresa",
    "nombre": "Mascota Sorpresa",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_12_mascota_sorpresa.png"
  },
  {
    "id": "package_13_planta_exotica",
    "nombre": "Planta Exótica",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_13_planta_exotica.png"
  },
  {
    "id": "package_14_pocimas_magicas",
    "nombre": "Pócimas Mágicas",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 3,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 3 monedas.",
    "imagen": "/assets/cartas/package_14_pocimas_magicas.png"
  },
  {
    "id": "package_15_robot_mini",
    "nombre": "Robot Mini",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_15_robot_mini.png"
  },
  {
    "id": "package_16_laptop_gamer",
    "nombre": "Laptop Gamer",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_16_laptop_gamer.png"
  },
  {
    "id": "package_17_venus_glotona",
    "nombre": "Venus Glotona",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_17_venus_glotona.png"
  },
  {
    "id": "package_18_perrito_sorprendido",
    "nombre": "Perrito Sorprendido",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_18_perrito_sorprendido.png"
  },
  {
    "id": "package_19_artefacto_alienigena",
    "nombre": "Artefacto Alienígena",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 3,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 3 monedas.",
    "imagen": "/assets/cartas/package_19_artefacto_alienigena.png"
  },
  {
    "id": "package_20_pastel_de_cumpleanos",
    "nombre": "Pastel de Cumpleaños",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_20_pastel_de_cumpleanos.png"
  },
  {
    "id": "package_21_gato_curioso",
    "nombre": "Gato Curioso",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_21_gato_curioso.png"
  },
  {
    "id": "package_22_regalo_sorpresa",
    "nombre": "Regalo Sorpresa",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_22_regalo_sorpresa.png"
  },
  {
    "id": "package_23_huevo_misterioso",
    "nombre": "Huevo Misterioso",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 2,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 2 monedas.",
    "imagen": "/assets/cartas/package_23_huevo_misterioso.png"
  },
  {
    "id": "package_24_caja_inspeccionada",
    "nombre": "Caja Inspeccionada",
    "tipo": "package",
    "mazo": "paquetes",
    "monedas": 1,
    "efectoId": "deliver_next_turn",
    "texto": "Entrégalo al iniciar tu próximo turno y gana 1 moneda.",
    "imagen": "/assets/cartas/package_24_caja_inspeccionada.png"
  },
  {
    "id": "robbery_25_ladron_de_paquetes",
    "nombre": "Ladrón de Paquetes",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_25_ladron_de_paquetes.png"
  },
  {
    "id": "robbery_26_banda_de_mapaches",
    "nombre": "Banda de Mapaches",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_26_banda_de_mapaches.png"
  },
  {
    "id": "robbery_27_cartera_loca",
    "nombre": "Cartera Loca",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_27_cartera_loca.png"
  },
  {
    "id": "robbery_28_espia_disfrazado",
    "nombre": "Espía Disfrazado",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_28_espia_disfrazado.png"
  },
  {
    "id": "robbery_29_repartidor_sospechoso",
    "nombre": "Repartidor Sospechoso",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_29_repartidor_sospechoso.png"
  },
  {
    "id": "robbery_30_piratas_de_cajas",
    "nombre": "Piratas de Cajas",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_30_piratas_de_cajas.png"
  },
  {
    "id": "robbery_31_atraco_nocturno",
    "nombre": "Atraco Nocturno",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_31_atraco_nocturno.png"
  },
  {
    "id": "robbery_32_caza_de_paquetes",
    "nombre": "Caza de Paquetes",
    "tipo": "robbery",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "steal_pending",
    "texto": "Roba un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/robbery_32_caza_de_paquetes.png"
  },
  {
    "id": "loss_33_paquete_perdido",
    "nombre": "Paquete Perdido",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_33_paquete_perdido.png"
  },
  {
    "id": "loss_34_fallo_informatico",
    "nombre": "Fallo Informático",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_34_fallo_informatico.png"
  },
  {
    "id": "loss_35_almacen_caotico",
    "nombre": "Almacén Caótico",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_35_almacen_caotico.png"
  },
  {
    "id": "loss_36_tormenta_de_entregas",
    "nombre": "Tormenta de Entregas",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_36_tormenta_de_entregas.png"
  },
  {
    "id": "loss_37_tormenta_en_la_bodega",
    "nombre": "Tormenta en la Bodega",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_37_tormenta_en_la_bodega.png"
  },
  {
    "id": "loss_38_retraso_de_envio",
    "nombre": "Retraso de Envío",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_38_retraso_de_envio.png"
  },
  {
    "id": "loss_39_paquete_danado",
    "nombre": "Paquete Dañado",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_39_paquete_danado.png"
  },
  {
    "id": "loss_40_desvio_de_ruta",
    "nombre": "Desvío de Ruta",
    "tipo": "loss",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "discard_pending",
    "texto": "Descarta un paquete pendiente de otro jugador.",
    "imagen": "/assets/cartas/loss_40_desvio_de_ruta.png"
  },
  {
    "id": "express_41_entrega_expres",
    "nombre": "Entrega Exprés",
    "tipo": "express",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "express_market",
    "texto": "Entrega ahora un paquete del mercado y gana sus monedas.",
    "imagen": "/assets/cartas/express_41_entrega_expres.png"
  },
  {
    "id": "express_42_reparto_relampago",
    "nombre": "Reparto Relámpago",
    "tipo": "express",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "express_market",
    "texto": "Entrega ahora un paquete del mercado y gana sus monedas.",
    "imagen": "/assets/cartas/express_42_reparto_relampago.png"
  },
  {
    "id": "express_43_reparto_secreto",
    "nombre": "Reparto Secreto",
    "tipo": "express",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "express_market",
    "texto": "Entrega ahora un paquete del mercado y gana sus monedas.",
    "imagen": "/assets/cartas/express_43_reparto_secreto.png"
  },
  {
    "id": "express_44_ruta_rastreada",
    "nombre": "Ruta Rastreada",
    "tipo": "express",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "express_market",
    "texto": "Entrega ahora un paquete del mercado y gana sus monedas.",
    "imagen": "/assets/cartas/express_44_ruta_rastreada.png"
  },
  {
    "id": "express_45_entrega_sorpresa",
    "nombre": "Entrega Sorpresa",
    "tipo": "express",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "express_market",
    "texto": "Entrega ahora un paquete del mercado y gana sus monedas.",
    "imagen": "/assets/cartas/express_45_entrega_sorpresa.png"
  },
  {
    "id": "express_46_reparto_disfrazado",
    "nombre": "Reparto Disfrazado",
    "tipo": "express",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "express_market",
    "texto": "Entrega ahora un paquete del mercado y gana sus monedas.",
    "imagen": "/assets/cartas/express_46_reparto_disfrazado.png"
  },
  {
    "id": "protection_47_seguro_de_envio",
    "nombre": "Seguro de Envío",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_47_seguro_de_envio.png"
  },
  {
    "id": "protection_48_escudo_personal",
    "nombre": "Escudo Personal",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_48_escudo_personal.png"
  },
  {
    "id": "protection_49_embalaje_reforzado",
    "nombre": "Embalaje Reforzado",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_49_embalaje_reforzado.png"
  },
  {
    "id": "protection_50_area_segura",
    "nombre": "Área Segura",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_50_area_segura.png"
  },
  {
    "id": "protection_51_envio_protegido",
    "nombre": "Envío Protegido",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_51_envio_protegido.png"
  },
  {
    "id": "protection_52_caja_blindada",
    "nombre": "Caja Blindada",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_52_caja_blindada.png"
  },
  {
    "id": "protection_53_armadura_de_carton",
    "nombre": "Armadura de Cartón",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_53_armadura_de_carton.png"
  },
  {
    "id": "protection_54_seguro_total",
    "nombre": "Seguro Total",
    "tipo": "protection",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "cancel_attack",
    "texto": "Cancela un Robo o Extravío contra tu paquete.",
    "imagen": "/assets/cartas/protection_54_seguro_total.png"
  },
  {
    "id": "event_55_dia_de_ofertas",
    "nombre": "Día de Ofertas",
    "tipo": "event",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "change_market_one",
    "texto": "Sustituye 1 paquete del mercado por otro del mazo.",
    "imagen": "/assets/cartas/event_55_dia_de_ofertas.png"
  },
  {
    "id": "event_56_huelga_general",
    "nombre": "Huelga General",
    "tipo": "event",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "pause_robo",
    "texto": "Hasta tu próximo turno, nadie puede jugar Robo.",
    "imagen": "/assets/cartas/event_56_huelga_general.png"
  },
  {
    "id": "event_57_error_del_sistema",
    "nombre": "Error del Sistema",
    "tipo": "event",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "swap_two_pending",
    "texto": "Intercambia los paquetes pendientes de 2 jugadores.",
    "imagen": "/assets/cartas/event_57_error_del_sistema.png"
  },
  {
    "id": "event_58_intercambio_masivo",
    "nombre": "Intercambio Masivo",
    "tipo": "event",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "rotate_pending",
    "texto": "Todos pasan su paquete pendiente hacia la derecha.",
    "imagen": "/assets/cartas/event_58_intercambio_masivo.png"
  },
  {
    "id": "event_59_cambio_de_bodega",
    "nombre": "Cambio de Bodega",
    "tipo": "event",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "refresh_market",
    "texto": "Descarta el mercado y revela 3 paquetes nuevos.",
    "imagen": "/assets/cartas/event_59_cambio_de_bodega.png"
  },
  {
    "id": "event_60_ruta_alternativa",
    "nombre": "Ruta Alternativa",
    "tipo": "event",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "draw_two_actions",
    "texto": "Roba 2 acciones y descarta hasta tener 3 en la mano.",
    "imagen": "/assets/cartas/event_60_ruta_alternativa.png"
  },
  {
    "id": "reaction_01",
    "nombre": "Retén de Aduana",
    "tipo": "quick_reaction",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "delay_express_delivery",
    "texto": "Cuando un rival juegue Entrega Exprés, detén la entrega inmediata. Ese paquete queda pendiente en su zona de juego.",
    "imagen": "/assets/cartas/reaction_01_reten_de_aduana.png"
  },
  {
    "id": "reaction_02",
    "nombre": "Semáforo Rojo",
    "tipo": "quick_reaction",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "delay_express_delivery",
    "texto": "Cuando un rival juegue Entrega Exprés, detén la entrega inmediata. Ese paquete queda pendiente en su zona de juego.",
    "imagen": "/assets/cartas/reaction_02_semaforo_rojo.png"
  },
  {
    "id": "reaction_03",
    "nombre": "Tráfico Infernal",
    "tipo": "quick_reaction",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "delay_express_delivery",
    "texto": "Cuando un rival juegue Entrega Exprés, detén la entrega inmediata. Ese paquete queda pendiente en su zona de juego.",
    "imagen": "/assets/cartas/reaction_03_trafico_infernal.png"
  },
  {
    "id": "reaction_04",
    "nombre": "Inspección Sorpresa",
    "tipo": "quick_reaction",
    "mazo": "acciones",
    "monedas": null,
    "efectoId": "delay_express_delivery",
    "texto": "Cuando un rival juegue Entrega Exprés, detén la entrega inmediata. Ese paquete queda pendiente en su zona de juego.",
    "imagen": "/assets/cartas/reaction_04_inspeccion_sorpresa.png"
  }
]

```
## 14. Textos normativos de interfaz y cómo jugar (para el tutorial)

**Versión corta para personas que juegan:**

> «El primero en conseguir 12 monedas gana. Al comienzo de tu turno entregas el paquete pendiente que conserves y cobras sus monedas. Luego realizas una acción: tomar un paquete del centro, robar o extraviar uno rival, entregar un paquete con Entrega Exprés, usar un Evento, cambiar una carta o pasar. Después repones tu mano hasta tres acciones. Cada persona solo puede tener un paquete pendiente a la vez. Si te atacan con Robo/Extravío, puedes defenderte con una Protección desde tu mano. Si otra persona intenta Entrega Exprés, puedes frenarla con una Reacción Rápida; entonces su paquete queda pendiente para su próximo turno.»

**Mensajes cortos sugeridos:** «Tu paquete está pendiente», «Recogiste un paquete», «Robo detenido», «Paquete extraviado», «Entregaste un paquete: +X monedas», «Entrega Exprés interrumpida», «Huelga: Robo temporalmente bloqueado», «Felicidades, [alias], ¡ganaste con X monedas!».
## 15. Orden de fuentes, condiciones de entrega y seguridad

1. Este **documento v3** define la integración **online para 2–4 jugadores**, el alcance, la estructura y el contrato de privacidad.
2. El **catálogo JSON §13** define 64 cartas; sus rutas y efectos no se infieren de los PNG ni de textos erróneos dibujados.
3. Las **reglas §§3–8** y **pruebas §11** determinan el flujo y la legalidad de todas las jugadas.
4. La **imagen del tablero** en `docs/propuesta_Tablero/` define el estilo de mesa; los valores de ejemplo en ella son ficticios.
5. La **arquitectura real** de `PuzzleGame` define la integración (salas online, cliente React, Express/Socket.IO, Capacitor); no duplicarla.
6. Nunca copiar al frontend las manos ajenas ni `empaquetadosFull` bajo la suposición de que CSS las oculta.
7. Este v3 sustituye **todas las versiones de Empaquetados anteriores** (incluida v2.2 bajo `docs/instrucciones/`).

**Definición de terminado:** desde el menú actual de Dos a Distancia se selecciona Empaquetados; se crea sala de **2, 3 o 4**, invitados entran con el código, se juegan legalmente las 64 cartas con reacción y protección online, el servidor protege las manos y resuelve turnos/reciclaje/victoria, las interfaces PC y móvil siguen Mesa Arcade, se puede reconectar, repetir partida y regresar al hub, y no se rompen los otros juegos. Debe pasar build, lint y pruebas funcionales.

**Instrucción práctica final para Cursor:** antes de escribir código, compara este documento con los archivos actuales de `master` para detectar diferencias posteriores a la auditoría. Presenta un plan corto con los ficheros concretos que tocarás; implementa paso a paso en rama nueva; no modifiques reglas, cantidad de jugadores ni mazo sin autorización.
