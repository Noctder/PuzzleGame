# EMPAQUETADOS — Especificación única para implementar en Cursor

**Versión de diseño:** 2.2 — 64 cartas; interfaz Mesa Arcade aprobada con comportamiento completo de cada componente en PC y móvil  
**Fecha de actualización:** 15 de noviembre de 2026  
**Estado:** especificación funcional y visual v2.2 para desarrollar el primer juego completo (MVP); equilibrio y duración pendientes de pruebas reales.  
**Nombre comercial del juego:** Empaquetados.
**Idioma del juego:** español.  
**Prioridad:** este documento sustituye TODOS los `.md` anteriores. Si hay discrepancias con un documento viejo o con el texto impreso en alguna ilustración, **manda este archivo y su catálogo de datos**.

> **Instrucción principal para Cursor:** implementa «Empaquetados» como videojuego de cartas web, jugable **por turnos, de 2 a 8 personas en un mismo dispositivo** (hot-seat), con las reglas y los 64 recursos gráficos especificados aquí. Primero inspecciona el repositorio existente y respeta su tecnología y estructura si ya hay una aplicación; si no la hay, usa **React + TypeScript + Vite**. No agregues reglas, categorías, cartas o efectos por iniciativa propia. No infieras efectos leyendo las imágenes. Usa el catálogo de este documento como fuente de verdad. Prioriza la lógica del juego, el funcionamiento de turnos y las pruebas antes de las animaciones.

## 0. Qué archivos tiene el proyecto y cómo prepararlos

Existen **dos paquetes de imágenes ya entregados**, que se usan junto con este único `.md`:

1. `entrega_equivocada_mazo_60_corregido.zip` — contiene las 60 cartas originales, con imágenes en `cartas/`, además de las láminas, ilustraciones centrales y un manifest antiguo.
2. `entrega_equivocada_4_reacciones_CORREGIDAS.zip` — contiene las cuatro reacciones nuevas y corregidas en `entrega_equivocada_reacciones_rapidas_corregidas/cartas_png/`, su lámina y un manifest auxiliar.

**Este `.md` es el único documento de reglas e implementación necesario**, pero los `.png` son recursos binarios y deben añadirse al repositorio; no están incrustados en el Markdown. Los ZIP de imágenes NO son nuevos manuales de reglas. Ignora los `.md`/manifiestos viejos cuando contradigan esta versión.

### Rutas canónicas de los 64 PNG para la aplicación

Copia las imágenes individuales al proyecto, no las láminas, según esta estructura:

```text
proyecto/
  EMPAQUETADOS_ESPECIFICACION_UNICA_CURSOR_v2_1.md
  public/
    assets/
      cartas/
        package_01_pizza_explosiva.png
        ... (todas las 60 imágenes del ZIP original, con sus nombres sin cambiar)
        reaction_01_reten_de_aduana.png
        reaction_02_semaforo_rojo.png
        reaction_03_trafico_infernal.png
        reaction_04_inspeccion_sorpresa.png
```

- Del **ZIP de 60 cartas**, extraer y copiar sus **60 archivos de `cartas/`** a `public/assets/cartas/`. Conservar nombres exactamente.
- Del **ZIP de 4 reacciones**, copiar sus PNG y **renombrar** siguiendo esta correspondencia:

| Archivo extraído del ZIP de reacciones | Nombre nuevo dentro de `public/assets/cartas/` |
|---|---|
| `cartas_png/01_reten_de_aduana.png` | `reaction_01_reten_de_aduana.png` |
| `cartas_png/02_semaforo_rojo.png` | `reaction_02_semaforo_rojo.png` |
| `cartas_png/03_trafico_infernal.png` | `reaction_03_trafico_infernal.png` |
| `cartas_png/04_inspeccion_sorpresa.png` | `reaction_04_inspeccion_sorpresa.png` |

- Las **64 imágenes individuales** deben ser PNG de **700 × 980 píxeles**, proporción **5:7** y esquinas/área exterior transparentes.
- No redimensionar individualmente los PNG para cambiar sus proporciones ni recortar el texto de su marco. En pantalla escalar uniformemente por CSS.
- Si faltan archivos en `public/assets/cartas/`, mostrar un marcador temporal y un aviso en desarrollo. **No inventar una carta ni interpretar una lámina como recurso individual.**

La lista completa de IDs, tipos, monedas, textos y rutas está al final en el **catálogo JSON de 64 cartas integrado en este mismo documento**. Cursor debe convertir ese JSON a un módulo de datos/archivo local al implementar el proyecto; no necesita otro manual.

## 1. Resumen del juego

**Género:** competitivo, rápido, divertido, sencillo de aprender, con interacción directa y pequeñas dosis de estrategia.  
**Tema:** empresa de paquetería caótica; los jugadores compiten para entregar paquetes mientras sus rivales los roban, extravían o frenan.  
**Jugadores:** mínimo 2, máximo 8 humanos.  
**Modo prioritario:** multijugador local en **un solo dispositivo**, por turnos.  
**Duración objetivo:** aproximadamente 15–25 minutos, sin garantía hasta hacer pruebas (con 6–8 puede ser más).  
**Edad objetivo:** a partir de 8 años, provisional.  
**Objetivo de victoria:** **ser el primero en alcanzar o superar 12 monedas** entregando paquetes. No se gastan las monedas.

La gracia central es decidir entre buscar un paquete valioso (que puede ser robado o extraviado antes de tu siguiente turno), quitar uno a un rival, o usar una Entrega Exprés que puede ser frenada con una Reacción Rápida.

### Principios obligatorios

- Una sola **acción principal por turno**. **Protección** y **Reacción Rápida** se usan excepcionalmente **fuera del turno** y no gastan la futura acción principal del jugador que responde.
- **Paquetes y puntos son públicos**; **cartas de acción de la mano son privadas**.
- La misma categoría tiene **el mismo efecto**, aunque cambie el nombre/ilustración; **la única excepción son los seis Eventos, que tienen efectos únicos especificados aquí**.
- No hay mecánica de energía, coste, compra, vidas, dados, fases secretas ni poderes extra por personaje.
- El motor toma las reglas de `tipo`, `efectoId` y `monedas` del catálogo, **nunca del texto renderizado en una imagen**.
- La experiencia debe impedir jugadas inválidas e indicar claramente qué cambió cuando se resuelve una acción.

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

## 4. Preparación de partida

