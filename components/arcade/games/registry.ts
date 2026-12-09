"use client";
import type { ComponentType } from "react";
import BloqueBusterGame from "./BloqueBusterGame";
import TetrisGame from "./TetrisGame";
import MeteoroGame from "./MeteoroGame";
import SerpentinaGame from "./SerpentinaGame";
/** Stat extra del HUD (p. ej. DISPARO en METEORO). `on` la resalta en neón. */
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
/** Juegos jugables de verdad. Un id que no está aquí usa la simulación de GamePlayer. */
export const PLAYABLE: Record<string, PlayableEntry> = {
  meteoro: {
    Component: MeteoroGame,
    controls: "←→ ROTAR · ↑ PROPULSAR · ESPACIO DISPARAR · P PAUSA",
    ariaLabel: "METEORO: nave en un campo de meteoros",
  },
  tetris: {
    Component: TetrisGame,
    controls: "←→ MOVER · ↑/X ROTAR · ↓ BAJAR · ESPACIO SOLTAR · P PAUSA",
    ariaLabel: "Tablero de CAÍDA",
  },
  "bloque-buster": {
    Component: BloqueBusterGame,
    controls: "←→/RATÓN MOVER · ESPACIO SACAR · M SONIDO · P PAUSA",
    ariaLabel: "BLOQUE BUSTER: paleta y muro de bloques",
  },
  serpentina: {
    Component: SerpentinaGame,
    controls: "←↑→↓/WASD GIRAR · P PAUSA",
    ariaLabel: "SERPENTINA: serpiente de luz y frutas de neón",
  },
};
