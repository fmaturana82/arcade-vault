# Mapa de integración de juegos en Arcade Vault

Estado tras SPEC 05 y SPEC 06. Antes de citar un archivo o un export en la spec, compruébalo con `Read`/`Grep`: el código puede haber cambiado desde que se escribió este mapa.

## Flujo de un juego jugable

```
Supabase public.games ──getGames() ("use cache", cacheTag "games")──▶ app/page.tsx
   └─▶ <ArcadeApp games> ─▶ GamesProvider (useGames: games, getGame)
         ├─ lib/route.ts  hashToRoute(hash, games)   #/juegos/<id>/jugar
         └─ GamePlayer.tsx
              ├─ HUD (Jugador, Puntuación, Vidas, Nivel, + extras)
              ├─ .crt > .crt-screen ─▶ canvas del juego  (o .game-arena simulada)
              ├─ overlay "EN PAUSA"
              └─ modal "FIN DEL JUEGO" ─ onSaveScore ─▶ localStorage av_scores
Supabase public.scores ──lib/scores.ts (cliente navegador)──▶ useScores.ts
   └─ Salón de la Fama, Detalle, Home (ticker y top de hoy), filtrado por game_id
```

## Archivos y responsabilidades

| Archivo                                                    | Qué hace                                                                                                                                                                                             | ¿Lo toca un juego nuevo?                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `lib/games.ts`                                             | `getGames()`: lee `games` ordenado por `sort_order`, cacheado (`cacheLife("hours")`, `cacheTag("games")`).                                                                                           | No                                               |
| `lib/data.ts`                                              | Tipos `Game`, `Category`, `GameColor`, `ScoreRow`. `CATS`, `formatScore`, `formatDate`, `formatAgo`.                                                                                                 | No                                               |
| `components/arcade/GamesContext.tsx`                       | `GamesProvider` / `useGames()` → `{ games, getGame(id) }`.                                                                                                                                           | No                                               |
| `lib/route.ts`                                             | `hashToRoute(hash, games)`, `routeToHash`. Un id que no existe redirige a Biblioteca.                                                                                                                | No                                               |
| `components/arcade/GamePlayer.tsx`                         | HUD, PAUSA/FIN/SALIR, CRT, overlay, modal, guardado. Hoy METEORO va con `isMeteoro` (rama fija).                                                                                                     | Sí, una vez: el paso 0 lo pasa al registro.      |
| `components/arcade/games/registry.ts`                      | (Aún no existe.) Mapa `PLAYABLE` id → `{ Component, controls, ariaLabel }`.                                                                                                                          | Sí: una entrada por juego.                       |
| `components/arcade/games/MeteoroGame.tsx`                  | **Wrapper canónico**: canvas con `devicePixelRatio`, callbacks en ref, motor en `useEffect` destruido en el cleanup, `paused` y `runId`.                                                             | Solo en el paso 0 (adaptarlo a `PlayableProps`). |
| `games/meteoro/engine.ts`                                  | **Motor canónico**: `W`/`H` exportados, `InputState`, mundo, `GameLoop` con `dt` ≤ 50 ms, `createMeteoroGame(canvas, callbacks)` → `{ pause, resume, restart, destroy }`, `onStats` solo en cambios. | No (modelo a copiar)                             |
| `lib/scores.ts`, `components/arcade/useScores.ts`          | `fetchLeaderboard(gameId, 10)`, `fetchRecentScores`, `fetchTopPlayersToday`, `fetchPlayerBest`. Hooks con estados loading/ready/error.                                                               | No: funcionan con cualquier `game_id`.           |
| `components/arcade/RankStates.tsx`                         | Skeleton, vacío y error de los rankings.                                                                                                                                                             | No                                               |
| `app/globals.css`                                          | Portadas `.cover-*` (fondo + `::before`/`::after`), `.crt`, `.crt-screen` (4:3), `.meteoro-canvas`, `.meteoro-controls`, `.hud-stat`.                                                                | Sí: portada y CSS mínimo del canvas.             |
| `supabase/migrations/20261124195106_games_scores.sql`      | Esquema `games`/`scores`, RLS solo `select`, RPC `top_players_today`.                                                                                                                                | No                                               |
| `supabase/migrations/20261124195153_seed_games_scores.sql` | Seed de los 9 juegos y CTE `players` (18 nombres) para 12 scores por juego.                                                                                                                          | No: copiar su patrón en la migración nueva.      |

