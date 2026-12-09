# SPEC 07 — Juego CAÍDA jugable en canvas

**Estado:** Implementado
**Depende de:** SPEC 05 (`05-juego-meteoro-canvas.md`), SPEC 06 (`06-catalogo-leaderboard-supabase.md`)
**Fecha:** 2026-12-09
**Objetivo:** Hacer jugable la ficha CAÍDA (id `tetris`, antes `caida`) con un motor en canvas portado de `references/started-games/03-tetris/` y jugable en `#/juegos/tetris/jugar`, que usa el HUD, la pausa, el modal de fin de partida y el leaderboard de la plataforma.

---

## Alcance

### Entra

- **Registro de juegos jugables** `components/arcade/games/registry.ts` (`"use client"`): mapa `PLAYABLE` id → `{ Component, controls, ariaLabel }`. METEORO pasa a ser su primera entrada (su `tripleShot` se expone como stat extra "DISPARO"). `GamePlayer.tsx` sustituye `isMeteoro` por `PLAYABLE[id]`: si hay entrada, monta su componente dentro de `.crt-screen`; si no, sigue la simulación actual. METEORO se ve y se juega igual que antes.
- **Ficha en el catálogo:** se hace jugable la ficha existente de CAÍDA (PUZZLE, magenta, `cover-tetro`, `best` 184220, `plays` "31.8K", `sort_order` 2). Su id pasa de `caida` a `tetris` con la migración `supabase/migrations/20261209132233_game_tetris.sql` (aplicada con MCP `apply_migration`): crea la fila `tetris` con los mismos datos, mueve sus 12 scores y borra `caida`. El título visible sigue siendo CAÍDA. Sus 12 scores y su `best` se conservan.
- **Motor** en TypeScript puro (sin React) `games/tetris/engine.ts`, port fiel de `references/started-games/03-tetris/game.js` salvo lo indicado: tablero `board` de 10 columnas × 20 filas (`0` = vacía, `1–7` = tipo de pieza), piezas `{ type, shape, x, y }`, `rotateCW`, `collide`, `tryRotate` con wall kicks `[0, -1, 1, -2, 2]`, `merge`, `clearLines`, `ghostY`. Mundo con paredes y suelo. Canvas lógico 800×600. `dt` limitado a 50 ms.
- **Mecánicas:**
  - Solo las 7 piezas clásicas (I, O, T, S, Z, J, L). Se elimina la 8.ª pieza "tuerca" de `game.js`. Sorteo uniforme `1–7`, como el original.
  - Las piezas aparecen en la fila 0, centradas con `floor(COLS/2) − floor(ancho/2)`.
  - Caída automática cada `dropInterval = max(100, 1000 − (nivel − 1) × 90)` ms.
  - Limpiar 1/2/3/4 líneas suma `100/300/500/800 × nivel` (nivel antes de recalcularlo, como el original).
  - Soft drop (`↓`): +1 punto por fila bajada. Si no puede bajar, fija la pieza.
  - Hard drop (`Espacio`): +2 puntos por celda recorrida y fija la pieza.
  - Nivel = `floor(líneas / 10) + 1`.
  - Pieza fantasma: proyección de la pieza activa hasta el suelo.
  - Fin de partida cuando la pieza recién generada colisiona al aparecer.
  - **Vidas:** 1 vida fija. El motor emite `lives: 1` durante la partida y `lives: 0` al llegar al techo.
- **API del motor:** `createTetrisGame(canvas, callbacks)` devuelve `{ pause, resume, restart, destroy }`. Gestiona su propio `requestAnimationFrame` y sus listeners, y los elimina en `destroy()`. Emite `onStats` al crearse y al reiniciar, para que el HUD arranque con 1 vida.
- **Estética neón** (con `/frontend-design`):
  - Piezas con la paleta del vault: I cian `#00f5ff`, O amarillo `#f5ff00`, T magenta `#ff006e`, S verde `#00ff88`, Z naranja `#ff7700`, J azul eléctrico y L violeta (tonos exactos de `/frontend-design`, distinguibles entre sí).
  - Bloques con borde brillante. Glow con `shadowBlur` solo en la pieza activa.
  - Pieza fantasma como contorno de su color al 25 % de opacidad.
  - Rejilla tenue dentro del pozo y marco neón alrededor del tablero.
  - Destello blanco de ~150 ms en las filas limpiadas. Es solo decorativo: los puntos y el colapso de filas son inmediatos.
  - Animación de fin: el tablero se apaga a gris fila a fila, de abajo arriba, durante ~1 s.
  - El canvas no dibuja HUD, ni texto de GAME OVER ni de PAUSA, ni reinicia con tecla.
