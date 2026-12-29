# QWEN.md — Surfllar · Camino al contenedor

Guía de trabajo y especificación viva del proyecto. Si cambias el juego, actualiza este documento.

## 1. Qué es

Juego web 2D (Canvas + DOM superpuesto) en el que un surfista con su tabla cruza a pie una playa de
unos 10.020 px, desde la orilla hasta el **contenedor SURFLLAR**, esquivando bañistas, parejas
jugando a las palas (y sus pelotas), personas tumbadas al sol, castillos de arena, cangrejos que
van y vienen y perros que cruzan corriendo la playa. A un tercio del recorrido aparece además un
**surfista local** furioso con la tabla en alto que lo persigue sin descanso. Por el camino puede
recoger **estrellas de mar doradas**. Junto al contenedor le espera un **monitor de surf** (rastas
largas, barba y gafas de sol) que lo recibe con un bocadillo de bienvenida. Tiene 3 vidas; cada
golpe quita una y da 1,8 s de invulnerabilidad. El recorrido se divide en tres zonas temáticas,
tiene sonido procedural, récords guardados en el navegador y control táctil tocando el punto al que
caminar. El diseño se adapta al dispositivo: en escritorio conserva el escenario 16:9 centrado y en
móvil o ventanas pequeñas pasa a pantalla completa con HUD y tarjetas táctiles, botón de pausa, una
petición de pantalla completa nativa para ocultar la barra del navegador y un aviso para girar el
móvil si se juega en vertical.

## 2. Ejecución y restricciones técnicas

- Punto de entrada: `index.html`. Se abre directamente con doble clic (`file://`) o con cualquier
  servidor de estáticos.
- **Sin build, sin npm, sin dependencias externas, sin recursos remotos** (fuentes, imágenes, CDNs,
  ficheros de audio). Todo el arte es procedural con Canvas 2D y el sonido con WebAudio; los textos
  y el HUD son DOM/CSS.
- Scripts clásicos en IIFE con `'use strict'` que cuelgan de un único namespace global `Surfllar`
  (`Surfllar.utils`, `Surfllar.audio`, `Surfllar.CONFIG`, `Surfllar.sprites`, etc.). **No usar ES
  modules**: romperían la apertura por `file://`.
- Orden de carga en `index.html`: `js/utils.js` → `js/audio.js` → `js/level.js` → `js/sprites.js` →
  `js/game.js`.
- La generación del nivel es determinista por semilla (`mulberry32`). No hay backend. La
  persistencia local usa `localStorage` con `try/catch` (si no está disponible, el juego funciona
  igual sin persistir).
- `viewport-fit=cover` y safe-area insets para móviles con notch; la orientación horizontal se
  intenta bloquear dentro de la pantalla completa táctil y, si el dispositivo táctil sigue en
  vertical, se muestra una pista para girarlo y la partida se auto-pausa.

## 3. Estructura de ficheros

| Fichero | Responsabilidad |
| --- | --- |
| `index.html` | Escenario `#stage`, canvas `#game` (1280×720), HUD (corazones, contador de estrellas, tiempo, barra de progreso con marcas de zona, botón de pausa `#btn-pause`, botón de silencio `#btn-mute`), pista `#hint` (texto de escritorio y de táctil), banner `#zone-banner`, overlay con las 4 pantallas (inicio, pausa, victoria, derrota), aviso `#rotate-hint` para girar el móvil en vertical y carga de scripts. `#hint` y `#zone-banner` van antes que `#overlay` para quedar debajo de las pantallas; `#rotate-hint` va después y tapa todo. Los textos de controles/notas usan pares `.desktop-only` / `.touch-only`. |
| `css/styles.css` | Fondo océano, escalado de `#stage` (escritorio) y modo adaptable `.layout-mobile` / `.touch-device` (pantalla completa, HUD compacto, tarjetas táctiles con scroll, rejilla de inicio en horizontal de móvil), HUD (píldoras, corazones, contador de estrellas, botones de pausa y mute, barra de progreso y marcas `.progress-zone`), `#hint`, banner de zona animado (y variante `.danger` roja), pantallas `#overlay`, tarjetas `.card`, botones, estrellas, estadísticas, `.welcome-line`, `.records`, `.record-line`, `.hidden` global y `#rotate-hint` animado. |
| `js/utils.js` | Utilidades matemáticas y de color: `clamp`, `lerp`, `damp`, `mulberry32`, `circleCircle`, `circleRect`, `roundRectPath`. |
| `js/audio.js` | Sonido procedural con WebAudio (sin ficheros): clic, paso, recogida, golpe, cambio de zona, ladrido, grito del local, victoria y derrota. Silencio persistido y `AudioContext` creado en el primer gesto. |
| `js/level.js` | Constantes del mundo (`CONFIG`, incluidos `DOG_RADIUS`, `LOCAL_RADIUS` y `LOCAL_TRIGGER_P`), zonas (`ZONES`, `zoneAt`), geometría de palas/triple/cangrejos, bloques estáticos (`staticBlocks`), generación procedural (`generateLevel`), coleccionables y comprobación de recorrido (`isSolvable`). |
| `js/sprites.js` | Todas las funciones de dibujo: fondo con paralaje, decorado, huellas, surfista, bañistas, tumbados, jugadores de palas, pelota, castillo de arena, cangrejo, estrella dorada, perro corriendo, surfista local perseguidor con su bocadillo, contenedor, monitor de surf y bocadillo. |
| `js/game.js` | Bucle `requestAnimationFrame`, estado de partida, detección de dispositivo y layout adaptable (`layout-mobile`, `touch-device`, `is-portrait`, `is-playing`), pantalla completa táctil y bloqueo de orientación, escalado/resolución del canvas, entrada (teclado, ratón y toque sobre `#stage`), botón de pausa, física/colisiones, perros que cruzan corriendo, surfista local perseguidor, recogida de estrellas, zonas, cámara, HUD, pantallas, efectos, récords en `localStorage`, sonido y render con ordenación por profundidad. |

## 4. Cómo se juega

- **Objetivo**: llegar con el surfista a `x >= GOAL_X` (10160), justo delante del contenedor.
- **Vidas**: 3 (`CONFIG.LIVES`). Al chocar con un obstáculo, bañista caminando, perro o el surfista
  local: −1 vida, +1 golpe, empujón, parpadeo de invulnerabilidad (1,8 s), sacudida de pantalla,
  destello rojo, efecto `!` y sonido de golpe.
- **Estrellas doradas**: 15–17 por recorrido (media 16,2), deterministas por semilla. Al pasar a
  menos de 24 px de una se recoge: suma al contador del HUD, crea un destello dorado y suena un
  aviso. No dan vida ni cambian las estrellas de puntuación; son estadística y objeto de récord.
- **Perros**: de vez en cuando aparece un perro corriendo de derecha a izquierda por un carril
  aleatorio de la playa (`y ∈ [PLAY_TOP+34, PLAY_BOTTOM−34]`, velocidad 300–410 px/s, algo más
  rápido al final del recorrido). El primero sale a los 3–5,5 s de empezar y los siguientes cada
  ~7–13 s (más frecuentes en el último tramo). Entra por el borde derecho de la pantalla con un
  ladrido de aviso, cruza toda la vista y desaparece por la izquierda; hay que esquivarlo como a
  cualquier obstáculo (colisión circular de radio `DOG_RADIUS = 20`). Es temporizable, así que no
  afecta a `isSolvable`.
- **Surfista local (perseguidor)**: al cruzar un tercio del recorrido de obstáculos
  (`routeProgress(x) >= LOCAL_TRIGGER_P = 1/3`, x ≈ 3927) aparece un surfista local furioso con la
  tabla levantada en alto y un bocadillo que grita «¡ONLY LOCALS!». Entra por la izquierda, detrás
  de la cámara (`camX − 70`), en un carril cercano al del jugador (±60–100 px), con un banner rojo
  «¡Aviso! ¡ONLY LOCALS! Corre y no pares» y un grito procedural. Desde ese momento **persigue al
  jugador en todo momento** (persecución 2D directa hacia su posición) a `245 + 23·p` px/s
  (≈253–268 px/s), algo más lento que el surfista corriendo (292 px/s), pero más rápido que el
  jugador cuando se desplaza en diagonal (≈206 px/s) o con `Mayús` (146 px/s); si el jugador se
  para, lo alcanza en ~2 s. Al tocarlo golpea como cualquier obstáculo (radio `LOCAL_RADIUS = 18`)
  y el empujón aleja al jugador del local; si el jugador sigue parado, el local vuelve a golpear en
  cuanto pasa la invulnerabilidad (1,8 s), así que no se puede parar: hay que seguir avanzando y
  recogiendo estrellas hasta la meta. No entra en `isSolvable` (es dinámico) y se congela durante
  el `finish`.
- **Zonas temáticas**: tres tramos según el progreso `p` entre el primer grupo y el final
  (`ZONES`): «La orilla» (`p < 0,28`), «Playa concurrida» (`0,28 ≤ p < 0,62`) y «Zona de palas»
  (`p ≥ 0,62`). Al empezar y al cruzar cada umbral aparece un banner temporal con el nombre de la
  zona y suena un aviso; la barra de progreso lleva dos marcas en los umbrales.
- **Derrota** al llegar a 0 vidas (0,65 s de cuenta atrás antes de mostrar la pantalla). Se muestra
  el % de camino recorrido.
- **Victoria** al cruzar `GOAL_X` (1,05 s de cuenta atrás con salto de celebración). Estrellas de
  puntuación: 3 si 0 golpes, 2 si 1 golpe, 1 si 2 o más.
