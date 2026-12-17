import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  LifeBuoy,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Send,
  Volume2,
  X,
} from "lucide-react";
import type {
  JournalEntry,
  LiveConnectionState,
  ListeningMode,
} from "../types";

interface SessionViewProps {
  connectionState: LiveConnectionState;
  errorMessage: string | null;
  screenShareBlockedByIframe: boolean;
  micBlocked: boolean;
  micPermissionState: "prompt" | "granted" | "denied" | "unknown";
  audioInputDevices: MediaDeviceInfo[];
  selectedMicId: string;
  onSelectMic: (deviceId: string) => void;
  onRequestMicPermission: () => Promise<boolean>;
  onClearError: () => void;
  isMicActive: boolean;
  isMicMuted: boolean;
  listeningMode: ListeningMode;
  isPttPressed: boolean;
  isScreenSharing: boolean;
  sharedSourceLabel: string;
  screenStream: MediaStream | null;
  isGeminiSpeaking: boolean;
  micLevel: number;
  geminiLevel: number;
  liveUserCaption: string;
  liveGeminiCaption: string;
  videoElRef: React.MutableRefObject<HTMLVideoElement | null>;
  uploadedSnapshot: { base64: string; mimeType: string; dataUrl: string } | null;
  onUploadSnapshot: (
    snapshot: { base64: string; mimeType: string; dataUrl: string } | null
  ) => void;
  isDiagnosing: boolean;
  journalEntries: JournalEntry[];
  onStartSession: (withScreen: boolean) => void;
  onStartSessionWithoutMic: () => void;
  onStopSession: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  onToggleMute: () => void;
  onPttChange: (pressed: boolean) => void;
  onTriggerStuckHelp: (customNote?: string) => void;
  onSendQuickPrompt: (prompt: string) => void;
  onToggleStepDone: (entryId: string, stepId: string) => void;
  onNavigateJournal: () => void;
}

