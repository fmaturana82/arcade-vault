# SPEC 09 — Juego SERPENTINA jugable en canvas

**Estado:** Implementado
**Depende de:** SPEC 05 (`05-juego-meteoro-canvas.md`), SPEC 06 (`06-catalogo-leaderboard-supabase.md`), SPEC 07 (`07-juego-tetris-canvas.md`, crea el registro `PLAYABLE`)
**Fecha:** 2026-12-09
**Objetivo:** Hacer jugable la ficha existente SERPENTINA (`serpentina`) con un motor en canvas diseñado desde cero y jugable en `#/juegos/serpentina/jugar`, que usa el HUD, la pausa, el modal de fin de partida y el leaderboard de la plataforma.

---

## Alcance

### Entra

- **Ficha en el catálogo:** se hace jugable la ficha existente `serpentina` (ARCADE, verde, `cover-snake`, `best` 7820, `plays` "9.1K", `sort_order` 3). La migración `supabase/migrations/20261209150000_game_serpentina.sql` (aplicada con MCP `apply_migration`) hace un `update` solo del `long`:
  - Nuevo `long`: "Una serpiente de luz recorre la grilla devorando frutas de neón. Cada bocado la alarga y cada cinco la acelera. Un choque contra el muro o tu propia cola y se acabó."
  - El `short` ("Crece sin morder tu propia cola."), el título, el color y la portada `.cover-snake` no cambian. Sus 12 scores y su `best` se conservan.
- **Motor** en TypeScript puro (sin React) `games/serpentina/engine.ts`, con un diseño nuevo (no hay código de referencia). Rejilla de 32×24 celdas de 25 px sobre un mundo de 800×600 con paredes. El bucle usa `requestAnimationFrame` con `dt` limitado a 50 ms y un acumulador que avanza la serpiente una celda por paso.
- **Mecánicas:**
  - 1 vida. Chocar con una pared o con el propio cuerpo termina la partida.
  - **Inicio:** la serpiente aparece con 3 segmentos en el centro (cabeza en la celda `(16, 12)`, cuerpo hacia la izquierda), mirando a la derecha, y queda quieta. La primera flecha o tecla WASD la pone en marcha en esa dirección. La primera pulsación no puede ser a la izquierda (sería un giro de 180°).
  - **Giros:** cola de giros de como máximo 2 entradas. Cada paso consume una. Se descarta un giro opuesto a la dirección vigente o igual a ella.
  - **Comida:** siempre hay exactamente una fruta en una celda libre elegida al azar. Al comerla la serpiente crece 1 segmento y aparece otra fruta.
  - **Puntos:** cada fruta suma `10 × nivel`.
  - **Niveles:** `nivel = 1 + floor(frutas comidas / 5)`.
  - **Velocidad:** `pasos/s = min(20, 7 + nivel)`. El nivel 1 va a 8 pasos/s y el tope de 20 llega en el nivel 13.
  - **Colisión con la cola:** la celda que deja libre la cola en ese mismo paso cuenta como libre, salvo que la serpiente acabe de comer.
  - **Tablero lleno:** si no queda ninguna celda libre para la fruta, la partida termina como si hubiera chocado.
- **API del motor:** `createSerpentinaGame(canvas, callbacks)` devuelve `{ pause, resume, restart, destroy }`. Gestiona su propio `requestAnimationFrame` y sus listeners, y los elimina en `destroy()`. Emite `onStats` al crearse, al reiniciar y en cada cambio.
- **Estética neón** (con `/frontend-design`), dibujada con formas vectoriales y sin imágenes:
  - Rejilla tenue sobre el fondo oscuro y borde del tablero visible para marcar las paredes.
  - Serpiente verde `#00ff88` con la cabeza más brillante y con ojos que miran hacia la dirección de avance. Glow con `shadowBlur` solo en la cabeza y en la fruta.
  - **Frutas vectoriales:** 5 tipos (manzana, cereza, uva, limón y sandía) con los colores del vault y tonos exactos de `/frontend-design`. El tipo de cada fruta nueva se elige al azar y no cambia los puntos. Laten suavemente para que se vean.
  - **Fin:** la serpiente parpadea y se deshace en chispas verdes durante ~1 s.
  - El canvas no dibuja HUD, ni texto de GAME OVER ni de PAUSA, ni reinicia con tecla.
