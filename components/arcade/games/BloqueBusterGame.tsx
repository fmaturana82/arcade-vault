"use client";
import { useEffect, useRef, useState } from "react";
import {
  BLOCK_COLORS,
  createBloqueBusterGame,
  H,
  isTypingTarget,
  W,
  type BloqueBusterGame as BloqueBusterEngine,
  type BloqueBusterStats,
} from "@/games/bloque-buster/engine";
import { PATTERNS } from "@/games/bloque-buster/levels";
import type { PlayableProps, PlayableStats } from "./registry";
/** BloqueBusterStats → PlayableStats: BLOQUES y SONIDO van al HUD como stats extra. */
function toPlayable(s: BloqueBusterStats): PlayableStats {
  return {
    score: s.score,
    lives: s.lives,
    level: s.level,
    extra: [
      {
        label: "Bloques",
        value: String(s.blocksLeft).padStart(3, "0"),
        on: true,
      },
      s.soundOn
        ? { label: "Sonido", value: "ON", on: true }
        : { label: "Sonido", value: "OFF" },
    ],
  };
}
const PATTERN_NAMES = [
  "parrilla completa",
  "pirámide",
  "ajedrez",
  "filas con huecos",
  "marco y cruz",
];
/** Miniatura 10×6 de un patrón: cada punto es un bloque con su color. */
function PatternThumb({ index }: { index: number }) {
  const cells = new Map(
    PATTERNS[index].map((b) => [b.row * 10 + b.col, BLOCK_COLORS[b.color]]),
  );
  return (
    <span className="bb-thumb" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => {
        const color = cells.get(i);
        return (
          <span key={i} style={color ? { background: color } : undefined} />
        );
      })}
    </span>
  );
}
/** Canvas de BLOQUE BUSTER: monta el motor, lo destruye al desmontar, aplica pausa/reinicio
 *  y, en pausa, ofrece el selector de nivel 1–5 (partida nueva en ese nivel). */
export default function BloqueBusterGame({
  paused,
  runId,
  onStats,
  onGameOver,
  onTogglePause,
}: PlayableProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BloqueBusterEngine | null>(null);
  const [level, setLevel] = useState(1);
  // Callbacks siempre frescos sin recrear el motor.
  const callbacksRef = useRef({ onStats, onGameOver, onTogglePause });
  useEffect(() => {
    callbacksRef.current = { onStats, onGameOver, onTogglePause };
  });
  // Estado inicial de pausa leído al montar (el efecto de abajo sincroniza los cambios).
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  });
  // Montaje: backing store escalado por devicePixelRatio y motor. Seguro con el doble
  // montaje de Strict Mode: el cleanup destruye el motor (rAF, listeners y sonidos).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const engine = createBloqueBusterGame(canvas, {
      onStats: (s) => {
        setLevel(s.level);
        callbacksRef.current.onStats(toPlayable(s));
      },
      onGameOver: (score) => callbacksRef.current.onGameOver(score),
      onTogglePause: () => callbacksRef.current.onTogglePause(),
    });
    if (pausedRef.current) engine.pause();
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (paused) engine.pause();
    else engine.resume();
  }, [paused]);
  // Reinicio cuando cambia runId (se ignora el valor inicial).
  const lastRunId = useRef(runId);
  useEffect(() => {
    if (lastRunId.current === runId) return;
    lastRunId.current = runId;
    engineRef.current?.restart();
  }, [runId]);
  /** Partida nueva en el nivel `n` y se reanuda. */
  const jumpTo = (n: number) => {
    engineRef.current?.restart(n);
    callbacksRef.current.onTogglePause();
  };
  const jumpRef = useRef(jumpTo);
  useEffect(() => {
    jumpRef.current = jumpTo;
  });
  // Teclas 1–5 solo en pausa. `paused` también es true con el modal de FIN abierto:
  // si hay un diálogo aria-modal, las teclas se ignoran (no se toca la puntuación final).
  useEffect(() => {
    if (!paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > 5 || e.repeat) return;
      e.preventDefault();
      jumpRef.current(n);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paused]);
  const currentPattern = ((level - 1) % 5) + 1;
  return (
    <>
      <canvas
        ref={canvasRef}
        className="bloque-buster-canvas"
        width={W}
        height={H}
        role="img"
        aria-label="BLOQUE BUSTER: paleta y muro de bloques"
      />
      {paused && (
        <div
          className="bloque-buster-levels"
          role="group"
          aria-labelledby="bb-levels-title"
        >
          <div id="bb-levels-title" className="bb-levels-title">
            SALTAR AL NIVEL
          </div>
          <div className="bb-levels-row">
            {PATTERN_NAMES.map((name, i) => {
              const n = i + 1;
              const current = n === currentPattern;
              return (
                <button
                  key={n}
                  type="button"
                  className={"bb-level" + (current ? " current" : "")}
                  aria-current={current ? "true" : undefined}
                  aria-label={`Nivel ${n}: ${name}`}
                  onClick={() => jumpTo(n)}
                >
                  <PatternThumb index={i} />
                  <span className="bb-level-n">{n}</span>
                </button>
              );
            })}
          </div>
          <p className="bb-levels-note">
            Empieza una partida nueva con 3 vidas.
          </p>
        </div>
      )}
    </>
  );
}
