// Motor de SERPENTINA — diseño propio (sin código de referencia).
// TypeScript puro (sin React): rejilla 32×24 de 25 px sobre 800×600 con paredes.
// Bucle requestAnimationFrame con dt ≤ 50 ms y acumulador de pasos de rejilla.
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
// ── Reglas ────────────────────────────────────────────────────────────────────
const MAX_DT = 0.05;
const START_LENGTH = 3;
const START_HEAD: Cell = { x: 16, y: 12 };
const MAX_QUEUE = 2;
const FRUITS_PER_LEVEL = 5;
const POINTS_PER_FRUIT = 10;
const MAX_SPEED = 20;
/** Segundos de parpadeo + chispas antes de avisar del fin. */
const GAMEOVER_DELAY = 1;
const BLINK_TIME = 0.35;
/** Barrido cabeza → cola en el que cada segmento estalla en chispas. */
const DISSOLVE_TIME = 0.3;
const MAX_SPARKS = 480;
const FRUIT_KINDS: FruitKind[] = [
  "apple",
  "cherry",
  "grape",
  "lemon",
  "watermelon",
];
const levelFor = (fruits: number) => 1 + Math.floor(fruits / FRUITS_PER_LEVEL);
const speedFor = (level: number) => Math.min(MAX_SPEED, 7 + level);
const DELTA: Record<Dir, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const OPPOSITE: Record<Dir, Dir> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};
// ── Mundo ─────────────────────────────────────────────────────────────────────
type Phase = "ready" | "playing" | "gameover";
interface Fruit {
  cell: Cell;
  kind: FruitKind;
  /** Segundos desde que apareció (animación de entrada). */
  age: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}
