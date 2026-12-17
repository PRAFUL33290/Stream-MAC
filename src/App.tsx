/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ClipboardList,
  Download,
  Laptop,
  Menu,
  Mic,
  PictureInPicture2,
  Radio,
  SlidersHorizontal,
  Square,
  WifiOff,
  X,
} from "lucide-react";
import { FloatingMiniWindow } from "./components/FloatingMiniWindow";
import { JournalView } from "./components/JournalView";
import { MacAppView } from "./components/MacAppView";
import { PlaybooksView } from "./components/PlaybooksView";
import { SessionView } from "./components/SessionView";
import { SettingsView } from "./components/SettingsView";
import { BUILTIN_PLAYBOOKS } from "./data/macosPlaybooks";
import { useOnlineStatus, usePWAInstall } from "./hooks/usePWAInstall";
import { useVenturaLive } from "./hooks/useVenturaLive";
import type {
  AssistantSettings,
  JournalEntry,
  NavSection,
  ScreenDiagnosisResponse,
  TroubleshootingCard,
} from "./types";

const WALLPAPER_URL =
  "/src/assets/images/ventura_dark_wallpaper_1797518419780.jpg";

const STORAGE_KEYS = {
  settings: "ventura_stream_settings_v1",
  journal: "ventura_stream_journal_v1",
  customPlaybooks: "ventura_stream_playbooks_v1",
};

const DEFAULT_SETTINGS: AssistantSettings = {
  voiceName: "Aoede",
  style: "concise",
  frameRateFps: 1,
  listeningMode: "continuous",
  autoLogSpeech: true,
};

interface DocumentPictureInPictureApi {
  requestWindow: (options?: {
    width?: number;
    height?: number;
  }) => Promise<Window>;
  window?: Window | null;
}