- **Récords**: en `localStorage` (`surfllar.records.v1`) se guardan el mejor tiempo, el mínimo de
  golpes y el máximo de estrellas recogidas de las victorias. La pantalla de inicio muestra la línea
  `#records` (oculta si no hay récords); la de victoria añade una estadística «Estrellas» y la
  línea `#win-record` («Récord guardado…» en la primera victoria, «¡Nuevo récord! …» si se mejora
  tiempo, golpes o estrellas, oculta si no se mejora nada).
- **Sonido**: efectos procedurales para clic, pasos, recogida, golpe, zona, ladrido, grito del
  local, victoria y derrota. Silencio con la tecla `M` o el botón `#btn-mute` del HUD (🔊/🔇); la
  preferencia se guarda en `surfllar.muted.v1`.
- **Reintentar** tras derrota reutiliza la misma semilla (mismo recorrido). **Nuevo recorrido** y
  **Otro recorrido** (tras victoria) generan semilla aleatoria nueva.
- **Pausa**: congela la partida y el banner (no el reloj visual `anim`) y limpia la entrada,
  incluido el destino táctil. Se auto-pausa al ocultarse la pestaña.

### Controles

| Entrada | Acción |
| --- | --- |
| `WASD` / flechas | Mover en 8 direcciones (vector normalizado, velocidad 292 px/s) |
| `Mayús` | Caminar más despacio: multiplica por 0,5 la velocidad objetivo (teclado, ratón y toque) |
| Arrastrar con ratón sobre el canvas | El surfista persigue el puntero (zona muerta de 16 px, intensidad progresiva hasta 70 px de distancia); solo en `playing` |
| Tocar con el dedo (táctil) | El toque fija un destino en el mundo (coordenadas del punto tocado más `camX`, limitado a la zona jugable); el surfista camina hacia él aunque se levante el dedo y se detiene a menos de 16 px. Arrastrar el dedo actualiza el destino. Un toque nuevo sustituye el anterior; cuanto más cerca del surfista, más despacio camina (misma rampa `min(1, dist/70)`). Se dibuja un marcador circular en el destino mientras está pendiente. Se limpia al pausar, perder foco, terminar la partida o reiniciar |
| `P` / `Esc` | Alterna pausa (solo desde `playing`/`paused`) |
| `M` | Silencia / activa el sonido |
| `Enter` / `Espacio` | Inicio o victoria → nuevo recorrido; derrota → reintentar misma semilla; pausa → continuar |
| Botones | `btn-start`, `btn-win-again`, `btn-new` → `startNewRun`; `btn-resume` → `resumeGame`; `btn-retry` → `retryRun` (hacen `blur()` tras el clic); `btn-mute` alterna el silencio; `btn-pause` (visible en `.layout-mobile`) pausa si se está jugando |
| Perder foco (`blur`) | Limpia teclas, puntero y destino táctil |
| Pantalla completa (táctil) | Al empezar, reintentar, reanudar o tocar la playa en `playing`, si el puntero primario es grueso y no hay elemento en pantalla completa, se pide `requestFullscreen({ navigationUI: 'hide' })` sobre `<html>` (con fallback `webkitRequestFullscreen`); al entrar se intenta bloquear la orientación horizontal y se recalcula el layout |
| Gira a vertical (táctil) | Si el puntero primario es grueso y `innerHeight > innerWidth`, se muestra `#rotate-hint` a pantalla completa y, si se estaba jugando, se auto-pausa |

Las flechas y el espacio hacen `preventDefault`. Las teclas repetidas (`e.repeat`) solo se añaden
al conjunto de pulsadas. El primer gesto (tecla, botón, `pointerdown` en `#stage`) desbloquea el
`AudioContext`.

## 5. Mundo y coordenadas (`Surfllar.CONFIG` en `js/level.js`)

Sistema de coordenadas del mundo en píxeles lógicos (viewport 1280×720). `x` crece hacia la derecha
(avance del surfista), `y` hacia abajo; `y` de un personaje es la **y de sus pies**.

| Constante | Valor | Significado |
| --- | --- | --- |
| `VIEW_W`, `VIEW_H` | 1280, 720 | Tamaño lógico del viewport y del canvas |
| `SEA_Y` | 168 | Línea de orilla (fin del agua / inicio de arena mojada) |
| `PLAY_TOP`, `PLAY_BOTTOM` | 208, 692 | Límites verticales de los pies del surfista |
| `OB_TOP`, `OB_BOTTOM` | 252, 648 | Banda donde se colocan los obstáculos estáticos |
| `WORLD_W` | 10800 | Ancho total del mundo (límite de cámara: 10800 − 1280 = 9520) |
| `START_X`, `START_Y` | 140, 520 | Posición inicial del surfista |
| `GOAL_X` | 10160 | Meta (delante del contenedor); recorrido = 10.020 px |
| `CONTAINER` | `{ x: 10440, baseY: 612, w: 312, h: 172 }` | Contenedor SURFLLAR (base a la altura 612, techo en 440) |
| `MONITOR` | `{ x: 10316, y: 660 }` | Monitor de surf, a la izquierda del contenedor |
| `SURFER_RADIUS` | 17 | Radio de colisión del surfista |
| `LIVES` | 3 | Vidas por partida |
| `FIRST_CLUSTER_X` | 1020 | Dónde empieza el primer grupo de obstáculos |
| `END_BUFFER` | 420 | Margen sin grupos antes de la meta (`limit = GOAL_X − 420 = 9740`) |
| `CASTLE` | `{ w: 46, h: 30 }` | Caja de colisión del castillo de arena (centrada en `o.x`, `o.y`) |
| `CRAB_RADIUS` | 13 | Radio de colisión del cangrejo |
| `DOG_RADIUS` | 20 | Radio de colisión del perro que cruza corriendo |
| `LOCAL_RADIUS` | 18 | Radio de colisión del surfista local perseguidor |
| `LOCAL_TRIGGER_P` | 1/3 | Progreso del recorrido en el que aparece el surfista local (x ≈ 3927) |
| `COLLECT_RADIUS` | 24 | Radio de recogida de la estrella dorada respecto a los pies del surfista |

Zonas (`Surfllar.ZONES`, `zoneAt(p)`):

| Índice | `id` | Nombre | Rango `p` |
| --- | --- | --- | --- |
| 0 | `shore` | La orilla | `[0, 0.28)` |
| 1 | `busy` | Playa concurrida | `[0.28, 0.62)` |
| 2 | `pro` | Zona de palas | `[0.62, 1]` |

`p` es el progreso normalizado del recorrido de obstáculos:
`clamp((x − FIRST_CLUSTER_X) / (GOAL_X − END_BUFFER − FIRST_CLUSTER_X), 0, 1)` (span = 8720 px).
Los umbrales de `clusterTypes` usan `ZONES[1].from` y `ZONES[2].from`. En `game.js`,
`routeProgress(x)` calcula ese mismo valor y se usa para las zonas temáticas, la velocidad e
intervalo de los perros (y la recarga de `dogTimer`) y la velocidad del surfista local.

Banda exterior de arena: la zona `y < 252` y `y > 648` queda libre de obstáculos estáticos, lo que
garantiza corredores por arriba (orilla) y por abajo. El surfista puede moverse entre 208 y 692.

## 6. Generación procedural del recorrido (`js/level.js`)

### Semilla y RNG

- `generateLevel(seed)` crea `rng = mulberry32(seed)` y deriva `rand(a, b)` (real uniforme) y
  `pick(arr)`.
- Devuelve `{ obstacles, spawners, decor, collectibles, clusters, width, goalX, seed }`.
- Hasta **12 intentos** (`buildLevel` + `isSolvable`); en la práctica el primero suele valer
  (validación de 500 semillas: 0 fallos). Si los 12 fallaran, se devuelve el último sin comprobar.

### Decorado (no interactivo)

150 piezas repartidas por todo el mundo: `x ∈ [30, WORLD_W−30]`, `y ∈ [SEA_Y+34, 706]`,
`kind` con pesos `shell`×2, `starfish`×1, `pebble`×3, `rot ∈ [0, 2π)`, `size ∈ [0.8, 1.35]`.

### Grupos de obstáculos (clusters)

Se colocan en fila desde `firstX = 1020` hasta `limit = GOAL_X − END_BUFFER = 9740`. Para cada
grupo se calcula el progreso `p = clamp((cursor − firstX) / (limit − firstX), 0, 1) ∈ [0, 1]`,
que controla toda la rampa de dificultad (principio → final del recorrido).

Tipos y pesos según `p` (`clusterTypes(p)`):

| Tramo | `sunbathers` | `palasV` | `palasH` | `mixed` | `triple` | `sandcastles` | `crabs` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `p < 0.28` | 0.32 | 0.28 | 0.24 | — | — | 0.16 | — |
| `0.28 ≤ p < 0.62` | 0.24 | 0.22 | 0.16 | 0.14 | — | 0.10 | 0.14 |
| `p ≥ 0.62` | 0.16 | 0.20 | 0.12 | 0.16 | 0.16 | 0.06 | 0.14 |

No se repite el mismo tipo dos veces seguidas (salvo `sunbathers`): si coincide con `lastType`, se
vuelve a sortear una vez.

Forma de cada grupo (el cursor `start` es el inicio reservado del grupo):

- **`sunbathers`**: `1..maxN` tumbados en columna (`maxN = 4` si `p > 0.3`, si no 3), separados 98 px
  en `x` desde `start + 44`. `baseY ∈ [OB_TOP+22, OB_BOTTOM−22]`, cada uno con jitter `±30`
  limitado a `[OB_TOP+17, OB_BOTTOM−17]`, `flip` aleatorio, `variant 0..3`, `rot ∈ [−0.1, 0.1]`.
  `end = último_cx + 44`.