- **Canvas nítido:** resolución lógica 800×600 escalada por `devicePixelRatio`. Ocupa el 100 % de `.crt-screen` (4:3) con la clase `.serpentina-canvas`.
- **Wrapper React** `components/arcade/games/SerpentinaGame.tsx` (`"use client"`), mismo patrón que `MeteoroGame.tsx` y `BloqueBusterGame.tsx`: `useRef` al canvas, callbacks en ref, motor creado en `useEffect` y destruido en el cleanup (seguro con Strict Mode), `paused` y `runId` por props.
- **Entrada en el registro** `PLAYABLE["serpentina"]` con `SerpentinaGame`, la pista de controles y el `aria-label` "SERPENTINA: serpiente de luz y frutas de neón".
- **HUD de la plataforma:** Puntuación, Vidas y Nivel vienen del motor. Dos stats extra:
  - "LONGITUD": segmentos de la serpiente, con tres dígitos (`003`).
  - "VELOCIDAD": pasos por segundo, con dos dígitos (`08`).
- **Controles de teclado:** `←` `↑` `→` `↓` y `W` `A` `S` `D` giran la serpiente · `P` / `Escape` pausan o reanudan. Mientras el juego está montado y el foco no está en un `input`, se hace `preventDefault` de las flechas y Espacio para que la página no haga scroll.
- **Pausa:** PAUSA/REANUDAR y `P`/`Escape` detienen el motor y muestran el overlay "EN PAUSA" existente. Los giros pulsados en pausa se ignoran.
- **Fin de partida:** al chocar o llenar el tablero (tras ~1 s de chispas) o al pulsar FIN se abre el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN usa el `onSaveScore` actual (`localStorage` `av_scores`). JUGAR DE NUEVO llama a `restart()`.
- **Pista de controles** bajo el CRT: "←↑→↓/WASD GIRAR · P PAUSA".

### No entra

- Guardar puntuaciones en Supabase (Server Action, política `insert`, `updateTag("games")`). Irá en su propia spec.
- Usar `references/source-assets/snake-assets/fruits.png` o `sprites.js`. Es arte recortado de un juego comercial.
- Spritesheet propio o con licencia para las frutas.
- Cambiar en la ficha `serpentina` algo que no sea `long` (id, título, `short`, color, portada) o sus scores.
- Cambiar otros juegos, sus fichas o sus simulaciones.
- Cambiar `GamePlayer.tsx` o la interfaz de `registry.ts` (`PlayableProps`, `PlayableEntry`).
- Componentes o motores genéricos aparte del registro (`GameCanvas`, clase base de motor, etc.).
- Sonido.
- Obstáculos, frutas bonus, puntos distintos por tipo de fruta, modo toroidal o mecánicas nuevas.
- Controles táctiles o adaptación jugable a móvil.
- Autopausa al cambiar de pestaña (el límite de `dt` evita saltos).
- Actualizar `best` y `plays` automáticamente.
- Tests automatizados (no hay test runner).

---

## Modelo de datos

### `public.games` (sin cambios de esquema)

`update public.games set long = '…' where id = 'serpentina'`. Los 12 scores de `serpentina` se mantienen. No se regeneran tipos.

### `games/serpentina/engine.ts` (nuevo)

```ts
export const W = 800;
export const H = 600;
export const COLS = 32;
export const ROWS = 24;
export const CELL = 25;

export type Dir = "up" | "down" | "left" | "right";
export type FruitKind = "apple" | "cherry" | "grape" | "lemon" | "watermelon";
export interface Cell {
  x: number; // 0–31
  y: number; // 0–23
}

export interface SerpentinaStats {
  score: number;
  lives: number; // 1 jugando, 0 tras el fin
  level: number;
  /** Segmentos de la serpiente. */
  length: number;
  /** Pasos por segundo: min(20, 7 + nivel). */
  speed: number;
}
export interface SerpentinaCallbacks {
  /** Solo se llama cuando cambia algún valor (y al crear/reiniciar). */
  onStats: (stats: SerpentinaStats) => void;
  onGameOver: (finalScore: number) => void;
  /** Tecla P / Escape. */
  onTogglePause: () => void;
}
export interface SerpentinaGame {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
}
export function createSerpentinaGame(
  canvas: HTMLCanvasElement,
  callbacks: SerpentinaCallbacks,
): SerpentinaGame;
```