interface World {
  phase: Phase;
  /** Cabeza en el índice 0. */
  snake: Cell[];
  dir: Dir;
  /** Giros pendientes (máx. 2); cada paso consume uno. */
  queue: Dir[];
  fruit: Fruit | null;
  fruitsEaten: number;
  score: number;
  level: number;
  /** Acumulador de tiempo para los pasos de rejilla. */
  acc: number;
  /** Reloj de animación (segundos). */
  time: number;
  /** Segundos desde el choque. */
  overTime: number;
  /** Segmentos que ya estallaron durante el barrido del fin. */
  dissolved: number;
  sparks: Spark[];
}
function newWorld(): World {
  const snake: Cell[] = [];
  for (let i = 0; i < START_LENGTH; i++)
    snake.push({ x: START_HEAD.x - i, y: START_HEAD.y });
  const world: World = {
    phase: "ready",
    snake,
    dir: "right",
    queue: [],
    fruit: null,
    fruitsEaten: 0,
    score: 0,
    level: 1,
    acc: 0,
    time: 0,
    overTime: 0,
    dissolved: 0,
    sparks: [],
  };
  spawnFruit(world);
  return world;
}
/** Coloca una fruta en una celda libre al azar. Devuelve false si el tablero está lleno. */
function spawnFruit(world: World): boolean {
  const taken = new Set(world.snake.map((c) => c.y * COLS + c.x));
  const free: number[] = [];
  for (let i = 0; i < COLS * ROWS; i++) if (!taken.has(i)) free.push(i);
  if (free.length === 0) {
    world.fruit = null;
    return false;
  }
  const idx = free[Math.floor(Math.random() * free.length)];
  world.fruit = {
    cell: { x: idx % COLS, y: Math.floor(idx / COLS) },
    kind: FRUIT_KINDS[Math.floor(Math.random() * FRUIT_KINDS.length)],
    age: 0,
  };
  return true;
}
/** Gira (o arranca, en "ready"). Descarta giros opuestos o iguales a la dirección vigente. */
function turn(world: World, d: Dir): void {
  if (world.phase === "ready") {
    if (d === OPPOSITE[world.dir]) return; // la primera pulsación no puede ser a la izquierda
    world.dir = d;
    world.queue = [];
    world.acc = 0;
    world.phase = "playing";
    return;
  }
  if (world.phase !== "playing") return;
  if (world.queue.length >= MAX_QUEUE) return;
  const current = world.queue.length
    ? world.queue[world.queue.length - 1]
    : world.dir;
  if (d === current || d === OPPOSITE[current]) return;
  world.queue.push(d);
}
function crash(world: World): void {
  world.phase = "gameover";
  world.overTime = 0;
  world.dissolved = 0;
  world.queue = [];
}
/** Avanza la serpiente una celda y resuelve comida y colisiones. */
function step(world: World): void {
  const next = world.queue.shift();
  if (next) world.dir = next;
  const head = world.snake[0];
  const d = DELTA[world.dir];
  const nh: Cell = { x: head.x + d.x, y: head.y + d.y };
  // Paredes
  if (nh.x < 0 || nh.x >= COLS || nh.y < 0 || nh.y >= ROWS) {
    crash(world);
    return;
  }
  const eating =
    !!world.fruit && world.fruit.cell.x === nh.x && world.fruit.cell.y === nh.y;
  // Cuerpo: la celda que deja la cola en este paso cuenta como libre, salvo si crece.
  const checkLen = eating ? world.snake.length : world.snake.length - 1;
  for (let i = 0; i < checkLen; i++) {
    const c = world.snake[i];
    if (c.x === nh.x && c.y === nh.y) {
      crash(world);
      return;
    }
  }
  world.snake.unshift(nh);
  if (!eating) {
    world.snake.pop();
    return;
  }
  // Fruta: 10 × nivel vigente al comerla; nivel cada 5 frutas.
  world.score += POINTS_PER_FRUIT * world.level;
  world.fruitsEaten++;
  world.level = levelFor(world.fruitsEaten);
  if (!spawnFruit(world)) crash(world); // tablero lleno
}
function update(world: World, dt: number): void {
  world.time += dt;
  if (world.fruit) world.fruit.age += dt;
  if (world.phase === "playing") {
    world.acc += dt;
    // De uno en uno, comprobando colisiones en cada paso.
    while (world.phase === "playing") {
      const interval = 1 / speedFor(world.level);
      if (world.acc < interval) break;
      world.acc -= interval;
      step(world);
    }
  }
  if (world.phase === "gameover") {
    world.overTime += dt;
    dissolve(world);
  }
  updateSparks(world.sparks, dt);
}
// ── Chispas del fin ───────────────────────────────────────────────────────────
const SPARK_COLORS = ["#00ff88", "#00ff88", "#9dffd0", "#e6e9ff"];
/** Tras el parpadeo, cada segmento (de la cabeza a la cola) estalla en chispas verdes. */
function dissolve(world: World): void {
  const t = world.overTime - BLINK_TIME;
  if (t < 0) return;
  const n = world.snake.length;
  const target = Math.min(n, Math.ceil((t / DISSOLVE_TIME) * n));
  const perSeg = Math.max(1, Math.min(8, Math.floor(MAX_SPARKS / n)));
  for (; world.dissolved < target; world.dissolved++) {
    const c = world.snake[world.dissolved];
    const cx = c.x * CELL + CELL / 2;
    const cy = c.y * CELL + CELL / 2;
    for (let i = 0; i < perSeg; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 150;
      const life = 0.3 + Math.random() * 0.35;
      world.sparks.push({
        x: cx + (Math.random() - 0.5) * CELL * 0.6,
        y: cy + (Math.random() - 0.5) * CELL * 0.6,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        maxLife: life,
        color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
        size: 1.5 + Math.random() * 2,
      });
    }
  }
}
function updateSparks(sparks: Spark[], dt: number): void {
  let w = 0;
  for (const p of sparks) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    sparks[w++] = p;
  }
  sparks.length = w;
}
// ── Dibujo ────────────────────────────────────────────────────────────────────
// Sin HUD, GAME OVER ni PAUSA: los muestra la plataforma (HUD y modal de React).
const COLORS = {
  bg: "#050710",
  grid: "rgba(0, 255, 136, 0.045)",
  gridMajor: "rgba(0, 255, 136, 0.085)",
  wall: "#00f5ff",
  wallHalo: "rgba(0, 245, 255, 0.16)",
  body: "#00ff88",
  head: "#9dffd0",
  eye: "#e6e9ff",
  pupil: "#050710",
} as const;
const FRUIT_COLORS: Record<FruitKind, string> = {
  apple: "#ff006e",
  cherry: "#ff5a1f",
  grape: "#b45cff",
  lemon: "#f5ff00",
  watermelon: "#ff4fd8",
};
const STEM = "#ffcf3a";
const LEAF = "#7dffb8";
const RIND = "#00f5ff";
/** shadowBlur no se escala con la transformación: se multiplica por la escala (DPR). */
function glow(ctx: CanvasRenderingContext2D, color: string, blur: number) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * ctx.getTransform().a;
}
function noGlow(ctx: CanvasRenderingContext2D) {
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
}
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function drawBoard(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x++) {
    ctx.strokeStyle = x % 8 === 0 ? COLORS.gridMajor : COLORS.grid;
    ctx.beginPath();
    ctx.moveTo(x * CELL + 0.5, 0);
    ctx.lineTo(x * CELL + 0.5, H);
    ctx.stroke();
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.strokeStyle = y % 8 === 0 ? COLORS.gridMajor : COLORS.grid;
    ctx.beginPath();
    ctx.moveTo(0, y * CELL + 0.5);
    ctx.lineTo(W, y * CELL + 0.5);
    ctx.stroke();
  }
  // Paredes: halo ancho y tenue + línea nítida (sin shadowBlur).
  ctx.strokeStyle = COLORS.wallHalo;
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, W, H);
  ctx.strokeStyle = COLORS.wall;
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, W - 4, H - 4);
}
function drawSnake(ctx: CanvasRenderingContext2D, world: World) {
  const { snake } = world;
  const n = snake.length;
  const start = world.phase === "gameover" ? world.dissolved : 0;
  if (start >= n) return;
  // Parpadeo tras el choque.
  let flash = false;
  if (world.phase === "gameover" && world.overTime < BLINK_TIME) {
    const on = Math.floor(world.overTime * 20) % 2 === 0;
    if (!on) return;
    flash = true;
  }
  const PAD = 2.5;
  // Cuerpo (de la cola hacia la cabeza para que la cabeza quede encima).
  for (let i = n - 1; i >= Math.max(1, start); i--) {
    const c = snake[i];
    const prev = snake[i - 1];
    const fade = n > 1 ? i / (n - 1) : 0; // 0 cerca de la cabeza, 1 en la cola
    ctx.globalAlpha = flash ? 1 : 1 - fade * 0.55;
    ctx.fillStyle = flash ? COLORS.eye : COLORS.body;
    const x = c.x * CELL;
    const y = c.y * CELL;
    roundRect(ctx, x + PAD, y + PAD, CELL - PAD * 2, CELL - PAD * 2, 6);
    ctx.fill();
    // Puente hacia el segmento anterior: tubo continuo con muescas entre segmentos.
    // Sin puente si el anterior ya estalló en chispas.
    if (i - 1 < start) continue;
    const bx = Math.min(c.x, prev.x) * CELL;
    const by = Math.min(c.y, prev.y) * CELL;
    if (c.x !== prev.x)
      ctx.fillRect(bx + CELL / 2, y + PAD + 3, CELL, CELL - PAD * 2 - 6);
    else ctx.fillRect(x + PAD + 3, by + CELL / 2, CELL - PAD * 2 - 6, CELL);
  }
  ctx.globalAlpha = 1;
  if (start > 0) return; // la cabeza ya estalló
  // Cabeza: más brillante, con glow y ojos hacia la dirección de avance.
  const h = snake[0];
  const hx = h.x * CELL;
  const hy = h.y * CELL;
  glow(ctx, COLORS.body, 16);
  ctx.fillStyle = flash ? "#ffffff" : COLORS.head;
  roundRect(ctx, hx + 1.5, hy + 1.5, CELL - 3, CELL - 3, 7);
  ctx.fill();
  noGlow(ctx);
  const d = DELTA[world.dir];
  const cx = hx + CELL / 2 + d.x * 3;
  const cy = hy + CELL / 2 + d.y * 3;
  // Los ojos van a los lados de la dirección (perpendicular).
  const px = -d.y;
  const py = d.x;
  for (const s of [-1, 1]) {
    const ex = cx + px * 5.5 * s;
    const ey = cy + py * 5.5 * s;
    ctx.fillStyle = COLORS.eye;
    ctx.beginPath();
    ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.pupil;
    ctx.beginPath();
    ctx.arc(ex + d.x * 1.6, ey + d.y * 1.6, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}
// Frutas vectoriales en coordenadas locales (centro 0,0; caben en ~±10 px).
function drawApple(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = FRUIT_COLORS.apple;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.bezierCurveTo(4, -9, 10, -6, 9, 1);
  ctx.bezierCurveTo(8, 7, 4, 10, 0, 8);
  ctx.bezierCurveTo(-4, 10, -8, 7, -9, 1);
  ctx.bezierCurveTo(-10, -6, -4, -9, 0, -5);
  ctx.fill();
  noGlow(ctx);
  ctx.strokeStyle = STEM;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.quadraticCurveTo(0.5, -8, 2, -10);
  ctx.stroke();
  ctx.fillStyle = LEAF;
  ctx.beginPath();
  ctx.ellipse(4.5, -8.5, 3.2, 1.5, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Brillo
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-4.5, -1.5, 1.4, 2.6, 0.4, 0, Math.PI * 2);
  ctx.fill();
}
function drawCherry(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = FRUIT_COLORS.cherry;
  ctx.beginPath();
  ctx.arc(-4.5, 5, 4.6, 0, Math.PI * 2);
  ctx.arc(5, 4, 4.6, 0, Math.PI * 2);
  ctx.fill();
  noGlow(ctx);
  ctx.strokeStyle = STEM;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4.5, 0.6);
  ctx.quadraticCurveTo(-2, -6, 2, -9.5);
  ctx.moveTo(5, -0.4);
  ctx.quadraticCurveTo(4, -5, 2, -9.5);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.arc(-6, 3.5, 1.2, 0, Math.PI * 2);
  ctx.arc(3.5, 2.5, 1.2, 0, Math.PI * 2);
  ctx.fill();
}
function drawGrape(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = FRUIT_COLORS.grape;
  const berries: [number, number][] = [
    [-5, -3],
    [0, -3],
    [5, -3],
    [-2.5, 1.5],
    [2.5, 1.5],
    [0, 6],
  ];
  ctx.beginPath();
  for (const [x, y] of berries) {
    ctx.moveTo(x + 3.2, y);
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  }
  ctx.fill();
  noGlow(ctx);
  ctx.strokeStyle = "rgba(5,7,16,0.55)";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.strokeStyle = STEM;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(1, -10);
  ctx.stroke();
  ctx.fillStyle = LEAF;
  ctx.beginPath();
  ctx.ellipse(-3, -8.5, 3, 1.4, 0.4, 0, Math.PI * 2);
  ctx.fill();
}
function drawLemon(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = FRUIT_COLORS.lemon;
  ctx.save();
  ctx.rotate(-0.45);
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.bezierCurveTo(-8, -7.5, 8, -7.5, 10, 0);
  ctx.bezierCurveTo(8, 7.5, -8, 7.5, -10, 0);
  ctx.fill();
  noGlow(ctx);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.beginPath();
  ctx.ellipse(-2, -3, 3.5, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
function drawWatermelon(ctx: CanvasRenderingContext2D) {
  // Cuña: corteza cian, pulpa rosa neón y pepitas oscuras.
  ctx.translate(0, -3);
  ctx.fillStyle = RIND;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.arc(0, 0, 10, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  noGlow(ctx);
  ctx.fillStyle = FRUIT_COLORS.watermelon;
  ctx.beginPath();
  ctx.moveTo(-7.8, 0);
  ctx.arc(0, 0, 7.8, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.pupil;
  for (const [x, y] of [
    [-4, 2.5],
    [0, 4.5],
    [4, 2.5],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y, 0.9, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
const FRUIT_DRAW: Record<FruitKind, (ctx: CanvasRenderingContext2D) => void> = {
  apple: drawApple,
  cherry: drawCherry,
  grape: drawGrape,
  lemon: drawLemon,
  watermelon: drawWatermelon,
};
function drawFruit(ctx: CanvasRenderingContext2D, world: World) {
  const f = world.fruit;
  if (!f) return;
  // Entrada con "pop" (150 ms) y latido suave continuo.
  const pop = Math.min(1, f.age / 0.15);
  const k = pop - 1; // easeOutBack: crece con un ligero rebote
  const easePop = 1 + 2.70158 * k * k * k + 1.70158 * k * k;
  const beat = 1 + 0.07 * Math.sin(world.time * Math.PI * 2 * 1.6);
  const s = Math.max(0, easePop) * beat;
  ctx.save();
  ctx.translate(f.cell.x * CELL + CELL / 2, f.cell.y * CELL + CELL / 2);
  ctx.scale(s, s);
  glow(ctx, FRUIT_COLORS[f.kind], 10 + (6 * (beat - 0.93)) / 0.14);
  FRUIT_DRAW[f.kind](ctx);
  ctx.restore();
  noGlow(ctx);
}
function drawSparks(ctx: CanvasRenderingContext2D, sparks: Spark[]) {
  for (const p of sparks) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}
function draw(ctx: CanvasRenderingContext2D, world: World) {
  noGlow(ctx);
  drawBoard(ctx);
  drawFruit(ctx, world);
  drawSnake(ctx, world);
  drawSparks(ctx, world.sparks);
}
// ── Bucle ─────────────────────────────────────────────────────────────────────
/** Bucle `requestAnimationFrame` con `dt` en segundos limitado a 50 ms. */
class GameLoop {
  private rafId: number | null = null;
  private running = false;
  private lastTime: number | null = null;
  constructor(private readonly tick: (dt: number) => void) {}
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = null;
    this.rafId = requestAnimationFrame(this.frame);
  }
  stop(): void {
    this.running = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.lastTime = null;
  }
  private frame = (ts: number): void => {
    this.rafId = null;
    const dt =
      this.lastTime === null
        ? 0
        : Math.min((ts - this.lastTime) / 1000, MAX_DT);
    this.lastTime = ts;
    this.tick(dt);
    // Si tick() paró y volvió a arrancar el bucle, start() ya pidió el siguiente frame.
    if (this.running && this.rafId === null)
      this.rafId = requestAnimationFrame(this.frame);
  };
}
// ── API pública ───────────────────────────────────────────────────────────────
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
};
/** Teclas cuyo comportamiento por defecto (scroll) se anula mientras se juega. */
const SCROLL_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
]);
const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
/** ¿El evento viene de un campo donde el usuario escribe? */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}
/**
 * Crea una partida de SERPENTINA sobre `canvas` (resolución lógica 800×600; el backing
 * store puede ser mayor, p. ej. escalado por devicePixelRatio) y la arranca.
 * Gestiona su propio requestAnimationFrame y sus listeners; `destroy()` los elimina.
 */
export function createSerpentinaGame(
  canvas: HTMLCanvasElement,
  callbacks: SerpentinaCallbacks,
): SerpentinaGame {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("SERPENTINA: el navegador no admite canvas 2D");
  let world = newWorld();
  let paused = false;
  let destroyed = false;
  let gameOverNotified = false;
  let lastStats: SerpentinaStats | null = null;
  const render = () => {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    draw(ctx, world);
  };
  const emitStats = (force = false) => {
    const stats: SerpentinaStats = {
      score: world.score,
      lives: world.phase === "gameover" ? 0 : 1,
      level: world.level,
      length: world.snake.length,
      speed: speedFor(world.level),
    };
    if (
      !force &&
      lastStats &&
      lastStats.score === stats.score &&
      lastStats.lives === stats.lives &&
      lastStats.level === stats.level &&
      lastStats.length === stats.length &&
      lastStats.speed === stats.speed
    )
      return;
    lastStats = stats;
    callbacks.onStats(stats);
  };
  const loop = new GameLoop((dt) => {
    update(world, dt);
    emitStats();
    render();
    if (
      world.phase === "gameover" &&
      world.overTime >= GAMEOVER_DELAY &&
      !gameOverNotified
    ) {
      gameOverNotified = true;
      loop.stop();
      callbacks.onGameOver(world.score);
    }
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return;
    if (gameOverNotified) return; // modal abierto: no se capturan teclas
    if (SCROLL_KEYS.has(e.code)) e.preventDefault();
    if (world.phase === "gameover") return; // chispas: sin pausa ni giros
    if (PAUSE_KEYS.has(e.code)) {
      e.preventDefault();
      if (!e.repeat) callbacks.onTogglePause();
      return;
    }
    if (paused) return; // los giros pulsados en pausa se ignoran
    const d = KEY_DIRS[e.code];
    if (d) turn(world, d);
  };
  window.addEventListener("keydown", onKeyDown);
  emitStats(true);
  render();
  loop.start();
  return {
    pause() {
      if (destroyed) return;
      paused = true;
      loop.stop();
    },
    resume() {
      if (destroyed) return;
      paused = false;
      if (!gameOverNotified) loop.start();
    },
    restart() {
      if (destroyed) return;
      world = newWorld();
      gameOverNotified = false;
      emitStats(true);
      render();
      if (!paused) loop.start();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      loop.stop();
      window.removeEventListener("keydown", onKeyDown);
    },
  };
}