- **Composición del canvas:** resolución lógica 800×600 escalada por `devicePixelRatio`. Ocupa el 100 % de `.crt-screen` (4:3). El pozo 10×20 con celdas de 30 px (300×600) va centrado horizontalmente. A su derecha, dentro del canvas, un panel "SIGUIENTE" con la vista previa de la próxima pieza.
- **Wrapper React** `components/arcade/games/TetrisGame.tsx` (`"use client"`), mismo patrón que `MeteoroGame.tsx`: `useRef` al canvas, callbacks en ref, motor creado en `useEffect` y destruido en el cleanup (seguro con Strict Mode), `paused` y `runId` por props.
- **Entrada en el registro** `PLAYABLE["tetris"]` con `TetrisGame`, la pista de controles y el `aria-label` "Tablero de CAÍDA".
- **HUD de la plataforma:** Puntuación, Vidas y Nivel vienen del motor. Stat extra "LÍNEAS" con el total de líneas limpiadas, con tres dígitos (`027`).
- **Controles de teclado:** `←` `→` mover · `↑` o `X` rotar en sentido horario · `↓` soft drop · `Espacio` hard drop. `P` / `Escape` pausan o reanudan. La repetición al mantener una tecla es la auto-repetición del sistema, como el original. Mientras el juego está montado y el foco no está en un `input`, se hace `preventDefault` de las flechas y Espacio para que la página no haga scroll.
- **Pausa:** PAUSA/REANUDAR y `P`/`Escape` detienen el motor y muestran el overlay "EN PAUSA" existente.
- **Fin de partida:** al llegar al techo (tras ~1 s de animación) o al pulsar FIN se abre el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN usa el `onSaveScore` actual (`localStorage` `av_scores`). JUGAR DE NUEVO llama a `restart()`.
- **Pista de controles** bajo el CRT: "←→ MOVER · ↑/X ROTAR · ↓ BAJAR · ESPACIO SOLTAR · P PAUSA".

### No entra

- Guardar puntuaciones en Supabase (Server Action, política `insert`, `updateTag("games")`). Irá en su propia spec.
- Cambiar los datos de la ficha en Supabase (título, textos, color, portada) o sus scores; solo cambia el id.
- Cambiar otros juegos, sus fichas o sus simulaciones.
- Componentes o motores genéricos aparte del registro (`GameCanvas`, clase base de motor, etc.).
- Controles táctiles o adaptación jugable a móvil.
- Reservar pieza (hold) y sorteo con bolsa de 7.
- Rotación antihoraria y sistema de rotación SRS completo.
- Repetición de teclas propia (DAS/ARR).
- La pieza "tuerca" del original.
- Sonido y música.
- Tema claro del original (`theme-toggle`).
- Actualizar `best` y `plays` automáticamente.
- Tests automatizados (no hay test runner).

---

## Modelo de datos

### `public.games` (sin cambios de esquema)

Sin cambios de esquema. La fila `caida` pasa a ser `tetris` (mismos datos) y sus 12 scores pasan a `game_id = 'tetris'`. `scores.game_id` no tiene `on update cascade`, así que la migración inserta la fila nueva, mueve los scores y borra la antigua (liberando antes el `sort_order` único). No se regeneran tipos.

### `components/arcade/games/registry.ts` (nuevo)

```ts
export interface PlayableStat {
  label: string;
  value: string;
  on?: boolean;
}
export interface PlayableStats {
  score: number;
  lives: number;
  level: number;
  /** Stats extra del HUD, propias de cada juego. */
  extra?: PlayableStat[];
}
export interface PlayableProps {
  paused: boolean;
  /** Cambia para pedir un reinicio (JUGAR DE NUEVO). */
  runId: number;
  onStats: (s: PlayableStats) => void;
  onGameOver: (score: number) => void;
  onTogglePause: () => void;
}
export interface PlayableEntry {
  Component: ComponentType<PlayableProps>;
  /** Pista bajo el CRT. */
  controls: string;
  ariaLabel: string;
}
export const PLAYABLE: Record<string, PlayableEntry>;
```

