"use client";
import { useEffect, useRef } from "react";
import {
  createSerpentinaGame,
  H,
  W,
  type SerpentinaGame as SerpentinaEngine,
  type SerpentinaStats,
} from "@/games/serpentina/engine";
import type { PlayableProps, PlayableStats } from "./registry";
/** SerpentinaStats → PlayableStats: LONGITUD y VELOCIDAD van al HUD como stats extra. */
function toPlayable(s: SerpentinaStats): PlayableStats {
  return {
    score: s.score,
    lives: s.lives,
    level: s.level,
    extra: [
      { label: "LONGITUD", value: String(s.length).padStart(3, "0") },
      { label: "VELOCIDAD", value: String(s.speed).padStart(2, "0") },
    ],
  };
}
/** Canvas de SERPENTINA: monta el motor, lo destruye al desmontar y aplica pausa/reinicio. */
export default function SerpentinaGame({
  paused,
  runId,
  onStats,
  onGameOver,
  onTogglePause,
}: PlayableProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SerpentinaEngine | null>(null);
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
    const engine = createSerpentinaGame(canvas, {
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
      className="serpentina-canvas"
      width={W}
      height={H}
      role="img"
      aria-label="SERPENTINA: serpiente de luz y frutas de neón"
    />
  );
}
