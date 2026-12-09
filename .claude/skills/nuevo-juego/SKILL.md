---
name: nuevo-juego
description: Diseña la spec de un juego jugable nuevo para Arcade Vault (motor en canvas, wrapper React, registro de juegos, ficha y leaderboard en Supabase), partiendo o no de una referencia en references/started-games/. Solo escribe la spec; la implementa /spec-impl.
disable-model-invocation: true
argument-hint: "<carpeta de referencia (p. ej. 03-tetris) o idea del juego>"
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion, Bash(ls:*), Bash(cat:*), Bash(date:*), Bash(wc:*), Bash(test:*), Bash(grep:*)
---

# /nuevo-juego — Spec de un juego jugable con leaderboard

## Contexto de la sesión

Fecha de hoy (úsala en la cabecera, nunca la inventes):
!`date +%F`

Specs existentes:
!`ls specs/ 2>/dev/null || echo "No existe specs/"`

Juegos de referencia disponibles:
!`ls references/started-games/ 2>/dev/null || echo "No hay referencias"`

Juegos ya jugables (motores y wrappers):
!`ls games/ components/arcade/games/ 2>/dev/null`

¿Existe ya el registro de juegos jugables (`components/arcade/games/registry.ts`)?
!`test -f components/arcade/games/registry.ts && echo "SÍ: la spec añade una entrada" || echo "NO: la spec debe incluir el paso 0 que crea el registro y mueve METEORO"`

Migraciones:
!`ls supabase/migrations/ 2>/dev/null`

Catálogo según las migraciones (id, título):
!`grep -hoE "^  \('[a-z0-9-]+', '[^']+'" supabase/migrations/*.sql 2>/dev/null`

Catálogo según las migraciones (portada, color, best, plays, sort_order):
!`grep -hoE "'cover-[a-z0-9-]+', '[a-z]+', [0-9]+, '[^']*', [0-9]+\)" supabase/migrations/*.sql 2>/dev/null`

Portadas CSS existentes:
!`grep -hoE "^\.cover-[a-z0-9-]+ \{" app/globals.css 2>/dev/null`

Skill `/spec` (referencia base; primero se busca en el proyecto y luego en el usuario):
!`ls -d .claude/skills/spec/SKILL.md .claude/skills/spec/template.md ~/.claude/skills/spec/SKILL.md ~/.claude/skills/spec/template.md 2>/dev/null | grep . || echo "NO INSTALADA"`

---

Este skill es una versión especializada de `/spec` para un caso que se repite: **meter un juego real y jugable en la plataforma, con su ficha en el catálogo y su leaderboard**. Sigue el patrón que fijaron SPEC 05 (METEORO en canvas) y SPEC 06 (catálogo y rankings desde Supabase).

**Aquí no escribes código.** Solo produces `specs/NN-juego-<id>-canvas.md`. Cuando el usuario la apruebe, la implementará con `/spec-impl`.

Responde siempre en español, igual que las specs del repo.

## Relación con `/spec`

`/spec` es la **referencia base** de este skill; `/nuevo-juego` la especializa para juegos.

- **Se toma de `/spec`:** cómo preguntar (bloques de 3–5, recomendación primero, `AskUserQuestion`), cuándo dejar de preguntar, el orden de las secciones, los errores comunes que evitar y sus reglas duras: no escribir código, no marcar `Aprobado`, no re-preguntar lo ya respondido, crear `specs/.spec-config.yml` si falta y la confirmación final.
- **Plantilla:** el `template.md` de este skill concreta la plantilla de `/spec` para juegos. Si `/spec` añade una sección o una regla que aquí no aparece, la spec del juego la incorpora.
- **En caso de conflicto mandan las reglas de `/nuevo-juego`:** nombre `NN-juego-<id>-canvas.md`, estado `Borrador`, bloques condicionales, registro de juegos y migración.

## Fase 1 — Contexto