- **`sandcastles`**: 1 castillo (o 2 con probabilidad 0,45), separados 86 px en `x` desde
  `start + 40`. `baseY ∈ [OB_TOP+24, OB_BOTTOM−24]`, jitter `±26` limitado a
  `[OB_TOP+20, OB_BOTTOM−20]`, `flip` aleatorio y `variant 0..2` (color del banderín).
  Objeto `{ type: 'castle', x, y, flip, variant }`; colisión rectangular de 46×30 centrada en
  `(x, y)`. `end = último_cx + 40`.
- **`crabs`**: 2 cangrejos (o 3 con probabilidad 0,4) en filas separadas `gapY ∈ [72, 88]` px;
  `y` dentro de `[OB_TOP+22, OB_BOTTOM−22]` con jitter `±6`. `range ∈ [54, 88]` px;
  `cx = start + 52 + range` (el cluster reserva `52 + 2·range + 34` px y contiene toda la
  trayectoria). Objeto `{ type: 'crab', x: cx, y, range, phase, speed, flip }` con
  `speed = 1.15 + 0.9·p + rng()·0.45` rad/s (1,15–2,5). Se pasea en horizontal:
  `crabX(o) = o.x + sin(o.phase)·o.range`. `end = cx + range + 34`.
- **`palasV`** (pareja en vertical): `gap ∈ [148, 206]`; `x = start + 46`; centro `y` centrado en la
  banda `[OB_TOP+14+gap/2, OB_BOTTOM−14−gap/2]` para que ambos jugadores queden dentro.
  `end = px + 46`.
- **`palasH`** (pareja en horizontal): `gap ∈ [176, 228]` (en `mixed`, `[170, 220]`);
  `midX = start + gap/2 + 34`; `y ∈ [OB_TOP+20, OB_BOTTOM−20]`; `end = midX + gap/2 + 34`.
  Reserva horizontal total: `gap + 68`.
- **`mixed`**: primero una pareja de palas (vertical con probabilidad 0,5 si no salió `palasV`; si
  no, horizontal), y a continuación 1 o 2 tumbados (`rng() < 0.5`) con el mismo reparto que
  `sunbathers`, empezando en `tx = end + 48 + 44` (el primer tumbado queda 48 px después del final
  de las palas) y con separación 98.
- **`triple`**: columna de 3 jugadores de palas (`x = start + 46`) con
  `gap1, gap2 ∈ [142, 160]`; `y1 ∈ [OB_TOP+19, max(OB_TOP+19, OB_BOTTOM−19−gap1−gap2)]`, de modo
  que los tres caben en la banda. Dos pelotas, una por hueco, con fases y velocidades propias.
  `end = px + 46`.

Fases de pelota: `phase ∈ [0, 2π)`; velocidad angular `ballSpeed() = 1.85 + 1.0·p + rng()·0.55` rad/s
(más rápida al final). En `triple` se sortea una velocidad por pelota.

Si un grupo se pasara de `limit`, se deshacen sus obstáculos (`obstacles.length = obsBefore`) y se
termina la colocación.

Separación entre grupos: tras cada grupo,
`cursor = end + rand(lerp(200, 100, p), lerp(292, 152, p))` → de ~200–292 px al principio a
~100–152 px al final.

### Bañistas (spawners)

- Lista `spawners = [{ x, jitter, spawned }]`, generada de `sx = 560` hasta `sLimit = GOAL_X − 180`.
- Con `p = clamp((sx − firstX) / span, 0, 1)`:
  - `margin = round(lerp(48, 16, p))`, `minGap = round(lerp(120, 60, p))`.
  - `x = round(sx + rand(0, 70))` (redondeado antes de expulsar).
  - Bucle de expulsión (máx. 16 iteraciones): si `x` cae dentro de `(c.x1 − margin, c.x2 + margin)`
    de algún cluster, se empuja a `ceil(c.x2 + margin + 10)` y se revisa de nuevo.
  - Se acepta si `x < sLimit` y `x − último.x > minGap`; `jitter = round(rand(−12, 12))`.
  - Avance: `sx += lerp(265, 135, p) + rand(0, 105)` → más densos al final.
- En partida, cada spawner se instancia una sola vez cuando `sp.x < camX + W + 40`, y
  `x = sp.x + sp.jitter`. Los bañistas generados no son deterministas (paleta, escala, velocidad y
  fase usan `Math.random`).

### Estrellas doradas (`collectibles`)

- Lista `[{ x, y, taken: false }]`, determinista por semilla. Se coloca una candidata cada
  `rand(500, 680)` px empezando en `x = 620 + rand(0, 120)` y hasta `GOAL_X − 220`.
- Para cada hueco se intentan hasta 10 posiciones: `cx = round(x + rand(−30, 30))`,
  `cy = round(rand(PLAY_TOP + 26, PLAY_BOTTOM − 26))`. Se descarta si se acerca a menos de 16 px de
  algún bloque de `staticBlocks(obstacles)` (bloques ya inflados con el radio del surfista) o si
  sale de `[300, GOAL_X − 220]`. Resultado: 15–17 por recorrido.
- Se recogen en `game.js` con `Math.hypot(s.x − c.x, s.y − c.y) < COLLECT_RADIUS` (con prefiltro de
  `|c.x − s.x| > 80`).

### Bloques estáticos (`staticBlocks`) y comprobación de recorrido (`isSolvable`)

`staticBlocks(obstacles)` devuelve los bloques sólidos ya inflados con `R = SURFER_RADIUS = 17`:

- tumbado: `[x−39−R, x+39+R] × [y−16−R, y+16+R]`;
- castillo: `[x−23−R, x+23+R] × [y−15−R, y+15+R]`;
- jugadores de palas y triple: `[x−19−R, x+19+R] × [y−19−R, y+19+R]`.

`isSolvable(level)` garantiza que cada nivel generado tiene un camino continuo esquivando los
obstáculos **estáticos** (las pelotas, los cangrejos, los perros, el surfista local y los bañistas
se pueden temporizar). Modelo conservador por intervalos de `y` alcanzables:

- Avance en pasos de `STEP = 10` px. En cada paso, el intervalo alcanzable se dilata `shift` px
  arriba y abajo (se asume `|vy| ≤ vx`, es decir, en `dx` px se puede subir/bajar como mucho `dx`),
  se recorta a `[PLAY_TOP, PLAY_BOTTOM]`, se fusiona y se le restan los bloques activos en `nx`
  (`x1 < nx < x2`). Si no queda intervalo, el nivel es inválido.
- Al final exige algún intervalo con ancho `> MIN_WIDTH = 6` px.

## 7. Obstáculos, colisiones y daño

### Geometría (`js/level.js`)

- `palasPlayers(o)`: devuelve los 2 jugadores. En vertical: `(o.x, o.y ∓ gap/2)` (el de abajo de
  espaldas); en horizontal: `(o.x ∓ gap/2, o.y)` (el de la derecha con `flip: −1`). Cada uno con
  `swingOffset` 0 y 1.7 para desfasar la animación.
- `palasBall(o)`: `s = 0.5 − 0.5·cos(phase)` recorre la pelota entre ambos jugadores y
  `h = |sin(phase)|·22` es la altura visual sobre el suelo. Devuelve `{ x, y, h }` (en vertical varía
  `y`; en horizontal varía `x`).
- `triplePlayers(o)`: 3 jugadores en `o.x` con `y = o.y`, `o.y + gap1`, `o.y + gap1 + gap2`.
  `swingOffset` 0, 1.1, 2.2; el de abajo de espaldas. `o.y` es la y del jugador de arriba.
- `tripleBalls(o)`: dos pelotas entre los jugadores 0–1 y 1–2, con `phase1`/`phase2`, misma fórmula
  de altura `h`.
- `crabX(o)`: `o.x + Math.sin(o.phase) * o.range`, posición horizontal actual del cangrejo.

### Colisiones (en `js/game.js`, solo con `mode === 'playing'`, `!finish` e `invuln <= 0`)

| Elemento | Prueba |
| --- | --- |
| Tumbado | `circleRect(s.x, s.y, 17, o.x−39, o.y−16, 78, 32)` |
| Castillo de arena | `circleRect(s.x, s.y, 17, o.x−23, o.y−15, 46, 30)` |
| Cangrejo | `circleCircle(s.x, s.y, 17, crabX(o), o.y, 13)` |
| Jugador de palas / triple | `circleCircle(s.x, s.y, 17, pl.x, pl.y, 19)` |
| Pelota de palas / triple | `circleCircle(s.x, s.y, 17, ball.x, ball.y, 11)` — se usa la `y` del suelo; `ball.h` es solo visual |
| Bañista | `circleCircle(s.x, s.y, 17, b.x, b.y, 15·scale)` solo si `b.state === 'walk'` |
| Perro | `circleCircle(s.x, s.y, 17, d.x, d.y, 20)` — se comprueba tras los bañistas; el perro sigue corriendo aunque golpee |
| Surfista local | `circleCircle(s.x, s.y, 17, L.x, L.y, 18)` — se comprueba tras los perros; sigue persiguiendo aunque golpee |

Los obstáculos estáticos con `|o.x − s.x| > 320` se saltan en la detección (los cangrejos tienen
`range ≤ 88`, así que nunca se descartan por error). Se comprueban primero los obstáculos estáticos,
luego los bañistas, los perros y por último el surfista local; el primer impacto gana. Las
colisiones se evalúan antes que la meta: un golpe mortal en el mismo fotograma que la llegada
prevalece.

### Golpe (`hitSurfer(sx, sy)`)

