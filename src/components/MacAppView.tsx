import React, { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Terminal,
} from "lucide-react";

interface MacAppViewProps {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  isInIframe: boolean;
  onTriggerPwaInstall: () => Promise<boolean>;
}

export function MacAppView({
  isInstalled,
  isInstallable,
  isIOS,
  isInIframe,
  onTriggerPwaInstall,
}: MacAppViewProps) {
  const [targetUrl, setTargetUrl] = useState(() =>
    typeof window !== "undefined" ? window.location.origin : ""
  );
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const handleDownloadPack = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(false);

    try {
      const params = new URLSearchParams();
      if (targetUrl.trim()) {
        params.set("url", targetUrl.trim());
      }
      const res = await fetch(`/api/download-mac-pack?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Impossible de télécharger le pack macOS Ventura.");
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = "Ventura-Stream-macOS.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
      setDownloadSuccess(true);
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : "Erreur pendant le téléchargement."
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const quickTerminalCmd = `open -na "Google Chrome" --args --app="${targetUrl || window.location.origin}"`;

  const handleCopyCommand = () => {
    navigator.clipboard?.writeText(quickTerminalCmd).catch(() => {});
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 1800);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="mx-auto max-w-4xl space-y-7">
        {/* Intro */}
        <section className="flex flex-col gap-2 border-b border-white/[0.08] pb-6">
          <div className="flex items-center gap-2 text-xs text-[#8D96A8]">
            <span>macOS Ventura 13+</span>
            <span aria-hidden="true">·</span>
            <span>Apple Silicon & Intel</span>
            {isInstalled && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#30D158] font-medium">
                  Application installée
                </span>
              </>
            )}
          </div>
          <h2 className="font-display text-xl font-semibold text-white">
            Installer Ventura Stream comme application bureau sur votre Mac
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[#A3AEBF]">
            Une fois lancée en tant qu'application macOS autonome, Ventura Stream
            dispose de son icône dans le Dock, capture votre écran en direct sans
            restriction d'aperçu et reste active en arrière-plan pendant que vous
            travaillez.
          </p>
        </section>

        {/* Option 1: Direct macOS Ventura .app + Electron Pack Download */}
        <section className="rounded-xl border border-white/[0.1] bg-white/[0.025] p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="text-xs font-medium text-[#54A8FF]">
                Option 1 · Recommandée sur macOS Ventura
              </div>
              <h3 className="font-display text-base font-semibold text-white">
                Télécharger le pack Application macOS Ventura (.zip)
              </h3>
              <p className="text-xs leading-relaxed text-[#A3AEBF]">
                Contient un installateur en 1 clic qui crée directement{" "}
                <span className="text-white font-medium">Ventura Stream.app</span>{" "}
                dans votre dossier <span className="font-mono text-[#D6DDEA]">~/Applications</span>{" "}
                (avec icône native, sans Node.js requis), ainsi que la version{" "}
                <span className="text-white font-medium">Electron Barre des menus</span>{" "}
                avec raccourci global <kbd className="macos-keycap mx-0.5">⌘ ⇧ G</kbd>{" "}
                et mode toujours au premier plan.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadPack}
              disabled={isDownloading}
              className="flex h-10 items-center gap-2 rounded-lg bg-[#0A84FF] px-4 text-sm font-semibold text-white hover:bg-[#3197FF] disabled:opacity-55 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              {isDownloading
                ? "Préparation du pack…"
                : "Télécharger Ventura-Stream-macOS.zip"}
            </button>
          </div>

          {downloadError && (
            <p className="text-xs text-[#FF8880]" role="alert">
              {downloadError}
            </p>
          )}

          {downloadSuccess && (
            <div className="rounded-lg border border-[#30D158]/30 bg-[#30D158]/10 px-4 py-3 text-xs text-[#CCF5D6]">
              Pack téléchargé ! Ouvrez <strong className="text-white">Ventura-Stream-macOS.zip</strong>{" "}
              dans Téléchargements, puis faites <strong className="text-white">Clic droit → Ouvrir</strong>{" "}
              sur <span className="font-mono">Installer-Ventura-Stream.command</span>.
            </div>
          )}

          {/* 3-step installation guide */}
          <div className="grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-4 md:grid-cols-3">
            <div className="space-y-1">
              <div className="font-mono text-xs text-[#7E899E] tabular-nums">
                01. Décompresser
              </div>
              <p className="text-xs leading-relaxed text-[#CBD4E3]">
                Double-cliquez sur{" "}
                <span className="text-white">Ventura-Stream-macOS.zip</span> dans
                votre dossier Téléchargements.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs text-[#7E899E] tabular-nums">
                02. Créer Ventura Stream.app
              </div>
              <p className="text-xs leading-relaxed text-[#CBD4E3]">
                Faites <span className="text-white">Clic droit → Ouvrir</span> sur{" "}
                <span className="font-mono text-[#E4EAF5]">
                  Installer-Ventura-Stream.command
                </span>{" "}
                (ou sur <span className="font-mono text-[#E4EAF5]">Lancer-App-Electron.command</span>{" "}
                pour l'icône barre des menus).
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs text-[#7E899E] tabular-nums">
                03. Épingler dans le Dock
              </div>
              <p className="text-xs leading-relaxed text-[#CBD4E3]">
                Glissez <span className="text-white">Ventura Stream.app</span> dans
                votre Dock : le partage d'écran en direct et la mini-fenêtre
                flottante fonctionnent aussitôt.
              </p>
            </div>
          </div>

          {/* Optional custom URL for published app */}
          <div className="border-t border-white/[0.08] pt-4">
            <label
              htmlFor="mac-target-url"
              className="block text-xs font-medium text-[#A3AEBF]"
            >
              Adresse de l'application embarquée dans le lanceur macOS
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                id="mac-target-url"
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="h-9 flex-1 min-w-[260px] rounded-lg border border-white/10 bg-[#11151F] px-3 font-mono text-xs text-[#DCE3F0] focus:border-[#0A84FF]/60"
              />
              <span className="text-[11px] text-[#7E899E]">
                Pré-remplie automatiquement (modifiable si vous publiez l'app).
              </span>
            </div>
          </div>
        </section>

        {/* Option 2: Direct Chrome PWA Installation */}
        <section className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="text-xs font-medium text-[#9AA4B8]">
                Option 2 · Installation directe depuis Google Chrome
              </div>
              <h3 className="font-display text-base font-semibold text-white">
                Installer en application web autonome dans le Dock (PWA)
              </h3>
              <p className="text-xs leading-relaxed text-[#9AA4B8]">
                Chrome crée automatiquement une vraie app macOS dans{" "}
                <span className="font-mono text-[#D6DDEA]">
                  ~/Applications/Chrome Apps
                </span>{" "}
                avec sa propre fenêtre et icône dans le Dock.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isInstalled ? (
                <span className="flex h-9 items-center gap-1.5 text-xs font-medium text-[#30D158]">
                  <Check className="h-4 w-4" />
                  Déjà ouverte en mode App
                </span>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={onTriggerPwaInstall}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-[#0A84FF] px-4 text-xs font-semibold text-white hover:bg-[#3197FF] transition-colors whitespace-nowrap"
                >
                  <Laptop className="h-3.5 w-3.5" />
                  Installer dans le Dock maintenant
                </button>
              ) : isInIframe ? (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] px-3.5 text-xs font-medium text-white hover:bg-white/[0.13] transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Ouvrir dans Chrome pour installer
                </a>
              ) : isIOS ? (
                <span className="text-xs text-[#CBD4E3]">
                  Safari : Partager → Sur l'écran d'accueil
                </span>
              ) : (
                <span className="text-xs text-[#A3AEBF]">
                  Menu Chrome → Enregistrer et partager → Installer Ventura Stream
                </span>
              )}
            </div>
          </div>

          {/* Instant 1-line macOS Terminal launch command */}
          <div className="border-t border-white/[0.08] pt-4">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#A3AEBF]">
                <Terminal className="h-3.5 w-3.5" />
                Ou lancer immédiatement en fenêtre macOS sans onglets via Terminal
              </span>
              <button
                type="button"
                onClick={handleCopyCommand}
                className="flex items-center gap-1 text-xs font-medium text-[#54A8FF] hover:text-[#82C0FF] transition-colors whitespace-nowrap"
              >
                {copiedCmd ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#30D158]" />
                    Copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copier la commande
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0D1119] px-3.5 py-2.5 font-mono text-xs text-[#DCE3F0]">
              {quickTerminalCmd}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
