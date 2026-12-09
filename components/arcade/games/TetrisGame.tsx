"use client";
import { useEffect, useRef } from "react";
import {
  createTetrisGame,
  H,
  W,
  type TetrisGame as TetrisEngine,
  type TetrisStats,
} from "@/games/tetris/engine";
import type { PlayableProps, PlayableStats } from "./registry";
/** TetrisStats → PlayableStats: las líneas van al HUD como stat extra "LÍNEAS". */
function toPlayable(s: TetrisStats): PlayableStats {
  return {
    score: s.score,
    lives: s.lives,
    level: s.level,
    extra: [
      { label: "Líneas", value: String(s.lines).padStart(3, "0"), on: true },
    ],
  };
}
/** Canvas de CAÍDA: monta el motor, lo destruye al desmontar y aplica pausa/reinicio. */
export default function TetrisGame({
  paused,
  runId,
  onStats,
  onGameOver,
  onTogglePause,
}: PlayableProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<TetrisEngine | null>(null);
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
  // montaje de Strict Mode: el cleanup destruye el motor (rAF + listeners).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const engine = createTetrisGame(canvas, {
      onStats: (s) => callbacksRef.current.onStats(toPlayable(s)),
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
  return (
    <canvas
      ref={canvasRef}
      className="tetris-canvas"
      width={W}
      height={H}
      role="img"
      aria-label="Tablero de CAÍDA"
    />
  );
}