Estado interno: `"ready" | "playing" | "gameover"` más `paused: boolean`. `"ready"` es la serpiente quieta antes del primer giro. `"gameover"` dura las chispas (~1 s) y después llama a `onGameOver`. La serpiente es un `Cell[]` con la cabeza en el índice 0. La cola de giros es un `Dir[]` de como máximo 2 elementos.

### `components/arcade/games/SerpentinaGame.tsx` (nuevo)

Recibe `PlayableProps` y adapta `SerpentinaStats` → `PlayableStats`: `length` va a `extra` como `{ label: "LONGITUD", value: "003" }` y `speed` como `{ label: "VELOCIDAD", value: "08" }`.

---

## Plan de implementación

Antes de tocar cualquier API de Next, leer la guía correspondiente en `node_modules/next/dist/docs/`. Este juego solo usa React en cliente.

1. **Ficha.** Crear y aplicar `supabase/migrations/20261209150000_game_serpentina.sql` con el `update` del `long`. Un `select` en Supabase confirma el texto nuevo y que siguen los 12 scores con máximo 7820. Tras `npm run build`, `#/juegos/serpentina` muestra el `long` nuevo y el top 10 real.
2. **Motor base.** `games/serpentina/engine.ts` con constantes, serpiente, cola de giros, paso de la rejilla, colisiones con paredes y cuerpo, aparición de fruta en celda libre y bucle con `dt` ≤ 50 ms y acumulador. `npm run lint` pasa.
3. **Progresión.** Puntos `10 × nivel`, nivel cada 5 frutas, velocidad `min(20, 7 + nivel)`, fin por choque o tablero lleno.
4. **API y callbacks.** `createSerpentinaGame`, `pause/resume/restart/destroy`, `onStats` (al crear, al reiniciar y en cambios), `onGameOver` (~1 s tras el choque), `onTogglePause`. Teclado con limpieza en `destroy()` y `preventDefault` fuera de inputs. Sin HUD, GAME OVER ni PAUSA en el canvas.
5. **Wrapper React.** `SerpentinaGame.tsx` con canvas escalado por `devicePixelRatio`, adaptación de `length` y `speed` a `extra` y montaje/desmontaje limpios.
6. **Registro.** Añadir `PLAYABLE["serpentina"]`. `#/juegos/serpentina/jugar` monta el canvas en lugar de `.game-arena`. `npm run build` pasa.
7. **Estética neón.** Con `/frontend-design`: rejilla, borde, serpiente con ojos, los 5 tipos de fruta vectoriales con latido, chispas del fin y CSS mínimo en `app/globals.css` (`.serpentina-canvas`).
8. **Verificación.** `npm run lint`, `npm run build` y prueba manual con Playwright (capturas en `.playwright-screenshots/`).

Archivos nuevos: `games/serpentina/engine.ts`, `components/arcade/games/SerpentinaGame.tsx`, `supabase/migrations/20261209150000_game_serpentina.sql`.
Archivos modificados: `components/arcade/games/registry.ts`, `app/globals.css`.

---

