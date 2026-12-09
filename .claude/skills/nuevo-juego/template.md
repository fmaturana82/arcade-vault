# Plantilla — spec de juego jugable

> Copia desde `# SPEC` hasta el final. Sustituye todos los `{{…}}`. Los bloques entre `<!-- SI … -->` y `<!-- FIN -->` se quedan o se quitan enteros según la condición (quita también los comentarios). `<Nombre>` = id en PascalCase (`caida` → `Caida`).

---

# SPEC {{NN}} — Juego {{TÍTULO}} jugable en canvas

**Estado:** Borrador
**Depende de:** SPEC 05 (`05-juego-meteoro-canvas.md`), SPEC 06 (`06-catalogo-leaderboard-supabase.md`){{, otras}}
**Fecha:** {{fecha del contexto de sesión}}
**Objetivo:** {{una frase: qué juego, de dónde sale (referencia o desde cero), dónde se juega (`#/juegos/<id>/jugar`) y que usa el HUD, la pausa, el modal y el leaderboard de la plataforma}}

---

## Alcance

### Entra

<!-- SI registro NO existe -->

- **Registro de juegos jugables** `components/arcade/games/registry.ts` (`"use client"`): mapa `PLAYABLE` id → `{ Component, controls, ariaLabel }`. METEORO pasa a ser su primera entrada (su `tripleShot` se expone como stat extra "DISPARO"). `GamePlayer.tsx` sustituye `isMeteoro` por `PLAYABLE[id]`: si hay entrada, monta su componente dentro de `.crt-screen`; si no, sigue la simulación actual. METEORO se ve y se juega igual que antes.

<!-- FIN -->

- **Ficha en el catálogo** (`public.games`, migración `supabase/migrations/{{timestamp}}_game_{{id}}.sql` aplicada con MCP `apply_migration`):

<!-- SI ficha nueva -->

- Nueva: `id: "{{id}}"`, `title: "{{TÍTULO}}"`, `cat: "{{CAT}}"`, `color: "{{color}}"`, `cover: "cover-{{id}}"`, `best: {{best}}`, `plays: "{{plays}}"`, `sort_order: {{siguiente}}`.
- `short`: "{{short}}"
- `long`: "{{long}}"
- **Seed:** 12 puntuaciones con nombres del CTE `players` de la migración seed de SPEC 06, sin repetir nombre. La #01 vale exactamente `best`, el resto desciende. `created_at = now() - random() * interval '30 days'` y `user_id` null.
- Aparece en Biblioteca ({{filtros}}), en Detalle y en una pestaña nueva del Salón de la Fama. {{Aparece / No aparece}} en la Home (que muestra los 6 primeros por `sort_order`).

<!-- FIN -->
<!-- SI ficha existente -->

- Se hace jugable la ficha existente `{{id}}`. {{Campos que cambian con `update`, o "la ficha no cambia y la migración no hace falta"}}. Sus scores y su `best` se conservan.

<!-- FIN -->
<!-- SI portada nueva -->

- **Portada CSS** `.cover-{{id}}` en `app/globals.css`, con la misma técnica que las demás (fondo + `::before` / `::after`) y acento {{color}}. Debe distinguirse de {{portadas parecidas}}.

<!-- FIN -->

- **Motor** en TypeScript puro (sin React) `games/{{id}}/engine.ts`, {{port fiel de `references/started-games/<carpeta>/game.js` | diseño nuevo}}: {{clases/entidades}}, mundo {{W×H}} ({{toroidal | con paredes}}), `dt` limitado a 50 ms.
- **Mecánicas:** {{lista exacta: vidas, puntos por acción, niveles y dificultad, power-ups, condiciones de muerte}}.
- **API del motor:** `create{{Nombre}}Game(canvas, callbacks)` devuelve `{ pause, resume, restart, destroy }`. Gestiona su propio `requestAnimationFrame` y sus listeners, y los elimina en `destroy()`.
- **Estética neón** (con `/frontend-design`): {{colores por entidad}}, glow con `shadowBlur` solo en las entidades principales. El canvas no dibuja HUD ni texto de GAME OVER{{, ni reinicia con tecla}}.
- **Canvas nítido:** resolución lógica {{W×H}} escalada por `devicePixelRatio`. Ocupa el 100 % de `.crt-screen` (4:3){{; si la proporción no es 4:3, cómo se encaja}}.
- **Wrapper React** `components/arcade/games/{{Nombre}}Game.tsx` (`"use client"`), mismo patrón que `MeteoroGame.tsx`: `useRef` al canvas, callbacks en ref, motor creado en `useEffect` y destruido en el cleanup (seguro con Strict Mode), `paused` y `runId` por props.
- **Entrada en el registro** `PLAYABLE["{{id}}"]` con su componente, la pista de controles y el `aria-label` del canvas.
- **HUD de la plataforma:** Puntuación, Vidas y Nivel vienen del motor. {{Stats extra: etiqueta → valor, o "Sin stats extra"}}.
- **Controles de teclado:** {{teclas → acción}}. `P` / `Escape` pausan o reanudan. Mientras el juego está montado y el foco no está en un `input`, se hace `preventDefault` de {{teclas}} para que la página no haga scroll.
- **Pausa:** PAUSA/REANUDAR y `P`/`Escape` detienen el motor y muestran el overlay "EN PAUSA" existente.
- **Fin de partida:** {{condición}} (tras ~{{n}} s) o FIN abren el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN usa el `onSaveScore` actual ({{`localStorage` `av_scores` | mecanismo de SPEC 07}}). JUGAR DE NUEVO llama a `restart()`.
- **Pista de controles** bajo el CRT: "{{TEXTO}}".