- `lives−−`, `hits++`, `invuln = 1.8`, `shake = 13`, `flash = 1`.
- Empuje en dirección opuesta al punto de impacto: `v = 430 px/s` en `(s.x−sx, s.y−sy)` normalizado
  (si la distancia es < 1, hacia la izquierda).
- Efectos: `bang` (signo `!` rojo con borde blanco en `(sx, sy−54)`, sube 20 px y se desvanece en
  0,85 s), `ring` (anel coral en el surfista, 0,45 s) y sonido `hit`.
- Si `lives <= 0` y no hay `finish`: `finish = { type: 'lose', delay: 0.65 }` y se reduce la
  velocidad del empuje al 40 %.
- `updateHud(true)`.

### Meta y recogida

- Estrellas: tras las colisiones, si `!finish`, cada estrella no recogida a menos de
  `COLLECT_RADIUS` se marca `taken = true`, `collected++`, efecto `sparkle` (estrella de 8 puntas que
  crece y se desvanece, 0,55 s), sonido `pickup` y `updateHud(true)`.
- Si `!finish && s.x >= GOAL_X`: `finish = { type: 'win', delay: 1.05 }` y `ring` dorado
  (`color: '#ffd23f'`) en el surfista. Durante `finish`: `playing` es falso, el cronómetro se detiene,
  la entrada se ignora, el surfista frena (damp 8), el local se congela y, si es victoria, el
  surfista da saltitos (`translate(0, −|sin(anim·9)|·9)`).

## 8. Personajes y arte (`js/sprites.js`)

Todo se dibuja con primitivas Canvas 2D; la paleta global: coral `#ff5f4a`/`#ff6f52`, amarillo
`#ffd23f`, turquesa `#178f9d`/`#16a394`, azul marino `#0b3550`/`#0f3b57`, arena `#f1d49a`.

### API (`Surfllar.sprites`)

| Función | Descripción |
| --- | --- |
| `drawBackground(ctx, camX, t)` | Mar degradado (0..SEA_Y), 5 crestas de olas con paralaje `0.25 + 0.12·k`, arena degradada, textura de motas cacheada (256×256, 260 puntos, RNG fijo 90210, paralaje por `camX % 256`), banda de arena mojada (74 px) y espuma de 3 capas con paralaje 0.65 animada con `t`. |
| `drawDecor(ctx, d)` | Concha, estrella de mar o piedra según `d.kind`, con `rot` y `size`. |
| `drawFootprint(ctx, fp)` | Elipse marrón que se desvanece con `fp.life / fp.max`. |
| `drawSurfer(ctx, s)` | Surfista: sombra, tabla coral con franja crema y quilla bajo el brazo, neopreno azul marino con franja coral en el pecho, piernas/brazos con balanceo (`walkPhase`), cabeza con pelo, gafas de sol y sonrisa; de espaldas (`facing === 'up'`) muestra pelo y orejas; `facing === 'left'` espeja con `scale(-1, 1)`. |
| `drawBanista(ctx, b, t)` | Bañista de espaldas caminando hacia el agua. 5 paletas (`SWIMMERS`), algunas con flotador y/o melena larga (paletas impares). En `state === 'swim'` dibuja ondas en la orilla y aplica `alpha = 1 − fade`. |
| `drawTumbado(ctx, o)` | Tumbado sobre toalla de 88×44 con rayas y flecos; 4 paletas (`TOWELS`) según `variant`, `flip` espeja, `rot` inclina. |
| `drawPaddlePlayer(ctx, pl, palette, t, swingOffset)` | Jugador de palas con gorra, visera, gafas de sol, camiseta con dorsal `7` (contra-espejado con `ctx.scale(pl.flip, 1)` para que no salga al revés), pala con agujeros y balanceo. 4 paletas (`PADDLES`); `pl.back` dibuja la espalda (pelo y gorra sin cara). |
| `drawPalasBall(ctx, ball)` | Pelota amarillo-verde `#d7ee3f` con costuras blancas, elevada `24 + ball.h` px sobre `(ball.x, ball.y)`; la sombra se encoge con la altura. |
| `drawCastle(ctx, o, t)` | Castillo de arena: dos torres laterales con almenas, cuerpo central y torre del homenaje, puerta en arco, ventanitas, granitos y banderín ondeante (coral, turquesa o amarillo según `variant`). `flip` espeja. |
| `drawCrab(ctx, o, x, t)` | Cangrejo rojo `#e2543a` en `(x, o.y)`: patas que se mueven con `sin(phase·7)`, pinzas que abren/cierran con `sin(phase·5)`, caparazón con brillo, ojos saltones blancos con pupila y sombra. Mira hacia donde se desplaza según el signo de `cos(phase)`. |
| `drawCollectible(ctx, c, t)` | Estrella de mar dorada flotante (`c.y − 18` con vaivén): halo radial pulsante, estrella de 5 puntas `#ffd23f` con borde `#e09a12`, núcleo `#fff2b8` y centro coral; sombra en el suelo. No dibuja nada si `c.taken`. |
| `drawDog(ctx, d, t)` | Perro corriendo hacia la izquierda sobre `(d.x, d.y)`: sombra, rabo con vaivén (`d.phase`), patas alternas, cuerpo con barriga y mancha, collar con chapa, cabeza con oreja colgante, hocico, ojo, nariz y lengua fuera. 4 paletas (`DOG_COLORS`) según `variant`; rebote de zancada con `abs(sin(phase))`. |
| `drawLocal(ctx, l, t)` | Surfista local perseguidor: sombra, piernas con chanclas, pantalón azul con franja amarilla, torso con camiseta de tirantes verde, brazo libre, brazo alzado sujetando una tabla amarilla con punta turquesa y raya crema (rotada y con vaivén), cabeza con pelo al viento, bandana coral, cejas enfadadas, ojos, boca abierta gritando y barba incipiente. Se espeja con `l.face`; encima dibuja un bocadillo blanco con borde coral que tiembla y dice «¡ONLY LOCALS!» con la cola apuntando a la boca. |
| `drawContainer(ctx, c, t)` | Contenedor teal con marco oscuro, chapa corrugada, junta y barras de puerta a la derecha, rótulo blanco `SURFLLAR` (Arial Black 900 50px, `maxWidth 226`, en `x−34`, `top + h·0.43`), dos olas blancas decorativas, banderín amarillo ondulante en el techo y tabla de surf apoyada en el lateral derecho (`x = left + w + 14`, `baseY − 58`, rotada 0.16 rad, crema con punta coral y cola turquesa). |
| `drawMonitor(ctx, x, y, t)` | Monitor de surf descrito abajo. |
| `drawMonitorBubble(ctx, mx, my, t)` | Bocadillo descrito abajo. |

### Monitor de surf (`drawMonitor`)

Se dibuja en `(MONITOR.x, MONITOR.y)` espejado (`scale(-1, 1)`) para mirar hacia la izquierda (por
donde llega el surfista). Elementos:

- Piel `#c98a5b` / sombra `#ad7145`; pelo `#38261b` con brillos `#775a3d`; barba `#1d140e`.
- Piernas con chanclas coral de tiras amarillas; pantalón de baño turquesa `#1c8f96` con franja
  amarilla; camiseta de tirantes amarilla `#ffc93c` con ola turquesa impresa; escote y collar con
  diente de tiburón.
- Cabeza en `(0, −82)` de 11×11,6 con orejas; barba poblada con sonrisa de dientes visibles
  (`roundRectPath(-4.4, headY+6.4, 8.8, 3.4, 1.7)`) y bigote; nariz; gafas de sol oscuras con
  puente, patillas y reflejos; pelo en la coronilla con 5 bultos de rastas.
- Rastas largas: 4 mechones traseros y 4 laterales con vaivén sinusoidal (`t·1.9`), brillo por
  mechón y 4 abalorios decorativos (coral, amarillo, turquesa, coral).
- Brazo relajado con mano en la cadera y brazo que **saluda**: hombro `(12, −65)`, codo `(24, −68)`,
  ángulo `−0.25 + sin(t·7)·0.42`, mano abierta con 3 dedos.

### Bocadillo (`drawMonitorBubble`)

- Caja blanca `#fffdf6` de 286×48 con borde `#0b3550` y esquinas redondeadas, centrada en
  `cx = MONITOR.x − 6`; `by = MONITOR.y − 96 − 48 − 88 + sin(t·2.4)·2` (flota suavemente).
- Se coloca **por encima del rótulo del contenedor** para no tapar `SURFLLAR`; la cola (triángulo)
  apunta a la mano levantada del monitor: de `(mx−26, bottom)` a `(mx−44, my−122)` a `(mx−2, bottom)`.
- Texto `¡Bienvenido a SURFLLAR!` en negrita 900 22px azul marino, `maxWidth bw − 28`.
- Se muestra cuando `s.x > GOAL_X − 660` (aproximación al contenedor) o durante el `finish` de
  victoria; en el orden de dibujo va justo después del monitor (`y = MONITOR.y + 0.5`).

## 9. Bucle de juego y estado (`js/game.js`)

### Canvas y escalado

- Canvas lógico 1280×720. La resolución física se adapta al tamaño mostrado con
  `setCanvasResolution(cssWidth)`: `dpr = min(devicePixelRatio, 2)`, backing máximo `1280·2`; en
  escritorio se usa `W·dpr` y en modo móvil `round(cw·dpr)`, donde `cw` es el ancho CSS del lienzo
  visible. `renderSX = canvas.width / W` y `renderSY = canvas.height / H`; cada render hace
  `ctx.setTransform(renderSX, 0, 0, renderSY, 0, 0)` y `clearRect(0, 0, W, H)`, de modo que toda la
  lógica trabaja en píxeles lógicos y en móvil no se malgasta resolución.