## Criterios de aceptación

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] MCP `list_migrations` incluye la versión `20261209150000`.
- [ ] `select long from games where id = 'serpentina'` devuelve el texto nuevo. `short`, `title`, `color`, `cover`, `best` y `plays` no cambian.
- [ ] `select count(*), max(score) from scores where game_id = 'serpentina'` devuelve 12 y 7820, los mismos valores que antes de la spec.
- [ ] `#/juegos/serpentina` muestra el detalle con el `long` nuevo, el top 10 real y fechas `DD/MM/AAAA`.
- [ ] En `#/juegos/serpentina/jugar` hay un `<canvas>` dentro de `.crt-screen` con la rejilla, la serpiente de 3 segmentos quieta en el centro mirando a la derecha y una fruta. No aparece `.game-arena`.
- [ ] Al empezar, el HUD muestra Puntuación `0`, Vidas `♥`, Nivel `01`, LONGITUD `003` y VELOCIDAD `08`.
- [ ] La serpiente no se mueve hasta pulsar una flecha o WASD. `←` o `A` como primera tecla no la ponen en marcha.
- [ ] Las flechas y `W` `A` `S` `D` giran la serpiente. Un giro de 180° se ignora. Dos giros rápidos (p. ej. `↑` y `←` dentro del mismo paso) se aplican los dos, en pasos consecutivos.
- [ ] Pulsar flechas o Espacio no hace scroll.
- [ ] Comer una fruta en el nivel 1 suma exactamente 10 puntos en "Puntuación", y en el nivel N suma `10 × N`. LONGITUD sube en 1 y aparece otra fruta en una celda libre.
- [ ] Las frutas aparecen con los 5 tipos (manzana, cereza, uva, limón y sandía) y todas valen lo mismo.
- [ ] Tras la 5.ª fruta, Nivel pasa a `02` y VELOCIDAD a `09`. VELOCIDAD llega a `20` en el nivel 13 y no sube después.
- [ ] Chocar con una pared o con el cuerpo pone Vidas en `—`, la serpiente parpadea y se deshace en chispas, y ~1 s después se abre "FIN DEL JUEGO" con la misma puntuación que el HUD.
- [ ] Avanzar hacia la celda que ocupa la cola justo en ese paso no es un choque (salvo que la serpiente acabe de comer).
- [ ] FIN abre el mismo modal en cualquier momento y el juego queda detenido.
- [ ] PAUSA y `P`/`Escape` congelan el juego y muestran "EN PAUSA". Los giros pulsados en pausa no se aplican. REANUDAR o `P` lo continúan desde el mismo estado.
- [ ] GUARDAR PUNTUACIÓN añade `{ game: "serpentina", score, name, at }` a `av_scores` en `localStorage`.
- [ ] JUGAR DE NUEVO reinicia a Puntuación 0, 1 vida, Nivel 01, LONGITUD 003, VELOCIDAD 08 y la serpiente quieta en el centro.
- [ ] Al salir con SALIR o cambiar de ruta no quedan bucles ni listeners: las flechas vuelven a hacer scroll y la consola no muestra errores.
- [ ] Escribir en el input de iniciales del modal (incluidos Espacio y `W` `A` `S` `D`) no afecta al juego.
- [ ] El canvas se ve nítido con `devicePixelRatio` 2 y llena el CRT sin deformarse a 1280 px de ancho.
- [ ] La pista bajo el CRT dice "←↑→↓/WASD GIRAR · P PAUSA".
- [ ] METEORO, CAÍDA y BLOQUE BUSTER se juegan igual que antes. El resto de fichas sigue con la simulación.
- [ ] El juego no carga ninguna imagen: no hay peticiones a `fruits.png` ni a otro archivo de imagen.
- [ ] Ningún texto visible usa el nombre comercial del género ("Snake").
- [ ] `GamePlayer.tsx` no cambia y no hay componentes genéricos nuevos aparte de `registry.ts`.

---

## Decisiones tomadas y descartadas