1. Elegir **2 a 8 jugadores**, proporcionar alias (no hace falta cuenta). El orden en pantalla será fijo y circular.
2. Poner las monedas de todos en **0**, sus manos vacías y sus zonas de paquete pendientes vacías.
3. Barajar por separado **24 paquetes** y **40 acciones**; si hay opción de depuración, usar semilla reproducible.
4. Repartir **3 acciones privadas** a cada jugador desde el mazo de acciones; con ocho personas se reparten 24 cartas, por lo que cabe en el mazo inicial de 40.
5. Revelar **3 paquetes** del mazo de paquetes para el mercado.
6. Elegir al jugador inicial aleatoriamente o permitir seleccionarlo en la sala; aplicar un flujo de «pasar dispositivo / mostrar mi mano» para privacidad.
7. Mostrar todos los paquetes y marcadores públicos; la mano que se revela siempre es exclusivamente la del jugador autenticado localmente por el paso del dispositivo.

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
- En modo local con privacidad estricta, pasar el dispositivo a cada rival en ese orden mediante pantalla de privacidad. **Solo quien tiene al menos una Reacción Rápida puede pulsar «Reaccionar»; todos pueden «Pasar».** Así no se expone la mano de otros jugadores por el hecho de saltarlos públicamente.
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
- **Privacidad local:** tras cada turno y antes de cada respuesta privada, ocultar las manos. No dejar a un jugador mirar las cartas de otro al intercambiar el dispositivo. Las cartas en descarte sí pueden mostrarse públicamente.
- **Mensaje de ilustración:** el efecto **estructurado** del catálogo manda sobre variantes gráficas o erratas en PNG. Si una carta dibujada tiene un texto distinto, **no** implementar una nueva regla por ello.

## 9. Interfaz visual y experiencia de juego

### 9.1 Pantallas mínimas

1. **Inicio:** logotipo/nombre, botón «Nueva partida», acceso «Cómo jugar».
2. **Configurar partida:** 2–8 jugadores, nombres, orden; iniciar.
3. **Mesa principal (Mesa Arcade):** puntos y panel propio de cada jugador, pendientes boca arriba junto a su dueño, mercado de 3 paquetes pulsables, mazos/descartes compactos y mano privada del jugador autorizado. **No crear una barra permanente de cuatro botones Recoger/Jugar/Cambiar/Pasar**: las interacciones se activan desde las cartas; «Pasar turno» queda como control secundario siempre localizable.
4. **Pantalla privada de relevo:** «Pasa el dispositivo a [jugador]»; botón «Mostrar mi mano»; ocultar la mano anterior.
5. **Selección de acción y objetivo:** las acciones no válidas se muestran deshabilitadas y explican brevemente el motivo.
6. **Interrupción defensiva:** opciones «Usar Protección» / «Dejar pasar», visibles únicamente al jugador atacado.
7. **Interrupción de Entrega Exprés:** opciones «Usar Reacción Rápida» / «Pasar», privadas y por prioridad.
8. **Resultado:** ganador, monedas de cada jugador y opción «Jugar otra vez».
9. **Ayuda/tutorial:** explicación ilustrada de zonas, un turno y reacciones con textos breves.

### 9.2 Estilo visual autorizado

- Referencia: PNG aprobados; estética **cómic/caricatura colorida**, bordes oscuros y redondeados, personajes/objetos expresivos y paneles crema con textos grandes.
- Color por categoría: **paquete púrpura**, **robo rojo**, **extravío azul**, **entrega exprés amarillo**, **protección verde**, **evento magenta**, **reacción rápida turquesa con rayo amarillo**.
- Mantener en todas las cartas el **mismo tamaño** y el mismo marco. Los PNG ya existen, no redibujarlos en la implementación.
- Tarjeta en CSS: `aspect-ratio: 5 / 7; width: clamp(90px, 13vw, 180px); object-fit: contain; height: auto;`. Poner las tarjetas en un contenedor que no altere su proporción; para móviles usar scroll horizontal/carousel de cartas o distribución responsiva.
- Mostrar reverso genérico para manos ajenas y mazos ocultos; si no existe asset del reverso, dibujarlo con CSS, **sin inventar un efecto de juego**.
- La información de monedas, estados y botones **también** debe mostrarse en UI HTML accesible, no solo en la imagen.
- Interfaz en español; tipografía legible, buen contraste, navegación con ratón y teclado; animaciones discretas opcionales.

### 9.3 Interacciones y notificaciones

- Destacar cartas y objetivos válidos; no permitir pulsar varias veces una acción ya confirmada.
- Anunciar «Paquete recogido», «Robo protegido», «Extravío exitoso», «Entrega Exprés bloqueada — paquete pendiente», «+2 monedas», «Huelga General: no se permite Robo».
- En esperas de respuesta, indicar **qué jugador debe decidir**, sin revelar su mano a los demás.
- Mostrar el contador de monedas permanentemente; paquete pendiente con imagen miniatura, nombre y valor visibles en el panel de **su dueño**.
- Antes de confirmar una acción permitir «Cancelar»; para jugadas con objetivos, abrir un selector contextual con «Confirmar» y «Cancelar».
- Las instrucciones de interacción no cambian la regla de **una acción principal por turno**; las defensas y Reacciones Rápidas siguen ocurriendo en ventanas especiales fuera de turno.

### 9.4 Disposición definitiva de interfaz — Propuesta 2 «Mesa Arcade»

**Objetivo visual:** interfaz limpia, ordenada, de colores vibrantes, con fondo arcade azul petróleo/turquesa discreto. Las cartas (PNG originales de 700×980) son protagonistas, sin fondos que dificulten la lectura. Nombre visible del juego: **Empaquetados**. Conservar códigos de color aprobados por categoría.

**PC (paisaje 16:9):**

1. Barra superior compacta: «Empaquetados», turno, objetivo 12 monedas, configuración y ayuda.
2. Paneles públicos de 2–8 jugadores en zona superior/lateral: avatar, nombre, `monedas/12` y miniatura del **único paquete pendiente propio** o texto «Sin paquete». Señalar claramente el jugador activo. No poner los paquetes de varios jugadores en una pila común.
3. Mercado central prominente con **tres paquetes pulsables**; indicar visualmente cuándo el jugador puede tomar uno. Cerca del mercado mostrar mazo de paquetes como indicador pequeño y contador de restantes (no sirve para robar manualmente).
4. Mazo de acciones y descarte como iconos compactos: el mazo muestra cuántas cartas quedan, pero no permite robos arbitrarios; el descarte «DESC.» abre el panel de §9.6.
5. Parte inferior: mano privada del jugador autorizado con las cartas a tamaño suficiente; debajo o al lado, una franja contextual que **solo aparece tras seleccionar una carta o paquete**, más un botón discreto «Pasar turno». No barra fija con cuatro botones.

**Móvil (vertical 9:19/9:20 aproximado):**

1. Cabecera con nombre/logo reducido, indicador de turno, monedas del usuario y menú.
2. Panel horizontal compacto de participantes, desplazable cuando haya más de cuatro; cada ficha muestra nombre, monedas y miniatura/indicador de su paquete propio. Tocar el panel abre la carta pendiente ampliada con dueño inequívoco.
3. Mercado con tres paquetes visibles y seleccionables; priorizar legibilidad, usar zoom/preview al tocar si las cartas son pequeñas. Mazo/descarte solo como iconos laterales.
4. Zona de la mano privada mediante carrusel horizontal de cartas de acción con zoom/selección; **no ocultar los efectos**, proporcionar lectura ampliada si hace falta.
5. Una zona contextual de acciones aparece después de elegir carta/objetivo. El botón «Pasar turno» se mantiene pequeño y accesible, distinto de «Pasar» en respuestas de defensa.
6. Usar pantalla completa opaca para cambio de jugador o respuesta privada. Evitar mostrar la mano anterior mientras se pasa el teléfono.

