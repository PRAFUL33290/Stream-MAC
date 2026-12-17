import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { QUICK_MACOS_SHORTCUTS } from "../data/macosPlaybooks";
import type { PlaybookCategory, TroubleshootingCard } from "../types";

interface PlaybooksViewProps {
  playbooks: TroubleshootingCard[];
  onAddPlaybook: (card: TroubleshootingCard) => void;
  onDeletePlaybook: (id: string) => void;
  onAskGeminiAboutCard: (card: TroubleshootingCard) => void;
}

const CATEGORIES: Array<"Toutes" | PlaybookCategory> = [
  "Toutes",
  "Système",
  "Fenêtres",
  "Capture",
  "Finder",
  "Réseau",
  "Terminal",
  "Personnalisée",
];

export function PlaybooksView({
  playbooks,
  onAddPlaybook,
  onDeletePlaybook,
  onAskGeminiAboutCard,
}: PlaybooksViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    "Toutes" | PlaybookCategory
  >("Toutes");
  const [search, setSearch] = useState("");
  const [topicInput, setTopicInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredPlaybooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return playbooks.filter((card) => {
      if (selectedCategory !== "Toutes" && card.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        card.title.toLowerCase().includes(q) ||
        card.symptom.toLowerCase().includes(q) ||
        card.steps.some((s) => s.toLowerCase().includes(q)) ||
        card.shortcuts.some(
          (sc) =>
            sc.keys.toLowerCase().includes(q) ||
            sc.action.toLowerCase().includes(q)
        )
      );
    });
  }, [playbooks, search, selectedCategory]);

  const handleGenerateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = topicInput.trim();
    if (!topic || isGenerating) return;

    setIsGenerating(true);
    setGenError(null);

    try {
      const res = await fetch("/api/generate-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Impossible de générer la fiche.");
      }

      const validCats: PlaybookCategory[] = [
        "Finder",
        "Fenêtres",
        "Capture",
        "Réseau",
        "Terminal",
        "Système",
        "Personnalisée",
      ];
      const normalizedCategory: PlaybookCategory = validCats.includes(
        data.category
      )
        ? data.category
        : "Personnalisée";

      const newCard: TroubleshootingCard = {
        id: `ai-card-${Date.now()}`,
        category: normalizedCategory,
        title: data.title || topic,
        symptom: data.symptom || `Fiche créée pour : ${topic}`,
        steps: Array.isArray(data.steps) ? data.steps : [],
        shortcuts: Array.isArray(data.shortcuts) ? data.shortcuts : [],
        origin: "ai",
      };

      onAddPlaybook(newCard);
      setTopicInput("");
      setSelectedCategory("Toutes");
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : "Erreur lors de la création de la fiche."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyShortcut = (keys: string) => {
    navigator.clipboard?.writeText(keys).catch(() => {});
    setCopiedKey(keys);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === keys ? null : current));
    }, 1500);
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-12">
      {/* Left Playbooks Library */}
      <div className="flex min-h-0 flex-col lg:col-span-8">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7B869B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher une fiche ou un raccourci…"
                className="h-9 w-64 rounded-lg border border-white/10 bg-[#121620] pl-8 pr-3 text-xs text-white placeholder-[#6D778B] focus:border-[#0A84FF]/60"
              />
            </div>

            <form
              onSubmit={handleGenerateCard}
              className="flex flex-1 min-w-[260px] max-w-md items-center gap-2"
            >
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="Ex : AirDrop ne détecte pas mon iPhone…"
                className="h-9 flex-1 rounded-lg border border-white/10 bg-[#121620] px-3 text-xs text-white placeholder-[#6D778B] focus:border-[#0A84FF]/60"
              />
              <button
                type="submit"
                disabled={!topicInput.trim() || isGenerating}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[#0A84FF] px-3.5 text-xs font-medium text-white hover:bg-[#3197FF] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                {isGenerating ? "Création…" : "Créer une fiche"}
              </button>
            </form>
          </div>

          {genError && (
            <p className="text-xs text-[#FF8880]" role="alert">
              {genError}
            </p>
          )}

          {/* Category segmented filter */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? "bg-white/14 text-white"
                    : "text-[#9AA4B8] hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {filteredPlaybooks.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#8D96A8]">
              Aucune fiche trouvée pour ce filtre. Utilisez le champ ci-dessus pour en
              générer une sur mesure.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {filteredPlaybooks.map((card) => (
                <article key={card.id} className="py-5 first:pt-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#8D96A8]">
                        <span>{card.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {card.origin === "ai"
                            ? "Fiche personnalisée"
                            : "Guide macOS Ventura"}
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-base font-semibold text-white">
                        {card.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#9AA4B8]">
                        {card.symptom}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAskGeminiAboutCard(card)}
                        className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-[#E4EAF5] hover:bg-white/[0.1] hover:text-white transition-colors whitespace-nowrap"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Demander à Gemini
                      </button>
                      {card.origin === "ai" && (
                        <button
                          type="button"
                          onClick={() => onDeletePlaybook(card.id)}
                          title="Supprimer cette fiche"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7F8A9E] hover:bg-white/10 hover:text-white transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <ol className="mt-3.5 space-y-2 pl-0.5 text-sm leading-relaxed text-[#DCE3F0]">
                    {card.steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono text-xs text-[#7E899E] tabular-nums shrink-0">
                          {String(idx + 1).padStart(2, "0")}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>

                  {card.shortcuts.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
                      {card.shortcuts.map((sc, idx) => (
                        <button
                          key={`${sc.keys}-${idx}`}
                          type="button"
                          onClick={() => handleCopyShortcut(sc.keys)}
                          title="Cliquer pour copier le raccourci"
                          className="group flex items-center gap-2 text-left text-xs text-[#B9C4D8] hover:text-white transition-colors"
                        >
                          <kbd className="macos-keycap group-hover:border-white/25">
                            {sc.keys}
                          </kbd>
                          <span>{sc.action}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right macOS Keyboard Shortcuts Reference */}
      <aside
        aria-label="Aide-mémoire des raccourcis macOS Ventura"
        className="flex min-h-0 flex-col border-t border-white/[0.08] bg-black/15 lg:col-span-4 lg:border-l lg:border-t-0"
      >
        <div className="border-b border-white/[0.08] px-5 py-4">
          <h3 className="font-display text-sm font-semibold text-white">
            Raccourcis clavier macOS Ventura
          </h3>
          <p className="mt-0.5 text-xs text-[#8D96A8]">
            Cliquez sur une combinaison pour la copier.
          </p>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {QUICK_MACOS_SHORTCUTS.map((section) => (
            <div key={section.group}>
              <h4 className="mb-2.5 text-xs font-semibold text-[#A8B3C7]">
                {section.group}
              </h4>
              <div className="divide-y divide-white/[0.06]">
                {section.items.map((item) => {
                  const isCopied = copiedKey === item.keys;
                  return (
                    <button
                      key={item.keys}
                      type="button"
                      onClick={() => handleCopyShortcut(item.keys)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-white/[0.03] transition-colors rounded px-1 -mx-1"
                    >
                      <span className="text-xs leading-snug text-[#D6DDEA]">
                        {item.action}
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <kbd className="macos-keycap">{item.keys}</kbd>
                        {isCopied ? (
                          <Check className="h-3 w-3 text-[#30D158]" />
                        ) : (
                          <Copy className="h-3 w-3 text-[#657085]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
