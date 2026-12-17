import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  LifeBuoy,
  Mic,
  MicOff,
  Monitor,
  PictureInPicture2,
  Square,
  X,
} from "lucide-react";
import type { LiveConnectionState, ListeningMode } from "../types";

export interface FloatingMiniWindowProps {
  mode: "closed" | "pip" | "hud";
  pipWindow: Window | null;
  connectionState: LiveConnectionState;
  isMicMuted: boolean;
  listeningMode: ListeningMode;
  isPttPressed: boolean;
  isScreenSharing: boolean;
  sharedSourceLabel: string;
  isGeminiSpeaking: boolean;
  micLevel: number;
  geminiLevel: number;
  latestCaption: string;
  isDiagnosing: boolean;
  onToggleMute: () => void;
  onPttChange: (pressed: boolean) => void;
  onTriggerStuckHelp: () => void;
  onSwitchScreen: () => void;
  onDescribeScreen: () => void;
  onStartOrStopSession: () => void;
  onClose: () => void;
}

function MiniControllerContent({
  connectionState,
  isMicMuted,
  listeningMode,
  isPttPressed,
  isScreenSharing,
  sharedSourceLabel,
  isGeminiSpeaking,
  micLevel,
  geminiLevel,
  latestCaption,
  isDiagnosing,
  isPipWindow,
  onToggleMute,
  onPttChange,
  onTriggerStuckHelp,
  onSwitchScreen,
  onDescribeScreen,
  onStartOrStopSession,
  onClose,
}: Omit<FloatingMiniWindowProps, "mode" | "pipWindow"> & {
  isPipWindow: boolean;
}) {
  const activeLevel = isGeminiSpeaking ? geminiLevel : micLevel;
  const barMultipliers = [0.42, 0.85, 1.0, 0.72, 0.5, 0.92, 0.6];

  return (
    <div
      className={`flex flex-col justify-between text-[#F2F4F8] ${
        isPipWindow
          ? "h-full w-full bg-[#131722] p-4"
          : "w-[364px] rounded-2xl border border-white/15 ventura-hud-glass p-4 shadow-2xl"
      }`}
    >
      {/* Top row: status label + close */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <PictureInPicture2 className="h-4 w-4 text-[#0A84FF] shrink-0" />
          <span className="font-display text-sm font-semibold tracking-tight truncate">
            Ventura Stream
          </span>
          <span className="text-xs text-[#8D96A8] whitespace-nowrap">
            ·{" "}
            {connectionState === "live"
              ? isGeminiSpeaking
                ? "Gemini parle"
                : "À l'écoute"
              : connectionState === "connecting"
              ? "Connexion"
              : "En veille"}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Fermer la mini-fenêtre"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#9AA4B8] hover:bg-white/10 hover:text-white transition-colors shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Live audio meter & latest guidance */}
      <div className="my-3 rounded-xl border border-white/10 bg-black/25 px-3 py-2.5">
        <div className="flex items-center justify-between gap-3 mb-1.5">
          <span className="text-[11px] font-medium text-[#9AA4B8] truncate">
            {isScreenSharing
              ? sharedSourceLabel || "Écran observé"
              : "Écran non partagé"}{" "}
            · {isMicMuted ? "Micro coupé" : "Micro actif"}
          </span>
          <div className="flex items-end gap-0.5 h-4" aria-hidden="true">
            {barMultipliers.map((mult, idx) => {
              const heightPct =
                connectionState === "live"
                  ? Math.max(18, Math.min(100, Math.round(activeLevel * mult * 110)))
                  : 18;
              return (
                <span
                  key={idx}
                  className={`w-1 rounded-full transition-all duration-100 ${
                    isGeminiSpeaking
                      ? "bg-[#0A84FF]"
                      : connectionState === "live"
                      ? "bg-[#30D158]"
                      : "bg-white/20"
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              );
            })}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-[#D8DFEC] line-clamp-2 min-h-[2.25rem]">
          {latestCaption ||
            (connectionState === "live"
              ? "Parlez librement ou cliquez sur « Je bloque » dès que vous avez besoin d'aide."
              : "Lancez la session pour parler à Gemini tout en gardant cette barre au-dessus de vos fenêtres.")}
        </p>
      </div>

      {/* Primary controls */}
      <div className="flex items-center gap-2">
        {connectionState === "live" ? (
          listeningMode === "push-to-talk" ? (
            <button
              type="button"
              onMouseDown={() => onPttChange(true)}
              onMouseUp={() => onPttChange(false)}
              onMouseLeave={() => onPttChange(false)}
              onTouchStart={() => onPttChange(true)}
              onTouchEnd={() => onPttChange(false)}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isPttPressed
                  ? "bg-[#30D158] text-[#0B120D]"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {isPttPressed ? "Parlez…" : "Maintenir"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMute}
              title={isMicMuted ? "Réactiver le micro" : "Couper le micro"}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors shrink-0 ${
                isMicMuted
                  ? "bg-[#FF453A]/20 text-[#FF6961] border border-[#FF453A]/35"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              {isMicMuted ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={onStartOrStopSession}
            className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0A84FF] px-3 text-xs font-medium text-white hover:bg-[#3197FF] transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="h-3.5 w-3.5" />
            Démarrer
          </button>
        )}

        <button
          type="button"
          onClick={onTriggerStuckHelp}
          disabled={isDiagnosing}
          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0A84FF] px-3 text-xs font-semibold text-white hover:bg-[#3197FF] disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          <LifeBuoy className="h-3.5 w-3.5 shrink-0" />
          {isDiagnosing ? "Analyse…" : "Je bloque"}
        </button>

        <button
          type="button"
          onClick={onSwitchScreen}
          title={
            isScreenSharing
              ? "Changer de fenêtre ou d'écran observé"
              : "Choisir une fenêtre ou un écran à partager"
          }
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-[#8AC4FF] hover:bg-white/15 hover:text-white transition-colors shrink-0"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>

        {connectionState === "live" && (
          <>
            <button
              type="button"
              onClick={onDescribeScreen}
              title="Demander à Gemini de décrire l'écran"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-[#DCE3F0] hover:bg-white/15 hover:text-white transition-colors shrink-0"
            >
              <Monitor className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onStartOrStopSession}
              title="Arrêter la session"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FF453A]/15 text-[#FF6961] hover:bg-[#FF453A]/25 transition-colors shrink-0"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function FloatingMiniWindow(props: FloatingMiniWindowProps) {
  const { mode, pipWindow } = props;
  const [position, setPosition] = useState({ x: 24, y: 24 });
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 24, origY: 24 });

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPosition({
        x: Math.max(12, dragRef.current.origX - dx),
        y: Math.max(12, dragRef.current.origY - dy),
      });
    };
    const handleUp = () => {
      dragRef.current.dragging = false;
    };
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, []);

  if (mode === "closed") return null;

  if (mode === "pip" && pipWindow && !pipWindow.closed) {
    return createPortal(
      <MiniControllerContent {...props} isPipWindow={true} />,
      pipWindow.document.body
    );
  }

  return (
    <div
      className="fixed z-50 cursor-grab active:cursor-grabbing select-none"
      style={{ right: `${position.x}px`, bottom: `${position.y}px` }}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        dragRef.current = {
          dragging: true,
          startX: e.clientX,
          startY: e.clientY,
          origX: position.x,
          origY: position.y,
        };
      }}
    >
      <MiniControllerContent {...props} isPipWindow={false} />
    </div>
  );
}