**Semántica del paquete pendiente:** la cifra (por ejemplo `2`) al pie de una miniatura significa **dos monedas**, **no dos paquetes**. Cada jugador tiene `paquetePendienteId: string | null`; al robar/intercambiar se mueve la carta al panel del nuevo dueño. Mostrar siempre miniatura, nombre y monedas al ampliar, y nunca una pila de pendientes anónima.

### 9.5 Acciones sin botones permanentes (interacciones de carta)

**Eliminar la barra fija «Recoger / Jugar / Cambiar / Pasar»** del mockup. Sustituirla por las siguientes reglas de interacción, sin tocar las reglas del motor:

1. **Recoger directamente en el mercado:** si el jugador está en `CHOOSE_MAIN_ACTION` y no tiene pendiente ni otro modo seleccionado, tocar uno de los tres paquetes abre confirmación «Recoger [nombre]» / «Cancelar». Confirmar consume una acción principal, mueve ese paquete al espacio pendiente del jugador y NO da monedas inmediatas. No hace falta botón «Recoger».
2. **Jugar acción directamente desde la mano:** tocar una carta Robo, Extravío, Exprés o Evento activa el modo correspondiente y resalta destinos válidos. Tras seleccionar destino, pedir confirmación de la jugada y permitir cancelar. Las cartas sin objetivo se confirman directamente con vista previa. No hace falta botón global «Jugar».
3. **Entrega Exprés y mercado:** al seleccionar **primero** una carta Exprés de la mano, cambiar la interfaz al modo «Elige el paquete que deseas entregar de inmediato». En este modo, tocar mercado configura el **objetivo de Exprés**, no la acción normal de Recoger. Confirmar abre la ventana de Reacción Rápida antes de adjudicar puntos. Cancelar vuelve a selección normal sin consumir acción.
4. **Cambiar acción sin botón fijo:** seleccionar una carta de la propia mano muestra un menú contextual con «Usar» (si es jugable), «Cambiar carta» y «Cancelar». «Cambiar carta» descarta **solo esa carta**, no ejecuta su efecto y consume la acción principal; la nueva carta llega al cierre del turno, no inmediatamente. Para Protección y Reacción Rápida fuera de su ventana, mostrar «Cambiar carta» en el turno propio, nunca «Usar» como acción principal.
5. **Pasar turno:** conservar un control pequeño «Pasar turno» en la esquina del panel del jugador activo o menú contextual accesible; pedir confirmación («No harás otra acción en este turno»). Se pasa sin descartar la mano. Si el usuario ya confirmó otra acción, el cierre del turno se ejecuta automáticamente al terminar las ventanas y animaciones necesarias; evitar doble acción.
6. **Reacciones y defensas:** en sus ventanas privadas, mostrar solo las opciones «Jugar [Protección/Reacción]» y «Dejar pasar»; no confundir este «Dejar pasar» con «Pasar turno». La respuesta no consume la futura acción principal del respondiente.
7. **Tocar una carta para leerla no equivale a jugarla:** primero seleccionar/previsualizar; después confirmar. Nunca gastar una carta por un primer toque accidental.
8. **Accesibilidad:** ofrecer las mismas acciones por clic, toque y teclado, sin depender de arrastrar, deslizar largo o pulsación prolongada. Resaltar el elemento seleccionado y objetivos legales.

### 9.6 Descarte «DESC.» e historial de partida

El descarte público y el registro de partidas se implementan como dos vistas separadas dentro del panel «DESC.»:

- Al tocar «DESC.» abrir un panel o modal no intrusivo con **dos pestañas**, «Historial» y «Descarte actual».
- **Historial:** persistente durante **toda la partida**, mostrado en orden cronológico inverso (jugada **más reciente primero**). Cada evento registra secuencia, número de turno, jugador actor, carta (si es pública), objetivo(s), resultado (ej.: robo detenido o exprés completada) y monedas ganadas, cuando corresponda. Puede ampliarse para ver eventos anteriores. Las cartas de manos privadas **nunca** se revelan por adelantado.
- **Descarte actual:** lista de cartas de acción que **siguen físicamente en la pila de descarte** en ese momento, con las más recientemente descartadas arriba. Puede mostrarse su ilustración y nombre al ampliar. La pila se vacía cuando se recicla en el mazo de acciones; no confundirla con el historial.
- **Reciclaje:** cuando se agota el mazo de acciones, barajar **solo su descarte actual**, excluyendo manos y cartas en resolución. Al reciclar, los registros históricos **no se eliminan**; deben mostrar que hubo un nuevo barajado y seguir permitiendo consultar las jugadas antiguas. Misma regla para los paquetes, reciclando entregados/descartados sin tocar el mercado ni los pendientes.
- El historial puede incluir recogida, entrega automática, carta usada, Protección/Reacción, cambio voluntario de carta, resultado, barajado, victoria. No requiere registrar consultas de interfaz ni información privada que no haya sido revelada.
- No usar historial como fuente de verdad para reconstituir cartas disponibles: los mazos y zonas actuales del `GameState` determinan cuáles existen en cada lugar.

### 9.7 Especificación operativa DE CADA ELEMENTO de la imagen aprobada de «Empaquetados» (PC y móvil)

**Dirección visual aprobada:** interfaz **«Mesa Arcade» limpia y ordenada**, almacén azul petróleo/celeste como fondo discreto, paneles púrpura, acentos vibrantes, las 64 cartas originales como protagonistas. El último mockup aprobado es una **referencia estética y de ubicación**, no es una captura de un juego funcionando. **Los números de ejemplo, los nombres de jugadores y los tamaños de mazos dibujados NO son datos fijos ni reglas.** Los componentes deben mostrar siempre los valores reales del estado de partida. Cursor no debe reproducir efectos falsos ni añadir acciones basándose en iconos decorativos.

