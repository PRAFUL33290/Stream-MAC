import React, { useMemo, useState } from "react";
import { Check, Download, Search, Trash2 } from "lucide-react";
import type { JournalEntry, JournalEntryKind } from "../types";

interface JournalViewProps {
  entries: JournalEntry[];
  onToggleStepDone: (entryId: string, stepId: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onClearAll: () => void;
  onGoToSession: () => void;
}

type FilterOption = "all" | "diagnostic" | "observation" | "voice";

function kindLabel(kind: JournalEntryKind): string {
  switch (kind) {
    case "diagnostic":
      return "Diagnostic";
    case "observation":
      return "Observation";
    case "voice_user":
      return "Vous (vocal)";
    case "voice_gemini":
      return "Gemini (vocal)";
  }
}

export function JournalView({
  entries,
  onToggleStepDone,
  onDeleteEntry,
  onClearAll,
  onGoToSession,
}: JournalViewProps) {
  const [filter, setFilter] = useState<FilterOption>("all");
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter === "diagnostic" && entry.kind !== "diagnostic") return false;
      if (filter === "observation" && entry.kind !== "observation") return false;
      if (
        filter === "voice" &&
        entry.kind !== "voice_user" &&
        entry.kind !== "voice_gemini"
      ) {
        return false;
      }
      if (!q) return true;
      const inTitle = entry.title.toLowerCase().includes(q);
      const inSummary = entry.summary.toLowerCase().includes(q);
      const inSteps = (entry.steps || []).some((s) =>
        s.text.toLowerCase().includes(q)
      );
      return inTitle || inSummary || inSteps;
    });
  }, [entries, filter, query]);

  const handleExportMarkdown = () => {
    const lines: string[] = [
      "# Journal de session — Ventura Stream",
      "",
      `Exporté le ${new Date().toLocaleString("fr-FR")}`,
      "",
    ];

    for (const entry of entries) {
      lines.push(`## [${entry.timestamp}] ${entry.title} (${kindLabel(entry.kind)})`);
      if (entry.currentAction) {
        lines.push(`**Action observée :** ${entry.currentAction}`);
      }
      lines.push(entry.summary);
      if (entry.steps && entry.steps.length > 0) {
        lines.push("");
        for (const step of entry.steps) {
          lines.push(`- [${step.done ? "x" : " "}] ${step.text}`);
        }
      }
      if (entry.shortcuts && entry.shortcuts.length > 0) {
        lines.push("");
        lines.push(
          "**Raccourcis :** " +
            entry.shortcuts.map((s) => `\`${s.keys}\` (${s.action})`).join(" · ")
        );
      }
      lines.push("");
    }

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ventura-stream-journal-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7B869B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrer le journal…"
              className="h-9 w-56 rounded-lg border border-white/10 bg-[#121620] pl-8 pr-3 text-xs text-white placeholder-[#6D778B] focus:border-[#0A84FF]/60"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-1 border border-white/[0.07]">
            {(
              [
                { id: "all", label: "Tout" },
                { id: "diagnostic", label: "Diagnostics" },
                { id: "observation", label: "Actions" },
                { id: "voice", label: "Voix" },
              ] as Array<{ id: FilterOption; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? "bg-white/14 text-white"
                    : "text-[#9AA4B8] hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={entries.length === 0}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-[#E4EAF5] hover:bg-white/[0.1] disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter (.md)
          </button>

          {entries.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="h-9 rounded-lg bg-[#FF453A] px-3 text-xs font-medium text-white hover:bg-[#FF6961] transition-colors whitespace-nowrap"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-9 rounded-lg border border-white/10 px-2.5 text-xs text-[#A3AEBF] hover:text-white transition-colors"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-[#A3AEBF] hover:bg-[#FF453A]/15 hover:text-[#FF8880] transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Vider
              </button>
            ))}
        </div>
      </div>

      {/* Entries list */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {entries.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center justify-center py-16 text-center">
            <h3 className="font-display text-base font-semibold text-white">
              Votre journal de session est vide
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#9AA4B8]">
              Dès que vous lancez une session vocale ou cliquez sur « Je bloque —
              Aide-moi », chaque étape observée et chaque solution proposée par Gemini
              est enregistrée ici.
            </p>
            <button
              type="button"
              onClick={onGoToSession}
              className="mt-5 rounded-lg bg-[#0A84FF] px-4 py-2 text-sm font-medium text-white hover:bg-[#3197FF] transition-colors"
            >
              Aller à la session en direct
            </button>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#8D96A8]">
            Aucune entrée ne correspond à votre recherche.
          </div>
        ) : (
          <div className="mx-auto max-w-4xl divide-y divide-white/[0.08]">
            {filteredEntries.map((entry) => {
              const totalSteps = entry.steps?.length || 0;
              const completedSteps =
                entry.steps?.filter((s) => s.done).length || 0;

              return (
                <article
                  key={entry.id}
                  className="py-5 first:pt-0 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#8D96A8] tabular-nums">
                        <span>{entry.timestamp}</span>
                        <span aria-hidden="true">·</span>
                        <span>{kindLabel(entry.kind)}</span>
                        {totalSteps > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {completedSteps}/{totalSteps} étapes terminées
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1 font-display text-base font-semibold text-white">
                        {entry.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      title="Supprimer cette entrée"
                      className="rounded-md p-1.5 text-[#7F8A9E] hover:bg-white/10 hover:text-white transition-colors shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-col gap-4 md:flex-row">
                    <div className="flex-1 space-y-2.5">
                      {entry.currentAction && (
                        <p className="text-xs text-[#9AA4B8]">
                          Action observée : {entry.currentAction}
                        </p>
                      )}
                      <p className="text-sm leading-relaxed text-[#D8DFEC]">
                        {entry.summary}
                      </p>

                      {entry.steps && entry.steps.length > 0 && (
                        <ul className="mt-3 space-y-1.5">
                          {entry.steps.map((step, index) => (
                            <li key={step.id}>
                              <button
                                type="button"
                                onClick={() => onToggleStepDone(entry.id, step.id)}
                                className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.04] transition-colors"
                              >
                                <span
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                    step.done
                                      ? "border-[#30D158] bg-[#30D158] text-[#07120A]"
                                      : "border-white/25 text-transparent"
                                  }`}
                                >
                                  <Check className="h-3 w-3 stroke-[2.5]" />
                                </span>
                                <span
                                  className={`text-sm leading-relaxed ${
                                    step.done
                                      ? "text-[#788296] line-through"
                                      : "text-[#EDF1F8]"
                                  }`}
                                >
                                  {index + 1}. {step.text}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      {entry.shortcuts && entry.shortcuts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          {entry.shortcuts.map((sc, i) => (
                            <div
                              key={`${sc.keys}-${i}`}
                              className="flex items-center gap-2 text-xs text-[#B9C4D8]"
                            >
                              <kbd className="macos-keycap">{sc.keys}</kbd>
                              <span>{sc.action}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {entry.thumbnailDataUrl && (
                      <div className="w-full shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/30 md:w-52">
                        <img
                          src={entry.thumbnailDataUrl}
                          alt={`Capture associée à ${entry.title}`}
                          referrerPolicy="no-referrer"
                          className="aspect-video h-full w-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