### `games/tetris/engine.ts` (nuevo)

```ts
export const W = 800;
export const H = 600;
export const COLS = 10;
export const ROWS = 20;
export const BLOCK = 30;

export interface TetrisStats {
  score: number;
  /** 1 durante la partida, 0 al llegar al techo. */
  lives: number;
  level: number;
  lines: number;
}
export interface TetrisCallbacks {
  /** Solo se llama cuando cambia algún valor (y al crear/reiniciar). */
  onStats: (stats: TetrisStats) => void;
  onGameOver: (finalScore: number) => void;
  /** Tecla P / Escape. */
  onTogglePause: () => void;
}
export interface TetrisGame {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
}
export function createTetrisGame(
  canvas: HTMLCanvasElement,
  callbacks: TetrisCallbacks,
): TetrisGame;
```

Estado interno: `"playing" | "gameover"` más `paused: boolean`. `"gameover"` dura la animación de apagado (~1 s) y después llama a `onGameOver`.

### `components/arcade/games/TetrisGame.tsx` (nuevo)

Recibe `PlayableProps` y adapta `TetrisStats` → `PlayableStats`: `lines` va a `extra` como `{ label: "LÍNEAS", value: "027" }`.

---

## Plan de implementación

0. **Registro.** Crear `components/arcade/games/registry.ts`, adaptar `MeteoroGame.tsx` a `PlayableProps` (DISPARO por `extra`), registrar METEORO y sustituir `isMeteoro` en `GamePlayer.tsx` por `PLAYABLE[id]` (HUD extra y pista de controles desde la entrada). METEORO se juega igual. `npm run build` pasa.
0b. **Id `tetris`.** Crear y aplicar `supabase/migrations/20261209132233_game_tetris.sql`. `select` en Supabase confirma la fila `tetris` con 12 scores y ninguna fila `caida`.
1. **Motor base.** `games/tetris/engine.ts` con constantes, tablero, 7 piezas, `rotateCW`, `collide`, `tryRotate`, `merge`, `clearLines`, `ghostY` y bucle con `dt` ≤ 50 ms, portando `game.js` sin la tuerca. `npm run lint` pasa.
2. **API y callbacks.** `createTetrisGame`, `pause/resume/restart/destroy`, `onStats` (al crear, al reiniciar y en cambios), `onGameOver` (~1 s tras llegar al techo), `onTogglePause`. Sin HUD, GAME OVER ni PAUSA en el canvas. Listeners con limpieza y `preventDefault` fuera de inputs.
3. **Wrapper React.** `TetrisGame.tsx` con canvas escalado por `devicePixelRatio`, adaptación de `lines` a `extra` y montaje/desmontaje limpios.
4. **Registro.** Añadir `PLAYABLE["tetris"]`. `#/juegos/tetris/jugar` monta el canvas en lugar de `.game-arena`. `npm run build` pasa.
5. **Estética neón.** Con `/frontend-design`: paleta de piezas, glow de la pieza activa, fantasma, rejilla, marco, panel SIGUIENTE, destello de líneas y apagado final. CSS mínimo en `app/globals.css` (canvas al 100 % del CRT).
6. **Verificación.** `npm run lint`, `npm run build` y prueba manual con Playwright (capturas en `.playwright-screenshots/`).

Archivos nuevos: `games/tetris/engine.ts`, `components/arcade/games/TetrisGame.tsx`, `components/arcade/games/registry.ts`, `supabase/migrations/20261209132233_game_tetris.sql`.
Archivos modificados: `app/globals.css`, `components/arcade/GamePlayer.tsx`, `components/arcade/games/MeteoroGame.tsx`.

---