| Elemento visible | Información exacta | Qué sucede al pulsarlo / cuándo se actualiza | Restricciones |
|---|---|---|---|
| **Logo EMPAQUETADOS** | Identidad del juego, caricatura del paquete | Decorativo en tablero; si ofrece ir al inicio, exigir confirmación para no perder la partida | No reinicia ni termina la partida por tocarlo accidentalmente |
| **Partida local** | Indica modo multijugador presencial/hot-seat | Etiqueta de estado; en pantalla de menú puede enlazar a instrucciones del modo | No implica partida en línea ni lobby de red |
| **Turno: [alias]** | Alias del jugador al que le toca la acción principal | Se actualiza al comenzar cada turno, salvo cuando la interfaz esté mostrando una ventana de respuesta: en ésta mostrar **«Responde: [alias]»** y aparte el atacante original | No revelar la mano de una persona por seleccionar su nombre |
| **Objetivo: 12 monedas** | Umbral de victoria | Indicador de lectura solamente | El objetivo no se incrementa ni se modifica durante el MVP |
| **Icono ? (Ayuda)** | Tutorial y reglas | Abre modal/panel de «Cómo jugar» con turnos, zonas, tipos, dos ejemplos, ventanas de respuesta y normas de privacidad. Cerrar regresa a la misma fase del tablero | Abrir ayuda no consume acción ni cambia turno |
| **Engranaje (Ajustes)** | Preferencias de visualización | Menú con volumen música/efectos, animaciones reducidas, accesibilidad, confirmaciones, volver al menú (con confirmación) | Nunca permite alterar cartas, puntajes ni orden en curso |
| **Menú hamburguesa móvil** | Accesos secundarios | Abre Ayuda, Ajustes, Historial/Descarte y Salir con confirmación | No debe contener una acción principal oculta como única vía de jugar |
| **Ficha de rival** | Avatar, nombre, monedas acumuladas/12, estado de su paquete | Pulsar abre un panel de información pública; si el jugador activo está eligiendo objetivo de Robo/Extravío/Evento, tocar una ficha elegible la selecciona como objetivo | NO abrir la mano del rival; fichas inhabilitadas no aceptan selección |
| **Ficha del jugador activo** | Avatar, nombre, monedas/12, borde resaltado | Pulsar abre el detalle público propio y estado de paquete; el indicador «Tu turno» aclara quién juega | La mano privada solo la ve el usuario autorizado tras relevo |
| **Paquete pendiente junto a cada jugador** | Miniatura visible, nombre y valor del único paquete de **ese dueño** o texto «Sin paquete» | Pulsar abre carta en grande y nombre del dueño; seleccionar como objetivo cuando la carta de acción lo exija | Máximo **uno por jugador**; un `2` significa **2 monedas**, no dos paquetes; nunca mezclar todos los pendientes en una pila |
| **Mercado de paquetes** | Hasta 3 cartas de paquete boca arriba, nombre y valor 1/2/3 | Pulsar uno sin otra selección abre vista previa/confirmación de **Recoger**; tras seleccionar una Entrega Exprés o un Evento de mercado, pulsar sirve para **objetivo de ese efecto** | No dar monedas al recoger; no interpretar un toque en mercado como Recoger si hay un modo de acción pendiente |
| **Mazo de paquetes** | Dorso genérico y **número real de paquetes aún por revelar** | Pulsar abre popover informativo con número restante; nunca revela el orden ni permite tomar manualmente | Es distinto del mazo de acciones; se recicla según §8 |
| **Mazo de acciones** | Dorso y contador real de cartas no repartidas | Pulsar muestra explicación y número restante; robar al finalizar el turno lo hace automáticamente el motor | La leyenda `40` es **total inicial**, NO el contador del mazo después de repartir 3 por jugador |
| **DESC. / Descartes** | Contador de cartas de acción actualmente en el descarte | Pulsar abre **Historial** (más reciente primero, no se pierde al rebarajar) y **Descarte actual** (cartas que siguen físicamente allí), según §9.6 | El descarte de paquetes se gestiona por separado; no mezclar los 2 mazos |
| **Tu mano (N/3)** | Cartas de acción privadas que tiene el jugador autorizado; `N` puede ser menor de 3 después de una reacción | Pulsar carta selecciona y amplía; presenta «Usar» cuando es legal, «Cambiar carta» en turno propio y «Cancelar». Tras confirmar «Usar», escoger objetivo si hace falta; luego confirmar | Primera pulsación **NO juega** ni gasta la carta; no mostrar cartas ajenas ni filtrarlas en el historial |
| **Botón pequeño «Pasar turno»** | Salida segura del turno sin acción | Confirma «Pasarás sin jugar ni recoger; ¿continuar?»; tras aceptar se repone mano/mercado y aparece pantalla de relevo | No se confunde con «Dejar pasar» al defenderse; nunca habilitar segunda acción después de gastar la primera |
| **Mensaje contextual** | «Elige un paquete», «Elige un rival», «Confirma el robo», «Responde: [alias]», etc. | Se actualiza según el estado de la selección y la fase; resalta controles válidos | No debe tapar cartas ni manos o esconder mensajes de error |
| **Notificaciones** | Consecuencias reales de la acción: +X monedas, Robo bloqueado, paquete pendiente, etc. | Avisos breves y accesibles, además de registro público, con opción de reducir movimiento | No anunciar victoria ni sumar Exprés antes del cierre de todas las reacciones |

**Reglas adicionales de los contadores:** `mazoAccionesRestantes = deckActions.length`, `mazoPaquetesRestantes = deckPackages.length`, `descartesActuales = discardActionIds.length`, `manoActual = manoIds.length`. La zona «Tu mano (N/3)» no tiene que mostrar exactamente 3 en todo momento: puede ser 0, 1 o 2 tras responder fuera de turno; el límite normal se repone en §5.C. Los mazos no se rellenan visualmente hasta el momento exacto en que el motor recicla sus descartes. Mostrar siempre contadores reales y nunca los valores de ejemplo del mockup.

### 9.8 Flujo clic por clic: acciones principales, cambio de carta y respuestas

**Estados de UI sugeridos (solo presentación, nunca reemplazan al `GameState`):** `neutral`, `previewing_package`, `previewing_hand_card`, `choosing_target`, `confirming_main_action`, `waiting_private_handoff`, `showing_response`, `viewing_history`, `game_over`. Cancelar selección vuelve a `neutral`; cancelar la acción **antes** de confirmar no consume turno ni carta. Al cerrar modal Ayuda/Descartes, conservar selección anterior si sigue siendo válida.

**A. Recoger del mercado.** Desde la fase `CHOOSE_MAIN_ACTION`, sin modo de otra carta y sin paquete propio pendiente: tocar un paquete -> ampliar -> «Recoger [nombre]» / «Cancelar» -> al confirmar ejecutar la acción legal del motor -> mostrar miniatura en el panel del dueño -> reponer mercado y cerrar el turno. Si ya hay un paquete pendiente, mostrar explicación «Ya tienes un paquete pendiente»; no permitir consumo de acción. Deshabilitar controles durante el procesamiento para evitar dobles toques.

**B. Jugar Robo.** Tocar una carta Robo de la mano -> mostrar lectura ampliada y opciones «Usar», «Cambiar carta», «Cancelar» -> «Usar» -> resaltar únicamente rivales con pendiente si el activo no tiene el suyo y no existe Huelga General -> tocar rival o su paquete -> confirmar «Intentar robar [paquete] a [rival]» -> abrir ventana privada de Protección al defensor -> resolver éxito o bloqueo -> mover carta Robo al descarte -> terminar turno. Si el rival protege, no devolver Robo ni acción al atacante.

**C. Jugar Extravío.** Igual, pero se selecciona un paquete pendiente rival; el defensor puede usar Protección. Si pasa, mover el paquete al descarte de paquetes. Las monedas ya obtenidas no se restan.