| Decisión                                           | Alternativa descartada                                | Motivo                                                                                                                                        |
| -------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Hacer jugable la ficha existente SERPENTINA        | Ficha nueva con portada y seed propios                | Lo decide el usuario: SERPENTINA ya representa este juego y conserva su leaderboard.                                                          |
| Mantener el id `serpentina`                        | Renombrarlo como hizo SPEC 07 con `tetris`            | Sin mover scores y sin marca registrada en la URL.                                                                                            |
| `update` solo del `long`                           | Sin migración / reescribir también `short`            | Lo decide el usuario: el `long` hablaba de "núcleos magenta" y ahora hay frutas. El `short` sigue siendo válido.                              |
| Nombre SERPENTINA (el de la ficha)                 | El nombre comercial del género                        | Original, legible en pixel y sin marca registrada.                                                                                            |
| Diseño desde cero                                  | Port de una referencia                                | No hay código de referencia en `references/started-games/`.                                                                                   |
| Frutas vectoriales neón (5 tipos)                  | `fruits.png` de `references/source-assets/`           | El PNG es un recorte del Snake de Google: arte de terceros. Los vectores encajan con METEORO, CAÍDA y BLOQUE BUSTER y no cargan imágenes.     |
| Frutas vectoriales                                 | Un único núcleo magenta / spritesheet propio ya       | Lo decide el usuario: conserva la variedad de frutas sin depender de assets. Un spritesheet propio iría en otra spec.                         |
| Paredes que matan                                  | Tablero toroidal                                      | Lo decide el usuario: es lo clásico y lo más legible.                                                                                         |
| 1 vida                                             | 3 vidas con reaparición                               | Lo decide el usuario: un choque es el fin, como en el género.                                                                                 |
| `10 × nivel` por fruta                             | Fruta bonus temporal / puntos por tipo                | Lo decide el usuario. Con nivel cada 5 frutas, el récord sembrado (7.820) se alcanza en el nivel 18 (~86 frutas, serpiente de ~89 segmentos). |
| Nivel cada 5 frutas y `min(20, 7 + nivel)` pasos/s | Obstáculos por nivel / aceleración continua por fruta | Lo decide el usuario. El tope evita una velocidad injugable. 20 pasos/s son 50 ms por paso, igual que el límite de `dt`.                      |
| Rejilla 32×24 de 25 px                             | 20×15 de 40 px / 40×30 de 20 px                       | Lo decide el usuario: cubre 800×600 exactos (4:3) con espacio para partidas largas y frutas legibles.                                         |
| Flechas + WASD con cola de 2 giros                 | Solo flechas / sin cola                               | Lo decide el usuario. La cola evita perder giros rápidos y el filtro de 180° evita morderse al instante.                                      |
| Serpiente quieta hasta el primer giro              | Arranque inmediato                                    | Lo decide el usuario: el jugador elige cuándo empieza.                                                                                        |
| ~1 s de chispas antes del modal                    | Modal inmediato                                       | Mismo retardo que METEORO, CAÍDA y BLOQUE BUSTER.                                                                                             |
| Stats extra LONGITUD y VELOCIDAD                   | Solo LONGITUD / sin extras                            | Lo decide el usuario: muestran el progreso y la dificultad actual.                                                                            |
| Sin sonido                                         | Bips con WebAudio y tecla `M`                         | Lo decide el usuario: no hay assets propios y simplifica el HUD.                                                                              |
| Registro ligero `PLAYABLE` (SPEC 07)               | Una rama `if (id === …)` en `GamePlayer`              | Cada juego añade una entrada y `GamePlayer` no crece.                                                                                         |
| Leaderboard de solo lectura con el seed de SPEC 06 | Guardar en Supabase ya                                | El guardado en Supabase va en su propia spec, que aún no existe.                                                                              |
| HUD y modal de la plataforma                       | HUD en canvas                                         | Una sola fuente visual.                                                                                                                       |
| `onStats` solo en cambios (y al crear/reiniciar)   | Emitir cada frame                                     | Evita 60 renders/s de React. La emisión inicial pone 1 vida, LONGITUD y VELOCIDAD en el HUD.                                                  |

---

## Riesgos identificados

| Riesgo                                                                | Mitigación                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Doble montaje de Strict Mode crea dos bucles o listeners              | `destroy()` cancela el rAF y quita listeners. El wrapper lo llama en el cleanup.                  |
| Listeners globales interfieren con el modal o la Nav                  | Ignorar eventos en `input`/`textarea`, en pausa (salvo `P`/`Escape`) o tras el fin.               |
| El HUD arranca con 3 vidas (`PLAYABLE_INITIAL` de `GamePlayer`)       | El motor emite `onStats` al crearse y al reiniciar con `lives: 1`.                                |
| El catálogo cacheado (`cacheTag("games")`) no muestra el `long` nuevo | Aparece tras `npm run build` o `updateTag("games")`. Documentado en la verificación.              |
| Con un frame largo se saltan pasos y la serpiente atraviesa algo      | `dt` ≤ 50 ms y el acumulador procesa los pasos de uno en uno, comprobando colisiones en cada uno. |
| Elegir celda libre al azar es lento con la serpiente muy larga        | Se eligen entre la lista de celdas libres (768 como máximo), no por reintentos al azar.           |
| Tablero lleno sin celda para la fruta                                 | Se trata como fin de partida.                                                                     |
| En móvil el juego no es jugable (sin teclado)                         | Asumido: los controles táctiles quedan fuera de alcance.                                          |

---

## Qué **no** entra en esta spec

- Guardar puntuaciones en Supabase.
- `fruits.png` y `sprites.js`, o cualquier spritesheet de frutas.
- Cambios en la ficha `serpentina` aparte del `long`, en sus scores o en otros juegos.
- Cambios en `GamePlayer.tsx` o en la interfaz del registro.
- Componentes o motores genéricos aparte de `registry.ts`.
- Sonido, obstáculos, frutas bonus, modo toroidal y mecánicas nuevas.
- Controles táctiles y móvil.
- Tests automatizados.

Si alguna de estas llega a hacerse, irá en su propia spec.