- Modo escritorio (sin `.layout-mobile`): `#stage` está centrado con `position: absolute` y se escala
  con `transform: translate(-50%, -50%) scale(min(innerWidth/1280, innerHeight/720))` en `resize()`.
- Modo adaptable: se activa `html.layout-mobile` cuando el puntero primario es grueso
  (`matchMedia('(pointer: coarse)')`, que añade `touch-device`) o la ventana es pequeña
  (`innerWidth <= 900` o `innerHeight <= 560`). `#stage` pasa a `position: fixed` a pantalla
  completa (`100dvh`), sin transformación; `#game` se centra con aspecto 16:9 (`contain`) fijando
  `width/height/left/top` en `resize()`. HUD y pantallas usan píxeles CSS normales (no
  escalados). `html.is-portrait` (solo táctil y vertical) muestra `#rotate-hint`; `html.is-playing`
  (lo alterna `showScreen(null)`) pone `touch-action: none` en `#stage` para que el toque no
  cancele el gesto; con pantallas visibles las tarjetas pueden hacer scroll (`touch-action: pan-y`,
  `overflow-y: auto`, `-webkit-overflow-scrolling: touch`).
- `resize()` escucha `resize`, `orientationchange` (retardado 120 y 350 ms), `visualViewport.resize`
  y cambios de `(pointer: coarse)`. Si se está jugando en táctil vertical, llama a `pauseGame()`.
- Pantalla completa táctil: `requestGameFullscreen()` se llama desde `startNewRun()`, `retryRun()`,
  `resumeGame()` y `pointerdown` sobre `#stage` en `playing` (siempre dentro de un gesto). Solo
  actúa si `isCoarsePointer()` y no hay `fullscreenElement`; pide `requestFullscreen({ navigationUI:
  'hide' })` sobre `document.documentElement` (fallback `webkitRequestFullscreen`) y traga rechazos
  con `catch`. En `fullscreenchange`/`webkitfullscreenchange` se llama a `lockLandscape()`
  (`screen.orientation.lock('landscape')` con `catch`) y a `resize()`, de modo que en móvil se
  ocultan la barra del navegador y el sistema y se aprovecha toda la pantalla en horizontal.
- Bucle: `requestAnimationFrame`; `dt = min((now − last)/1000, 1/30)`.

### Estado (`game`)

| Campo | Tipo / valor | Uso |
| --- | --- | --- |
| `mode` | `'start' \| 'playing' \| 'paused' \| 'win' \| 'lose'` | Máquina de estados |
| `seed` | entero | Semilla de la partida actual (se reutiliza en `retryRun`) |
| `level` | objeto de `generateLevel` | Obstáculos, spawners, decorado, coleccionables, clusters |
| `surfer` | `{ x, y, vx, vy, facing, walkPhase, moving, invuln }` | `facing`: `'left' \| 'right' \| 'up' \| 'down'` |
| `banistas` | array | Bañistas instanciados |
| `dogs` | array | Perros activos `{ x, y, speed, phase, variant }` que cruzan la playa hacia la izquierda |
| `dogTimer` | número | Segundos hasta el próximo perro (solo corre en `playing`) |
| `local` | `null \| { x, y, face, phase, speed }` | Surfista local perseguidor; `null` hasta cruzar un tercio del recorrido |
| `fx` | array | Efectos `bang`, `ring` y `sparkle` |
| `footprints` | array (máx. 110) | Huellas, vida 3 s |
| `camX` | número | Cámara horizontal |
| `anim` | número | Reloj visual; avanza siempre salvo en pausa |
| `time` | número | Cronómetro de la partida; solo avanza en `playing` sin `finish` |
| `lives`, `hits` | enteros | Vidas restantes y golpes recibidos |
| `collected` | entero | Estrellas doradas recogidas en la partida |
| `zone` | 0..2 | Última zona temática alcanzada |
| `bannerTimer` | número | Segundos que queda el banner en pantalla (solo corre en `playing`) |
| `records` | `{ bestTime, bestHits, bestCollect }` | Récords cargados de `localStorage` al arrancar |
| `shake`, `flash` | números | Intensidad de sacudida y viñeta roja |
| `finish` | `null \| { type, delay }` | Cuenta atrás de fin de partida |
| `stepTimer`, `stepSide` | número, ±1 | Cadencia (0,16 s) y pie alterno de huellas |

### Transiciones

- Arranque: `buildZoneTicks()`, `updateMuteUi()`, `newRun(randomSeed())`, `mode = 'start'`,
  `updateRecordsUi()`, `showScreen('start')` (el nivel generado se ve de fondo tras la tarjeta).
  `startNewRun()` genera otra semilla nueva y lanza el banner «Zona 1 · La orilla».
- `startNewRun()` / `retryRun()`: `resetInput()`, `newRun(...)`, `mode = 'playing'`, ocultan pantallas,
  `showZoneBanner(0)`.
- `newRun(seed)` regenera `level`, crea un `surfer` nuevo en `(START_X, START_Y)`, vacía
  `banistas`, `dogs`, `fx` y `footprints`, fija `dogTimer = 3 + Math.random()·2.5`, `local = null`,
  `camX = 0`, `time = 0`, `lives = CFG.LIVES`, `hits = 0`, `collected = 0`, `zone = 0`,
  `shake = 0`, `flash = 0`, `finish = null`, `stepTimer = 0`, `stepSide = 1`, conserva `records`
  entre partidas, oculta el banner y refresca el HUD.
- `pauseGame()` solo desde `playing`; `resumeGame()` solo desde `paused`. Ambos limpian entrada.
- `endRun(type)` pone `mode = 'win' | 'lose'`, rellena estrellas/estadísticas/mensajes, actualiza
  récords si es victoria, reproduce el sonido correspondiente y muestra la pantalla.
- `showScreen(name)` también alterna `html.is-playing` (`name === null`), que en modo móvil controla
  si `#stage` captura los gestos táctiles (`touch-action: none`) o deja hacer scroll a las tarjetas.

### Orden de `update(dt)`

1. Si no está en pausa, `anim += dt`. Si `mode !== 'playing'`, salir.
2. `playing = !game.finish`; si `playing`, `time += dt`; si `bannerTimer > 0`, decrecerlo y quitar la
   clase `show` del banner al agotarse.
3. Entrada (solo si `playing`): teclas normalizadas (`WASD`/flechas) o, si no hay teclas, destino
   táctil (`pointer.mode === 'touch'`, objetivo fijo en el mundo `pointer.tx`, `pointer.ty`) o
   arrastre de ratón (`pointer.mode === 'drag'`, objetivo `pointer.x + camX`, `pointer.y`; zona
   muerta 16 px; magnitud `min(1, dist/70)`). Si `shift` está pulsada, el vector de entrada se
   multiplica por `SLOW_FACTOR = 0.5`.
4. Movimiento: `vx, vy` tienden con `damp(..., 12, dt)` a la entrada `· SPEED` (292 px/s) o a 0 si
   `!playing` (damp 8). `x` se limita a `[56, GOAL_X + 40]`, `y` a `[PLAY_TOP, PLAY_BOTTOM]`.
5. Animación del surfista: `moving = |v| > 22`; `walkPhase += dt·(4.4 + (|v|/SPEED)·8.2)`; orientación
   (si `|vx| > 30` y `|vx| ≥ |vy|·0.75` → izquierda/derecha; si no, según `vy` arriba/abajo);
   huellas cada 0,16 s alternando pie (`x ± 5`, `y + 1.5`, `rot ± 0.28`) con sonido de paso;
   `invuln` decrece.
6. Cámara: `camX → clamp(s.x − 1280·0.34, 0, 10800 − 1280)` con `damp(..., 7, dt)`.
7. Zona temática: con `routeProgress(s.x)`, si `zoneAt(p) > game.zone`, actualiza `zone`, muestra el
   banner y suena `zone`.
8. Spawners: instanciar cuando `sp.x < camX + 1280 + 40`. Bañistas: avanzan hacia arriba a
   `speed ∈ [56, 82]` px/s desde `y = 764`; al llegar a `y <= SEA_Y + 12` pasan a `swim` (bajan a
   `speed·0.38` y `fade += dt/1.15`, se eliminan al llegar a 1). `palette 0..4`, `scale ∈ [0.86, 1.06]`,
   `phaseSpeed ∈ [7, 9]`.
9. Perros: si `playing`, `dogTimer -= dt`; al llegar a 0, `spawnDog()` y se recarga con
   `lerp(10.5, 7.0, p) + Math.random()·2.5` (`p = routeProgress(s.x)`). `spawnDog()` crea el perro en
   `x = camX + 1280 + 70`, `y = PLAY_TOP + 34 + Math.random()·(PLAY_BOTTOM − PLAY_TOP − 68)`,
   `speed = 300 + 60·p + Math.random()·50`, `phase` aleatoria y `variant 0..3`, y reproduce `bark`.
   Todos los perros (también con `finish`) avanzan `x -= speed·dt`, `phase += dt·13` y se eliminan al
   salir por `x < camX − 90`.
10. Surfista local: si `playing`, `!local` y `routeProgress(s.x) >= LOCAL_TRIGGER_P`, `spawnLocal()`
    crea `local` en `x = camX − 70`, `y = clamp(s.y ± (60 + Math.random()·40), PLAY_TOP + 10, PLAY_BOTTOM − 10)`
    (lado aleatorio), `face: 1`, `phase: 0`, `speed: 0`, muestra el banner rojo (`showChaserBanner()`)
    y suena `shout`. Mientras exista: `dx = s.x − L.x`, `dy = s.y − L.y`, `dist = hypot(dx, dy)`;
    `face` mira hacia el jugador si `|dx| > 4`; si `playing`, `L.speed` tiende con `damp(..., 4, dt)` a
    `LOCAL_BASE_SPEED + LOCAL_RAMP_SPEED·routeProgress(s.x)` (`245 + 23·p`), avanza hacia el jugador
    `min(dist, L.speed·dt)` px (sin sobrepasarlo), con `x` limitada a `[56, GOAL_X + 40]` e `y` a
    `[PLAY_TOP, PLAY_BOTTOM]`, y `phase += dt·(5 + (speed/260)·8)`. Con `finish` se congela.
