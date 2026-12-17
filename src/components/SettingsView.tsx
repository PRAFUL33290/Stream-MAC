import React from "react";
import { VOICE_OPTIONS } from "../data/macosPlaybooks";
import type { AssistantSettings } from "../types";

interface SettingsViewProps {
  settings: AssistantSettings;
  isLiveConnected: boolean;
  isPipSupported: boolean;
  onUpdateSettings: (partial: Partial<AssistantSettings>) => void;
}

export function SettingsView({
  settings,
  isLiveConnected,
  isPipSupported,
  onUpdateSettings,
}: SettingsViewProps) {
  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="mx-auto max-w-3xl space-y-8">
        {/* Voice & Persona */}
        <section>
          <h3 className="font-display text-sm font-semibold text-white">
            Voix et style de réponse
          </h3>
          <p className="mt-1 text-xs text-[#8D96A8]">
            Choisissez la voix de Gemini Live et la façon dont il commente vos actions.
          </p>

          <div className="mt-4 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-white/[0.02]">
            <div className="p-4">
              <div className="text-xs font-medium text-[#CBD4E3] mb-3">
                Voix de l'assistant{" "}
                {isLiveConnected && (
                  <span className="text-[#8D96A8] font-normal">
                    (appliquée à la prochaine reconnexion)
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {VOICE_OPTIONS.map((voice) => {
                  const selected = settings.voiceName === voice.id;
                  return (
                    <button
                      key={voice.id}
                      type="button"
                      onClick={() => onUpdateSettings({ voiceName: voice.id })}
                      className={`flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? "border-[#0A84FF] bg-[#0A84FF]/12"
                          : "border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05]"
                      }`}
                    >
                      <span className="text-sm font-medium text-white">
                        {voice.label}
                      </span>
                      <span className="mt-0.5 text-xs leading-snug text-[#9AA4B8]">
                        {voice.character}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="text-sm font-medium text-white">
                  Style d'accompagnement
                </div>
                <div className="mt-0.5 text-xs text-[#8D96A8]">
                  Mis à jour instantanément, même pendant une session en direct.
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-black/25 p-1">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ style: "concise" })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.style === "concise"
                      ? "bg-[#0A84FF] text-white"
                      : "text-[#9AA4B8] hover:text-white"
                  }`}
                >
                  Concis et direct
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ style: "pedagogical" })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.style === "pedagogical"
                      ? "bg-[#0A84FF] text-white"
                      : "text-[#9AA4B8] hover:text-white"
                  }`}
                >
                  Pédagogique pas à pas
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Microphone & Screen Capture */}
        <section>
          <h3 className="font-display text-sm font-semibold text-white">
            Capture audio et observation d'écran
          </h3>
          <div className="mt-4 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-white/[0.02]">
            <div className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="text-sm font-medium text-white">
                  Mode d'écoute du microphone
                </div>
                <div className="mt-0.5 text-xs text-[#8D96A8]">
                  Parlez librement en arrière-plan ou maintenez le bouton pour transmettre.
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-black/25 p-1">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ listeningMode: "continuous" })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.listeningMode === "continuous"
                      ? "bg-white/15 text-white"
                      : "text-[#9AA4B8] hover:text-white"
                  }`}
                >
                  Écoute continue
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ listeningMode: "push-to-talk" })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.listeningMode === "push-to-talk"
                      ? "bg-white/15 text-white"
                      : "text-[#9AA4B8] hover:text-white"
                  }`}
                >
                  Appuyer pour parler
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="text-sm font-medium text-white">
                  Cadence d'analyse de l'écran
                </div>
                <div className="mt-0.5 text-xs text-[#8D96A8]">
                  Jusqu'à 1 image par seconde pour suivre vos clics sans ralentir votre Mac.
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-black/25 p-1 tabular-nums">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ frameRateFps: 0.5 })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.frameRateFps === 0.5
                      ? "bg-white/15 text-white"
                      : "text-[#9AA4B8] hover:text-white"
                  }`}
                >
                  0,5 image/s
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ frameRateFps: 1 })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.frameRateFps === 1
                      ? "bg-white/15 text-white"
                      : "text-[#9AA4B8] hover:text-white"
                  }`}
                >
                  1 image/s
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 p-4">
              <div>
                <div className="text-sm font-medium text-white">
                  Journaliser automatiquement les échanges vocaux
                </div>
                <div className="mt-0.5 text-xs text-[#8D96A8]">
                  Ajoute les transcriptions de vos questions et des réponses de Gemini au journal.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoLogSpeech}
                onClick={() =>
                  onUpdateSettings({ autoLogSpeech: !settings.autoLogSpeech })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  settings.autoLogSpeech ? "bg-[#30D158]" : "bg-white/15"
                }`}
              >
                <span
                  className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                    settings.autoLogSpeech ? "translate-x-5.5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Background usage on macOS Ventura */}
        <section>
          <h3 className="font-display text-sm font-semibold text-white">
            Utilisation en arrière-plan sur macOS Ventura
          </h3>
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-2.5 text-xs leading-relaxed text-[#B6C0D4]">
            <p>
              <strong className="text-white font-medium">
                Mini-fenêtre flottante :
              </strong>{" "}
              {isPipSupported
                ? "Votre navigateur prend en charge le mode Picture-in-Picture système. Cliquez sur « Mini-fenêtre flottante » dans la barre supérieure pour détacher le contrôleur au-dessus de toutes vos apps macOS."
                : "Dans cet aperçu, la mini-fenêtre s'ouvre en superposition déplaçable. Ouvrez l'application dans un onglet Chrome, Edge ou Arc sur macOS pour la détacher au-dessus de vos autres fenêtres système."}
            </p>
            <p>
              <strong className="text-white font-medium">
                Autorisation macOS Ventura :
              </strong>{" "}
              Si la capture d'écran affiche uniquement votre fond d'écran, ouvrez{" "}
              <span className="text-white">
                Réglages Système → Confidentialité et sécurité → Enregistrement de l'écran
              </span>{" "}
              et autorisez votre navigateur.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