### No entra

- {{Guardar puntuaciones en Supabase (va en SPEC 07) — quitar si SPEC 07 ya existe}}
- Cambiar otros juegos, sus fichas o sus simulaciones.
- Componentes o motores genéricos aparte del registro (`GameCanvas`, clase base de motor, etc.).
- Controles táctiles o adaptación jugable a móvil.
- {{Sonido, mecánicas nuevas, editor de niveles…}}
- Actualizar `best` y `plays` automáticamente.
- Tests automatizados (no hay test runner).

---

## Modelo de datos

<!-- SI ficha nueva -->

### `public.games` / `public.scores` (sin cambios de esquema)

Una fila nueva en `games` y 12 en `scores`. No se regeneran tipos.
<!-- FIN -->
<!-- SI ficha existente -->

### `public.games` (sin cambios de esquema)

{{`update` de la fila `{{id}}` o ningún cambio}}. Los scores existentes se mantienen.
<!-- FIN -->

<!-- SI registro NO existe -->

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

<!-- FIN -->

### `games/{{id}}/engine.ts` (nuevo)

```ts
export interface {{Nombre}}Stats {
  score: number;
  lives: number;
  level: number;
  {{campos extra}}
}
export interface {{Nombre}}Callbacks {
  /** Solo se llama cuando cambia algún valor. */
  onStats: (stats: {{Nombre}}Stats) => void;
  onGameOver: (finalScore: number) => void;
  /** Tecla P / Escape. */
  onTogglePause: () => void;
}
export interface {{Nombre}}Game {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
}
export function create{{Nombre}}Game(canvas: HTMLCanvasElement, callbacks: {{Nombre}}Callbacks): {{Nombre}}Game;
```

Estado interno: {{estados}} más `paused: boolean`.

### `components/arcade/games/{{Nombre}}Game.tsx` (nuevo)

Recibe `PlayableProps` y adapta `{{Nombre}}Stats` → `PlayableStats` (los campos extra van a `extra`).

---

## Plan de implementación

<!-- SI registro NO existe -->

0. **Registro.** Crear `components/arcade/games/registry.ts`, adaptar `MeteoroGame.tsx` a `PlayableProps` (DISPARO por `extra`), registrar METEORO y sustituir `isMeteoro` en `GamePlayer.tsx` por `PLAYABLE[id]` (HUD extra y pista de controles desde la entrada). METEORO se juega igual. `npm run build` pasa.

<!-- FIN -->

1. **Ficha y portada.** Crear y aplicar la migración {{insert + seed | update}}. {{Añadir `.cover-<id>` con `/frontend-design`.}} `select` en Supabase confirma la fila {{y 12 scores}}. Tras `npm run build`, `#/juegos/{{id}}` muestra el detalle con el top 10 real.
2. **Motor base.** `games/{{id}}/engine.ts` con utilidades, entidades tipadas y bucle{{, portando `game.js`}}. `npm run lint` pasa.
3. **API y callbacks.** `create{{Nombre}}Game`, `pause/resume/restart/destroy`, `onStats` (solo en cambios), `onGameOver`, `onTogglePause`. Sin HUD ni GAME OVER en el canvas. Listeners con limpieza y `preventDefault` fuera de inputs.
4. **Wrapper React.** `{{Nombre}}Game.tsx` con canvas escalado por `devicePixelRatio` y montaje/desmontaje limpios.
5. **Registro.** Añadir `PLAYABLE["{{id}}"]`. `#/juegos/{{id}}/jugar` monta el canvas en lugar de `.game-arena`. `npm run build` pasa.
6. **Estética neón.** Con `/frontend-design`: paleta, glow, CSS mínimo en `app/globals.css`.
7. **Verificación.** `npm run lint`, `npm run build` y prueba manual con Playwright (capturas en `.playwright-screenshots/`).

Archivos nuevos: `games/{{id}}/engine.ts`, `components/arcade/games/{{Nombre}}Game.tsx`, `supabase/migrations/{{timestamp}}_game_{{id}}.sql`{{, `components/arcade/games/registry.ts`}}.
Archivos modificados: `app/globals.css`{{, `components/arcade/GamePlayer.tsx`, `components/arcade/games/MeteoroGame.tsx`}}{{, `components/arcade/games/registry.ts`}}.

---

## Criterios de aceptación

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] MCP `list_migrations` incluye `{{timestamp}}_game_{{id}}`.

<!-- SI ficha nueva -->

