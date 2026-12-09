# SPEC 08 — Juego BLOQUE BUSTER jugable en canvas

**Estado:** Implementado
**Depende de:** SPEC 05 (`05-juego-meteoro-canvas.md`), SPEC 06 (`06-catalogo-leaderboard-supabase.md`), SPEC 07 (`07-juego-tetris-canvas.md`, crea el registro `PLAYABLE`)
**Fecha:** 2026-12-09
**Objetivo:** Hacer jugable la ficha existente BLOQUE BUSTER (`bloque-buster`) con un motor en canvas portado de `references/started-games/04-arkanoid/` y jugable en `#/juegos/bloque-buster/jugar`, que usa el HUD, la pausa, el modal de fin de partida y el leaderboard de la plataforma.

---

## Alcance

### Entra

- **Ficha en el catálogo:** se hace jugable la ficha existente `bloque-buster` (ARCADE, cyan, `cover-bricks`, `best` 28450, `plays` "12.4K", `sort_order` 1). La ficha no cambia y no hace falta migración: su `short` ("Rebota la pelota y destruye muros de neón.") y su `long` ya describen el juego. Sus 12 scores y su `best` se conservan. La portada `.cover-bricks` no cambia.
- **Motor** en TypeScript puro (sin React) `games/bloque-buster/engine.ts`, port de `references/started-games/04-arkanoid/game.js` con los cambios indicados abajo. Paleta `{ x, y: 560, w: 81, h: 14 }`, bola de 16×16, bloques de 64×24 en una rejilla de 10 columnas × 6 filas con origen `(80, 80)`. Mundo 800×600 con paredes izquierda, derecha y techo. Por abajo la bola se pierde. `dt` limitado a 50 ms.
- **Niveles** en `games/bloque-buster/levels.ts`: los 5 patrones de `levels.js` portados tal cual (parrilla 10×6, pirámide, ajedrez, filas con huecos, marco + cruz) con sus colores por bloque.
- **Mecánicas:**
  - 3 vidas. Cuando la bola sale por abajo se pierde una vida y la bola vuelve a la paleta.
  - **Saque:** al empezar, tras perder una vida y al pasar de nivel, la bola descansa sobre la paleta y se mueve con ella. `Espacio` o un clic en el canvas la lanzan con `vx = 200 × v`, `vy = −300 × v`.
  - **Velocidad:** `v = min(2.0, 1.1^(nivel − 1))`. Los niveles 1–5 dan ×1.00, ×1.10, ×1.21, ×1.33 y ×1.46, como el original. Desde el nivel 9 se queda en ×2.0.
  - **Ciclo infinito:** el nivel N usa el patrón `((N − 1) % 5) + 1`. Tras el nivel 5 viene el nivel 6 con el patrón 1 y así sucesivamente. No hay estado de victoria.
  - **Puntos:** cada bloque roto suma `10 × nivel`.
  - **Rebote en la paleta según el punto de impacto:** `offset = (centro de la bola − centro de la paleta) / (ancho de la paleta / 2)`, limitado a [−1, 1]. El ángulo respecto a la vertical es `offset × 60°` y la rapidez se mantiene (`√(200² + 300²) × v`).
  - **Rebote en los bloques según el lado:** si el solape horizontal con el bloque es menor que el vertical se invierte `vx`, y si no `vy`. Se rompe como máximo un bloque por frame, como el original.
  - Rebotes en las paredes y el techo como el original.
  - Al romper el último bloque se sube de nivel, se carga el patrón siguiente y la bola vuelve a la paleta. La paleta conserva su posición.