0. **Obligatorio, antes que nada:** lee la skill `/spec` completa, `SKILL.md` y `template.md`, en la ruta que indica el contexto de la sesión (`.claude/skills/spec/` o `~/.claude/skills/spec/`). Si dice "NO INSTALADA", **para** y pide al usuario que la instale con `npx skills@latest add Klerith/fernando-skills` (el comando de `CLAUDE.md`). No sigas sin haberla leído.
1. Lee `CLAUDE.md` y `AGENTS.md`.
2. Lee `specs/05-juego-meteoro-canvas.md`, `specs/06-catalogo-leaderboard-supabase.md` y la spec de número más alto si es distinta. De ahí sacas el formato, la redacción de los estados y el tono.
3. Lee `template.md` y `reference/integracion.md` (en la carpeta de este skill). `integracion.md` es el mapa de la plataforma: no lo redescubras leyendo todo el código, pero comprueba con `Read`/`Grep` que lo que vas a citar sigue existiendo (rutas, nombres, exports).
4. Si existe una spec "SPEC 07" o posterior sobre guardar puntuaciones en Supabase, léela: el guardado de la nueva spec debe usar ese mecanismo y no `localStorage` (ver `integracion.md`).
5. Si `$ARGUMENTS` está vacío, pregunta: "¿Parte de una referencia de `references/started-games/` o es un juego desde cero? Descríbelo en una frase."

## Fase 2 — Origen del juego

### A) Desde una referencia (`references/started-games/<carpeta>`)

Lee `README.md`, `CLAUDE.md`, `index.html`, `game.js` y cualquier otro archivo (`levels.js`, `style.css`, `assets/`). Haz un resumen para ti con:

- Bucle y estados (playing / dead / gameover / pausa…).
- Mundo: resolución lógica, wrap o paredes, `dt`.
- Puntuación exacta (qué da puntos y cuántos), vidas, niveles y cómo sube la dificultad.
- Controles originales y si usa ratón.
- Qué dibuja en el canvas que la plataforma ya ofrece (HUD, GAME OVER, reinicio con tecla) y por tanto hay que quitar.
- Assets (imágenes, sonido) y cómo se cargan.
- Nombres o marcas registradas que no se pueden usar en la UI.

### B) Desde cero

Pregunta el diseño en bloques: bucle principal, qué da puntos, cómo se pierde, cómo sube la dificultad, controles y si hay power-ups. Sin respuestas claras no hay motor que especificar.

### Solape con el catálogo

Cruza el juego con el catálogo del contexto de la sesión. Hay fichas simuladas que ya representan los juegos de referencia (tabla en `integracion.md`, p. ej. `03-tetris` ↔ `caida`). Pregunta siempre:

- **Hacer jugable una ficha existente:** la migración hace `update` de lo que cambie (o ninguno) y conserva sus scores y su `best`. No hay seed nuevo.
- **Ficha nueva:** `insert` en `games` con el siguiente `sort_order` y seed de 12 scores.

## Fase 3 — Preguntas (nunca te las saltes)

Pregunta como indica la fase 2 de `/spec`: `AskUserQuestion` en bloques, con tu recomendación primero y marcada como "(Recomendado)" (la herramienta admite hasta 4 preguntas por bloque). Además de sus categorías generales, aquí no puedes asumir:

1. **Identidad:** `id` (kebab-case, único), `title` en mayúsculas y original. Nunca el nombre comercial del original.
2. **Ficha:** `cat` (`ARCADE` | `PUZZLE` | `SHOOTER` | `VERSUS`), `color` (`cyan` | `magenta` | `yellow` | `green`), `short`, `long`, y `best`/`plays` mock creíbles (si es ficha nueva).
3. **Portada:** clase nueva `.cover-<id>` (recomendado si es ficha nueva) o reutilizar la existente.
4. **Fidelidad:** port fiel de las mecánicas o cambios (cuáles).
5. **Controles:** teclas exactas y cuál pausa (por defecto `P` / `Escape`). Si el original usa ratón, decidir si se mantiene.
6. **HUD:** score, vidas y nivel siempre. ¿Hay stats extra (como "DISPARO" en METEORO)? ¿Qué muestran?
7. **Fin de partida:** qué lo dispara y cuánto espera antes de abrir el modal.
8. **Fuera de alcance:** sonido, móvil/táctil, mecánicas nuevas, guardar en Supabase (si aún no existe SPEC 07)…