11. Fases de pelota y cangrejos: `palas.phase += speed·dt`; `triple.phase1/phase2 += speed1/speed2·dt`;
    `crab.phase += speed·dt`.
12. Colisiones (si `playing` e `invuln <= 0`) y `hitSurfer` si hay impacto.
13. Recogida de estrellas (si `playing` y `!finish`).
14. Meta: si `!finish && s.x >= GOAL_X` → `finish` de victoria.
15. Si hay `finish`, decrementar `delay`; al agotarse, limpiar y llamar a `endRun(type)`.
16. Decaer `shake` (42/s), `flash` (2.4/s), vidas de `fx` y huellas; `updateHud(false)`.

### Render

1. `ctx.setTransform(renderSX, 0, 0, renderSY, …)`, limpiar; calcular desplazamiento aleatorio de sacudida
   (`±shake`, `±shake·0.7`) y trasladar.
2. Fondo en espacio de pantalla (recibe `camX` y `anim` para el paralaje).
3. Trasladar `-camX` al mundo. Si `pointer.mode === 'touch'`, no hay `finish` y el destino está a
   más de 16 px del surfista, dibujar el marcador del destino (anillo crema pulsante de 16×9 px y
   punto coral de radio 4 en `pointer.tx, pointer.ty`). Dibujar huellas y decorado con descarte por
   viewport (`x0 = camX − 120`, `x1 = camX + 1280 + 120`).
4. Construir `items` y ordenarlos por `y` de los pies (orden de profundidad):
   - tumbados (`y = o.y`); castillos (`castle`); cangrejos (`crab`, con `x = crabX(o)`);
   - palas: dos `p1`/`p2` y la pelota (`ballpos`, `y = ball.y`);
   - triple: tres `tpp` (`palette + i`) y dos `ballpos`;
   - estrellas doradas no recogidas (`collectible`);
   - perros (`dog`, `y = d.y`);
   - bañistas (`y = b.y`);
   - surfista en `y = s.y + 0.01` (parpadea con `alpha = 0.42 + 0.4·|sin(anim·20)|` si `invuln > 0`;
     salta si `finish` es victoria);
   - surfista local (`local`, `y = game.local.y`) si existe y su `x` cae en
     `[camX − 200, camX + 1280 + 200]`;
   - contenedor (`y = baseY`), monitor (`y = MONITOR.y`), bocadillo (`y = MONITOR.y + 0.5`) si toca.
   Descarte horizontal: tumbados y castillos fuera de `[x0, x1]`; cangrejos fuera de
   `[x0 − 100, x1 + 100]`; palas/triple fuera de `[x0 − 140, x1 + 140]`; estrellas fuera de
   `[x0, x1]`; perros fuera de `[camX − 80, camX + 1280 + 80]`; bañistas fuera de
   `[camX − 40, camX + 1280 + 40]` o `y` fuera de `[−40, H + 60]`.
5. Efectos `fx` encima de todo: `bang` (signo `!` que sube y se desvanece), `ring` (elipse
   expandiéndose, `r = (1−k)·34 + 6`, `ry = r·0.55`, alpha `k·0.85`, color `f.color || '#ff5f4a'`) y
   `sparkle` (estrella dorada de 8 puntas, `rr = (1−k)·16 + 8`, alpha `min(1, k·1.2)`).
6. Volver al espacio de pantalla y, si `flash > 0.01`, pintar viñeta radial roja
   (`rgba(255,70,45, 0.45·flash)` en el borde).

### HUD, banner, entrada táctil y pantallas (DOM)

- `updateHud(force)` con caché (`lives`, `collect`/`total`, texto de tiempo, progreso):
  - `#lives`: 3 `<span class="heart">♥</span>`, los perdidos con clase `lost`.
  - `#collect`: texto `N/total` de estrellas recogidas; icono `★` dorado en `.collect-ico`.
  - `#timer`: formato `m:ss.d` (ej. `0:00.0`), `font-variant-numeric: tabular-nums`.
  - `#progress-fill` (ancho %) y `#progress-marker` (left %) con
    `prog = clamp((s.x − START_X) / (GOAL_X − START_X), 0, 1)`. A la derecha, etiqueta `SURFLLAR`.
    `buildZoneTicks()` añade dos `.progress-zone` dentro de `.progress-track`, calculadas a partir
    de `CFG` y `ZONES` (≈ 33,15 % y 62,74 %).
  - `#btn-mute` (`updateMuteUi()`): muestra 🔊 o 🔇, clase `muted`, `aria-label` y `title`; alterna
    con clic o con `M`.
  - `#btn-pause` (⏸): oculto en escritorio; visible en `.layout-mobile`; pausa la partida si
    `mode === 'playing'`.
- `showScreen(name | null)`: alterna `.hidden` en `#screen-start`, `#screen-pause`, `#screen-win`,
  `#screen-lose` y `html.is-playing`. `#hud`, `#hint` y `#zone-banner` quedan debajo de
  `#overlay`; `#rotate-hint` queda por encima de todo.
- Banner `#zone-banner`: `showZoneBanner(i)` (sin clase `danger`) escribe
  `<span class="zone-num">Zona N</span>Nombre`; `showChaserBanner()` añade la clase `danger` (fondo
  rojo) y escribe `<span class="zone-num">¡Aviso!</span>¡ONLY LOCALS! Corre y no pares`. Ambos
  reinician la animación CSS `zone-pop` (2,7 s) con la clase `show` y fijan `bannerTimer = 2.75`;
  `hideZoneBanner()` quita `show` y `danger` al reiniciar partida.
- Control táctil: no hay joystick DOM. Los listeners de puntero (`pointerdown`, `pointermove`,
  `pointerup`, `pointercancel`) están en `#stage` (no en el canvas) y usan `canvasPos(ev)` para
  convertir el toque a coordenadas lógicas del lienzo 16:9; `touchTarget(ev)` clampa el punto al
  canvas, le suma `camX` y lo limita a `[56, GOAL_X + 40] × [PLAY_TOP, PLAY_BOTTOM]`. El destino se
  guarda en el mundo (`pointer.tx`, `pointer.ty`), así que no se desplaza al mover la cámara. Los
  `pointerdown` sobre botones se ignoran con `closest('button')`. `resetInput()` limpia el destino.
- Pantalla de inicio (`#screen-start`): logo `SURFLLAR`, texto de objetivo (menciona al surfista
  local), leyenda de 6 puntos (bañistas; palas con pelota; tumbados; perros corriendo, castillos y
  cangrejos; estrellas doradas; 3 vidas a lo ancho), línea de récords `#records`, controles
  (`WASD`/flechas, `Mayús` despacio, `P` pausa, `M` sonido; ratón arrastrando o tocar el destino),
  botón `¡A caminar! ▶` (`#btn-start`) y nota de `Enter`/`Espacio`. En `.touch-device` los textos de
  teclado/ratón se sustituyen por los de táctil (`.desktop-only` / `.touch-only`), igual que en la
  pista `#hint` y en las notas de pausa, victoria y derrota. En móvil horizontal y poca altura
  (`orientation: landscape` y `max-height: 560px`) la tarjeta de inicio se reorganiza en dos
  columnas (logo/objetivo/botón a la izquierda; leyenda/controles a la derecha).
- Pausa (`#screen-pause`): «Tómate un respiro» / «Pausa» / «La playa sigue ahí cuando quieras.» /
  botón `Seguir jugando` (`#btn-resume`).
- Victoria (`#screen-win`): «¡Lo has conseguido!» / «¡Llegaste a SURFLLAR!» / línea
  `.welcome-line` «Tu monitor de surf te da la bienvenida» / `#win-stars` / estadísticas
  `#win-time`, `#win-hits` («1 golpe» o «N golpes»), `#win-collect` («N/total» estrellas) /
  `#win-msg` (3★ «¡Paseo impecable, ni un solo encontronazo!», 2★ «¡Buen paseo! Solo un despiste por
  el camino.», 1★ «Lo importante es llegar… ¡y has llegado!») / `#win-record` / botón
  `Otro recorrido` (`#btn-win-again`).
- Derrota (`#screen-lose`): «Fin del paseo» / «¡Menudo revolcón!» / `#lose-progress` (% de camino) /
  `#lose-msg` (≥70 % «¡Estabas casi llegando al contenedor!», ≥35 % «Buen avance, pero la playa se
  te ha puesto difícil.», si no «La orilla estaba llena de gente… ¡prueba otra vez!») / botones
  `Reintentar` (`#btn-retry`, misma semilla) y `Nuevo recorrido` (`#btn-new`).
- `#hint`: píldora inferior «Muévete con WASD o ← ↑ ↓ → · Mayús despacio · P pausa».
- `#hud` ya no lleva `aria-hidden` para que el botón de silencio sea accesible.

## 10. Audio, récords, control táctil y zonas (detalle)

### `js/audio.js` (`Surfllar.audio`)

- API: `unlock()`, `play(name)`, `isMuted()`, `setMuted(bool)`, `toggle()`.
- `unlock()` crea un único `AudioContext` (+ ganancia maestra 0,5) si no existe y lo reanuda si está
  suspendido; no hace nada si el navegador no soporta WebAudio. Se llama desde cualquier `keydown`
  no repetido, clics de botones (incluidos `#btn-mute` y `#btn-pause`) y `pointerdown` en `#stage`.