- **API del motor:** `createBloqueBusterGame(canvas, callbacks)` devuelve `{ pause, resume, restart, destroy }`. `restart(startLevel = 1)` empieza una partida nueva (puntuación 0, 3 vidas) en el nivel indicado. Gestiona su propio `requestAnimationFrame` y sus listeners, y los elimina en `destroy()`. Emite `onStats` al crearse y al reiniciar.
- **Sonido:** `ball-bounce.mp3` y `break-sound.mp3` del original, copiados a `public/sounds/bloque-buster/`. El rebote suena en paredes, techo y paleta, y la rotura al romper un bloque. Cada sonido se reproduce con `cloneNode()`, como el original. Está activado por defecto y la tecla `M` lo silencia o lo reactiva. No suena en pausa ni tras el fin. El estado de silencio se mantiene entre reinicios de la misma partida montada y vuelve a ON al volver a montar el juego.
- **Estética neón** (con `/frontend-design`), dibujada con formas vectoriales y sin spritesheet:
  - Bloques con los colores del original llevados a la paleta del vault (cian `#00f5ff`, magenta `#ff006e`, amarillo `#f5ff00`, verde `#00ff88`; rojo, rosa intenso y gris con tonos exactos de `/frontend-design`, distinguibles entre sí). Relleno oscuro con borde brillante.
  - Paleta cian y bola blanca, con glow de `shadowBlur` solo en ellas. Los bloques van sin sombra.
  - **Explosión de bloque:** chispas neón del color del bloque durante ~150 ms (sustituye los 4 frames del spritesheet). Es solo decorativa.
  - **Fin:** la paleta se desintegra en chispas durante ~1 s.
  - El canvas no dibuja HUD, ni texto de GAME OVER ni de PAUSA, ni la victoria, ni reinicia con tecla.
- **Canvas nítido:** resolución lógica 800×600 escalada por `devicePixelRatio`. Ocupa el 100 % de `.crt-screen` (4:3) con la clase `.bloque-buster-canvas`.
- **Ratón:** `mousemove` sobre el canvas centra la paleta en el cursor, escalando la posición a la resolución lógica con `getBoundingClientRect()`, como el original. La paleta no sale de las paredes.
- **Wrapper React** `components/arcade/games/BloqueBusterGame.tsx` (`"use client"`), mismo patrón que `MeteoroGame.tsx` y `TetrisGame.tsx`: `useRef` al canvas, callbacks en ref, motor creado en `useEffect` y destruido en el cleanup (seguro con Strict Mode), `paused` y `runId` por props.
- **Selector de nivel en pausa** (en el wrapper): mientras `paused` es `true`, el wrapper pinta dentro de `.crt-screen`, por encima del overlay "EN PAUSA" (`z-index` 6), el texto "SALTAR AL NIVEL" y 5 botones HTML `1`–`5` (`.bloque-buster-levels`). El botón del patrón actual (`((nivel − 1) % 5) + 1`) va resaltado. Pulsar un botón o las teclas `1`–`5` llama a `restart(n)` y luego a `onTogglePause()` para reanudar. La partida nueva empieza con puntuación 0, 3 vidas y la bola sobre la paleta. `GamePlayer.tsx` y la interfaz del registro no cambian.
- **Entrada en el registro** `PLAYABLE["bloque-buster"]` con `BloqueBusterGame`, la pista de controles y el `aria-label` "BLOQUE BUSTER: paleta y muro de bloques".
- **HUD de la plataforma:** Puntuación, Vidas y Nivel vienen del motor. Dos stats extra:
  - "BLOQUES": bloques que quedan en el nivel, con tres dígitos (`060`).
  - "SONIDO": `ON` (resaltado con `on: true`) u `OFF`.
- **Controles de teclado:** `←` `→` mueven la paleta a 400 px/s · `Espacio` saca · `M` silencia · `P` / `Escape` pausan o reanudan · `1`–`5` saltan de nivel solo en pausa. Mientras el juego está montado y el foco no está en un `input`, se hace `preventDefault` de las flechas y Espacio para que la página no haga scroll.
- **Pausa:** PAUSA/REANUDAR y `P`/`Escape` detienen el motor y muestran el overlay "EN PAUSA" existente, con el selector de nivel encima.
- **Fin de partida:** al perder la última vida (tras ~1 s de desintegración de la paleta) o al pulsar FIN se abre el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN usa el `onSaveScore` actual (`localStorage` `av_scores`). JUGAR DE NUEVO llama a `restart()` (nivel 1).
- **Pista de controles** bajo el CRT: "←→/RATÓN MOVER · ESPACIO SACAR · M SONIDO · P PAUSA".

### No entra