function getDocumentPip(): DocumentPictureInPictureApi | undefined {
  return (
    window as unknown as {
      documentPictureInPicture?: DocumentPictureInPictureApi;
    }
  ).documentPictureInPicture;
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMenuDate(date: Date): string {
  const weekday = date.toLocaleDateString("fr-FR", { weekday: "short" });
  const dayMonth = date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
  return `${weekday.replace(".", "")} ${dayMonth.replace(".", "")} ${formatClock(date)}`;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>("session");
  const [isZoomed, setIsZoomed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const [settings, setSettings] = useState<AssistantSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadFromStorage<Partial<AssistantSettings>>(STORAGE_KEYS.settings, {}),
  }));

  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() =>
    loadFromStorage<JournalEntry[]>(STORAGE_KEYS.journal, [])
  );

  const [customPlaybooks, setCustomPlaybooks] = useState<TroubleshootingCard[]>(
    () => loadFromStorage<TroubleshootingCard[]>(STORAGE_KEYS.customPlaybooks, [])
  );

  const [uploadedSnapshot, setUploadedSnapshot] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);

  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [floatingMode, setFloatingMode] = useState<"closed" | "pip" | "hud">(
    "closed"
  );
  const [pipWindow, setPipWindow] = useState<Window | null>(null);

  const isInIframe = useMemo(
    () => typeof window !== "undefined" && window.self !== window.top,
    []
  );

  const isPipSupported = useMemo(
    () =>
      typeof window !== "undefined" &&
      Boolean(getDocumentPip()?.requestWindow) &&
      !isInIframe,
    [isInIframe]
  );

  const pwa = usePWAInstall();
  const isOnline = useOnlineStatus();

  const addJournalEntry = useCallback(
    (entry: Omit<JournalEntry, "id" | "timestamp">) => {
      const next: JournalEntry = {
        ...entry,
        id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: formatClock(new Date()),
      };
      setJournalEntries((prev) => [next, ...prev].slice(0, 80));
    },
    []
  );

  const live = useVenturaLive({
    settings,
    onAddJournalEntry: addJournalEntry,
  });

  // Update macOS menu bar clock
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist lightweight local state
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // ignore storage quota
    }
  }, [settings]);

  useEffect(() => {
    try {
      // Omit large base64 thumbnails from localStorage to avoid quota overflow
      const compact = journalEntries.map((item) => ({
        ...item,
        thumbnailDataUrl: undefined,
      }));
      window.localStorage.setItem(STORAGE_KEYS.journal, JSON.stringify(compact));
    } catch {
      // ignore storage quota
    }
  }, [journalEntries]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.customPlaybooks,
        JSON.stringify(customPlaybooks)
      );
    } catch {
      // ignore storage quota
    }
  }, [customPlaybooks]);

  const handleUpdateSettings = useCallback(
    (partial: Partial<AssistantSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        if (partial.style && partial.style !== prev.style) {
          live.updateLiveStyle(partial.style);
        }
        return next;
      });
    },
    [live]
  );

  const handleToggleStepDone = useCallback((entryId: string, stepId: string) => {
    setJournalEntries((prev) =>
      prev.map((entry) => {
        if (entry.id !== entryId || !entry.steps) return entry;
        return {
          ...entry,
          steps: entry.steps.map((step) =>
            step.id === stepId ? { ...step, done: !step.done } : step
          ),
        };
      })
    );
  }, []);

  const handleDeleteEntry = useCallback((entryId: string) => {
    setJournalEntries((prev) => prev.filter((e) => e.id !== entryId));
  }, []);

  const handleClearJournal = useCallback(() => {
    setJournalEntries([]);
  }, []);

  const handleUploadSnapshot = useCallback(
    (
      snapshot: { base64: string; mimeType: string; dataUrl: string } | null
    ) => {
      setUploadedSnapshot(snapshot);
      if (snapshot?.base64 && live.connectionState === "live") {
        live.sendLiveImageFrame(snapshot.base64);
      }
    },
    [live]
  );

  const handleTriggerStuckHelp = useCallback(
    async (customNote?: string) => {
      if (isDiagnosing) return;
      setDiagError(null);

      let frame = live.captureCurrentScreenFrame();
      let mimeType = "image/jpeg";

      if (!frame && uploadedSnapshot) {
        frame = {
          base64: uploadedSnapshot.base64,
          dataUrl: uploadedSnapshot.dataUrl,
        };
        mimeType = uploadedSnapshot.mimeType;
      }

      if (!frame && !customNote?.trim()) {
        const shared = await live.startScreenShare();
        if (shared) {
          // Give the video track a moment to produce its first frame
          await new Promise((resolve) => window.setTimeout(resolve, 450));
          frame = live.captureCurrentScreenFrame();
        }
      }

      if (!frame && !customNote?.trim()) {
        if (!live.screenShareBlockedByIframe) {
          setDiagError(
            "Collez une capture avec ⌘ V, importez une image ou saisissez une phrase pour lancer le diagnostic."
          );
        }
        return;
      }

      // If voice stream is active, send the snapshot + alert Gemini aloud as well
      if (live.connectionState === "live") {
        if (frame?.base64) {
          live.sendLiveImageFrame(frame.base64);
        }
        live.sendLiveTextPrompt(
          customNote?.trim()
            ? `Je bloque : ${customNote.trim()}. Regarde mon écran et aide-moi rapidement.`
            : "Je bloque en ce moment. Regarde mon écran, décris brièvement où j'en suis et dis-moi quoi faire ensuite.",
          false
        );
      }

      setIsDiagnosing(true);
      try {
        const res = await fetch("/api/analyze-screen", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: frame?.base64,
            mimeType,
            note: customNote,
            style: settings.style,
          }),
        });
        const data = (await res.json()) as ScreenDiagnosisResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Impossible d'analyser l'écran.");
        }

        addJournalEntry({
          kind: "diagnostic",
          title: data.title || "Diagnostic de blocage",
          currentAction: data.currentAction,
          summary: data.diagnosis || "",
          steps: (data.steps || []).map((text, idx) => ({
            id: `diag-step-${Date.now()}-${idx}`,
            text,
            done: false,
          })),
          shortcuts: data.macShortcuts || [],
          thumbnailDataUrl: frame?.dataUrl,
        });
      } catch (err) {
        setDiagError(
          err instanceof Error
            ? err.message
            : "Erreur pendant le diagnostic de l'écran."
        );
      } finally {
        setIsDiagnosing(false);
      }
    },
    [addJournalEntry, isDiagnosing, live, settings.style, uploadedSnapshot]
  );

  const handleOpenFloatingWindow = useCallback(async () => {
    if (floatingMode !== "closed") {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.close();
      }
      setPipWindow(null);
      setFloatingMode("closed");
      return;
    }

    const docPip = getDocumentPip();
    if (docPip?.requestWindow && window.self === window.top) {
      try {
        const win = await docPip.requestWindow({
          width: 380,
          height: 236,
        });

        // Copy stylesheets so Tailwind and fonts render cleanly in the floating OS window
        Array.from(document.styleSheets).forEach((sheet) => {
          try {
            if (sheet.href) {
              const link = win.document.createElement("link");
              link.rel = "stylesheet";
              link.href = sheet.href;
              win.document.head.appendChild(link);
            } else if (sheet.cssRules) {
              const style = win.document.createElement("style");
              style.textContent = Array.from(sheet.cssRules)
                .map((r) => r.cssText)
                .join("\n");
              win.document.head.appendChild(style);
            }
          } catch {
            // Skip cross-origin sheets that restrict cssRules
          }
        });

        win.document.documentElement.className = "dark";
        win.document.body.style.margin = "0";
        win.document.body.style.background = "#131722";
        win.document.body.style.overflow = "hidden";

        win.addEventListener("pagehide", () => {
          setPipWindow(null);
          setFloatingMode("closed");
        });

        setPipWindow(win);
        setFloatingMode("pip");
        return;
      } catch {
        // Fall back to in-app draggable Ventura Mini-HUD
      }
    }

    setFloatingMode("hud");
  }, [floatingMode, pipWindow]);

  const handleCloseFloatingWindow = useCallback(() => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    setPipWindow(null);
    setFloatingMode("closed");
  }, [pipWindow]);

  const handleAskGeminiAboutCard = useCallback(
    (card: TroubleshootingCard) => {
      setActiveSection("session");
      const prompt = `Aide-moi sur ce sujet macOS Ventura : « ${card.title} » (${card.symptom}). Guide-moi simplement.`;
      if (live.connectionState === "live") {
        live.sendLiveTextPrompt(prompt, true);
      } else {
        handleTriggerStuckHelp(prompt);
      }
    },
    [handleTriggerStuckHelp, live]
  );

  const allPlaybooks = useMemo(
    () => [...customPlaybooks, ...BUILTIN_PLAYBOOKS],
    [customPlaybooks]
  );

  const combinedError = live.errorMessage || diagError;
  const clearAllErrors = () => {
    live.clearError();
    setDiagError(null);
  };

  const sectionMeta: Record<NavSection, string> = {
    session: "Session en direct",
    journal: "Journal des étapes",
    guides: "Fiches & Raccourcis macOS",
    macapp: "App macOS Ventura",
    settings: "Réglages audio & voix",
  };

  const latestCaptionForMini =
    live.liveGeminiCaption ||
    journalEntries[0]?.summary ||
    "";

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0B0E14] text-[#F2F4F8]">
      {/* Ventura Dark Mode Silk Wallpaper Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-gradient-to-br from-[#0B101B] via-[#101827] to-[#0B0E14]">
        {!wallpaperFailed && (
          <img
            src={WALLPAPER_URL}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setWallpaperFailed(true)}
            className="h-full w-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-black/55" />
      </div>

      {/* macOS Ventura Top Menu Bar */}
      <div className="relative z-20 flex h-7 shrink-0 items-center justify-between border-b border-white/[0.08] bg-black/55 px-4 text-xs text-[#DCE3F0] backdrop-blur-xl select-none">
        <div className="flex items-center gap-5">
          <span className="font-display font-semibold tracking-tight text-white whitespace-nowrap">
            Ventura Stream
          </span>
          <button
            type="button"
            onClick={() => setActiveSection("session")}
            className="hidden sm:inline text-[#C5CFE0] hover:text-white transition-colors whitespace-nowrap"
          >
            Session
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("journal")}
            className="hidden sm:inline text-[#C5CFE0] hover:text-white transition-colors whitespace-nowrap"
          >
            Journal
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("guides")}
            className="hidden sm:inline text-[#C5CFE0] hover:text-white transition-colors whitespace-nowrap"
          >
            Aide macOS
          </button>
        </div>

        <div className="flex items-center gap-4 tabular-nums text-[#D4DCEB]">
          {live.connectionState === "live" && (
            <span className="text-[#30D158] font-medium whitespace-nowrap">
              Direct · {formatDuration(live.sessionSeconds)}
            </span>
          )}
          <span className="whitespace-nowrap">{formatMenuDate(now)}</span>
        </div>
      </div>

      {/* Desktop Window Area */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 items-stretch justify-center transition-all duration-200 ${
          isZoomed ? "p-0" : "p-2 sm:p-4 lg:p-5"
        }`}
      >
        <div
          className={`flex min-h-0 w-full overflow-hidden border border-white/[0.12] ventura-glass shadow-[0_24px_70px_rgba(0,0,0,0.65)] ${
            isZoomed ? "max-w-none rounded-none border-0" : "max-w-[1440px] rounded-2xl"
          }`}
        >
          {/* Mobile sidebar overlay */}
          {mobileNavOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/60 md:hidden"
              onClick={() => setMobileNavOpen(false)}
            />
          )}

          {/* Ventura Translucent Sidebar (256px) */}
          <aside
            className={`ventura-sidebar-glass z-40 flex w-64 shrink-0 flex-col border-r border-white/[0.08] transition-transform duration-200 md:static md:translate-x-0 ${
              mobileNavOpen
                ? "fixed inset-y-7 left-0 translate-x-0"
                : "fixed inset-y-7 left-0 -translate-x-full md:translate-x-0"
            }`}
          >
            {/* Window Traffic Lights + Brand */}
            <div className="flex h-14 items-center justify-between px-4">
              <div className="flex items-center gap-2" aria-label="Contrôles de fenêtre">
                <button
                  type="button"
                  onClick={() => {
                    live.stopSession();
                    live.stopScreenShare();
                    setActiveSection("session");
                  }}
                  title="Réinitialiser la session"
                  aria-label="Réinitialiser la session"
                  className="h-3 w-3 rounded-full bg-[#FF5F57] hover:brightness-110 transition-all"
                />
                <button
                  type="button"
                  onClick={handleOpenFloatingWindow}
                  title="Basculer vers la mini-fenêtre flottante"
                  aria-label="Basculer vers la mini-fenêtre flottante"
                  className="h-3 w-3 rounded-full bg-[#FEBC2E] hover:brightness-110 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setIsZoomed((z) => !z)}
                  title={isZoomed ? "Mode fenêtre" : "Plein cadre"}
                  aria-label={isZoomed ? "Mode fenêtre" : "Plein cadre"}
                  className="h-3 w-3 rounded-full bg-[#28C840] hover:brightness-110 transition-all"
                />
              </div>

              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-md p-1 text-[#9AA4B8] hover:text-white md:hidden"
                aria-label="Fermer le menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-4 pb-3">
              <div className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap">
                Ventura Stream
              </div>
            </div>

            {/* Sidebar Navigation */}
            <nav aria-label="Navigation principale" className="flex-1 space-y-1 px-2.5">
              {(
                [
                  {
                    id: "session",
                    label: "Session en direct",
                    icon: Radio,
                  },
                  {
                    id: "journal",
                    label: "Journal des étapes",
                    icon: ClipboardList,
                    count: journalEntries.length,
                  },
                  {
                    id: "guides",
                    label: "Fiches & Raccourcis",
                    icon: BookOpen,
                  },
                  {
                    id: "macapp",
                    label: "App macOS Ventura",
                    icon: Laptop,
                  },
                  {
                    id: "settings",
                    label: "Réglages audio & voix",
                    icon: SlidersHorizontal,
                  },
                ] as Array<{
                  id: NavSection;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                  count?: number;
                }>
              ).map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-[#0A84FF] text-white"
                        : "text-[#C7D0E0] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === "number" && item.count > 0 && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          active ? "text-white/90" : "text-[#8490A5]"
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* In-app macOS / PWA Install CTA (hidden once installed in standalone mode) */}
            {!pwa.isInstalled && (
              <div className="px-3 pb-3">
                <button
                  type="button"
                  onClick={() => {
                    if (pwa.isInstallable) {
                      pwa.install();
                    } else {
                      setActiveSection("macapp");
                      setMobileNavOpen(false);
                    }
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] px-3 py-2 text-xs font-medium text-white hover:bg-white/[0.12] transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-[#54A8FF] shrink-0" />
                  {pwa.isInstallable
                    ? "Installer dans le Dock"
                    : "Installer sur Mac (.app)"}
                </button>
              </div>
            )}

            {/* Real-time session state footer (strictly factual, no fake telemetry) */}
            <div className="border-t border-white/[0.08] px-4 py-3.5 text-xs">
              <div className="flex items-center justify-between text-[#9AA4B8]">
                <span>État vocal</span>
                <span
                  className={`font-medium tabular-nums ${
                    live.connectionState === "live"
                      ? "text-[#30D158]"
                      : live.connectionState === "connecting"
                      ? "text-[#FF9F0A]"
                      : live.connectionState === "error"
                      ? "text-[#FF6961]"
                      : "text-[#9AA4B8]"
                  }`}
                >
                  {live.connectionState === "live"
                    ? `Actif · ${formatDuration(live.sessionSeconds)}`
                    : live.connectionState === "connecting"
                    ? "Connexion…"
                    : live.connectionState === "error"
                    ? "Erreur"
                    : "En veille"}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[#9AA4B8]">
                <span>Écran</span>
                <span className="text-[#D4DCEB]">
                  {live.isScreenSharing ? "Partagé" : "Inactif"}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[#9AA4B8]">
                <span>Voix</span>
                <span className="text-[#D4DCEB]">{settings.voiceName}</span>
              </div>
            </div>
          </aside>

          {/* Main Viewport Column */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Window Top Bar */}
            <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.08] px-5">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  className="rounded-lg p-1.5 text-[#9AA4B8] hover:bg-white/10 hover:text-white md:hidden"
                  aria-label="Ouvrir la barre latérale"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2 text-sm min-w-0">
                  <span className="hidden sm:inline text-[#7D879B] whitespace-nowrap">
                    Ventura Stream
                  </span>
                  <span className="hidden sm:inline text-[#535D70]" aria-hidden="true">
                    /
                  </span>
                  <h1 className="font-display text-sm font-semibold text-white truncate">
                    {sectionMeta[activeSection]}
                  </h1>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenFloatingWindow}
                  className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    floatingMode !== "closed"
                      ? "border-[#0A84FF]/60 bg-[#0A84FF]/15 text-[#7CC0FF]"
                      : "border-white/12 bg-white/[0.05] text-[#DCE3F0] hover:bg-white/[0.1] hover:text-white"
                  }`}
                >
                  <PictureInPicture2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {floatingMode !== "closed"
                      ? "Fermer mini-fenêtre"
                      : "Mini-fenêtre flottante"}
                  </span>
                </button>

                {live.connectionState === "live" ? (
                  <button
                    type="button"
                    onClick={live.stopSession}
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-[#FF453A]/20 border border-[#FF453A]/40 px-3.5 text-xs font-semibold text-[#FF8880] hover:bg-[#FF453A]/30 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Arrêter la session
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection("session");
                      live.startSession(true);
                    }}
                    disabled={live.connectionState === "connecting"}
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-[#0A84FF] px-3.5 text-xs font-semibold text-white hover:bg-[#3197FF] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    {live.connectionState === "connecting"
                      ? "Connexion…"
                      : "Lancer la session"}
                  </button>
                )}
              </div>
            </header>

            {/* Active Workspace View */}
            <main className="min-h-0 flex-1 overflow-hidden">
              {activeSection === "session" && (
                <SessionView
                  connectionState={live.connectionState}
                  errorMessage={combinedError}
                  screenShareBlockedByIframe={live.screenShareBlockedByIframe}
                  micBlocked={live.micBlocked}
                  micPermissionState={live.micPermissionState}
                  audioInputDevices={live.audioInputDevices}
                  selectedMicId={live.selectedMicId}
                  onSelectMic={live.setSelectedMicId}
                  onRequestMicPermission={live.requestMicrophonePermission}
                  onClearError={clearAllErrors}
                  isMicActive={live.isMicActive}
                  isMicMuted={live.isMicMuted}
                  listeningMode={settings.listeningMode}
                  isPttPressed={live.isPttPressed}
                  isScreenSharing={live.isScreenSharing}
                  sharedSourceLabel={live.sharedSourceLabel}
                  screenStream={live.screenStream}
                  isGeminiSpeaking={live.isGeminiSpeaking}
                  micLevel={live.micLevel}
                  geminiLevel={live.geminiLevel}
                  liveUserCaption={live.liveUserCaption}
                  liveGeminiCaption={live.liveGeminiCaption}
                  videoElRef={live.videoElRef}
                  uploadedSnapshot={uploadedSnapshot}
                  onUploadSnapshot={handleUploadSnapshot}
                  isDiagnosing={isDiagnosing}
                  journalEntries={journalEntries}
                  onStartSession={live.startSession}
                  onStartSessionWithoutMic={() =>
                    live.startSession(false, { allowNoMic: true })
                  }
                  onStopSession={live.stopSession}
                  onStartScreenShare={live.startScreenShare}
                  onStopScreenShare={live.stopScreenShare}
                  onToggleMute={() => live.setIsMicMuted((m) => !m)}
                  onPttChange={live.setIsPttPressed}
                  onTriggerStuckHelp={handleTriggerStuckHelp}
                  onSendQuickPrompt={(text) => {
                    if (uploadedSnapshot?.base64 && !live.isScreenSharing) {
                      live.sendLiveImageFrame(uploadedSnapshot.base64);
                    }
                    live.sendLiveTextPrompt(text, live.isScreenSharing);
                  }}
                  onToggleStepDone={handleToggleStepDone}
                  onNavigateJournal={() => setActiveSection("journal")}
                />
              )}

              {activeSection === "journal" && (
                <JournalView
                  entries={journalEntries}
                  onToggleStepDone={handleToggleStepDone}
                  onDeleteEntry={handleDeleteEntry}
                  onClearAll={handleClearJournal}
                  onGoToSession={() => setActiveSection("session")}
                />
              )}

              {activeSection === "guides" && (
                <PlaybooksView
                  playbooks={allPlaybooks}
                  onAddPlaybook={(card) =>
                    setCustomPlaybooks((prev) => [card, ...prev])
                  }
                  onDeletePlaybook={(id) =>
                    setCustomPlaybooks((prev) => prev.filter((c) => c.id !== id))
                  }
                  onAskGeminiAboutCard={handleAskGeminiAboutCard}
                />
              )}

              {activeSection === "macapp" && (
                <MacAppView
                  isInstalled={pwa.isInstalled}
                  isInstallable={pwa.isInstallable}
                  isIOS={pwa.isIOS}
                  isInIframe={isInIframe}
                  onTriggerPwaInstall={pwa.install}
                />
              )}

              {activeSection === "settings" && (
                <SettingsView
                  settings={settings}
                  isLiveConnected={live.connectionState === "live"}
                  isPipSupported={isPipSupported}
                  onUpdateSettings={handleUpdateSettings}
                />
              )}
            </main>
          </div>
        </div>
      </div>

      {/* Offline connectivity notice */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-[#FF9F0A]/40 bg-[#1B1810]/95 px-3.5 py-2 text-xs font-medium text-[#FFD48A] shadow-lg backdrop-blur-md"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          Mode hors ligne — Les fiches locales restent accessibles.
        </div>
      )}

      {/* Floating Mini-Window (Document PiP or Draggable Ventura HUD) */}
      <FloatingMiniWindow
        mode={floatingMode}
        pipWindow={pipWindow}
        connectionState={live.connectionState}
        isMicMuted={live.isMicMuted}
        listeningMode={settings.listeningMode}
        isPttPressed={live.isPttPressed}
        isScreenSharing={live.isScreenSharing}
        sharedSourceLabel={live.sharedSourceLabel}
        isGeminiSpeaking={live.isGeminiSpeaking}
        micLevel={live.micLevel}
        geminiLevel={live.geminiLevel}
        latestCaption={latestCaptionForMini}
        isDiagnosing={isDiagnosing}
        onToggleMute={() => live.setIsMicMuted((m) => !m)}
        onPttChange={live.setIsPttPressed}
        onTriggerStuckHelp={() => handleTriggerStuckHelp()}
        onSwitchScreen={() => {
          live.startScreenShare();
        }}
        onDescribeScreen={() =>
          live.sendLiveTextPrompt(
            "Décris brièvement ce que tu vois sur mon écran en ce moment.",
            true
          )
        }
        onStartOrStopSession={() => {
          if (live.connectionState === "live") {
            live.stopSession();
          } else {
            live.startSession(true);
          }
        }}
        onClose={handleCloseFloatingWindow}
      />
    </div>
  );
}