- `play(name)` es un no-op si está silenciado o no hay contexto; todo va en `try/catch`. Sonidos:
  `click` (tono 620→880 Hz), `step` (ruido filtrado muy suave), `pickup` (dos tonos 784→1175 Hz),
  `hit` (diente de sierra 170→60 Hz + ruido), `zone` (dos tonos 523→784 Hz), `bark` (dos ladridos
  cortos de onda cuadrada, ~300→190 Hz y ~260→170 Hz), `shout` (dos tonos graves de sierra
  196→130 Hz y 165→105 Hz + ruido), `win` (arpegio C5-E5-G5-C6), `lose` (descendente G4-E4-C4).
- Silencio en `localStorage` bajo `surfllar.muted.v1` (`'1'` silenciado, `'0'` activo), con
  `try/catch`.
- Momentos que reproducen sonido: clic en botones y atajos de inicio/pausa, paso al dejar huella,
  golpe en `hitSurfer`, recogida de estrella, cambio de zona, ladrido al aparecer un perro, grito al
  aparecer el surfista local, recogida de meta (`win`) y derrota (`lose`).

### Récords (`localStorage`)

- Clave `surfllar.records.v1` con JSON `{ bestTime, bestHits, bestCollect }` (nulos si no hay).
  `loadRecords()` valida tipos numéricos y `saveRecords()` guarda, ambos con `try/catch`.
- Al ganar (`endRun('win')`): se calcula `improvedTime` (tiempo menor), `improvedHits` (menos golpes)
  e `improvedCollect` (más estrellas) frente a los récords; se actualizan los campos mejorados y se
  guarda. Primera victoria (`wasEmpty`): «Récord guardado · tiempo · golpes · estrellas». Si se
  mejora algo: «¡Nuevo récord! …» con los campos mejorados. Si no: `#win-record` oculto.
- `updateRecordsUi()` pinta en `#records` «Tus récords · Mejor tiempo … · Menos golpes: … · ★ N»
  (oculto si no hay ningún récord) y se refresca al arrancar y tras cada victoria.

### Control táctil y Mayús

- Constantes en `game.js`: `SLOW_FACTOR = 0.5`.
- Objeto `pointer = { down, x, y, mode, id, tx, ty }`. `mode` es `'touch'` para
  `pointerType === 'touch'` (destino en el mundo en `tx, ty`), `'drag'` para ratón/lápiz mientras
  está pulsado (coordenadas lógicas del canvas en `x, y`) y `null` si no hay entrada. Solo se
  atiende un puntero a la vez (`pointer.id`); los eventos de otros punteros se ignoran.
- En táctil, `pointerdown` fija el destino con `touchTarget(ev)`, `pointermove` lo actualiza si se
  arrastra el dedo y `pointerup`/`pointercancel` solo sueltan el puntero: el modo `'touch'` y el
  destino siguen activos para que el surfista llegue aunque se levante el dedo. Un nuevo toque
  sustituye el destino; `pointer.down` sigue indicando si hay un dedo apoyado.
- El surfista camina hacia el destino con la misma rampa que el ratón: se para si la distancia es
  ≤ 16 px y la velocidad crece con la distancia hasta 70 px (`mag = min(1, dist/70)`). El marcador
  del destino se dibuja en el canvas (no es DOM).
- `resetInput()` (usado en pausa, reanudar, fin de partida, `blur` y cambios de pantalla) limpia
  `keys` y el puntero, incluido el destino táctil.
- `Shift` (cualquiera de los dos) se registra como `'shift'` en `keys` y multiplica por 0,5 el
  vector de entrada, venga de teclado, ratón o toque; la animación de paso se escala sola porque
  depende de la velocidad real.

### Zonas temáticas

- `ZONES` en `level.js` define los tres tramos y sus umbrales; `clusterTypes` los reutiliza, de modo
  que la temática (qué obstáculos aparecen) y el banner van sincronizados.
- En partida el tramo se recalcula con `routeProgress(s.x)` en cada `update`; nunca retrocede
  (`zi > game.zone`) y cada salto dispara banner + sonido `zone`. El primer tramo se anuncia al
  empezar (`showZoneBanner(0)`), sin sonido adicional.

## 11. APIs exportadas

- `Surfllar.utils`: `clamp`, `lerp`, `damp(current, target, smoothing, dt)`, `mulberry32(seed)`,
  `circleCircle`, `circleRect(cx, cy, cr, rx, ry, rw, rh)`, `roundRectPath(ctx, x, y, w, h, r)`.
- `Surfllar.audio`: `unlock`, `play`, `isMuted`, `setMuted`, `toggle`.
- `Surfllar` (desde `level.js`): `CONFIG`, `ZONES`, `zoneAt(p)`, `generateLevel(seed)`,
  `isSolvable(level)`, `staticBlocks(obstacles)`, `crabX(o)`, `palasPlayers(o)`, `palasBall(o)`,
  `triplePlayers(o)`, `tripleBalls(o)`.
- `Surfllar.sprites`: `drawBackground`, `drawDecor`, `drawFootprint`, `drawSurfer`, `drawBanista`,
  `drawTumbado`, `drawPaddlePlayer`, `drawPalasBall`, `drawCastle`, `drawCrab`, `drawCollectible`,
  `drawDog`, `drawLocal`, `drawContainer`, `drawMonitor`, `drawMonitorBubble`.
- `game.js` no exporta nada en producción: se autoarranca al final del IIFE y escucha eventos
  globales. (Para las pruebas headless se inyecta `window.__dev` en una copia temporal del fichero,
  nunca en el original.)

## 12. Convenciones y guía de mantenimiento

- IIFE con `'use strict'` en cada fichero; sin variables globales sueltas fuera de `Surfllar`.
- Nombres de dominio en español (`surfer`/`tumbado`/`palas`/`triple`/`banista`/`monitor`/`dogs`/
  `local`), tipos de obstáculo en `level.js`: `'tumbado'`, `'palas'` (con `axis: 'v' | 'h'`),
  `'triple'`, `'castle'`, `'crab'`; los perros (`kind: 'dog'`) y el surfista local (`kind: 'local'`)
  son entidades dinámicas de `game.js`.
- Comentarios en español y solo cuando explican un invariante o una decisión no obvia.
- No meter dependencias, fuentes remotas, ficheros de audio ni módulos ES. No romper la apertura por
  `file://`. Cualquier acceso a `localStorage` o WebAudio va con `try/catch` y degrada sin romper.
- **Diseño adaptable**: el escritorio no debe cambiar de aspecto al tocar estilos móviles; todo lo
  específico va bajo `.layout-mobile`, `.touch-device`, `.is-portrait` o `.is-playing`. Los textos
  exclusivos de teclado/ratón y de táctil se separan con `.desktop-only` / `.touch-only`. Los
  petición de pantalla completa (`requestGameFullscreen`) debe hacerse dentro de un gesto del
  usuario y con `catch`, y el bloqueo de orientación solo al entrar en pantalla completa. Los
  listeners de puntero viven en `#stage` (no en `#game`) y tanto el toque como el ratón se
  convierten a coordenadas lógicas del canvas con `canvasPos`; el destino táctil se guarda en
  coordenadas del mundo. Si se cambia el backing del canvas hay que mantener `renderSX`/`renderSY` y
  el `setTransform` del render. Cualquier botón nuevo del HUD debe ser táctil (≥ 40 px) y quedar
  fuera del gesto táctil (`closest('button')`).
- Los tamaños de colisión deben mantenerse alineados con el dibujo (tumbado 78×32 frente a toalla
  88×44; castillo 46×30; jugador radio 19; pelota radio 11; cangrejo radio 13; perro radio 20;
  local radio 18; surfista radio 17) y con `staticBlocks`/`isSolvable` si se cambian. Los obstáculos
  móviles (pelotas, cangrejos, perros, local) no entran en `isSolvable` porque son temporizables; los
  estáticos nuevos (castillos) sí deben añadirse a `staticBlocks`.
- Los coleccionables se colocan con el margen de 16 px sobre `staticBlocks`; si se cambia el radio
  del surfista o la caja de un obstáculo estático, el margen se recalcula solo.
- **Mandos de dificultad** (todos en `js/level.js` salvo los indicados):
  - `clusterTypes(p)` (pesos por tramo), umbrales en `ZONES` y bloqueo de repetición consecutiva.
  - `ballSpeed()` (`1.85 + 1.0·p + rng·0.55`) y `speed` de cangrejos
    (`1.15 + 0.9·p + rng·0.45`); `range` de cangrejos (54–88) y número (2–3); número de castillos
    (1–2) y su separación (86).
  - `gap` de `palasV` (148–206), `palasH` (176–228; en `mixed` 170–220) y `triple` (142–160 por
    hueco); `gapY` de cangrejos (72–88); `maxN` de tumbados y número de tumbados en `mixed`.
  - Separación entre clusters (`lerp(200,100)`–`lerp(292,152)`), `margin`, `minGap` y paso `sx` de
    los spawners.
  - Longitud del recorrido: `GOAL_X`, `END_BUFFER`, `FIRST_CLUSTER_X`.
  - Estrellas: paso `rand(500, 680)`, margen 16 px y `COLLECT_RADIUS` (24).
  - Perros (en `js/game.js`): `dogTimer` inicial (`3 + Math.random()·2.5`), intervalo
    `lerp(10.5, 7.0, p) + Math.random()·2.5`, velocidad `300 + 60·p + Math.random()·50`, radio
    `DOG_RADIUS` (20) y aparición en `camX + W + 70`.
  - Surfista local (en `js/game.js` / `level.js`): `LOCAL_TRIGGER_P` (1/3), `LOCAL_RADIUS` (18),
    `LOCAL_BASE_SPEED` (245), `LOCAL_RAMP_SPEED` (23), aceleración `damp(..., 4, dt)`, aparición en
    `camX − 70` y desfase vertical inicial ±60–100 px.
  - En `js/game.js`: `SPEED` (292), `SLOW_FACTOR` (0,5), `invuln` (1.8), radios de colisión,
    `LIVES`, `delay` de fin y la zona muerta de 16 px del objetivo.