- Guardar puntuaciones en Supabase (Server Action, política `insert`, `updateTag("games")`). Irá en su propia spec.
- Cambiar la ficha `bloque-buster` en Supabase (id, título, textos, color, portada) o sus scores.
- Cambiar otros juegos, sus fichas o sus simulaciones.
- Cambiar `GamePlayer.tsx` o la interfaz de `registry.ts` (`PlayableProps`, `PlayableEntry`).
- Componentes o motores genéricos aparte del registro (`GameCanvas`, clase base de motor, etc.).
- El spritesheet del original y su arte.
- Power-ups, cápsulas, enemigos, bloques resistentes o mecánicas nuevas.
- Más patrones de nivel que los 5 del original.
- Guardar la preferencia de sonido entre visitas (`localStorage`) y control de volumen.
- Controles táctiles o adaptación jugable a móvil.
- Autopausa al cambiar de pestaña (el límite de `dt` evita saltos).
- Actualizar `best` y `plays` automáticamente.
- Tests automatizados (no hay test runner).

---

## Modelo de datos

### `public.games` / `public.scores` (sin cambios)

Ni la ficha `bloque-buster` ni sus 12 scores cambian. No hay migración ni se regeneran tipos.

### `games/bloque-buster/levels.ts` (nuevo)

```ts
export type BlockColor =
  "red" | "yellow" | "cyan" | "magenta" | "hotpink" | "green" | "gray";
export interface LevelBlock {
  col: number; // 0–9
  row: number; // 0–5
  color: BlockColor;
}
/** Los 5 patrones de levels.js. La velocidad se calcula con el nivel, no se guarda aquí. */
export const PATTERNS: LevelBlock[][];
```

### `games/bloque-buster/engine.ts` (nuevo)

```ts
export const W = 800;
export const H = 600;

export interface BloqueBusterStats {
  score: number;
  lives: number;
  level: number;
  /** Bloques vivos en el nivel actual. */
  blocksLeft: number;
  soundOn: boolean;
}
export interface BloqueBusterCallbacks {
  /** Solo se llama cuando cambia algún valor (y al crear/reiniciar). */
  onStats: (stats: BloqueBusterStats) => void;
  onGameOver: (finalScore: number) => void;
  /** Tecla P / Escape. */
  onTogglePause: () => void;
}
export interface BloqueBusterGame {
  pause(): void;
  resume(): void;
  /** Partida nueva (puntuación 0, 3 vidas) en `startLevel` (1–5). */
  restart(startLevel?: number): void;
  destroy(): void;
}
export function createBloqueBusterGame(
  canvas: HTMLCanvasElement,
  callbacks: BloqueBusterCallbacks,
): BloqueBusterGame;
```

Estado interno: `"serve" | "playing" | "gameover"` más `paused: boolean` y `soundOn: boolean`. `"serve"` es la bola pegada a la paleta. `"gameover"` dura la desintegración (~1 s) y después llama a `onGameOver`.

### `components/arcade/games/BloqueBusterGame.tsx` (nuevo)

Recibe `PlayableProps` y adapta `BloqueBusterStats` → `PlayableStats`: `blocksLeft` va a `extra` como `{ label: "BLOQUES", value: "060" }` y `soundOn` como `{ label: "SONIDO", value: "ON", on: true }` o `{ label: "SONIDO", value: "OFF" }`. Guarda el último `level` para resaltar el botón del selector.

---

## Plan de implementación

Antes de tocar cualquier API de Next, leer la guía correspondiente en `node_modules/next/dist/docs/`. Este juego solo usa React en cliente y archivos de `public/`.

1. **Niveles y motor base.** `games/bloque-buster/levels.ts` con los 5 patrones. `games/bloque-buster/engine.ts` con constantes, paleta, bola, bloques, colisiones AABB, rebote en la paleta por ángulo, rebote en los bloques por lado, saque y bucle con `dt` ≤ 50 ms. `npm run lint` pasa.
2. **Progresión.** Vidas, puntos `10 × nivel`, subida de nivel con el patrón `((N − 1) % 5) + 1` y velocidad `min(2.0, 1.1^(N − 1))`, y fin de partida.
3. **API y callbacks.** `createBloqueBusterGame`, `pause/resume/restart(startLevel)/destroy`, `onStats` (al crear, al reiniciar y en cambios), `onGameOver` (~1 s tras perder la última vida), `onTogglePause`. Teclado y ratón con limpieza en `destroy()` y `preventDefault` fuera de inputs. Sin HUD, GAME OVER ni PAUSA en el canvas.
4. **Sonido.** Copiar `ball-bounce.mp3` y `break-sound.mp3` a `public/sounds/bloque-buster/`. Reproducirlos en los rebotes y roturas, con la tecla `M` y `soundOn` en `onStats`.
5. **Wrapper React.** `BloqueBusterGame.tsx` con canvas escalado por `devicePixelRatio`, adaptación de `blocksLeft` y `soundOn` a `extra` y montaje/desmontaje limpios.
6. **Registro.** Añadir `PLAYABLE["bloque-buster"]`. `#/juegos/bloque-buster/jugar` monta el canvas en lugar de `.game-arena`. `npm run build` pasa.
7. **Selector de nivel.** Botones `1`–`5` y teclas `1`–`5` en el wrapper mientras `paused`, por encima del overlay "EN PAUSA". Ignorados si hay un diálogo `aria-modal` abierto o el foco está en un `input`.
8. **Estética neón.** Con `/frontend-design`: colores de bloques, glow de paleta y bola, chispas de rotura, desintegración final, estilo del selector y CSS mínimo en `app/globals.css` (`.bloque-buster-canvas`, `.bloque-buster-levels`).
9. **Verificación.** `npm run lint`, `npm run build` y prueba manual con Playwright (capturas en `.playwright-screenshots/`).