- [ ] `select count(*) from scores where game_id = '{{id}}'` devuelve 12, el máximo es igual a `games.best` y ninguna fila tiene `user_id`.
- [ ] Biblioteca muestra la tarjeta {{TÍTULO}} ({{CAT}}, {{color}}) con `.cover-{{id}}` y aparece con los filtros TODOS y {{CAT}}.
- [ ] El Salón de la Fama tiene la pestaña {{TÍTULO}} y su podio/tabla coinciden con `select … where game_id = '{{id}}' order by score desc limit 10`.

<!-- FIN -->
<!-- SI ficha existente -->

- [ ] Los scores de `{{id}}` en Supabase no cambian (mismo `count(*)` y `max(score)` que antes).

<!-- FIN -->

- [ ] `#/juegos/{{id}}` muestra el detalle con el top 10 real y fechas `DD/MM/AAAA`.
- [ ] En `#/juegos/{{id}}/jugar` hay un `<canvas>` dentro de `.crt-screen` con {{estado inicial visible}}. No aparece `.game-arena`.
- [ ] {{Cada tecla → efecto}}. Pulsar esas teclas no hace scroll.
- [ ] {{Cada acción puntuable → puntos exactos en el HUD "Puntuación"}}.
- [ ] {{Vidas: qué pasa al morir}}. {{Nivel: qué lo sube y qué cambia}}.
- [ ] {{Cada stat extra del HUD y cuándo cambia}}
- [ ] PAUSA y `P`/`Escape` congelan el juego y muestran "EN PAUSA". REANUDAR o `P` lo continúan desde el mismo estado.
- [ ] {{Condición de fin}} abre "FIN DEL JUEGO" con la misma puntuación que el HUD. FIN abre el mismo modal en cualquier momento y el juego queda detenido.
- [ ] GUARDAR PUNTUACIÓN {{añade `{ game: "{{id}}", score, name, at }`a`av_scores` | guarda con el mecanismo de SPEC 07}}.
- [ ] JUGAR DE NUEVO reinicia a puntuación 0, {{vidas}} vidas y nivel 01.
- [ ] Al salir con SALIR o cambiar de ruta no quedan bucles ni listeners: las teclas vuelven a hacer scroll y la consola no muestra errores.
- [ ] Escribir en el input de iniciales del modal (incluido Espacio) no afecta al juego.
- [ ] El canvas se ve nítido con `devicePixelRatio` 2 y llena el CRT sin deformarse a 1280 px de ancho.
- [ ] METEORO{{ y los demás juegos registrados}} se juegan igual que antes; el resto de fichas sigue con la simulación.
- [ ] Ningún texto visible usa el nombre comercial del juego original ({{nombre}}).
- [ ] No hay componentes genéricos nuevos aparte de `registry.ts`.

---

## Decisiones tomadas y descartadas

| Decisión                                       | Alternativa descartada                             | Motivo                                                                      |
| ---------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------- |
| {{Ficha nueva `id`                             | hacer jugable `id` existente}}                     | {{la otra}}                                                                 | {{motivo / "Lo decide el usuario"}} |
| Nombre {{TÍTULO}}                              | {{otros nombres / el comercial}}                   | Original, legible en pixel y sin marca registrada.                          |
| Registro ligero `PLAYABLE`                     | Una rama `if (id === …)` por juego en `GamePlayer` | Lo decide el usuario: cada juego añade una entrada y `GamePlayer` no crece. |
| Leaderboard de solo lectura con seed (SPEC 06) | {{Guardar en Supabase ya / sin seed}}              | {{El guardado va en SPEC 07 / motivo}}.                                     |
| HUD y modal de la plataforma                   | HUD en canvas                                      | Una sola fuente visual.                                                     |
| {{Fidelidad al original}}                      | {{alternativa}}                                    | {{motivo}}                                                                  |
| {{Controles}}                                  | {{Táctil / ratón / WASD}}                          | {{motivo}}                                                                  |
| `onStats` solo en cambios                      | Emitir cada frame                                  | Evita 60 renders/s de React.                                                |

---

## Riesgos identificados

| Riesgo                                                         | Mitigación                                                                           |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Doble montaje de Strict Mode crea dos bucles o listeners       | `destroy()` cancela el rAF y quita listeners; el wrapper lo llama en el cleanup.     |
| Listeners globales interfieren con el modal o la Nav           | Ignorar eventos en `input`/`textarea`, en pausa o tras el fin.                       |
| El catálogo cacheado (`cacheTag("games")`) no muestra la ficha | Aparece tras `npm run build` o `updateTag("games")`. Documentado en la verificación. |

<!-- SI registro NO existe -->

| Mover METEORO al registro rompe su HUD o sus controles | Paso 0 aislado con su propio criterio de regresión antes de añadir el juego nuevo. |
<!-- FIN -->

| {{Riesgos propios: assets, proporción distinta de 4:3, ratón, rendimiento}} | {{mitigación}} |

---

## Qué **no** entra en esta spec

- {{Repetir los puntos clave de "No entra"}}

Si alguna de estas llega a hacerse, irá en su propia spec.