- Referencia medida tras las últimas iteraciones (no es un test del repo):
  - 500 semillas: 500 resolubles, 0 fallos; ~22,6 clusters, ~37,9 obstáculos, ~27,9 spawners y
    ~16,2 estrellas (15–17) por recorrido. Reparto aproximado de obstáculos en 500 semillas:
    `palas` ~5300, `tumbado` ~8400, `castle` ~1640, `crab` ~2850, `triple` ~720; clusters por zona
    ~3290 / ~3615 / ~4400 (las cifras varían algo entre pasadas porque 100 de las 500 semillas son
    aleatorias). Los perros y el local no alteran la generación del nivel.
  - Bot de flechas (16 semillas, con perros y surfista local): 12 victorias / 4 derrotas (semillas
    12, 13, 14 y 16, cayendo entre x≈8287 y x≈9328), ~37,5 s de media, 1,17 golpes y 1,9 estrellas
    de media, 0 errores. Evolución con el mismo bot: sin perros ni local 15/16, ~35,7 s y 0,73
    golpes; solo con perros 14/16, ~35,9 s y 0,79 golpes; antes de las mejoras 14/16, ~36,2 s y 0,86
    golpes. La dificultad sigue siendo exigente pero ganable; usar esta vara al tocar pesos, huecos,
    frecuencia de perros o velocidad del local.

## 13. Verificación

No hay suite de tests ni `package.json`; lo habitual al cambiar código:

1. Sintaxis: `node --check js\utils.js`, `node --check js\audio.js`, `node --check js\level.js`,
   `node --check js\sprites.js`, `node --check js\game.js`.
2. Validación de niveles en Node (los IIFE se enganchan a `globalThis`, así que `require` funciona
   para `utils.js`, `audio.js`, `level.js` y `sprites.js`; `game.js` necesita DOM): cargar los
   módulos y recorrer muchas semillas (referencia: 500) comprobando que `isSolvable` pasa, que
   clusters/spawners/obstáculos están en rango y no se solapan, que castillos y cangrejos quedan en
   banda y dentro de su cluster (toda la trayectoria del cangrejo), que las posiciones de jugadores
   de palas/triple quedan dentro de la banda y que cada estrella está en el área jugable y fuera de
   los bloques estáticos con margen de 16 px. Última pasada: 500/500 válidas, 0 fallos.
3. Comprobación en navegador headless (en esta máquina, Edge:
   `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --headless=new --disable-gpu
   --hide-scrollbars --no-first-run --user-data-dir=<perfil> --window-size=1280,720
   --virtual-time-budget=2500 --screenshot=<png> file:///E:/dev/SurfLlarGame/index.html`, y
   `--dump-dom` para leer resultados).
   - **Aviso**: con `--virtual-time-budget`, `requestAnimationFrame` no avanza. Para pruebas de
     juego se usó una página de previsualización temporal (`.qwen\tmp`) con una copia de `game.js`
     a la que se inyecta `window.__dev` (`game`, `newRun`, `startNewRun`, `retryRun`, `pauseGame`,
     `resumeGame`, `endRun`, `hitSurfer`, `spawnDog`, `spawnLocal`, `routeProgress`, `update`,
     `render`, `updateHud`, `showScreen`, `keys`, `pointer`, `canvas`, `AUDIO`, etc.) y se avanza
     la simulación con llamadas síncronas a `update(1/60)` y `render()`. Los resultados se vuelcan
     en un `<pre id="debug">` para `--dump-dom`; los resultados de la última pasada: velocidad
     normal 270 px en 1 s frente a 135 con `Mayús` (ratio 0,5), toque con `mode: touch` fija el
     destino en el mundo (x=500) y el surfista llega aunque se levante el dedo, sin deriva al parar,
     arrastre de ratón con `mode: drag`, pausa/reanudación con
     `P`, silencio con `M` alternando icono 🔊/🔇 y persistencia de récords entre victorias;
     colisiones con castillo, cangrejo, perro y local dan `lives−1`, `invuln 1,8`, `bang`+`ring`, y
     tres golpes llevan a `lose`; el perro aparece al vencer `dogTimer` en `camX + W + 70`, avanza
     hacia la izquierda (~5,8 px por fotograma a 347 px/s) y anima su `phase`; el local salta al
     cruzar `progress = 1/3` (x≈3927; no en x=3920, sí en x=3930), aparece en `camX − 70` con banner
     `zone-banner danger show`
     («¡Aviso!¡ONLY LOCALS! Corre y no pares»), persigue al jugador (avanza ~223 px en 1 s a
     ~254 px/s), parado lo alcanza en 2,1 s y vuelve a golpear antes de 2,5 s más (2 golpes en
     4,6 s), y corriendo a la derecha la distancia crece de ~505 a ~712 px en 5 s sin golpes;
     0 errores JS.
   - Las animaciones CSS (tarjetas, banner de zona) pueden capturarse a medias con
     `--virtual-time-budget`; para capturas deterministas se inyecta en la página de previsualización
     un estilo que las desactiva y fuerza `#zone-banner.show` visible. Escenas capturadas: inicio con
     y sin récords, banner de zona, partida con castillo/cangrejo/estrella, perros corriendo con
     sus distintas paletas, surfista local persiguiendo con banner rojo y bocadillo «¡ONLY LOCALS!»,
     marcador de destino táctil y victoria con estadística de estrellas y línea de récord.
   - Comprobación móvil (página temporal con `matchMedia('(pointer: coarse)')` forzado a `matches:
     true` y `__dev`): en horizontal (`layout-mobile touch-device`), la tarjeta de inicio pasa a
     rejilla de dos columnas (880×255 dentro de 976×508, sin scroll), se ve el texto táctil, el
     canvas queda centrado 16:9 (`cssW 903 × cssH 508`, backing 903×508 con DPR 1) y `is-playing`
     pone `touch-action: none`; un toque en el canvas fija el destino en el mundo (`mode: touch`,
     `tx=500, ty=500`), soltar no lo borra y el surfista camina hasta él (x=494 a los 5 s, `camX=59`,
     distancia 5,9 px, sin deriva tras parar); un segundo toque sustituye el destino (con `camX=59`,
     x lógica 200 → `tx=258,9`); el ratón mantiene `mode: drag` mientras pulsa y vuelve a `null` al
     soltar; `#btn-pause` pausa y muestra `#screen-pause`, `#btn-resume` reanuda; `btn-start` pide
     `requestFullscreen({ navigationUI: 'hide' })` una sola vez, `fullscreenchange` intenta
     `screen.orientation.lock('landscape')`, un toque posterior no repite la petición y en escritorio
     no se llama; al pasar a vertical `resize()` auto-pausa, activa
     `is-portrait` y muestra `#rotate-hint` (`display: flex`). En vertical (`576×908`) la tarjeta de
     inicio mide 538×484 y cabe sin scroll; 0 errores JS. Edge headless impone anchos mínimos de
     ventana (~500 px), así que para capturas de móvil conviene usar ventanas algo mayores o tenerlo
     en cuenta al leer los tamaños.
   - Bot de flechas: se añaden/quitan teclas en `__dev.keys` y se puntúan carriles por delante con
     300 px de mirada (bloques estáticos, jugadores, pelotas proyectadas, cangrejos y bañistas),
     más los perros presentes en una ventana de 700 px y el carril actual del surfista local, con un
     coste por cambio de carril; sirve para medir dificultad (ver §12).
4. Los ficheros temporales de verificación se crearon bajo `.qwen\tmp` y se borraron al terminar;
   mantener el árbol del proyecto con `index.html`, `css/styles.css`, `js/{utils,audio,level,sprites,game}.js`
   y este `QWEN.md`.

## 14. Mejoras implementadas y siguientes pasos

Implementadas en las últimas iteraciones (antes listadas como pendientes): secciones con progresión
temática (banner + marcas en la barra + pesos por tramo), coleccionables (estrellas doradas), sonido
procedural con silencio, récords en `localStorage`, control táctil por toque (sustituyó al joystick),
caminar más despacio
con `Mayús` y nuevos tipos de obstáculo (castillo de arena y cangrejo). Después se añadieron el
perro que cruza corriendo de vez en cuando y el surfista local que persigue al jugador desde un
tercio del recorrido para subir un poco más la dificultad. Después se adaptó el diseño al dispositivo:
modo pantalla completa en móvil/táctil y ventanas pequeñas, HUD compacto con botón de pausa, tarjetas
y textos táctiles, rejilla de inicio en horizontal, control táctil tocando el punto al que caminar
(con marcador de destino en el canvas), aviso para girar el móvil en vertical con auto-pausa,
pantalla completa nativa en táctil con bloqueo de orientación horizontal y resolución de canvas
ajustada al tamaño mostrado.

Ideas abiertas para futuras iteraciones (no implementadas): fondos o decorado distintos por zona,
más familias de obstáculos (sombrillas, cometas, puestos de socorro), comecocos o potenciadores,
tablas de clasificación por recorrido, vibración táctil y modo de dos jugadores.
