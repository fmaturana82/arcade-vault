/**
 * BLOQUE BUSTER — los 5 patrones de muro, portados tal cual desde
 * references/started-games/04-arkanoid/levels.js (SPEC 08).
 *
 * La velocidad no se guarda aquí: el motor la calcula con el nivel
 * (`min(2.0, 1.1^(nivel − 1))`), que reproduce ×1.00…×1.46 en los niveles 1–5.
 */
export type BlockColor =
  "red" | "yellow" | "cyan" | "magenta" | "hotpink" | "green" | "gray";
export interface LevelBlock {
  /** 0–9 */
  col: number;
  /** 0–5 */
  row: number;
  color: BlockColor;
}
const COLS = 10;
const ROWS = 6;
function grid(
  pick: (col: number, row: number) => BlockColor | null,
): LevelBlock[] {
  const blocks: LevelBlock[] = [];
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) {
      const color = pick(col, row);
      if (color) blocks.push({ col, row, color });
    }
  return blocks;
}
const rowColors1: BlockColor[] = [
  "red",
  "yellow",
  "cyan",
  "magenta",
  "hotpink",
  "green",
];
const rowColors2: BlockColor[] = [
  "gray",
  "cyan",
  "hotpink",
  "yellow",
  "magenta",
  "green",
];
const rowColors4: BlockColor[] = [
  "cyan",
  "magenta",
  "green",
  "yellow",
  "hotpink",
  "red",
];
/** 1 · Parrilla completa 10×6 (60 bloques). */
const parrilla = grid((_col, row) => rowColors1[row]);
/** 2 · Pirámide centrada (40 bloques). */
const pyStart = [4, 3, 2, 1, 0, 0];
const pyEnd = [5, 6, 7, 8, 9, 9];
const piramide = grid((col, row) =>
  col >= pyStart[row] && col <= pyEnd[row] ? rowColors2[row] : null,
);
/** 3 · Tablero de ajedrez (30 bloques). */
const ajedrez = grid((col, row) =>
  (col + row) % 2 === 0 ? (row < 3 ? "yellow" : "magenta") : null,
);
/** 4 · Filas con huecos (39 bloques). */
const gaps4 = [
  [2, 5, 8],
  [0, 4, 7, 9],
  [1, 3, 6],
  [2, 5, 8, 9],
  [0, 4, 7],
  [1, 3, 6, 9],
];
const huecos = grid((col, row) =>
  gaps4[row].includes(col) ? null : rowColors4[row],
);
/** 5 · Marco + cruz central (39 bloques). */
const marcoCruz = grid((col, row) => {
  const isFrame = col === 0 || col === 9 || row === 0 || row === 5;
  const isCross = col === 4 || row === 2;
  if (!isFrame && !isCross) return null;
  return isCross && !isFrame ? "hotpink" : "cyan";
});
/** Los 5 patrones. El nivel N usa `PATTERNS[(N − 1) % 5]`. */
export const PATTERNS: LevelBlock[][] = [
  parrilla,
  piramide,
  ajedrez,
  huecos,
  marcoCruz,
];