**D. Jugar Entrega Exprés.** Tocar carta Exprés -> «Usar» -> resaltar los tres paquetes de mercado -> tocar un paquete -> confirmar -> abrir ventanas privadas de Reacción Rápida, **por orden circular de turno**. Si todos pasan, sumar inmediatamente el valor y comprobar victoria; si uno responde, ese paquete se convierte en pendiente del que jugó la Exprés y no suma puntos. Solo **una** reacción permitida por Exprés. No implementar un contador regresivo obligatorio ni decidir automáticamente por alguien en una partida local.

**E. Jugar Evento.** Tocar carta Evento -> «Usar» -> si requiere objetivo (un paquete de mercado, dos jugadores, etc.), resaltar solo opciones legales y pedir confirmación. Para Eventos sin objetivo configurable, abrir la previsualización del efecto y confirmar. Habilitar «Cancelar» hasta la confirmación. Ejecutar exactamente el efecto único especificado en §7: la categoría «Evento» **no** comparte un efecto genérico.

**F. Cambiar una carta.** Tocar cualquier carta de la **propia mano** en el turno propio, incluso Protección o Reacción Rápida -> «Cambiar carta» -> confirmación «Descartar [nombre] para reemplazarla al final de este turno» -> consumir la acción principal, moverla a `discardActionIds`, finalizar y reponer hasta 3. **No** activar el efecto descartado. No mantener un botón de «Cambiar» que ocupe espacio todo el tiempo.

**G. Pasar turno.** Pulsar el botón secundario «Pasar turno» -> confirmar -> cerrar turno sin descartar cartas voluntariamente. Después de realizar cualquier otra acción confirmada el motor termina el turno por sí solo; no hace falta pulsar «Pasar turno» otra vez.

**H. Protección ante Robo/Extravío.** En lugar de mostrar a todos la mano, activar pantalla opaca «Pasa el dispositivo a [defensor]» -> defensor confirma identidad local («Soy [nombre]») -> revelar solo su propia mano y la carta/objetivo del ataque (información pública) -> botones «Usar Protección» si posee una, y «Dejar pasar». Al usar, seleccionar cuál Protección si hay varias (todas equivalentes) y confirmar; consumir la carta, bloquear el ataque y devolver la pantalla de forma privada al jugador activo para que vea el resultado. Si deja pasar, resolver ataque. Esta respuesta no gasta su acción principal del futuro.

**I. Reacción Rápida ante Exprés.** Por cada rival en prioridad, mostrar pantalla privada de relevo -> al confirmar, permitir «Usar Reacción Rápida» si tiene una o «Dejar pasar» -> si pasa, seguir con el siguiente rival; si usa, detener la ronda de respuestas y convertir la Exprés en paquete pendiente. Los jugadores **sin carta** también pasan por la pantalla sin revelar públicamente que no la tienen. No mostrar a los demás qué cartas están ocultas ni crear cadenas de reacciones.

**J. Carta solo para inspeccionar.** Los jugadores pueden ampliar cartas públicas (mercado, paquetes pendientes, descartes) y su mano privada sin activar nada; «Cerrar» solo vuelve al tablero. La imagen se amplía manteniendo proporción 5:7 y ofreciendo también nombre/efecto como texto accesible. Los rivales nunca pueden inspeccionar manos privadas ajenas.

**K. Errores y cambios de fase.** Objetivos dejan de estar disponibles si cambió el estado (robo, rotación, entrega, agotamiento): volver a validar desde el motor al confirmar y mostrar motivo sin consumir acción por un intento inválido. No forzar clics consecutivos ni reintentos que dupliquen eventos.

### 9.9 Diseño adaptativo: 16:9 en PC, 9:19/9:20 en móvil

**PC:** barra superior compacta con título, modo local, turno, objetivo, `?` y ajustes; fichas de 2–8 jugadores distribuidas de manera responsiva por encima/laterales del mercado, **cada una con su propio pendiente**; centro con los 3 paquetes; a los lados los mazos/descartes; parte inferior fija con la mano (hasta 3 cartas normales), ficha del activo y botón secundario Pasar. No exigir que cuatro fichas ocupen posiciones fijas cuando hay 2, 3, 5 u 8 jugadores; el tablero debe reorganizarse sin solaparse con cartas.

**Móvil:** cabecera corta con logo, menú y turno; banda horizontal de avatares/puntuaciones que puede desplazarse con 5–8 jugadores; al tocar una ficha se amplía su paquete, con el dueño claramente identificado. Mercado de hasta 3 paquetes centrado y escalado proporcionalmente; si el ancho no basta, mantener visibles los tres en versión compacta y ampliar mediante toque. Mazo/descarte como iconos pequeños con contador. Zona del jugador actual con monedas y su propio paquete pendiente; mano en carrusel accesible con 1–3 cartas visibles o desplazables, y botón Pasar al fondo. Respetar `safe-area-inset-*` en teléfonos, tamaño táctil mínimo razonable (~44×44 CSS px), y permitir desplazamiento vertical en pantallas bajas antes que comprimir el texto a tamaños ilegibles.

**En ambas:** ninguna carta se estira a otra proporción; usar `aspect-ratio:5/7`, `object-fit:contain`. Modales en PC centrados y en móvil como hoja inferior/pantalla completa si hace falta. Sin barras fijas de Recoger/Jugar/Cambiar: se interactúa directamente sobre paquetes y cartas. Los colores por categoría ayudan a identificar tipos, pero también mostrar los nombres/icons; nunca usar solo color. Mantener el mismo sistema y efectos en PC/móvil: cambiar tamaño de ventana NO cambia reglas ni estado.

### 9.10 Navegación, seguridad de información y ventanas durante una partida local

1. **Menú inicial:** «Nueva partida», «Cómo jugar» y «Ajustes». Configuración de partida: 2–8 alias únicos o diferenciables en pantalla, personalización visual de avatar si está disponible, orden de jugadores, y «Comenzar». No pedir inicio de sesión.
2. **Privacidad:** tras cada turno esconder totalmente la mano previa antes de mostrar pantalla «Pasa el dispositivo a [siguiente]». Al pulsar «Mostrar mi mano», mostrar solo la del destinatario actual. Igual para cada defensor y rival al que se consulta una Reacción. Las pantallas públicas pueden permanecer visibles bajo una capa opaca o esconderse; las cartas secretas no se montan visibles en el DOM de otro jugador mediante CSS solamente si se puede evitar: usar selector de datos por autorizado.
3. **Navegación en una partida:** Ayuda, historial, descartes y ajustes son modales no destructivos; al cerrarlos volver a la selección que estaba en progreso, sin gastar una acción. Confirmar al «Salir al menú»; cancelar no altera nada. No implementar «Deshacer turno» una vez confirmada una jugada.
4. **Reacciones:** mostrar al respondiente la información pública de qué se intenta y contra qué paquete, además de su mano privada. A quien no le corresponda responder no mostrar botones activos. En 2 jugadores la ronda de reacción se reduce al otro jugador; en 8 la ronda comprende hasta 7 turnos de respuesta. No inferir posesión de cartas a partir de saltos automáticos visibles.
5. **Pantalla final:** al primer jugador con >=12, bloquear nuevas acciones, mostrar ganador, puntuaciones de todos y opciones «Revancha» (reinicia todo con 64 cartas originales) / «Menú principal». El historial final sigue consultable hasta reiniciar la partida.
6. **Sin temporizador:** para el prototipo local no usar tiempo límite que juegue o pase automáticamente. Animaciones/transiciones no modifican las reglas; la respuesta se registra mediante confirmación explícita.
7. **Estado + interfaz:** el componente visual pide acciones al motor, y el motor decide legalidad y modifica un único `GameState`; la interfaz jamás incrementa contadores manualmente por animaciones ni cambia de dueño un paquete por sí sola.
8. **Iconos y textos:** el icono `DESC.` siempre representa el descarte de acciones (más su pestaña de historial); no implica borrar la partida. Si existe una leyenda de tipos como en otras ilustraciones, tratarla como ayuda, no como una zona jugable adicional.