Archivos nuevos: `games/bloque-buster/engine.ts`, `games/bloque-buster/levels.ts`, `components/arcade/games/BloqueBusterGame.tsx`, `public/sounds/bloque-buster/ball-bounce.mp3`, `public/sounds/bloque-buster/break-sound.mp3`.
Archivos modificados: `components/arcade/games/registry.ts`, `app/globals.css`.

---

## Criterios de aceptación

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] `select count(*), max(score) from scores where game_id = 'bloque-buster'` devuelve 12 y 28450, los mismos valores que antes de la spec.
- [ ] `#/juegos/bloque-buster` muestra el detalle con el top 10 real y fechas `DD/MM/AAAA`.
- [ ] En `#/juegos/bloque-buster/jugar` hay un `<canvas>` dentro de `.crt-screen` con un muro de 60 bloques en 6 filas, la paleta abajo y la bola quieta encima. No aparece `.game-arena`.
- [ ] Al empezar, el HUD muestra Puntuación `0`, Vidas `♥ ♥ ♥`, Nivel `01`, BLOQUES `060` y SONIDO `ON`.
- [ ] `←` `→` y el ratón mueven la paleta sin salir de las paredes. Con la bola en saque, la bola se mueve con la paleta.
- [ ] `Espacio` o un clic en el canvas lanzan la bola hacia arriba y a la derecha. Pulsar flechas o Espacio no hace scroll.
- [ ] La bola que golpea el centro de la paleta sale casi vertical y la que golpea un extremo sale a unos 60° de la vertical.
- [ ] Una bola que golpea un bloque de lado invierte su dirección horizontal. Una que lo golpea por arriba o por abajo invierte la vertical.
- [ ] Romper un bloque en el nivel 1 suma exactamente 10 puntos en "Puntuación", y en el nivel N suma `10 × N`. BLOQUES baja en 1.
- [ ] Al romperse, cada bloque estalla en chispas de su color durante ~150 ms.
- [ ] Al vaciar el nivel 1, Nivel pasa a `02`, aparece la pirámide, BLOQUES pasa a `040` y la bola vuelve a la paleta en saque.
- [ ] Tras el nivel 5 aparece el nivel `06` con el patrón de parrilla completa. La bola va un 10 % más rápida en cada nivel hasta ×2.0 (nivel 9) y no acelera después.
- [ ] Perder la bola por abajo quita un ♥ y deja la bola en saque sobre la paleta.
- [ ] `M` alterna SONIDO entre `ON` y `OFF`. Con `ON` se oyen los rebotes y las roturas, y con `OFF` no se oye nada.
- [ ] PAUSA y `P`/`Escape` congelan el juego y muestran "EN PAUSA" con "SALTAR AL NIVEL" y los botones `1`–`5`, con el patrón actual resaltado. REANUDAR o `P` lo continúan desde el mismo estado.
- [ ] En pausa, pulsar el botón `3` o la tecla `3` reanuda una partida nueva en el nivel `03` (patrón ajedrez) con Puntuación `0`, 3 vidas y la bola en saque.
- [ ] Con el modal "FIN DEL JUEGO" abierto, las teclas `1`–`5` no hacen nada y la puntuación del modal no cambia.
- [ ] Al perder la última vida, Vidas pasa a `—`, la paleta se desintegra y ~1 s después se abre "FIN DEL JUEGO" con la misma puntuación que el HUD. FIN abre el mismo modal en cualquier momento y el juego queda detenido.
- [ ] GUARDAR PUNTUACIÓN añade `{ game: "bloque-buster", score, name, at }` a `av_scores` en `localStorage`.
- [ ] JUGAR DE NUEVO reinicia a puntuación 0, 3 vidas, nivel 01, BLOQUES 060 y la bola en saque.
- [ ] Al salir con SALIR o cambiar de ruta no quedan bucles, listeners ni sonidos: las flechas vuelven a hacer scroll y la consola no muestra errores.
- [ ] Escribir en el input de iniciales del modal (incluidos Espacio, `M` y los dígitos) no afecta al juego.
- [ ] El canvas se ve nítido con `devicePixelRatio` 2 y llena el CRT sin deformarse a 1280 px de ancho.
- [ ] La pista bajo el CRT dice "←→/RATÓN MOVER · ESPACIO SACAR · M SONIDO · P PAUSA".
- [ ] METEORO y CAÍDA se juegan igual que antes. El resto de fichas sigue con la simulación.
- [ ] Ningún texto visible usa el nombre comercial del juego original ("Arkanoid", "Breakout").
- [ ] `GamePlayer.tsx` no cambia y no hay componentes genéricos nuevos aparte de `registry.ts`.