export function SessionView({
  connectionState,
  errorMessage,
  screenShareBlockedByIframe,
  micBlocked,
  micPermissionState,
  audioInputDevices,
  selectedMicId,
  onSelectMic,
  onRequestMicPermission,
  onClearError,
  isMicActive,
  isMicMuted,
  listeningMode,
  isPttPressed,
  isScreenSharing,
  sharedSourceLabel,
  screenStream,
  isGeminiSpeaking,
  micLevel,
  geminiLevel,
  liveUserCaption,
  liveGeminiCaption,
  videoElRef,
  uploadedSnapshot,
  onUploadSnapshot,
  isDiagnosing,
  journalEntries,
  onStartSession,
  onStartSessionWithoutMic,
  onStopSession,
  onStartScreenShare,
  onStopScreenShare,
  onToggleMute,
  onPttChange,
  onTriggerStuckHelp,
  onSendQuickPrompt,
  onToggleStepDone,
  onNavigateJournal,
}: SessionViewProps) {
  const [noteInput, setNoteInput] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [copiedAppUrl, setCopiedAppUrl] = useState(false);
  const [copiedChromeMicUrl, setCopiedChromeMicUrl] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const ingestImageFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        const rawDataUrl =
          typeof reader.result === "string" ? reader.result : "";
        if (!rawDataUrl) return;

        // Normalize to crisp <= 1280px JPEG so both Live API and REST analysis accept it reliably
        const img = new Image();
        img.onload = () => {
          const maxW = 1280;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const jpegUrl = canvas.toDataURL("image/jpeg", 0.82);
            const base64 = jpegUrl.split(",")[1] || "";
            if (base64) {
              onUploadSnapshot({
                base64,
                mimeType: "image/jpeg",
                dataUrl: jpegUrl,
              });
              return;
            }
          }
          const fallbackBase64 = rawDataUrl.split(",")[1] || "";
          if (fallbackBase64) {
            onUploadSnapshot({
              base64: fallbackBase64,
              mimeType: file.type || "image/png",
              dataUrl: rawDataUrl,
            });
          }
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    },
    [onUploadSnapshot]
  );

  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    if (screenStream) {
      el.srcObject = screenStream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [screenStream, videoElRef]);

  // Global Cmd+V paste listener so users can press ⌃⌘⇧4 on macOS then ⌘V anywhere
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            ingestImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [ingestImageFile]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    ingestImageFile(file);
    e.target.value = "";
  };

  const handleCopyStandaloneUrl = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedAppUrl(true);
    window.setTimeout(() => setCopiedAppUrl(false), 1800);
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    if (connectionState === "live") {
      onSendQuickPrompt(trimmed);
    } else {
      onTriggerStuckHelp(trimmed);
    }
    setNoteInput("");
  };

  const latestDiagnostic = journalEntries.find(
    (item) => item.kind === "diagnostic" || (item.steps && item.steps.length > 0)
  );
  const recentFeed = journalEntries.slice(0, 6);
  const waveBars = [0.35, 0.72, 1.0, 0.84, 0.55, 0.92, 0.64, 0.45, 0.78, 0.5];
  const activeLevel = isGeminiSpeaking ? geminiLevel : micLevel;

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-12">
      {/* Left Main Stage */}
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-5 lg:col-span-8">
        {screenShareBlockedByIframe && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-xl border border-[#0A84FF]/35 bg-[#0A84FF]/10 px-4 py-3 text-xs text-[#DCE9FA]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-display text-sm font-semibold text-white">
                  Partage d'écran bloqué par l'aperçu intégré (votre réglage macOS Chrome est bon)
                </p>
                <p className="leading-relaxed text-[#C2D6F0]">
                  Pour activer le partage d'écran vidéo en continu et la mini-fenêtre flottante
                  système, ouvrez Ventura Stream dans son propre onglet Chrome. Sinon, dans cet
                  aperçu, faites <kbd className="macos-keycap mx-0.5">⌃ ⌘ ⇧ 4</kbd> puis{" "}
                  <kbd className="macos-keycap mx-0.5">⌘ V</kbd> pour envoyer instantanément une
                  capture à Gemini.
                </p>
              </div>
              <button
                type="button"
                onClick={onClearError}
                className="rounded-md p-1 text-[#C2D6F0] hover:bg-white/10 hover:text-white transition-colors shrink-0"
                aria-label="Fermer l'information"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[#0A84FF] px-3 text-xs font-semibold text-white hover:bg-[#3197FF] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Ouvrir dans un onglet Chrome dédié
              </a>
              <button
                type="button"
                onClick={handleCopyStandaloneUrl}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                {copiedAppUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#30D158]" />
                    Lien copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copier le lien
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {micBlocked && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-[#FF9F0A]/40 bg-[#FF9F0A]/10 px-4 py-3 text-xs text-[#FFE8BF]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-display text-sm font-semibold text-white">
                  Le micro est bloqué par Chrome ou macOS Ventura
                </p>
                <p className="leading-relaxed text-[#F5D9A6]">
                  1. Cliquez sur <strong className="text-white">Autoriser le micro</strong> ci-dessous pour redemander l'accès.
                  <br />
                  2. Si Chrome ne réaffiche pas la fenêtre, ouvrez{" "}
                  <span className="font-mono text-white">chrome://settings/content/microphone</span>{" "}
                  (ou faites <kbd className="macos-keycap mx-0.5">⌘ ,</kbd> → Confidentialité → Paramètres des sites → Micro) et retirez ce site de la liste « Non autorisé ».
                  <br />
                  3. Vérifiez <span className="text-white">Réglages Système macOS → Confidentialité et sécurité → Microphone → Google Chrome</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={onClearError}
                className="rounded-md p-1 text-[#FFE8BF]/80 hover:bg-white/10 hover:text-white transition-colors shrink-0"
                aria-label="Fermer l'alerte microphone"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await onRequestMicPermission();
                  if (ok) {
                    onStartSession(false);
                  }
                }}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[#0A84FF] px-3 text-xs font-semibold text-white hover:bg-[#3197FF] transition-colors whitespace-nowrap"
              >
                <Mic className="h-3.5 w-3.5" />
                Autoriser le micro
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText("chrome://settings/content/microphone")
                    .catch(() => {});
                  setCopiedChromeMicUrl(true);
                  window.setTimeout(() => setCopiedChromeMicUrl(false), 1800);
                }}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                {copiedChromeMicUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#30D158]" />
                    Lien réglages copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copier chrome://settings/content/microphone
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onStartSessionWithoutMic}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Continuer sans micro
              </button>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start justify-between gap-4 rounded-xl border border-[#FF453A]/35 bg-[#FF453A]/10 px-4 py-3 text-sm text-[#FFD2CF]"
          >
            <p className="leading-relaxed">{errorMessage}</p>
            <button
              type="button"
              onClick={onClearError}
              className="rounded-md p-1 text-[#FFD2CF]/80 hover:bg-white/10 hover:text-white transition-colors shrink-0"
              aria-label="Fermer le message d'erreur"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Primary Screen Viewport */}
        <section aria-label="Aperçu de l'écran partagé" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-[#9AA4B8] min-w-0">
              <span className="font-medium text-[#E4EAF5] whitespace-nowrap">
                Flux visuel
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {isScreenSharing
                  ? sharedSourceLabel || "Partage d'écran actif"
                  : uploadedSnapshot
                  ? "Capture prête (envoyée à Gemini)"
                  : "Partagez un écran ou une fenêtre, ou collez avec ⌘ V"}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              {!isScreenSharing && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#D6DDEA] hover:bg-white/[0.09] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Importer
                </button>
              )}
              {isScreenSharing ? (
                <>
                  <button
                    type="button"
                    onClick={onStartScreenShare}
                    className="flex items-center gap-1.5 rounded-lg border border-[#0A84FF]/45 bg-[#0A84FF]/15 px-3 py-1.5 text-xs font-medium text-[#8AC4FF] hover:bg-[#0A84FF]/25 hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Changer d'écran / fenêtre
                  </button>
                  <button
                    type="button"
                    onClick={onStopScreenShare}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#FFD2CF] hover:bg-[#FF453A]/15 transition-colors whitespace-nowrap shrink-0"
                  >
                    <MonitorOff className="h-3.5 w-3.5" />
                    Arrêter
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onStartScreenShare}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  Choisir un écran / fenêtre
                </button>
              )}
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer.files?.[0];
              if (file) ingestImageFile(file);
            }}
            className={`relative h-[280px] sm:h-[310px] xl:h-[360px] w-full overflow-hidden rounded-xl border bg-[#0E121B] transition-colors ${
              isDraggingFile ? "border-[#0A84FF] bg-[#0A84FF]/10" : "border-white/10"
            }`}
          >
            <video
              ref={videoElRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-contain ${
                isScreenSharing ? "block" : "hidden"
              }`}
            />

            {!isScreenSharing && uploadedSnapshot && (
              <>
                <img
                  src={uploadedSnapshot.dataUrl}
                  alt="Capture d'écran importée pour analyse"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => onUploadSnapshot(null)}
                  className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-black/85 transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                  Retirer
                </button>
              </>
            )}

            {!isScreenSharing && !uploadedSnapshot && (
              <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-[#9AA4B8]">
                  <Monitor className="h-5 w-5" />
                </div>
                <h2 className="font-display text-base font-semibold text-white">
                  Partagez votre bureau macOS ou collez une capture (⌘ V)
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#9AA4B8]">
                  Gemini observe votre écran pour décrire vos actions et vous guider à la
                  voix. Vous pouvez aussi glisser une image ici ou faire ⌃ ⌘ ⇧ 4 puis ⌘ V.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onStartSession(true)}
                    className="flex items-center gap-2 rounded-lg bg-[#0A84FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3197FF] transition-colors whitespace-nowrap"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Lancer écran + voix
                  </button>
                  <button
                    type="button"
                    onClick={onStartScreenShare}
                    className="flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.05] px-4 py-2 text-xs font-medium text-[#E5EBF5] hover:bg-white/[0.1] transition-colors whitespace-nowrap"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Partager l'écran seul
                  </button>
                </div>
              </div>
            )}

            {/* Measured contrast scrim at bottom when live captions exist */}
            {(liveUserCaption || liveGeminiCaption) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-5 pb-4 pt-10">
                {liveUserCaption && (
                  <p className="text-xs text-[#B5C0D4] line-clamp-1">
                    Vous : {liveUserCaption}
                  </p>
                )}
                {liveGeminiCaption && (
                  <p className="mt-1 text-sm font-medium leading-snug text-white line-clamp-2">
                    {liveGeminiCaption}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Voice & Instant Help Control Deck */}
        <section
          aria-label="Contrôles vocaux et aide instantanée"
          className="flex flex-col gap-4 border-t border-white/[0.08] pt-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Voice status & audio controls */}
            <div className="flex items-center gap-3">
              {connectionState === "live" ? (
                !isMicActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      onStopSession();
                      window.setTimeout(() => onStartSession(false), 120);
                    }}
                    className="flex h-10 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] px-4 text-sm font-medium text-[#E5EBF5] hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0"
                  >
                    <MicOff className="h-4 w-4 text-[#FF9F0A]" />
                    Sans micro (réactiver)
                  </button>
                ) : listeningMode === "push-to-talk" ? (
                  <button
                    type="button"
                    onMouseDown={() => onPttChange(true)}
                    onMouseUp={() => onPttChange(false)}
                    onMouseLeave={() => onPttChange(false)}
                    onTouchStart={() => onPttChange(true)}
                    onTouchEnd={() => onPttChange(false)}
                    className={`flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isPttPressed
                        ? "bg-[#30D158] text-[#09120B]"
                        : "border border-white/12 bg-white/[0.06] text-white hover:bg-white/[0.12]"
                    }`}
                  >
                    <Mic className="h-4 w-4" />
                    {isPttPressed ? "Micro ouvert — Parlez" : "Maintenir pour parler"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isMicMuted
                        ? "border border-[#FF453A]/40 bg-[#FF453A]/15 text-[#FF8880]"
                        : "border border-white/12 bg-white/[0.07] text-white hover:bg-white/[0.12]"
                    }`}
                  >
                    {isMicMuted ? (
                      <>
                        <MicOff className="h-4 w-4" />
                        Micro coupé
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4 text-[#30D158]" />
                        Micro actif
                      </>
                    )}
                  </button>
                )
              ) : (
                <div className="flex items-center gap-2">
                  {micPermissionState !== "granted" && (
                    <button
                      type="button"
                      onClick={onRequestMicPermission}
                      className="flex h-10 items-center gap-2 rounded-lg border border-[#0A84FF]/45 bg-[#0A84FF]/15 px-3.5 text-sm font-medium text-[#8AC4FF] hover:bg-[#0A84FF]/25 hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Mic className="h-4 w-4" />
                      Autoriser le micro
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onStartSession(false)}
                    disabled={connectionState === "connecting"}
                    className="flex h-10 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] px-4 text-sm font-medium text-white hover:bg-white/[0.12] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Mic className="h-4 w-4" />
                    {connectionState === "connecting"
                      ? "Connexion vocale…"
                      : "Activer la voix seule"}
                  </button>
                </div>
              )}

              {micPermissionState === "granted" &&
                audioInputDevices.some((d) => d.label) && (
                  <select
                    aria-label="Choisir le microphone macOS"
                    value={selectedMicId}
                    onChange={(e) => onSelectMic(e.target.value)}
                    className="h-10 max-w-[180px] truncate rounded-lg border border-white/10 bg-[#121620] px-2.5 text-xs text-[#DCE3F0] focus:border-[#0A84FF]/60"
                  >
                    <option value="">Micro macOS par défaut</option>
                    {audioInputDevices
                      .filter((d) => d.deviceId)
                      .map((device, index) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label || `Microphone ${index + 1}`}
                        </option>
                      ))}
                  </select>
                )}

              {/* Live audio level bars */}
              <div
                className="flex h-10 items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3"
                aria-label="Niveau audio en direct"
              >
                <Volume2
                  className={`h-4 w-4 ${
                    isGeminiSpeaking ? "text-[#0A84FF]" : "text-[#7F8A9E]"
                  }`}
                />
                <div className="flex h-5 items-end gap-1">
                  {waveBars.map((mult, idx) => {
                    const h =
                      connectionState === "live"
                        ? Math.max(16, Math.min(100, Math.round(activeLevel * mult * 115)))
                        : 16;
                    return (
                      <span
                        key={idx}
                        className={`w-1 rounded-full transition-all duration-100 ${
                          isGeminiSpeaking
                            ? "bg-[#0A84FF]"
                            : connectionState === "live" && !isMicMuted
                            ? "bg-[#30D158]"
                            : "bg-white/15"
                        }`}
                        style={{ height: `${h}%` }}
                      />
                    );
                  })}
                </div>
                <span className="ml-1 text-xs text-[#9AA4B8] whitespace-nowrap">
                  {connectionState === "live"
                    ? isGeminiSpeaking
                      ? "Gemini répond"
                      : isMicMuted
                      ? "En sourdine"
                      : "À l'écoute"
                    : "Audio inactif"}
                </span>
              </div>
            </div>

            {/* Primary "Je bloque — Aide-moi" CTA */}
            <button
              type="button"
              onClick={() => onTriggerStuckHelp(noteInput.trim() || undefined)}
              disabled={isDiagnosing}
              className="flex h-10 items-center gap-2 rounded-lg bg-[#0A84FF] px-5 text-sm font-semibold text-white hover:bg-[#3197FF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <LifeBuoy className="h-4 w-4" />
              {isDiagnosing ? "Analyse de l'écran…" : "Je bloque — Aide-moi"}
            </button>
          </div>

          {/* Quick prompts & text command input */}
          <form onSubmit={handleSubmitNote} className="flex items-center gap-2">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={
                connectionState === "live"
                  ? "Ou posez une question par écrit à Gemini…"
                  : "Décrivez brièvement où vous bloquez (optionnel) puis cliquez sur Je bloque…"
              }
              className="h-10 flex-1 rounded-lg border border-white/10 bg-[#121620] px-3.5 text-sm text-white placeholder-[#6D778B] focus:border-[#0A84FF]/60"
            />
            <button
              type="submit"
              disabled={!noteInput.trim() || isDiagnosing}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-4 text-sm font-medium text-white hover:bg-white/[0.12] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Envoyer
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#7E889B] mr-1">Actions rapides :</span>
            {[
              {
                label: "Décris ce que tu vois",
                prompt:
                  "Décris brièvement l'application ouverte et l'action en cours sur mon écran.",
              },
              {
                label: "Trouve l'erreur à l'écran",
                prompt:
                  "Regarde attentivement mon écran : y a-t-il un message d'erreur, un réglage manquant ou un blocage visible ?",
              },
              {
                label: "Raccourci macOS utile",
                prompt:
                  "Quel raccourci clavier macOS Ventura me ferait gagner du temps sur ce que je suis en train de faire ?",
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() =>
                  connectionState === "live"
                    ? onSendQuickPrompt(item.prompt)
                    : onTriggerStuckHelp(item.prompt)
                }
                disabled={isDiagnosing}
                className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-[#CBD4E3] hover:bg-white/[0.09] hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {item.label}
              </button>
            ))}

            {connectionState === "live" && (
              <button
                type="button"
                onClick={onStopSession}
                className="ml-auto text-xs font-medium text-[#FF8880] hover:text-[#FFB0AA] transition-colors whitespace-nowrap"
              >
                Terminer la session vocale
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Right Live Inspector */}
      <aside
        aria-label="Diagnostic actif et fil d'actions"
        className="flex min-h-0 flex-col border-t border-white/[0.08] bg-black/15 lg:col-span-4 lg:border-l lg:border-t-0"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <h3 className="font-display text-sm font-semibold text-white">
            Étapes & suivi en direct
          </h3>
          <button
            type="button"
            onClick={onNavigateJournal}
            className="flex items-center gap-1 text-xs font-medium text-[#54A8FF] hover:text-[#82C0FF] transition-colors whitespace-nowrap"
          >
            Journal complet
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {isDiagnosing && (
            <div className="mb-5 space-y-2.5 border-b border-white/[0.08] pb-5">
              <div className="h-4 w-2/3 animate-pulse rounded bg-white/10" />
              <div className="h-3 w-full animate-pulse rounded bg-white/[0.06]" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-white/[0.06]" />
              <div className="mt-3 space-y-2">
                <div className="h-7 w-full animate-pulse rounded bg-white/[0.05]" />
                <div className="h-7 w-full animate-pulse rounded bg-white/[0.05]" />
              </div>
            </div>
          )}

          {latestDiagnostic ? (
            <div className="mb-5 border-b border-white/[0.08] pb-5">
              <div className="text-xs text-[#8D96A8] tabular-nums">
                Dernier plan d'action · {latestDiagnostic.timestamp}
              </div>
              <h4 className="mt-1 font-display text-sm font-semibold text-white">
                {latestDiagnostic.title}
              </h4>
              {latestDiagnostic.currentAction && (
                <p className="mt-1.5 text-xs leading-relaxed text-[#A3AEBF]">
                  Action observée : {latestDiagnostic.currentAction}
                </p>
              )}
              <p className="mt-2 text-xs leading-relaxed text-[#DCE3F0]">
                {latestDiagnostic.summary}
              </p>

              {latestDiagnostic.steps && latestDiagnostic.steps.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {latestDiagnostic.steps.map((step, index) => (
                    <li key={step.id}>
                      <button
                        type="button"
                        onClick={() => onToggleStepDone(latestDiagnostic.id, step.id)}
                        className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.05] transition-colors"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] transition-colors ${
                            step.done
                              ? "border-[#30D158] bg-[#30D158] text-[#07120A]"
                              : "border-white/25 text-transparent"
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </span>
                        <span
                          className={`text-xs leading-relaxed ${
                            step.done
                              ? "text-[#7A8496] line-through"
                              : "text-[#E7ECF5]"
                          }`}
                        >
                          {index + 1}. {step.text}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {latestDiagnostic.shortcuts &&
                latestDiagnostic.shortcuts.length > 0 && (
                  <div className="mt-3 space-y-1.5 pt-2">
                    <div className="text-[11px] font-medium text-[#8D96A8]">
                      Raccourcis utiles
                    </div>
                    {latestDiagnostic.shortcuts.map((sc, i) => (
                      <div
                        key={`${sc.keys}-${i}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#C5CFE0] truncate">{sc.action}</span>
                        <kbd className="macos-keycap shrink-0">{sc.keys}</kbd>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          ) : (
            <div className="mb-5 border-b border-white/[0.08] pb-5">
              <p className="text-sm font-medium text-[#DCE3F0]">
                Aucun blocage enregistré pour le moment
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8D96A8]">
                Parlez à Gemini pendant que vous travaillez ou cliquez sur « Je bloque —
                Aide-moi » pour obtenir ici une liste d'étapes cochables.
              </p>
            </div>
          )}

          {/* Chronological recent activity */}
          <div>
            <div className="mb-2.5 text-xs font-medium text-[#8D96A8]">
              Activité récente
            </div>
            {recentFeed.length === 0 ? (
              <p className="text-xs text-[#6F7A8F]">
                Les transcriptions vocales et observations s'afficheront ici en temps
                réel.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recentFeed.map((entry) => (
                  <div key={entry.id} className="py-2.5 first:pt-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#848FA3] tabular-nums">
                      <span>{entry.timestamp}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {entry.kind === "diagnostic"
                          ? "Diagnostic"
                          : entry.kind === "observation"
                          ? "Observation"
                          : entry.kind === "voice_user"
                          ? "Vous"
                          : "Gemini"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#E5EBF5] line-clamp-1">
                      {entry.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#9AA4B8] line-clamp-2">
                      {entry.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