## Restricciones del esquema (`public.games` / `public.scores`)

- `games.cat` ∈ `ARCADE`, `PUZZLE`, `SHOOTER`, `VERSUS`. `games.color` ∈ `cyan`, `magenta`, `yellow`, `green`.
- `games.sort_order` es `unique`: la ficha nueva usa `max(sort_order) + 1`.
- `games.plays` es `text` (`"8.2K"`) y `games.best` es `integer`. Los dos son estáticos.
- `scores.name` mide de 1 a 10 caracteres y va en mayúsculas. `scores.score >= 0`. `user_id` siempre null (no hay Auth).
- RLS: solo `select` para `anon`/`authenticated`. La app no puede insertar: las migraciones se aplican con MCP `apply_migration`.
- No hay cambios de esquema → no hace falta `generate_typescript_types`.

### Patrón de la migración de una ficha nueva

```sql
-- SPEC NN — Ficha de <TÍTULO> y 12 puntuaciones semilla.
insert into public.games (id, title, short, long, cat, cover, color, best, plays, sort_order)
values ('<id>', '<TÍTULO>', '<short>', '<long>', '<CAT>', 'cover-<id>', '<color>', <best>, '<plays>',
        (select coalesce(max(sort_order), 0) + 1 from public.games));

with players (name) as (values ('PX_KAI'), ('NEONFOX'), /* … mismos 18 nombres del seed … */ ('JOY_STK')),
picks as (select p.name, row_number() over (order by random()) as rn from players p)
insert into public.scores (game_id, name, score, created_at)
select '<id>', name,
       case when rn = 1 then <best> else floor(<best> * (0.30 + random() * 0.68))::integer end,
       now() - random() * interval '30 days'
from picks where rn <= 12;
```

## Referencias ↔ fichas existentes

| Referencia     | Ficha simulada parecida                                       | Nota                                                                                |
| -------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `02-asteroids` | `rocas` (simulada), `meteoro` (ya jugable)                    | Ya portado como METEORO (SPEC 05). `rocas` no se toca salvo que el usuario lo pida. |
| `03-tetris`    | `caida` (PUZZLE, magenta, `cover-tetro`)                      | Candidata a hacerse jugable con su ficha.                                           |
| `04-arkanoid`  | `bloque-buster` (ARCADE, cyan, `cover-bricks`)                | Tiene `levels.js` y `assets/`: revisar cómo se cargan los assets (¿`public/`?).     |
| Sin referencia | `serpentina`, `gloton`, `invasores`, `ranaria`, `duelo-pixel` | Candidatas para juegos desde cero. `duelo-pixel` es VERSUS (2 jugadores locales).   |

Nunca uses en la UI los nombres comerciales (Asteroids, Tetris, Arkanoid, Breakout, Pac-Man, Space Invaders, Frogger, Pong, Snake…).

## Guardado de puntuaciones

- Hoy: `onSaveScore({ game, score, name })` → `localStorage` `av_scores`. Esas puntuaciones **no** salen en los rankings.
- SPEC 07 (pendiente) moverá el guardado a Supabase (Server Action, validación, política `insert`, `updateTag("games")`). Si ya existe cuando uses este skill, la spec del juego usa ese mecanismo y su criterio de aceptación comprueba la fila en `scores`.

## Caché del catálogo

Una ficha nueva o editada en `games` aparece tras un `npm run build` o un `updateTag("games")`, o cuando caduca `cacheLife("hours")`. El build necesita Supabase accesible.
