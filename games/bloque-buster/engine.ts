/**
 * BLOQUE BUSTER — motor del juego de paleta y muro de bloques, portado a
 * TypeScript desde references/started-games/04-arkanoid/game.js (SPEC 08).
 *
 * Diferencias con el original: saque con la bola pegada a la paleta, rebote en
 * la paleta según el punto de impacto (±60°), rebote en los bloques según el
 * lado, ciclo infinito de los 5 patrones con `10 × nivel` puntos por bloque,
 * velocidad `min(2.0, 1.1^(nivel − 1))`, sin HUD/PAUSA/GAME OVER en el canvas
 * y estética neón vectorial (sin spritesheet). TypeScript puro, sin React.
 */
import { PATTERNS, type BlockColor } from "./levels";
// ── Constantes ────────────────────────────────────────────────────────────────
/** Resolución lógica del canvas (4:3, como .crt-screen). */
export const W = 800;
export const H = 600;
/** `dt` máximo por frame, en ms (evita saltos al volver de otra pestaña). */
const MAX_DT = 50;
const PADDLE_W = 81;
const PADDLE_H = 14;
const PADDLE_Y = 560;
/** px/s con las flechas. */
const PADDLE_SPEED = 400;
const BALL_SIZE = 16;
/** Velocidad de saque a ×1.00 (como el original). */
const BASE_VX = 200;
const BASE_VY = -300;
/** Rapidez de la bola a ×1.00: √(200² + 300²). */
const BASE_SPEED = Math.hypot(BASE_VX, BASE_VY);
/** Ángulo máximo respecto a la vertical al golpear un extremo de la paleta. */
const MAX_BOUNCE_ANGLE = (60 * Math.PI) / 180;
const BLOCK_COLS = 10;
const BLOCK_W = 64;
const BLOCK_H = 24;
const BLOCKS_ORIGIN_X = (W - BLOCK_COLS * BLOCK_W) / 2; // 80
const BLOCKS_ORIGIN_Y = 80;
const MAX_SPEED_FACTOR = 2;
const START_LIVES = 3;
/** Cada bloque vale `10 × nivel`. */
const POINTS_PER_BLOCK = 10;
/** Duración de la desintegración de la paleta antes del modal, en ms. */
const GAMEOVER_MS = 1000;
// ── Utilidades puras ──────────────────────────────────────────────────────────
/** Multiplicador de velocidad del nivel: ×1.00, ×1.10, ×1.21… hasta ×2.0. */
function speedFactor(level: number): number {
  return Math.min(MAX_SPEED_FACTOR, 1.1 ** (level - 1));
}
/** Patrón del nivel N: 1–5 y vuelta a empezar. */
function patternFor(level: number) {
  return PATTERNS[(level - 1) % PATTERNS.length];
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}
function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
// ── Mundo ─────────────────────────────────────────────────────────────────────
export interface Block extends Rect {
  color: BlockColor;
  alive: boolean;
}
interface Ball extends Rect {
  vx: number;
  vy: number;
}
/** Eventos de un `update()`, para sonido y efectos. */
interface StepEvents {
  bounced: boolean;
  broken: Block[];
  /** Se vació el muro y se cargó el nivel siguiente. */
  levelUp: boolean;
  /** La bola salió por abajo. */
  lifeLost: boolean;
}
class BloqueBusterWorld {
  paddle: Rect = {
    x: (W - PADDLE_W) / 2,
    y: PADDLE_Y,
    w: PADDLE_W,
    h: PADDLE_H,
  };
  ball: Ball = { x: 0, y: 0, w: BALL_SIZE, h: BALL_SIZE, vx: 0, vy: 0 };
  blocks: Block[] = [];
  level = 1;
  score = 0;
  lives = START_LIVES;
  /**
   * `"serve"`: la bola descansa sobre la paleta hasta el saque.
   * `"gameover"`: dura la desintegración de la paleta (`GAMEOVER_MS`).
   */
  state: "serve" | "playing" | "gameover" = "serve";
  /** ms transcurridos desde el fin de partida. */
  overT = 0;
  keys = { left: false, right: false };
  constructor(startLevel = 1) {
    this.init(startLevel);
  }
  /** Partida nueva: puntuación 0, 3 vidas, bola en saque en `startLevel`. */
  init(startLevel = 1): void {
    this.score = 0;
    this.lives = START_LIVES;
    this.overT = 0;
    this.paddle.x = (W - this.paddle.w) / 2;
    this.loadLevel(startLevel);
  }
  get gameOverReady(): boolean {
    return this.state === "gameover" && this.overT >= GAMEOVER_MS;
  }
  get blocksLeft(): number {
    let n = 0;
    for (const b of this.blocks) if (b.alive) n++;
    return n;
  }
  loadLevel(level: number): void {
    this.level = level;
    this.blocks = patternFor(level).map((b) => ({
      x: BLOCKS_ORIGIN_X + b.col * BLOCK_W,
      y: BLOCKS_ORIGIN_Y + b.row * BLOCK_H,
      w: BLOCK_W,
      h: BLOCK_H,
      color: b.color,
      alive: true,
    }));
    this.toServe();
  }
  /** Bola quieta sobre el centro de la paleta. */
  toServe(): void {
    this.state = "serve";
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.stickBall();
  }
  /** Saque: misma dirección que el original, escalada por el nivel. */
  launch(): void {
    if (this.state !== "serve") return;
    const v = speedFactor(this.level);
    this.ball.vx = BASE_VX * v;
    this.ball.vy = BASE_VY * v;
    this.state = "playing";
  }
  /** Centra la paleta en `x` (coordenadas lógicas), sin salir de las paredes. */
  movePaddleTo(x: number): void {
    this.paddle.x = clamp(x - this.paddle.w / 2, 0, W - this.paddle.w);
    if (this.state === "serve") this.stickBall();
  }
  private stickBall(): void {
    this.ball.x = this.paddle.x + (this.paddle.w - this.ball.w) / 2;
    this.ball.y = this.paddle.y - this.ball.h;
  }
  /** dt en segundos. Devuelve lo que ha pasado en este paso. */
  update(dt: number): StepEvents {
    const events: StepEvents = {
      bounced: false,
      broken: [],
      levelUp: false,
      lifeLost: false,
    };
    const { paddle, ball } = this;
    if (this.state === "gameover") {
      this.overT += dt * 1000;
      return events;
    }
    // Paleta con las flechas.
    if (this.keys.left) paddle.x = Math.max(0, paddle.x - PADDLE_SPEED * dt);
    if (this.keys.right)
      paddle.x = Math.min(W - paddle.w, paddle.x + PADDLE_SPEED * dt);
    if (this.state === "serve") {
      this.stickBall();
      return events;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // Paredes y techo.
    if (ball.x <= 0) {
      ball.x = 0;
      ball.vx = Math.abs(ball.vx);
      events.bounced = true;
    }
    if (ball.x + ball.w >= W) {
      ball.x = W - ball.w;
      ball.vx = -Math.abs(ball.vx);
      events.bounced = true;
    }
    if (ball.y <= 0) {
      ball.y = 0;
      ball.vy = Math.abs(ball.vy);
      events.bounced = true;
    }
    // Paleta: el ángulo depende del punto de impacto, la rapidez se mantiene.
    if (
      ball.vy > 0 &&
      ball.x + ball.w > paddle.x &&
      ball.x < paddle.x + paddle.w &&
      ball.y + ball.h >= paddle.y &&
      ball.y + ball.h <= paddle.y + paddle.h + 8
    ) {
      const offset = clamp(
        (ball.x + ball.w / 2 - (paddle.x + paddle.w / 2)) / (paddle.w / 2),
        -1,
        1,
      );
      const angle = offset * MAX_BOUNCE_ANGLE;
      const speed = BASE_SPEED * speedFactor(this.level);
      ball.y = paddle.y - ball.h;
      ball.vx = speed * Math.sin(angle);
      ball.vy = -speed * Math.cos(angle);
      events.bounced = true;
    }
    // Bloques: como mucho uno por frame; rebote según el lado del choque.
    for (const block of this.blocks) {
      if (!block.alive || !overlaps(ball, block)) continue;
      block.alive = false;
      events.broken.push(block);
      this.score += POINTS_PER_BLOCK * this.level;
      const overlapX =
        Math.min(ball.x + ball.w, block.x + block.w) -
        Math.max(ball.x, block.x);
      const overlapY =
        Math.min(ball.y + ball.h, block.y + block.h) -
        Math.max(ball.y, block.y);
      const ballCx = ball.x + ball.w / 2;
      const ballCy = ball.y + ball.h / 2;
      if (overlapX < overlapY) {
        ball.vx =
          ballCx < block.x + block.w / 2
            ? -Math.abs(ball.vx)
            : Math.abs(ball.vx);
      } else {
        ball.vy =
          ballCy < block.y + block.h / 2
            ? -Math.abs(ball.vy)
            : Math.abs(ball.vy);
      }
      break;
    }
    // Muro vacío: nivel siguiente (patrón cíclico, más velocidad) y saque.
    // La paleta conserva su posición.
    if (events.broken.length > 0 && this.blocksLeft === 0) {
      this.loadLevel(this.level + 1);
      events.levelUp = true;
      return events;
    }
    // Bola perdida por abajo: una vida menos; sin vidas, fin de partida.
    if (ball.y > H) {
      events.lifeLost = true;
      this.lives = Math.max(0, this.lives - 1);
      if (this.lives === 0) {
        this.state = "gameover";
        this.overT = 0;
      } else {
        this.toServe();
      }
    }
    return events;
  }
}
// ── Bucle ─────────────────────────────────────────────────────────────────────
class GameLoop {
  private rafId: number | null = null;
  private lastTime: number | null = null;
  constructor(private readonly tick: (dtMs: number) => void) {}
  start(): void {
    if (this.rafId !== null) return;
    this.lastTime = null;
    this.rafId = requestAnimationFrame(this.frame);
  }
  stop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.lastTime = null;
  }
  private frame = (ts: number): void => {
    const dt =
      this.lastTime === null ? 0 : Math.min(ts - this.lastTime, MAX_DT);
    this.lastTime = ts;
    this.tick(dt);
    // tick() puede haber parado el bucle (fin de partida).
    if (this.rafId !== null) this.rafId = requestAnimationFrame(this.frame);
  };
}
// ── Estética neón ─────────────────────────────────────────────────────────────
/** Colores del original llevados a la paleta del vault. */
export const BLOCK_COLORS: Record<BlockColor, string> = {
  red: "#ff5a1f", // naranja-rojo, lejos del magenta
  yellow: "#f5ff00",
  cyan: "#00f5ff",
  magenta: "#ff006e",
  hotpink: "#ff4fd8", // rosa violáceo, distinto del magenta
  green: "#00ff88",
  gray: "#8a8fb5",
};
const PADDLE_COLOR = "#00f5ff";
const BALL_COLOR = "#ffffff";
/** Chispas de un bloque roto: ~150 ms. */
const SPARK_MS = 150;
const SPARKS_PER_BLOCK = 14;
const TRAIL_LENGTH = 8;
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** ms restantes */
  life: number;
  maxLife: number;
  color: string;
  size: number;
}
function burst(
  sparks: Spark[],
  area: Rect,
  color: string,
  count: number,
  maxLife: number,
  speed: number,
): void {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.35 + Math.random() * 0.65);
    const life = maxLife * (0.6 + Math.random() * 0.4);
    sparks.push({
      x: area.x + Math.random() * area.w,
      y: area.y + Math.random() * area.h,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life,
      maxLife: life,
      color,
      size: 1.5 + Math.random() * 2,
    });
  }
}
function updateSparks(sparks: Spark[], dtMs: number): Spark[] {
  const dt = dtMs / 1000;
  for (const p of sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy = p.vy * 0.96 + 260 * dt; // un poco de gravedad
    p.life -= dtMs;
  }
  return sparks.filter((p) => p.life > 0);
}
function drawBackdrop(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  // Halo frío detrás del muro.
  const halo = ctx.createRadialGradient(W / 2, 120, 10, W / 2, 120, 520);
  halo.addColorStop(0, "rgba(0, 120, 160, 0.20)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  // Zona de caída: bruma magenta bajo la paleta.
  const pit = ctx.createLinearGradient(0, H - 70, 0, H);
  pit.addColorStop(0, "rgba(255, 0, 110, 0)");
  pit.addColorStop(1, "rgba(255, 0, 110, 0.16)");
  ctx.fillStyle = pit;
  ctx.fillRect(0, H - 70, W, 70);
  // Paredes y techo: rieles tenues donde rebota la bola.
  ctx.strokeStyle = "rgba(0, 245, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1, H);
  ctx.lineTo(1, 1);
  ctx.lineTo(W - 1, 1);
  ctx.lineTo(W - 1, H);
  ctx.stroke();
}
/** Bloque "tubo de neón": cristal tintado, trazo interior y brillo arriba. */
function drawBrick(ctx: CanvasRenderingContext2D, b: Block): void {
  const color = BLOCK_COLORS[b.color];
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = color;
  ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(b.x + 7, b.y + 6, b.w * 0.35, 2);
  ctx.globalAlpha = 1;
}
function drawPaddle(ctx: CanvasRenderingContext2D, p: Rect): void {
  ctx.save();
  ctx.shadowColor = PADDLE_COLOR;
  ctx.shadowBlur = 18;
  ctx.fillStyle = PADDLE_COLOR;
  ctx.beginPath();
  ctx.roundRect(p.x, p.y, p.w, p.h, p.h / 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Núcleo claro y remates magenta en los extremos.
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  ctx.fillRect(p.x + 10, p.y + 4, p.w - 20, 2);
  ctx.fillStyle = "#ff006e";
  ctx.fillRect(p.x + 4, p.y + 3, 3, p.h - 6);
  ctx.fillRect(p.x + p.w - 7, p.y + 3, 3, p.h - 6);
  ctx.restore();
}
function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: Rect,
  trail: { x: number; y: number }[],
): void {
  const r = ball.w / 2;
  // Estela de cometa: imágenes previas cada vez más pequeñas y tenues.
  ctx.save();
  ctx.fillStyle = PADDLE_COLOR;
  trail.forEach((t, i) => {
    const k = (i + 1) / (trail.length + 1);
    ctx.globalAlpha = 0.28 * k;
    ctx.beginPath();
    ctx.arc(t.x, t.y, r * (0.35 + 0.55 * k), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
  ctx.save();
  ctx.shadowColor = PADDLE_COLOR;
  ctx.shadowBlur = 16;
  ctx.fillStyle = BALL_COLOR;
  ctx.beginPath();
  ctx.arc(ball.x + r, ball.y + r, r - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
/** Mira punteada del saque: indica hacia dónde saldrá la bola. */
function drawAim(ctx: CanvasRenderingContext2D, ball: Rect, t: number): void {
  const cx = ball.x + ball.w / 2;
  const cy = ball.y + ball.h / 2;
  const len = Math.hypot(BASE_VX, BASE_VY);
  const ux = BASE_VX / len;
  const uy = BASE_VY / len;
  const pulse = 0.35 + 0.35 * Math.sin(t / 220);
  ctx.save();
  ctx.fillStyle = PADDLE_COLOR;
  for (let i = 1; i <= 5; i++) {
    ctx.globalAlpha = pulse * (1 - i / 6);
    ctx.beginPath();
    ctx.arc(cx + ux * (14 + i * 14), cy + uy * (14 + i * 14), 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function drawSparks(ctx: CanvasRenderingContext2D, sparks: Spark[]): void {
  ctx.save();
  for (const p of sparks) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.restore();
}
// ── Sonido ────────────────────────────────────────────────────────────────────
const SOUND_SRC = {
  bounce: "/sounds/bloque-buster/ball-bounce.mp3",
  break: "/sounds/bloque-buster/break-sound.mp3",
} as const;
type SoundName = keyof typeof SOUND_SRC;
class SoundBank {
  on = true;
  private readonly base: Record<SoundName, HTMLAudioElement>;
  private readonly playing = new Set<HTMLAudioElement>();
  constructor() {
    this.base = {
      bounce: new Audio(SOUND_SRC.bounce),
      break: new Audio(SOUND_SRC.break),
    };
    for (const a of Object.values(this.base)) a.preload = "auto";
  }
  play(name: SoundName): void {
    if (!this.on) return;
    const a = this.base[name].cloneNode() as HTMLAudioElement;
    this.playing.add(a);
    a.addEventListener("ended", () => this.playing.delete(a), { once: true });
    // El navegador puede bloquear el audio: se ignora el error.
    a.play().catch(() => this.playing.delete(a));
  }
  /** Corta lo que esté sonando (pausa, silencio, destroy). */
  stopAll(): void {
    for (const a of this.playing) a.pause();
    this.playing.clear();
  }
}
// ── API pública ───────────────────────────────────────────────────────────────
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
/** Teclas cuyo comportamiento por defecto (scroll) se anula. */
const SCROLL_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
]);
const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}
export function createBloqueBusterGame(
  canvas: HTMLCanvasElement,
  callbacks: BloqueBusterCallbacks,
): BloqueBusterGame {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("BLOQUE BUSTER: el navegador no admite canvas 2D");
  const world = new BloqueBusterWorld();
  const sound = new SoundBank();
  let sparks: Spark[] = [];
  let trail: { x: number; y: number }[] = [];
  let clock = 0;
  let paused = false;
  let destroyed = false;
  let gameOverNotified = false;
  let lastStats: BloqueBusterStats | null = null;
  const draw = () => {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawBackdrop(ctx);
    for (const b of world.blocks) if (b.alive) drawBrick(ctx, b);
    drawSparks(ctx, sparks);
    if (world.state !== "gameover") {
      drawPaddle(ctx, world.paddle);
      if (world.state === "serve") drawAim(ctx, world.ball, clock);
      drawBall(ctx, world.ball, world.state === "playing" ? trail : []);
    }
  };
  const emitStats = (force = false) => {
    const stats: BloqueBusterStats = {
      score: world.score,
      lives: world.lives,
      level: world.level,
      blocksLeft: world.blocksLeft,
      soundOn: sound.on,
    };
    if (
      !force &&
      lastStats &&
      lastStats.score === stats.score &&
      lastStats.lives === stats.lives &&
      lastStats.level === stats.level &&
      lastStats.blocksLeft === stats.blocksLeft &&
      lastStats.soundOn === stats.soundOn
    )
      return;
    lastStats = stats;
    callbacks.onStats(stats);
  };
  const loop = new GameLoop((dt) => {
    clock += dt;
    const events = world.update(dt / 1000);
    if (events.bounced) sound.play("bounce");
    for (const b of events.broken) {
      sound.play("break");
      burst(sparks, b, BLOCK_COLORS[b.color], SPARKS_PER_BLOCK, SPARK_MS, 220);
    }
    if (events.levelUp || events.lifeLost) trail = [];
    if (events.lifeLost && world.state === "gameover") {
      // La paleta se desintegra en chispas durante ~1 s.
      burst(sparks, world.paddle, PADDLE_COLOR, 48, GAMEOVER_MS, 160);
      burst(sparks, world.paddle, "#ff006e", 16, GAMEOVER_MS * 0.8, 120);
    }
    if (world.state === "playing") {
      trail.push({
        x: world.ball.x + world.ball.w / 2,
        y: world.ball.y + world.ball.h / 2,
      });
      if (trail.length > TRAIL_LENGTH) trail.shift();
    }
    sparks = updateSparks(sparks, dt);
    emitStats();
    draw();
    if (world.gameOverReady && !gameOverNotified) {
      gameOverNotified = true;
      loop.stop();
      callbacks.onGameOver(world.score);
    }
  });
  const canPlay = () => !paused && !destroyed && world.state !== "gameover";
  const onKeyDown = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return;
    if (world.state === "gameover") return; // partida terminada: no se capturan teclas
    if (PAUSE_KEYS.has(e.code)) {
      e.preventDefault();
      if (!e.repeat) callbacks.onTogglePause();
      return;
    }
    if (SCROLL_KEYS.has(e.code)) e.preventDefault();
    if (paused) return;
    switch (e.code) {
      case "ArrowLeft":
        world.keys.left = true;
        break;
      case "ArrowRight":
        world.keys.right = true;
        break;
      case "Space":
        world.launch();
        break;
      case "KeyM":
        if (e.repeat) return;
        sound.on = !sound.on;
        if (!sound.on) sound.stopAll();
        emitStats();
        break;
      default:
        return;
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === "ArrowLeft") world.keys.left = false;
    if (e.code === "ArrowRight") world.keys.right = false;
  };
  const toLogicalX = (clientX: number) => {
    const rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) * W) / rect.width;
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!canPlay()) return;
    world.movePaddleTo(toLogicalX(e.clientX));
  };
  const onClick = (e: MouseEvent) => {
    if (!canPlay()) return;
    world.movePaddleTo(toLogicalX(e.clientX));
    world.launch();
  };
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("mousemove", onMouseMove);
  canvas.addEventListener("click", onClick);
  emitStats(true);
  draw();
  loop.start();
  const releaseKeys = () => {
    world.keys.left = false;
    world.keys.right = false;
  };
  return {
    pause() {
      if (destroyed) return;
      paused = true;
      releaseKeys();
      sound.stopAll();
      loop.stop();
    },
    resume() {
      if (destroyed) return;
      paused = false;
      if (!gameOverNotified) loop.start();
    },
    restart(startLevel = 1) {
      if (destroyed) return;
      world.init(Math.min(5, Math.max(1, Math.floor(startLevel))));
      sparks = [];
      trail = [];
      releaseKeys();
      gameOverNotified = false;
      emitStats(true);
      draw();
      if (!paused) loop.start();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      loop.stop();
      sound.stopAll();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("click", onClick);
    },
  };
}