### 9.11 Criterios específicos de aceptación de la imagen elegida

- La versión final se parece en estructura a la propuesta «Mesa Arcade» aprobada, pero **sin** la barra fija de 4 botones de la propuesta anterior.
- Al hacer clic/tocar un paquete del mercado solo se plantea **Recoger** si no se ha seleccionado previamente una carta de acción.
- Las miniaturas de pendientes pertenecen a paneles individuales; su valor 1/2/3 representa monedas y son públicas, nunca están mezcladas o en una mano.
- La mano muestra solamente al jugador autorizado, con tarjetas a proporción 5:7, zoom, confirmación y cambio de carta en menú contextual.
- Las acciones inválidas están deshabilitadas o explican por qué no se pueden ejecutar; no consumen turno.
- `DESC.` abre historial y descarte actual, con datos y recuentos verdaderos, no los valores de la ilustración.
- «Mazo» no roba cartas manualmente; el motor se encarga al cerrar turno; el número de cartas restante se actualiza automáticamente.
- «Pasar turno» queda visible como botón secundario único; no hay botón fijo de Recoger, Jugar o Cambiar.
- Protección y Reacción Rápida activan ventanas privadas correctas sin consumir el turno futuro de quien responde.
- Tanto la versión de PC como móvil funcionan para 2–8 jugadores sin texto ilegible ni fichas de jugadores superpuestas.
- Los menús, ayuda y ampliación de cartas se cierran sin alterar el estado del juego.

## 10. Arquitectura recomendada para Cursor

**MVP sin backend**. Si se empieza desde cero, sugerencia: **React + TypeScript + Vite**, estado del juego local y lógica pura testeable, CSS normal o tecnología ya instalada en el proyecto. **No incluir Supabase, sockets, autenticación, lobby en línea ni IA de jugadores en esta fase**. Se podrán añadir después, sin alterar reglas básicas.

### Separación de módulos propuesta

```text
src/
  data/cards.ts                   # catálogo de 64 cartas (derivado del JSON de §13)
  game/types.ts                   # modelos y fases
  game/createGame.ts              # preparación, shuffle, repartir
  game/rules.ts                   # validar opciones y resolver efectos
  game/reducer.ts                 # reducer determinista de turnos y respuestas
  game/selectors.ts               # información pública / vistas privadas
  game/game.test.ts               # pruebas de lógica
  components/CardView.tsx
  components/Board.tsx
  components/Hand.tsx
  components/Market.tsx
  components/ResponseDialog.tsx
  components/ScoreBoard.tsx
  screens/SetupScreen.tsx
  screens/PassDeviceScreen.tsx
  screens/GameScreen.tsx
  screens/RulesScreen.tsx
  screens/ResultsScreen.tsx
```

Si el proyecto ya usa otro stack, **adaptar**, sin eliminar ni reemplazar arbitrariamente archivos existentes.

### Tipos TypeScript sugeridos

```ts
type CardType =
  | 'package' | 'robbery' | 'loss' | 'express'
  | 'protection' | 'event' | 'quick_reaction';

type EffectId =
  | 'deliver_next_turn' | 'steal_pending' | 'discard_pending'
  | 'express_market' | 'cancel_attack' | 'delay_express_delivery'
  | 'change_market_one' | 'pause_robo' | 'swap_two_pending'
  | 'rotate_pending' | 'refresh_market' | 'draw_two_actions';

type Card = {
  id: string;             // identificador único por copia física/digital
  nombre: string;
  tipo: CardType;
  mazo: 'paquetes' | 'acciones';
  monedas: number | null; // solo paquetes: 1, 2, 3
  efectoId: EffectId;
  texto: string;          // texto descriptivo, NO parseado como lógica
  imagen: string;         // URL absoluta a /assets/cartas/*.png
};

type Player = {
  id: string;
  alias: string;
  monedas: number;
  manoIds: string[];                 // solo acciones y PRIVADA
  paquetePendienteId: string | null; // solo paquete y PÚBLICO
};

type Phase =
  | 'SETUP' | 'TURN_START' | 'CHOOSE_MAIN_ACTION'
  | 'AWAITING_PROTECTION' | 'AWAITING_EXPRESS_REACTION'
  | 'END_TURN' | 'GAME_OVER';

type ResponseWindow = {
  kind: 'protection' | 'express_reaction';
  activePlayerId: string;
  pendingActionCardId: string;
  selectedPackageId: string;
  targetPlayerId?: string;            // ataque Robo o Extravío
  respondentPlayerIds: string[];      // prioridad circular
  currentRespondentIndex: number;
} | null;

type GameLogEntry = {
  sequence: number;             // contador monotónico: el historial no se borra al rebarajar
  turnNumber: number;
  actorPlayerId: string | null;
  actionType: string;           // recoger, robo, extravio, expres, proteccion, reaccion, cambiar, barajar, etc.
  cardId?: string;              // solo si la carta es información pública en ese momento
  targetPlayerId?: string;
  packageId?: string;
  outcome: string;              // hecho público: éxito, bloqueo, monedas, cambio de dueño...
};

type GameState = {
  players: Player[];
  deckPackages: string[];
  deckActions: string[];
  marketPackageIds: string[];          // <= 3
  discardActionIds: string[];
  usedPackageIds: string[];
  resolvingActionIds: string[];
  currentPlayerIndex: number;
  phase: Phase;
  mainActionConsumed: boolean;
  responseWindow: ResponseWindow;
  robberySuspendedUntilTurnStartPlayerId: string | null;
  winnerId: string | null;
  turnNumber: number;
  log: GameLogEntry[];
};
```

**Implementación importante:** una carta es una instancia única, aunque otra tenga el mismo efecto. Nunca duplicar el mismo ID en zonas distintas. El `reducer` debe validar fase, usuario que actúa, carta, objetivo y estado antes de aceptar eventos. Las operaciones deben ser atómicas, sin estados intermedios en los que se gane antes de una respuesta.

