/**
 * CAÍDA — motor del juego de piezas que caen, portado a TypeScript desde
 * references/started-games/03-tetris/game.js (SPEC 07).
 *
 * Diferencias con el original: solo las 7 piezas clásicas (sin la "tuerca"),
 * 1 vida fija, sin HUD/PAUSA/GAME OVER en el canvas y estética neón del vault.
 * TypeScript puro, sin React.
 */
// ── Constantes ────────────────────────────────────────────────────────────────
/** Resolución lógica del canvas (4:3, como .crt-screen). */
export const W = 800;
export const H = 600;
export const COLS = 10;
export const ROWS = 20;
export const BLOCK = 30;
/** Pozo de 300×600 centrado en horizontal. */
const WELL_X = (W - COLS * BLOCK) / 2;
const WELL_Y = 0;
/** Panel SIGUIENTE a la derecha del pozo. */
const NEXT_BLOCK = 24;
const NEXT_BOX = NEXT_BLOCK * 4 + 24;
const NEXT_X = WELL_X + COLS * BLOCK + 44;
const NEXT_Y = 62;
/** `dt` máximo por frame, en ms (evita saltos al volver de otra pestaña). */
const MAX_DT = 50;
const LINE_SCORES = [0, 100, 300, 500, 800];
const FLASH_MS = 150;
/** Duración del apagado de fin de partida. */
const GAMEOVER_MS = 1000;
/** Paleta neón por tipo de pieza (índice 1–7). */
const COLORS = [
  "",
  "#00f5ff", // I · cian
  "#f5ff00", // O · amarillo
  "#ff006e", // T · magenta
  "#00ff88", // S · verde
  "#ff7700", // Z · naranja
  "#3d6bff", // J · azul eléctrico
  "#b14dff", // L · violeta
];
const DEAD_COLOR = "#3a3d55";
type Shape = number[][];
const PIECES: Shape[] = [
  [],
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ], // I
  [
    [2, 2],
    [2, 2],
  ], // O
  [
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ], // T
  [
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ], // S
  [
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ], // Z
  [
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ], // J
  [
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ], // L
];
interface Piece {
  type: number;
  shape: Shape;
  x: number;
  y: number;
}
// ── Utilidades puras ──────────────────────────────────────────────────────────
function createBoard(): number[][] {
  return Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0));
}
function randomPiece(): Piece {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map((row) => [...row]);
  return {
    type,
    shape,
    x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2),
    y: 0,
  };
}
/** Transpuesta + reverso de filas: giro horario. */
function rotateCW(shape: Shape): Shape {
  const rows = shape.length;
  const cols = shape[0].length;
  const result = Array.from({ length: cols }, () =>
    new Array<number>(rows).fill(0),
  );
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) result[c][rows - 1 - r] = shape[r][c];
  return result;
}
function dropInterval(level: number): number {
  return Math.max(100, 1000 - (level - 1) * 90);
}
// ── Mundo ─────────────────────────────────────────────────────────────────────
interface Flash {
  rows: number[];
  t: number;
}
class TetrisWorld {
  board: number[][] = createBoard();
  current: Piece = randomPiece();
  next: Piece = randomPiece();
  score = 0;
  lines = 0;
  level = 1;
  state: "playing" | "gameover" = "playing";
  /** ms transcurridos desde el fin de partida (animación de apagado). */
  overT = 0;
  dropAccum = 0;
  flashes: Flash[] = [];
  constructor() {
    this.init();
  }
  init(): void {
    this.board = createBoard();
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.state = "playing";
    this.overT = 0;
    this.dropAccum = 0;
    this.flashes = [];
    this.next = randomPiece();
    this.spawn();
  }
  get lives(): number {
    return this.state === "playing" ? 1 : 0;
  }
  get gameOverReady(): boolean {
    return this.state === "gameover" && this.overT >= GAMEOVER_MS;
  }
  collide(shape: Shape, ox: number, oy: number): boolean {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = ox + c;
        const ny = oy + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && this.board[ny][nx]) return true;
      }
    }
    return false;
  }
  move(dx: number): void {
    const p = this.current;
    if (!this.collide(p.shape, p.x + dx, p.y)) p.x += dx;
  }
  /** Giro horario con wall kicks de ±1 y ±2 columnas. */
  tryRotate(): void {
    const p = this.current;
    const rotated = rotateCW(p.shape);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!this.collide(rotated, p.x + kick, p.y)) {
        p.shape = rotated;
        p.x += kick;
        return;
      }
    }
  }
  ghostY(): number {
    const p = this.current;
    let gy = p.y;
    while (!this.collide(p.shape, p.x, gy + 1)) gy++;
    return gy;
  }
  softDrop(): void {
    const p = this.current;
    if (!this.collide(p.shape, p.x, p.y + 1)) {
      p.y++;
      this.score += 1;
    } else {
      this.lockPiece();
    }
  }
  hardDrop(): void {
    const gy = this.ghostY();
    this.score += (gy - this.current.y) * 2;
    this.current.y = gy;
    this.lockPiece();
  }
  private merge(): void {
    const p = this.current;
    for (let r = 0; r < p.shape.length; r++)
      for (let c = 0; c < p.shape[r].length; c++)
        if (p.shape[r][c] && p.y + r >= 0)
          this.board[p.y + r][p.x + c] = p.shape[r][c];
  }
  private clearLines(): void {
    const rows: number[] = [];
    let cleared = 0;
    // De abajo arriba: rows guarda la fila visual que ocupaba cada línea limpiada.
    for (let r = ROWS - 1; r >= 0; r--) {
      if (this.board[r].every((v) => v !== 0)) {
        this.board.splice(r, 1);
        this.board.unshift(new Array<number>(COLS).fill(0));
        rows.push(r + cleared);
        cleared++;
        r++;
      }
    }
    if (!cleared) return;
    this.lines += cleared;
    this.score += (LINE_SCORES[cleared] ?? 0) * this.level;
    this.level = Math.floor(this.lines / 10) + 1;
    this.flashes.push({ rows, t: FLASH_MS });
  }
  private lockPiece(): void {
    this.merge();
    this.clearLines();
    this.spawn();
  }
  private spawn(): void {
    this.current = this.next;
    this.next = randomPiece();
    if (this.collide(this.current.shape, this.current.x, this.current.y)) {
      this.state = "gameover";
      this.overT = 0;
    }
  }
  /** dt en ms. */
  update(dt: number): void {
    for (const f of this.flashes) f.t -= dt;
    this.flashes = this.flashes.filter((f) => f.t > 0);
    if (this.state === "gameover") {
      this.overT += dt;
      return;
    }
    this.dropAccum += dt;
    if (this.dropAccum >= dropInterval(this.level)) {
      this.dropAccum = 0;
      const p = this.current;
      if (!this.collide(p.shape, p.x, p.y + 1)) p.y++;
      else this.lockPiece();
    }
  }
  // ── Dibujo ──────────────────────────────────────────────────────────────────
  draw(ctx: CanvasRenderingContext2D, labelFont: string): void {
    drawBackdrop(ctx);
    // Fin de partida: filas apagadas a gris, de abajo arriba.
    const deadRows =
      this.state === "gameover"
        ? Math.min(ROWS, Math.floor((this.overT / GAMEOVER_MS) * ROWS))
        : 0;
    const isDead = (row: number) => row >= ROWS - deadRows;
    // Bloques fijados (sin glow).
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const v = this.board[r][c];
        if (!v) continue;
        drawCell(
          ctx,
          WELL_X + c * BLOCK,
          WELL_Y + r * BLOCK,
          BLOCK,
          isDead(r) ? DEAD_COLOR : COLORS[v],
          0.8,
        );
      }
    const p = this.current;
    if (this.state === "playing") {
      // Fantasma: contorno al 25 %.
      const gy = this.ghostY();
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = COLORS[p.type];
      ctx.lineWidth = 1.5;
      forEachCell(p.shape, (r, c) => {
        ctx.strokeRect(
          WELL_X + (p.x + c) * BLOCK + 3.5,
          WELL_Y + (gy + r) * BLOCK + 3.5,
          BLOCK - 7,
          BLOCK - 7,
        );
      });
      ctx.restore();
      // Pieza activa con glow.
      ctx.save();
      ctx.shadowColor = COLORS[p.type];
      ctx.shadowBlur = 14;
      forEachCell(p.shape, (r, c) => {
        drawCell(
          ctx,
          WELL_X + (p.x + c) * BLOCK,
          WELL_Y + (p.y + r) * BLOCK,
          BLOCK,
          COLORS[p.type],
          1,
        );
      });
      ctx.restore();
    } else {
      // La pieza que ya no cabe se queda dibujada y se apaga con su fila.
      forEachCell(p.shape, (r, c) => {
        const row = p.y + r;
        drawCell(
          ctx,
          WELL_X + (p.x + c) * BLOCK,
          WELL_Y + row * BLOCK,
          BLOCK,
          isDead(row) ? DEAD_COLOR : COLORS[p.type],
          0.8,
        );
      });
    }
    // Destello de las filas limpiadas (decorativo).
    for (const f of this.flashes) {
      ctx.save();
      ctx.globalAlpha = (f.t / FLASH_MS) * 0.85;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 18;
      for (const row of f.rows)
        ctx.fillRect(WELL_X, WELL_Y + row * BLOCK + 2, COLS * BLOCK, BLOCK - 4);
      ctx.restore();
    }
    drawNextPanel(ctx, this.next, labelFont);
  }
}
function forEachCell(shape: Shape, fn: (r: number, c: number) => void): void {
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++) if (shape[r][c]) fn(r, c);
}
/** Bloque "tubo de neón": cristal oscuro teñido y trazo brillante por dentro. */
function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  strength: number,
): void {
  ctx.save();
  ctx.globalAlpha = 0.2 * strength;
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
  ctx.globalAlpha = strength;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.45 * strength;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + 5, y + 5, size * 0.3, 2);
  ctx.restore();
}
function drawBackdrop(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  // Halo magenta-violeta desde abajo (eco de la portada .cover-tetro).
  const halo = ctx.createRadialGradient(W / 2, H + 40, 20, W / 2, H + 40, 460);
  halo.addColorStop(0, "rgba(140, 0, 110, 0.32)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  // Interior del pozo y rejilla tenue.
  ctx.fillStyle = "rgba(8, 6, 22, 0.88)";
  ctx.fillRect(WELL_X, WELL_Y, COLS * BLOCK, ROWS * BLOCK);
  ctx.strokeStyle = "rgba(230, 233, 255, 0.05)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < COLS; c++) {
    ctx.moveTo(WELL_X + c * BLOCK + 0.5, WELL_Y);
    ctx.lineTo(WELL_X + c * BLOCK + 0.5, WELL_Y + ROWS * BLOCK);
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.moveTo(WELL_X, WELL_Y + r * BLOCK + 0.5);
    ctx.lineTo(WELL_X + COLS * BLOCK, WELL_Y + r * BLOCK + 0.5);
  }
  ctx.stroke();
  // Marco: rieles magenta a ambos lados del pozo.
  ctx.save();
  ctx.strokeStyle = "#ff006e";
  ctx.lineWidth = 2;
  ctx.shadowColor = "#ff006e";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(WELL_X - 2, 0);
  ctx.lineTo(WELL_X - 2, H);
  ctx.moveTo(WELL_X + COLS * BLOCK + 2, 0);
  ctx.lineTo(WELL_X + COLS * BLOCK + 2, H);
  ctx.stroke();
  ctx.restore();
}
function drawNextPanel(
  ctx: CanvasRenderingContext2D,
  next: Piece,
  labelFont: string,
): void {
  ctx.save();
  ctx.font = `10px ${labelFont}`;
  ctx.fillStyle = "#8a8fb5";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("SIGUIENTE", NEXT_X, NEXT_Y - 14);
  ctx.fillStyle = "rgba(8, 6, 22, 0.88)";
  ctx.fillRect(NEXT_X, NEXT_Y, NEXT_BOX, NEXT_BOX);
  ctx.strokeStyle = "rgba(255, 0, 110, 0.45)";
  ctx.lineWidth = 1;
  ctx.strokeRect(NEXT_X + 0.5, NEXT_Y + 0.5, NEXT_BOX - 1, NEXT_BOX - 1);
  // Centra la pieza según sus celdas ocupadas, no según su matriz.
  let minR = Infinity,
    maxR = -Infinity,
    minC = Infinity,
    maxC = -Infinity;
  forEachCell(next.shape, (r, c) => {
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
    minC = Math.min(minC, c);
    maxC = Math.max(maxC, c);
  });
  const w = (maxC - minC + 1) * NEXT_BLOCK;
  const h = (maxR - minR + 1) * NEXT_BLOCK;
  const ox = NEXT_X + (NEXT_BOX - w) / 2;
  const oy = NEXT_Y + (NEXT_BOX - h) / 2;
  forEachCell(next.shape, (r, c) => {
    drawCell(
      ctx,
      ox + (c - minC) * NEXT_BLOCK,
      oy + (r - minR) * NEXT_BLOCK,
      NEXT_BLOCK,
      COLORS[next.type],
      0.9,
    );
  });
  ctx.restore();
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
// ── API pública ───────────────────────────────────────────────────────────────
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
/** Teclas cuyo comportamiento por defecto (scroll) se anula. */
const SCROLL_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
]);
const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}
/** Familia de la fuente pixel del vault (next/font la expone como variable CSS). */
function readLabelFont(): string {
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-press-start")
    .trim();
  return family ? `${family}, monospace` : "monospace";
}
export function createTetrisGame(
  canvas: HTMLCanvasElement,
  callbacks: TetrisCallbacks,
): TetrisGame {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("CAÍDA: el navegador no admite canvas 2D");
  const world = new TetrisWorld();
  const labelFont = readLabelFont();
  let paused = false;
  let destroyed = false;
  let gameOverNotified = false;
  let lastStats: TetrisStats | null = null;
  const draw = () => {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    world.draw(ctx, labelFont);
  };
  const emitStats = (force = false) => {
    const stats: TetrisStats = {
      score: world.score,
      lives: world.lives,
      level: world.level,
      lines: world.lines,
    };
    if (
      !force &&
      lastStats &&
      lastStats.score === stats.score &&
      lastStats.lives === stats.lives &&
      lastStats.level === stats.level &&
      lastStats.lines === stats.lines
    )
      return;
    lastStats = stats;
    callbacks.onStats(stats);
  };
  const loop = new GameLoop((dt) => {
    world.update(dt);
    emitStats();
    draw();
    if (world.gameOverReady && !gameOverNotified) {
      gameOverNotified = true;
      loop.stop();
      callbacks.onGameOver(world.score);
    }
  });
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
    // La repetición al mantener una tecla es la auto-repetición del sistema.
    switch (e.code) {
      case "ArrowLeft":
        world.move(-1);
        break;
      case "ArrowRight":
        world.move(1);
        break;
      case "ArrowDown":
        world.softDrop();
        break;
      case "ArrowUp":
      case "KeyX":
        world.tryRotate();
        break;
      case "Space":
        world.hardDrop();
        break;
      default:
        return;
    }
    emitStats();
    draw();
  };
  window.addEventListener("keydown", onKeyDown);
  emitStats(true);
  draw();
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
      world.dropAccum = 0;
      if (!gameOverNotified) loop.start();
    },
    restart() {
      if (destroyed) return;
      world.init();
      gameOverNotified = false;
      emitStats(true);
      draw();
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
