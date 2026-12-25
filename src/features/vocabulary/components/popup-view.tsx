import { useState } from "react";
import { Download, ExternalLink, PanelTop, Search, Settings2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { filterWords, needsTranslation, priorities, type Priority } from "../vocabulary";
import { toLocalDateString } from "../storage";
import type { VocabularyVault } from "../use-vocabulary";
import { ExportDialog } from "./export-dialog";
import { ExtensionToggle } from "./extension-toggle";
import { IconButton } from "./icon-button";
import { Logo } from "./logo";
import { PriorityBadge } from "./priority-badge";
import { QuickTranslator } from "./quick-translator";
import { SearchBox } from "./search-box";

type PopupProps = {
  vault: VocabularyVault;
  query: string;
  onQueryChange: (query: string) => void;
  tags: Priority[];
  onToggleTag: (tag: Priority) => void;
  onClearTags: () => void;
  onOpenDashboard: () => void;
  onOpenSettings: () => void;
  onSpeak: (word: string) => void;
};

/** The real 380 × 560 action popup body, also used inside the preview stage. */
export function ExtensionPopup({
  vault,
  query,
  onQueryChange,
  tags,
  onToggleTag,
  onClearTags,
  onOpenDashboard,
  onOpenSettings,
  onSpeak,
}: PopupProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const visible = filterWords(vault.words, query, tags);
  const today = toLocalDateString(new Date());
  const todayCount = vault.words.filter((word) => word.date === today).length;

  const remove = async (id: string) => {
    const deleted = await vault.removeWord(id);
    if (deleted) {
      toast("Word removed", {
        action: {
          label: "Undo",
          onClick: () => void vault.restoreWord(deleted),
        },
      });
    }
  };

  return (
    <TooltipProvider delayDuration={250}>
      <div className="popup-window">
        <div className="popup-header">
          <Logo compact />
          <div className="popup-header-actions">
            <IconButton label="Quick settings" onClick={onOpenSettings}>
              <Settings2 />
            </IconButton>
            <ExtensionToggle
              enabled={vault.settings.extensionEnabled}
              onToggle={(enabled) => void vault.setExtensionEnabled(enabled)}
            />
          </div>
        </div>
        <div className="popup-today">
          <span>
            <span className="live-dot" />
            {todayCount} words saved today
          </span>
          <span lang="fa" dir="rtl">
            یک قدم نزدیک‌تر
          </span>
        </div>
        <div className="popup-search">
          <SearchBox query={query} onChange={onQueryChange} placeholder="Find a word..." />
        </div>
        <div className="popup-filters">
          <Button
            variant="ghost"
            size="sm"
            className={!tags.length ? "filter-pill active" : "filter-pill"}
            onClick={onClearTags}
          >
            All
          </Button>
          {priorities.map((priority) => (
            <Button
              key={priority.value}
              variant="ghost"
              size="sm"
              className={`filter-pill ${tags.includes(priority.value) ? "active" : ""}`}
              onClick={() => onToggleTag(priority.value)}
            >
              <span className={`priority-dot dot-${priority.value}`} />
              <span lang="fa" dir="rtl">
                {priority.label}
              </span>
            </Button>
          ))}
        </div>
        <div className="popup-word-list">
          {visible.map((word) => (
            <article className="popup-word" key={word.id}>
              <div className="popup-word-top">
                <div>
                  <strong>{word.word}</strong>
                  <span className="word-pos">{word.pos ? `(${word.pos})` : ""}</span>
                </div>
                <div className="row-actions">
                  <IconButton
                    label={`${word.favorite ? "Unfavorite" : "Favorite"} ${word.word}`}
                    onClick={() => void vault.toggleFavorite(word.id)}
                    active={word.favorite}
                  >
                    <Star fill={word.favorite ? "currentColor" : "none"} />
                  </IconButton>
                  <IconButton label={`Delete ${word.word}`} onClick={() => void remove(word.id)}>
                    <Trash2 />
                  </IconButton>
                </div>
              </div>
              <div className="popup-translation">
                {needsTranslation(word) ? (
                  <span className="missing-translation">Needs translation</span>
                ) : (
                  <span lang="fa" dir="rtl" className="persian">
                    {word.translation}
                  </span>
                )}
                <PriorityBadge priority={word.priority} />
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="popup-context" tabIndex={0}>
                    {word.context || "No context saved"}
                  </p>
                </TooltipTrigger>
                <TooltipContent className="max-w-80">
                  {word.context || "No context saved"}
                </TooltipContent>
              </Tooltip>
            </article>
          ))}
          {!visible.length && (
            <div className="empty-state">
              <Search />
              <h3>{vault.words.length ? "No words found" : "Your vault is empty"}</h3>
              <p>
                {vault.words.length
                  ? "Try another search or clear your filters."
                  : "Highlight any English word on a webpage to save it here."}
              </p>
              {vault.words.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onQueryChange("");
                    onClearTags();
                  }}
                >
                  Reset filters
                </Button>
              )}
            </div>
          )}
        </div>
        <QuickTranslator
          proxyUrl={vault.settings.translationProxyUrl}
          audioEnabled={vault.settings.audioEnabled}
          onSaveWord={(word, translation) => {
            void vault
              .addWord({ word, translation })
              .then((result) => {
                if (result.added) {
                  toast.success(`"${word}" saved to your vault`);
                } else {
                  toast(`"${word}" is already in your vault`);
                }
              })
              .catch(() => {
                toast.error("Failed to save word");
              });
          }}
        />
        <div className="popup-bottom">
          <Button variant="ghost" size="sm" onClick={onOpenDashboard}>
            Open full dashboard
            <ExternalLink />
          </Button>
          <Button size="sm" onClick={() => setExportOpen(true)}>
            <Download />
            Export
          </Button>
        </div>
        <ExportDialog open={exportOpen} onOpenChange={setExportOpen} words={vault.words} />
      </div>
    </TooltipProvider>
  );
}

export function PopupView(props: PopupProps) {
  return (
    <div className="view-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A LITTLE VAULT, ALWAYS WITH YOU</div>
          <h1>
            Your reading companion<span className="heading-dot">.</span>
          </h1>
          <p>Your latest words, right where you need them.</p>
        </div>
        <span className="preview-label">
          <PanelTop size={15} />
          380 × 560 · Popup preview
        </span>
      </div>
      <div className="popup-stage">
        <ExtensionPopup {...props} />
        <span className="stage-caption">
          <span className="live-dot" />A shared collection across all three views
        </span>
      </div>
    </div>
  );
}

export type { PopupProps };