## Criterios de aceptación

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] MCP `list_migrations` incluye la versión `20261209132233`.
- [ ] `select count(*), max(score) from scores where game_id = 'tetris'` devuelve 12 y 184220, y no queda ninguna fila con `id = 'caida'` en `games` ni `game_id = 'caida'` en `scores`.
- [ ] `#/juegos/tetris` muestra el detalle con el top 10 real y fechas `DD/MM/AAAA`.
- [ ] En `#/juegos/tetris/jugar` hay un `<canvas>` dentro de `.crt-screen` con el pozo 10×20 centrado, una pieza cayendo desde arriba y el panel SIGUIENTE a la derecha. No aparece `.game-arena`.
- [ ] Al empezar, el HUD muestra Puntuación `0`, Vidas `♥` (uno), Nivel `01` y LÍNEAS `000`.
- [ ] `←` `→` mueven la pieza una columna y no atraviesan las paredes. `↑` y `X` la rotan en sentido horario, desplazándola hasta 2 columnas si choca con la pared. Pulsar flechas o Espacio no hace scroll.
- [ ] `↓` baja la pieza una fila y suma 1 punto. `Espacio` la deja caer hasta la posición del fantasma y suma 2 puntos por celda recorrida.
- [ ] Limpiar 1, 2, 3 o 4 líneas en el nivel 1 suma exactamente 100, 300, 500 u 800 en "Puntuación" (multiplicado por el nivel en niveles superiores).
- [ ] LÍNEAS sube con cada línea limpiada. Al llegar a 10 líneas, Nivel pasa a `02` y la caída automática pasa de 1000 ms a 910 ms por fila.
- [ ] Solo aparecen las 7 piezas clásicas. La pieza "tuerca" nunca aparece.
- [ ] La pieza fantasma marca dónde aterrizará la pieza activa.
- [ ] Las filas limpiadas destellan en blanco ~150 ms y la pieza siguiente aparece sin esperar al destello.
- [ ] PAUSA y `P`/`Escape` congelan el juego (la pieza deja de caer) y muestran "EN PAUSA". REANUDAR o `P` lo continúan desde el mismo estado.
- [ ] Cuando una pieza nueva no cabe al aparecer, Vidas pasa a `—`, el tablero se apaga a gris de abajo arriba y ~1 s después se abre "FIN DEL JUEGO" con la misma puntuación que el HUD. FIN abre el mismo modal en cualquier momento y el juego queda detenido.
- [ ] GUARDAR PUNTUACIÓN añade `{ game: "tetris", score, name, at }` a `av_scores` en `localStorage`.
- [ ] JUGAR DE NUEVO reinicia a puntuación 0, 1 vida, nivel 01, LÍNEAS 000 y el pozo vacío.
- [ ] Al salir con SALIR o cambiar de ruta no quedan bucles ni listeners: las flechas vuelven a hacer scroll y la consola no muestra errores.
- [ ] Escribir en el input de iniciales del modal (incluido Espacio y `X`) no afecta al juego.
- [ ] El canvas se ve nítido con `devicePixelRatio` 2 y llena el CRT sin deformarse a 1280 px de ancho.
- [ ] La pista bajo el CRT dice "←→ MOVER · ↑/X ROTAR · ↓ BAJAR · ESPACIO SOLTAR · P PAUSA".
- [ ] METEORO se juega igual que antes (HUD con DISPARO, controles y pista). El resto de fichas sigue con la simulación.
- [ ] Ningún texto visible usa el nombre comercial del juego original ("Tetris").
- [ ] No hay componentes genéricos nuevos aparte de `registry.ts`.

---

## Decisiones tomadas y descartadas