Para cuando puedas responder sin asumir nada: qué archivos aparecen o cambian, cuál es el primer y el último paso, y cómo se verifica.

Si el usuario pide algo que abre otra área (multijugador, auth, guardado en Supabase sin SPEC 07, editor de niveles), señálalo y propón dejarlo para su propia spec.

## Fase 4 — Redactar y guardar

1. Rellena `template.md`. Quita los bloques condicionales que no aplican:
   - **Paso 0 del registro** solo si el contexto dice "NO" en `registry.ts`.
   - **Seed** solo si es ficha nueva. **Update** solo si es ficha existente.
   - **Portada** solo si es nueva.
2. Sustituye todos los `{{…}}`. No dejes ninguno ni inventes valores que el usuario no confirmó.
3. Los criterios de aceptación deben ser booleanos y comprobables (HUD, puntos exactos, teclas, consultas SQL, rutas).
4. Si toda la información está cerrada, escribe la spec completa de una vez (sin ir sección a sección). Si falta algo, ve sección a sección pidiendo confirmación.
5. Número: el más alto de `specs/` + 1, con dos dígitos. Nombre: `specs/NN-juego-<id>-canvas.md`. Si ya existe, pregunta.
6. `**Estado:** Borrador`. **Nunca** `Aprobado`: lo cambia el usuario tras releerla.
7. `**Depende de:**` incluye SPEC 05 y SPEC 06 (y la spec que creó el registro, o SPEC 07 si aplica). Comprueba que existen.
8. **Antes de escribir el archivo**, repasa las fases 3 y 4 y las reglas duras de `spec/SKILL.md`, y las reglas globales de `spec/template.md`. Comprueba que la spec las cumple: objetivo de una frase, alcance con un "No entra" explícito, un plan sin nada fuera del alcance (cada paso deja el sistema funcionando), criterios booleanos, sección de decisiones con su motivo y dependencias que existen. Corrige lo que falle antes de guardar.
9. Escribe el archivo. Crea `specs/.spec-config.yml` si falta, exactamente como indica la fase 4 de `/spec`. Si existe, no lo toques.
10. Confirma al usuario como indica la fase 4 de `/spec`, adaptado: estado `Borrador` → cambiarlo a `Aprobado` tras releerla, y siguiente paso `/spec-impl NN-juego-<id>-canvas`. **Para aquí.** No propongas implementarla.

## Reglas fijas que la spec debe recoger

- UI (portada, HUD extra, pista de controles, estética del canvas) diseñada con `/frontend-design` y la paleta neón del vault.
- Motor en TypeScript puro sin React; wrapper React específico del juego. Solo se comparte el registro ligero: nada de `GameCanvas` genérico ni motores base.
- El canvas no dibuja HUD ni GAME OVER: lo hacen el HUD y el modal de `GamePlayer`.
- Los rankings (`lib/scores.ts`, `useScores.ts`) no cambian: filtran por `game_id`.
- Antes de tocar APIs de Next, leer `node_modules/next/dist/docs/`.
- Verificación final con `npm run lint`, `npm run build` y Playwright (capturas en `.playwright-screenshots/`).
- Sin test runner: no se piden tests automatizados.

## Reglas del skill

- Nunca escribas código ni migraciones: solo el `.md` de la spec (y `.spec-config.yml` si falta).
- Nunca apliques nada en Supabase. Si quieres comprobar el catálogo real, puedes leerlo con una consulta `select` por MCP; nada que escriba.
- No vuelvas a preguntar en la Fase 4 lo que ya se respondió en la Fase 3.
- Si el usuario quiere saltarse las preguntas, recuérdale que ahorran horas después. Si insiste, anótalo en "Decisiones" ("Definición rápida sin aclaración detallada").