---

## Decisiones tomadas y descartadas

| Decisión                                                             | Alternativa descartada                                        | Motivo                                                                                                                                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hacer jugable la ficha existente BLOQUE BUSTER                       | Ficha nueva con portada y seed propios                        | Lo decide el usuario: BLOQUE BUSTER ya representa este juego y conserva su leaderboard.                                                                                     |
| Mantener el id `bloque-buster`                                       | Renombrarlo a `arkanoid` como hizo SPEC 07 con `tetris`       | Sin migración, sin mover scores y sin marca registrada en la URL.                                                                                                           |
| Sin migración: la ficha no cambia                                    | `update` de `short`/`long`                                    | Los textos actuales ya describen el juego (paleta, núcleo que rebota, muros que se reorganizan).                                                                            |
| Nombre BLOQUE BUSTER (el de la ficha)                                | El nombre comercial del original                              | Original, legible en pixel y sin marca registrada.                                                                                                                          |
| Registro ligero `PLAYABLE` (SPEC 07)                                 | Una rama `if (id === …)` en `GamePlayer`                      | Cada juego añade una entrada y `GamePlayer` no crece.                                                                                                                       |
| Leaderboard de solo lectura con el seed de SPEC 06                   | Guardar en Supabase ya                                        | El guardado en Supabase va en su propia spec, que aún no existe.                                                                                                            |
| HUD y modal de la plataforma                                         | HUD y overlays dibujados en el canvas del original            | Una sola fuente visual.                                                                                                                                                     |
| Dibujo vectorial neón                                                | Spritesheet del original                                      | Encaja con METEORO y CAÍDA, no carga imágenes y no usa arte de terceros.                                                                                                    |
| Ciclo infinito de los 5 patrones                                     | Fin con victoria tras el nivel 5                              | Un leaderboard necesita puntuación sin techo.                                                                                                                               |
| `10 × nivel` por bloque                                              | 10 fijos (fiel) / por color de fila                           | Con 10 fijos el máximo es ~2.100 pts y el récord sembrado (28.450) sería inalcanzable. Con `× nivel` el primer ciclo da 5.810 pts y el récord se alcanza hacia el nivel 13. |
| Velocidad `×1.1` por nivel con tope ×2.0                             | Sin tope / reiniciar cada ciclo                               | Niveles 1–5 iguales al original. El tope evita una bola injugable o que atraviese bloques.                                                                                  |
| Rebote en la paleta según el impacto (±60°)                          | Solo invertir `vy` (fiel)                                     | Da control al jugador y evita bucles infinitos de la bola.                                                                                                                  |
| Rebote en los bloques según el lado                                  | Invertir siempre `vy` (fiel)                                  | Los golpes laterales se comportan como se espera.                                                                                                                           |
| Saque con la bola pegada + `Espacio`/clic                            | Saque inmediato (fiel) / automático tras 1 s                  | El jugador decide cuándo empieza cada bola.                                                                                                                                 |
| Ratón + `←` `→`                                                      | Solo teclado                                                  | Fiel al original y da control fino.                                                                                                                                         |
| Stats extra BLOQUES y SONIDO                                         | VELOCIDAD / sin extras                                        | BLOQUES indica el progreso del nivel. SONIDO hace visible el estado de `M`.                                                                                                 |
| Explosión como chispas neón ~150 ms                                  | Frames del spritesheet / sin efecto                           | Conserva el feedback del original con la estética vectorial.                                                                                                                |
| Sonidos del original con `M` para silenciar                          | Sin sonido / siempre activo                                   | Lo decide el usuario. `M` evita que moleste.                                                                                                                                |
| Selector de nivel en botones del wrapper sobre el overlay "EN PAUSA" | Ampliar el registro / dibujarlo en el canvas                  | No toca `GamePlayer` ni la interfaz del registro. En el canvas lo taparía el overlay y no recibiría clics.                                                                  |
| Saltar de nivel reinicia la partida (0 puntos, 3 vidas)              | Conservar puntuación y vidas (fiel) / solo niveles alcanzados | Con `× nivel`, saltar al 5 con la puntuación intacta sería un atajo en el ranking.                                                                                          |
| Teclas `1`–`5` ignoradas con un diálogo `aria-modal` abierto         | Sin comprobación                                              | El wrapper no distingue la pausa del modal de FIN (ambos llegan como `paused`). Saltar de nivel tras el FIN pondría a 0 la puntuación del modal.                            |
| ~1 s de desintegración antes del modal                               | Modal inmediato                                               | Mismo retardo que METEORO y CAÍDA.                                                                                                                                          |
| Paleta de 81 px                                                      | 162 px (tamaño del sprite)                                    | Port fiel: el original dibuja el sprite a 81 px de ancho.                                                                                                                   |
| `onStats` solo en cambios (y al crear/reiniciar)                     | Emitir cada frame                                             | Evita 60 renders/s de React. La emisión inicial pone BLOQUES y SONIDO en el HUD.                                                                                            |