| Decisión                                                  | Alternativa descartada                             | Motivo                                                                                                                                                            |
| --------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hacer jugable la ficha existente de CAÍDA                  | Ficha nueva con portada y seed propios             | Lo decide el usuario: CAÍDA ya representa este juego y conserva su leaderboard.                                                                                   |
| Sin migración: la ficha no cambia                         | `update` de `short`/`long`                         | Los textos actuales ya describen el juego (rotar, limpiar líneas, velocidad cada 10 líneas).                                                                      |
| Nombre CAÍDA (el de la ficha)                             | El nombre comercial del original                   | Original, legible en pixel y sin marca registrada.                                                                                                                |
| Id, ruta, clave del registro y código con el nombre `tetris` (`games/tetris/`, `TetrisGame`, `.tetris-canvas`); el título visible sigue siendo CAÍDA | Mantener `caida` / título TETRIS | Lo decide el usuario: el id refleja la referencia de la que sale. El título no usa la marca registrada. |
| Registro ligero `PLAYABLE`                                | Una rama `if (id === …)` por juego en `GamePlayer` | Lo decide el usuario: cada juego añade una entrada y `GamePlayer` no crece.                                                                                       |
| Leaderboard de solo lectura con el seed de SPEC 06        | Guardar en Supabase ya                             | El guardado en Supabase va en su propia spec. Esta spec ocupa el número 07 que `integracion.md` reservaba para el guardado, que tomará el siguiente número libre. |
| HUD y modal de la plataforma                              | HUD en canvas / panel lateral del original         | Una sola fuente visual.                                                                                                                                           |
| Solo las 7 piezas clásicas                                | Port fiel con la tuerca (8 piezas)                 | La tuerca es un anillo hueco que no encaja limpio y endurece el juego sin aportar. El README del original tampoco la cuenta.                                      |
| 1 vida fija (`♥` → `—`)                                   | 3 vidas vaciando filas al tocar el techo           | Respeta la mecánica original sin cambiar el HUD de `GamePlayer`.                                                                                                  |
| Pozo centrado + panel SIGUIENTE dentro del canvas 800×600 | Solo el pozo / SIGUIENTE como texto en el HUD      | Encaja el tablero 1:2 en el CRT 4:3 y conserva la vista previa, que es parte del juego.                                                                           |
| Stat extra LÍNEAS                                         | LÍNEAS + SIGUIENTE / sin extras                    | Las líneas son lo que sube el nivel. La siguiente pieza ya se ve en el canvas.                                                                                    |
| Controles del original + `Escape`                         | Añadir `Z` para rotar antihorario / WASD           | Port fiel. `Escape` iguala la pausa con METEORO.                                                                                                                  |
| Auto-repetición del sistema                               | DAS/ARR propio                                     | Port fiel. Queda fuera por decisión del usuario.                                                                                                                  |
| Paleta neón del vault                                     | Colores pastel del original                        | Encaja con la identidad del sitio.                                                                                                                                |
| Destello de líneas decorativo, sin pausar la lógica       | Sin efecto / animación que retrasa el colapso      | Da feedback sin cambiar el ritmo ni la puntuación del original.                                                                                                   |
| ~1 s de apagado antes del modal                           | Modal inmediato                                    | Mismo retardo que METEORO y deja ver el final.                                                                                                                    |
| `onStats` solo en cambios (y al crear/reiniciar)          | Emitir cada frame                                  | Evita 60 renders/s de React. La emisión inicial pone el HUD en 1 vida.                                                                                            |

---

## Riesgos identificados

| Riesgo                                                                                                | Mitigación                                                                       |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Doble montaje de Strict Mode crea dos bucles o listeners                                              | `destroy()` cancela el rAF y quita listeners; el wrapper lo llama en el cleanup. |
| Listeners globales interfieren con el modal o la Nav                                                  | Ignorar eventos en `input`/`textarea`, en pausa o tras el fin.                   |
| Mover METEORO al registro rompe su HUD o sus controles                                                | Paso 0 aislado con su propio criterio de regresión antes de añadir CAÍDA.        |
| El HUD arranca con 3 vidas (valor inicial de `GamePlayer`) en vez de 1                                | El motor emite `onStats` al crearse y al reiniciar.                              |
| El original baja la pieza con `dropAccum` sin límite: tras volver de otra pestaña puede caer de golpe | `dt` limitado a 50 ms y `dropAccum` a 0 al reanudar.                             |
| Auto-repetición del sistema lenta o distinta entre equipos                                            | Asumido: DAS/ARR queda fuera de alcance.                                         |
| `shadowBlur` caro con el pozo lleno                                                                   | Glow solo en la pieza activa. Los bloques fijados van sin sombra.                |
| En móvil el juego no es jugable (sin teclado)                                                         | Asumido: los controles táctiles quedan fuera de alcance.                         |

---

## Qué **no** entra en esta spec

- Guardar puntuaciones en Supabase.
- Cambios en los datos de la ficha (salvo el id) o en otros juegos.
- Componentes o motores genéricos aparte de `registry.ts`.
- Hold, bolsa de 7, rotación antihoraria, SRS y DAS/ARR.
- La pieza "tuerca", el tema claro y el sonido.
- Controles táctiles y móvil.
- Tests automatizados.

Si alguna de estas llega a hacerse, irá en su propia spec.