### Pseudocódigo obligatorio de Entrega Exprés

```text
CONFIRMAR_ENTREGA_EXPRES(jugadorActivo, cartaExpress, paqueteMercado)
  validar fase, turno, propiedad de carta, objetivo libre y paquete disponible
  consumir la acción principal del activo
  mover cartaExpress de mano a zona de resolución
  reservar paqueteMercado (sin sumar puntos)
  construir lista de rivales en orden circular
  phase = AWAITING_EXPRESS_REACTION

RESPONDER_EXPRES(rival, reaccionElegida | PASAR)
  validar que responde el rival que corresponde
  si JUEGA REACCIÓN:
    mover reaccionElegida de la mano rival al descarte
    mover paqueteMercado del mercado a pendiente del activo
    mover cartaExpress a descarte de acciones
    NO modificar puntuación
    cerrar ventana -> END_TURN
  si PASA y quedan rivales:
    consultar al siguiente rival
  si PASAN TODOS:
    mover paqueteMercado del mercado a entregados
    sumar el valor del paquete al activo
    mover cartaExpress a descarte de acciones
    comprobar victoria (>= 12)
    cerrar ventana -> GAME_OVER o END_TURN
```

### Pseudocódigo obligatorio de Protección

```text
CONFIRMAR_ROBO_O_EXTRAVIO(activo, accion, rival, paquetePendiente)
  validar turno, carta y objetivo
  consumir acción principal, mover accion a resolución
  phase = AWAITING_PROTECTION (solo rival atacado)

RESPONDER_PROTECCION(rival, proteccion | PASAR)
  si proteccion:
    descartar proteccion; descartar accion atacante; NO mover paquete
  si PASAR:
    si Robo: mover paquete del rival al espacio pendiente del activo
    si Extravío: mover paquete del rival a usados/descartados
    descartar accion atacante
  cerrar ventana -> END_TURN
```

### Arquitectura de visibilidad / modo local

El motor guarda todas las manos, pero la **interfaz solo entrega la mano del jugador actual autorizado para verla**. Cuando se pasa el dispositivo, usar capa opaca que oculte la mano anterior hasta confirmar «Soy [jugador]». Durante una reacción se aplica lo mismo a quien responde. No exponer manos rivales en componentes, tooltips ni en logs.

## 11. Pruebas obligatorias y criterios de aceptación

Implementar pruebas unitarias de motor y de interacción, como mínimo:

1. El catálogo contiene **64 IDs únicos** y exactamente 24 paquetes + 40 acciones.
2. Dentro de acciones hay 8 Robo, 8 Extravío, 6 Exprés, 8 Protecciones, 6 Eventos, 4 Reacciones.
3. Los paquetes son 8×1, 10×2, 6×3 monedas.
4. El reparto de 3 acciones a cada uno de 8 jugadores no agota erróneamente el mazo inicial.
5. El mercado comienza con exactamente 3 paquetes públicos.
6. Todas las imágenes referenciadas existen en `public/assets/cartas/` y miden **700×980**.
7. La partida rechaza configuraciones con menos de 2 o más de 8 jugadores.
8. Tomar paquete consume solo una acción principal y nunca suma puntos inmediatamente.
9. El paquete pendiente sobrevive y se entrega al empezar el siguiente turno propio, sumando el valor correcto.
10. No se permite al mismo jugador tener dos paquetes pendientes.
11. Robo válido mueve exactamente un pendiente rival al atacante si no hay Protección.
12. Extravío válido envía exactamente un pendiente rival a usados y no reduce monedas acumuladas.
13. Una Protección detiene Robo/Extravío, y consume ambas cartas implicadas, sin devolver la acción principal.
14. Protección no puede activarse contra Evento, Exprés o Reacción Rápida.
15. Entrega Exprés sin respuesta entrega el paquete y suma puntos solo tras la ventana completa.
16. Una Exprés frenada deja pendiente al jugador activo sin sumar monedas.
17. Con Ana en 9 y Exprés de 3, no se le concede victoria antes de resolver la ventana; si hay reacción se queda en 9.
18. La misma Exprés no puede ser frenada dos veces ni admitir contrarreacciones.
19. Una Reacción Rápida no puede jugarse frente a Robo, Extravío o Evento.
20. En 2–8 jugadores, el orden de prioridad de reacción es determinista, y «Pasar» no gasta carta.
21. Una defensa consumida fuera de turno se repone solo al final del siguiente turno propio.
22. Día de Ofertas cambia exactamente un paquete del mercado y ninguno pendiente.
23. Huelga General bloquea Robo durante su vigencia y expira en el turno debido.
24. Error del Sistema intercambia exactamente dos espacios de jugadores, incluso vacío/ocupado.
25. Intercambio Masivo rota simultáneamente sin duplicar ni perder paquetes.
26. Cambio de Bodega reemplaza el mercado y no afecta pendientes.
27. Ruta Alternativa roba hasta dos y fuerza descarte hasta tres sin robar la propia carta en resolución.
28. Un Evento sin objetivo legal está desactivado; intentar forzarlo por código no cambia el estado.
29. Al agotarse mazos se reciclan únicamente descartes/usados, nunca cartas en manos, mercado, pendientes o en resolución.
30. La acción principal no puede ejecutarse dos veces por turno; doble clic no duplica ni puntos ni cartas.
31. El ganador se declara en el momento exacto de alcanzar >=12 y el estado pasa a GAME_OVER.
32. Reiniciar partida restaura a 0 los puntos y reconstruye el mazo completo sin cartas duplicadas.
33. La pantalla de relevo tapa la mano del jugador previo; en defensa solo se muestra la mano de quien responde.
34. Todas las reglas están en español, con estados y mensajes adecuados para móvil y escritorio.
35. Tocando un paquete del mercado sin modo activo se propone «Recoger» con confirmación y se consume solo una acción.
36. Seleccionar una Entrega Exprés y luego un paquete del mercado realiza Exprés, **no** una recogida normal.
37. Tocar una carta de la mano solo muestra selección/vista previa: no descarta ni consume acción antes de confirmar.
38. Cambiar una carta de la mano mediante menú contextual descarta una sola, consume acción y la repone al final, no inmediatamente.
39. No hay barra permanente de botones Recoger/Jugar/Cambiar/Pasar; «Pasar turno» sigue localizable.
40. Cada paquete pendiente se muestra en el panel de su propio dueño con nombre/miniatura/valor; `2` se presenta como valor en monedas, no número de paquetes.
41. El historial en «DESC.» muestra jugadas públicas de más reciente a más antigua, con actor y resultado; «Descarte actual» muestra únicamente las cartas que siguen allí.
42. Al reciclar el descarte, el historial sobrevive y el descarte actual se reduce correctamente; las cartas recicladas no se duplican.
43. El historial nunca revela cartas todavía ocultas en las manos rivales.
44. La pantalla móvil ofrece selección y confirmación accesibles sin depender de gestos ocultos de arrastrar/deslizar.
45. «Dejar pasar» una ventana de Reacción/Protección no equivale a «Pasar turno» y no gasta la acción futura.