---

## Riesgos identificados

| Riesgo                                                                           | Mitigación                                                                                                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Doble montaje de Strict Mode crea dos bucles, listeners o sonidos duplicados     | `destroy()` cancela el rAF, quita listeners y deja de reproducir. El wrapper lo llama en el cleanup.                                       |
| Listeners globales interfieren con el modal o la Nav                             | Ignorar eventos en `input`/`textarea`, en pausa (salvo `P`/`Escape`) o tras el fin.                                                        |
| Las teclas `1`–`5` del selector actúan con el modal de FIN abierto               | El wrapper las ignora si hay un elemento `[aria-modal="true"]` en el documento. Los botones quedan tapados por `.modal-bd` (`z-index` 80). |
| El HUD arranca con los valores iniciales de `GamePlayer` (sin BLOQUES ni SONIDO) | El motor emite `onStats` al crearse y al reiniciar.                                                                                        |
| El navegador bloquea el audio antes de la primera interacción                    | El primer sonido llega tras el saque (tecla o clic), que cuenta como gesto del usuario. Si `play()` falla se ignora el error.              |
| Tunneling: a ×2.0 la bola atraviesa un bloque en un frame largo                  | `dt` ≤ 50 ms: a 600 px/s la bola avanza como mucho 30 px, por debajo del alto de bloque más bola (24 + 16).                                |
| El ratón y el teclado mueven la paleta a la vez                                  | Gana el último en actuar: `mousemove` fija la posición y las flechas la desplazan desde ahí.                                               |
| Licencia de los dos `.mp3` del original                                          | Vienen con la referencia del curso. Si no se pueden usar, se sustituyen por otros sin cambiar el motor.                                    |
| En móvil el juego no es jugable (sin teclado ni ratón)                           | Asumido: los controles táctiles quedan fuera de alcance.                                                                                   |

---

## Qué **no** entra en esta spec

- Guardar puntuaciones en Supabase.
- Cambios en la ficha `bloque-buster`, en sus scores o en otros juegos.
- Cambios en `GamePlayer.tsx` o en la interfaz del registro.
- Componentes o motores genéricos aparte de `registry.ts`.
- Spritesheet del original, power-ups, mecánicas nuevas y patrones de nivel nuevos.
- Preferencia de sonido persistente y control de volumen.
- Controles táctiles y móvil.
- Tests automatizados.

Si alguna de estas llega a hacerse, irá en su propia spec.