### Pruebas adicionales de interacción visual de la v2.2

46. Al tocar Mazo de acciones o Mazo de paquetes solo se muestra información del número restante; no se roba ninguna carta.
47. El contador del mazo de acciones al iniciar con 4 jugadores corresponde a **28** (40 iniciales - 12 repartidas), no «40» de muestra del boceto.
48. `DESC.` muestra su contador real y permite abrir/cerrar pestañas sin cambiar fase ni acción principal.
49. Pulsar el paquete de Carlos muestra su nombre, valor y **Carlos como dueño**, sin revelar la mano de Carlos.
50. Seleccionar carta Robo y luego un paquete del rival pide confirmación y abre la ventana de Protección solo del dueño correcto.
51. Seleccionar Entrega Exprés antes de un paquete de mercado inicia Exprés; tocar el mismo paquete sin acción seleccionada inicia Recoger.
52. Cancelar cualquier previsualización no cambia puntos, mazos, turnos ni descartes.
53. Al gastarse la acción principal, los botones/controles no habilitan accidentalmente una segunda acción.
54. El contador de mano refleja 2/3 después de gastar una Protección fuera de turno, hasta la reposición en el siguiente turno propio.
55. En móviles pequeños, el mercado, los jugadores y las cartas siguen siendo accesibles sin superponerse ni deformarse.
56. El botón Pasar del turno y el botón Dejar pasar de una reacción son eventos distintos y disparan transiciones distintas.
57. Durante pantalla de relevo nunca es visible una carta de la mano del jugador previo, incluidos previews y tooltips.
58. Abriendo Ayuda/Ajustes/Descartes desde el tablero y cerrándolos se conserva el estado y la selección vigente, cuando siga siendo legal.
59. El botón «Salir al menú» exige confirmación y cancelarlo mantiene la partida intacta.
60. Si el juego llega a GAME_OVER, no es posible jugar, cambiar ni abrir nuevas ventanas de reacción; sí se pueden ver los resultados y el historial.

### Invariantes de integridad del motor

Después de cada acción: (a) cada ID de carta existe en **exactamente una zona**; (b) hay a lo sumo un paquete pendiente por jugador; (c) el mercado tiene a lo sumo 3; (d) los paquetes nunca están en manos ni los efectos en mercados; (e) puntaje no negativo, entero; (f) `mainActionConsumed` evita dos acciones; (g) las respuestas solo ocurren en su ventana y por el jugador autorizado; (h) nunca se contabilizan puntos de Exprés antes de cerrar la ventana; (i) las sumas por categorías se mantienen idénticas a 64. Pruebas con generador aleatorio de movimientos legales son deseables, pero no sustituyen las pruebas anteriores.

## 12. Plan de implementación por etapas para Cursor

**Etapa 1 — Datos y assets.** Verificar la ubicación de 64 PNG; generar desde el JSON de §13 una lista tipada de 64 cartas; comprobar IDs, conteos, rutas, valores y efectos. Si falta una imagen, informar el nombre; nunca duplicar otra imagen como reemplazo silencioso.

**Etapa 2 — Motor puro.** Crear estados y transiciones, preparación y barajado, turnos, recogida, Robo, Extravío, Exprés, Protección, Reacción, Eventos, descartes, reciclaje de mazos, victoria, historial y pruebas unitarias. Hacer el reducer independiente de la interfaz.

**Etapa 3 — Interfaz local.** Configuración de jugadores, mesa Mesa Arcade limpia, mano privada, mercado interactivo, panel de pendiente asociado a cada jugador, pantallas de turno, modales de reacción, historial/descarte en pestañas, final de partida y ayuda. Los controles contextuales de §9.4–9.11 deben llamar al motor validado y presentar mensajes de error en español; no crear cuatro botones fijos por costumbre.

**Etapa 4 — Pulido.** Diseño responsive, buenas dimensiones de las imágenes, pistas de jugadas permitidas, animaciones suaves, control de sonidos, tutorial breve y pruebas con 2, 4 y 8 jugadores.

**Etapa 5 — Ajustes posteriores según partidas reales (NO modificar de entrada).** Medir duración, victorias por Exprés, frecuencia de reacciones, fluidez con 6–8 jugadores; entonces, **solo bajo nueva decisión del diseñador**, valorar reducir Exprés de 6 a 4 o Reacciones de 4 a 3. Nunca cambiar cantidades aprobadas por intuición.

### No objetivos de esta versión

- Multijugador online, cuentas, chat, servidores, lobby, IA rival, compras, dinero real, logros y campañas.
- Nuevos paquetes, duplicados añadidos, subtipos de Robo/Extravío/Protección/Reacción, eventos inventados.
- Cambiar efectos porque un diseño ilustrado parezca sugerir otra cosa.

## 13. Catálogo definitivo, integrado y completo (64 cartas)

**Éste es el dataset autoritativo.** Copiar el siguiente arreglo JSON a la aplicación (por ejemplo, `src/data/cards.ts` o `cards.json`). Cada entrada representa **una única carta**. La propiedad `imagen` apunta a los archivos normalizados de `public/assets/cartas/`. El texto de `Reacción Rápida` es **idéntico en los cuatro casos**; lo mismo sucede en Robo, Extravío, Exprés y Protección. Los Eventos tienen seis efectos distintos.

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

## 15. Orden de prioridades ante dudas técnicas

1. **El catálogo JSON de §13** define exactamente qué cartas existen, cuántas, sus rutas, monedas y efectos.
2. **Las reglas §3–§8** definen cómo opera cada efecto y el orden de fases; si el texto breve no enumera un detalle, rigen las reglas completas.
3. **Los casos de prueba §11** determinan la conducta esperada en situaciones límite.
4. **La imagen del tablero aprobada** es la referencia de composición, paleta y estilo, y las reglas operativas de interfaz quedan en §9.4–9.11. Los números y alias dibujados son ilustrativos, nunca datos de partida. **Las ilustraciones de las cartas** son visuales: si la imagen incluye algún texto erróneo o diferente, **no cambiar la regla**; reportar el problema visual para corregirlo separadamente.
5. Este archivo v2.2 **reemplaza por completo** `EMPAQUETADOS_ESPECIFICACION_UNICA_CURSOR_v2_1.md`, `ENTREGA_EQUIVOCADA_ESPECIFICACION_UNICA_CURSOR_v2.md`, `entrega_equivocada_diseno_y_reglas_v0_1.md`, `INSTRUCCIONES_CURSOR.md` v1.0 y `entrega_equivocada_reglas_v1_1_propuesta_reacciones.md`.

**Condición de entrega final del MVP por Cursor:** una persona debe poder descomprimir las imágenes, ejecutar el proyecto local, configurar 2–8 jugadores y completar una partida con las 64 cartas y todas las mecánicas sin modificar el código. Debe haber instrucciones de instalación/ejecución del proyecto y las pruebas clave deben pasar.

