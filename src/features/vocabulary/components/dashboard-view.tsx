import { useState } from "react";
import {
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  Flame,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import {
  filterWords,
  needsTranslation,
  priorities,
  type Priority,
  type Vocabulary,
} from "../vocabulary";
import { toLocalDateString } from "../storage";
import type { VocabularyVault } from "../use-vocabulary";
import { DetailDialog } from "./detail-dialog";
import { IconButton } from "./icon-button";
import { PriorityBadge } from "./priority-badge";
import { SearchBox } from "./search-box";

export function DashboardView({
  vault,
  favorites,
  query,
  onQueryChange,
  tags,
  onToggleTag,
  onClearTags,
  sort,
  onSortChange,
  checked,
  onCheckedChange,
  onResetFilters,
  onCapture,
  onOpenExport,
  onSpeak,
}: {
  vault: VocabularyVault;
  favorites: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  tags: Priority[];
  onToggleTag: (tag: Priority) => void;
  onClearTags: () => void;
  sort: string;
  onSortChange: (sort: string) => void;
  checked: string[];
  onCheckedChange: (ids: string[]) => void;
  onResetFilters: () => void;
  onCapture: () => void;
  onOpenExport: () => void;
  onSpeak: (word: string) => void;
}) {
  const [detailId, setDetailId] = useState<string | null>(null);

  const words = vault.words;
  const detail = detailId ? (words.find((word) => word.id === detailId) ?? null) : null;
  const activeChecked = checked.filter((id) => words.some((word) => word.id === id));
  const visible = filterWords(words, query, tags, favorites, sort);
  const today = toLocalDateString(new Date());
  const todayCount = words.filter((word) => word.date === today).length;
  const allVisibleSelected =
    visible.length > 0 && visible.every((word) => activeChecked.includes(word.id));

  const remove = async (id: string) => {
    const deleted = await vault.removeWord(id);
    onCheckedChange(activeChecked.filter((item) => item !== id));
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
    <div className="view-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">YOUR PERSONAL WORD COLLECTION</div>
          <h1>
            {favorites ? "Your favorites" : "Your vocabulary"}
            <span className="heading-dot">.</span>
          </h1>
          <p>Good words deserve a place to stay.</p>
        </div>
        <Button onClick={onOpenExport} className="export-button">
          <Download />
          Export words
          <ChevronDown />
        </Button>
      </div>

      <div className="stats-grid">
        <div className="stat-item">
          <div>
            <span>Total words</span>
            <strong>
              {words.length}
              <small>words in your vault</small>
            </strong>
          </div>
          <span className="stat-icon green">
            <BookOpen />
          </span>
        </div>
        <div className="stat-item">
          <div>
            <span>Saved today</span>
            <strong>
              {todayCount}
              <small className="positive">
                <ArrowUpRight size={13} />
                Keep the momentum
              </small>
            </strong>
          </div>
          <span className="stat-icon blue">
            <CalendarDays />
          </span>
        </div>
        <div className="stat-item">
          <div>
            <span>High priority</span>
            <strong>
              {words.filter((word) => word.priority === "urgent").length}
              <small>ready for a closer look</small>
            </strong>
          </div>
          <span className="stat-icon red">
            <Flame />
          </span>
        </div>
        <div className="stat-item">
          <div>
            <span>Favorites</span>
            <strong>
              {words.filter((word) => word.favorite).length}
              <small>the words you love</small>
            </strong>
          </div>
          <span className="stat-icon amber">
            <Star />
          </span>
        </div>
      </div>

      <section className="vocabulary-section" aria-label="Vocabulary collection">
        <div className="collection-header">
          <h2>
            {favorites ? "Favorite words" : "All vocabulary"}
            <span>{visible.length}</span>
          </h2>
          <Button variant="ghost" size="sm" onClick={onCapture} className="capture-button">
            <Plus />
            Capture a word
          </Button>
        </div>

        <div className="collection-toolbar">
          <SearchBox query={query} onChange={onQueryChange} />
          <div className="toolbar-actions">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <ArrowUpDown />
                  <span>
                    {sort === "alphabetical"
                      ? "Alphabetical"
                      : sort === "oldest"
                        ? "Oldest first"
                        : "Newest first"}
                  </span>
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {[
                  ["newest", "Newest first"],
                  ["oldest", "Oldest first"],
                  ["alphabetical", "Alphabetical"],
                ].map(([value, label]) => (
                  <DropdownMenuItem key={value} onSelect={() => onSortChange(value ?? "newest")}>
                    {label}
                    {sort === value && <Check className="ml-auto" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Layers />
                  Priority
                  {tags.length > 0 && <span className="filter-count">{tags.length}</span>}
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {priorities.map((priority) => (
                  <DropdownMenuCheckboxItem
                    key={priority.value}
                    checked={tags.includes(priority.value)}
                    onCheckedChange={() => onToggleTag(priority.value)}
                    onSelect={(event) => event.preventDefault()}
                  >
                    <PriorityBadge priority={priority.value} />
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="filter-row">
          <Button
            variant="ghost"
            size="sm"
            className={!tags.length ? "filter-pill active" : "filter-pill"}
            onClick={onClearTags}
          >
            All words <span>{words.length}</span>
          </Button>
          <span className="filter-divider" />
          {priorities.map((priority) => (
            <Button
              key={priority.value}
              variant="ghost"
              size="sm"
              className={`filter-pill ${tags.includes(priority.value) ? "active" : ""}`}
              onClick={() => onToggleTag(priority.value)}
              aria-pressed={tags.includes(priority.value)}
            >
              <span className={`priority-dot dot-${priority.value}`} />
              <span dir="rtl" lang="fa">
                {priority.label}
              </span>
              <span>{words.filter((word) => word.priority === priority.value).length}</span>
            </Button>
          ))}
          {tags.length > 0 && (
            <Button variant="ghost" size="sm" className="clear-filters" onClick={onClearTags}>
              Clear filters
              <X />
            </Button>
          )}
        </div>

        {activeChecked.length > 0 && (
          <div className="selection-bar">
            <span>{activeChecked.length} words selected</span>
            <Button variant="ghost" size="sm" onClick={onOpenExport}>
              <Download />
              Export selected
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onCheckedChange([])}>
              Clear selection
            </Button>
          </div>
        )}

        <div className="table-scroll">
          <table className="vocab-table">
            <thead>
              <tr>
                <th className="checkbox-column">
                  <Checkbox
                    aria-label="Select all visible words"
                    checked={allVisibleSelected}
                    onCheckedChange={(value) =>
                      onCheckedChange(
                        value
                          ? [...new Set([...activeChecked, ...visible.map((word) => word.id)])]
                          : activeChecked.filter((id) => !visible.some((word) => word.id === id)),
                      )
                    }
                  />
                </th>
                <th>WORD</th>
                <th>TRANSLATION</th>
                <th>CONTEXT SENTENCE</th>
                <th>PRIORITY</th>
                <th>DATE ADDED</th>
                <th className="actions-heading">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((word) => (
                <tr key={word.id} className={activeChecked.includes(word.id) ? "row-selected" : ""}>
                  <td>
                    <Checkbox
                      aria-label={`Select ${word.word}`}
                      checked={activeChecked.includes(word.id)}
                      onCheckedChange={(value) =>
                        onCheckedChange(
                          value
                            ? [...activeChecked, word.id]
                            : activeChecked.filter((id) => id !== word.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <div className="word-cell">
                      <Button
                        variant="link"
                        className="word-link"
                        onClick={() => setDetailId(word.id)}
                      >
                        {word.word}
                      </Button>
                      <IconButton
                        label={`Pronounce ${word.word}`}
                        onClick={() => onSpeak(word.word)}
                      >
                        <Volume2 />
                      </IconButton>
                    </div>
                    <span className="word-pos">{word.pos || "—"}</span>
                  </td>
                  <td>
                    {needsTranslation(word) ? (
                      <span className="missing-translation">Needs translation</span>
                    ) : (
                      <span className="persian translation" lang="fa" dir="rtl">
                        {word.translation}
                      </span>
                    )}
                  </td>
                  <td>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <p className="context-cell" tabIndex={0}>
                          {word.context || "No context saved"}
                        </p>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-80">
                        {word.context || "No context saved"}
                      </TooltipContent>
                    </Tooltip>
                  </td>
                  <td>
                    <PriorityBadge priority={word.priority} />
                  </td>
                  <td className="date-cell">
                    {new Date(`${word.date}T12:00:00`).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td>
                    <div className="row-actions">
                      <IconButton
                        label={`${word.favorite ? "Unfavorite" : "Favorite"} ${word.word}`}
                        onClick={() => void vault.toggleFavorite(word.id)}
                        active={word.favorite}
                      >
                        <Star fill={word.favorite ? "currentColor" : "none"} />
                      </IconButton>
                      <IconButton
                        label={`Delete ${word.word}`}
                        onClick={() => void remove(word.id)}
                      >
                        <Trash2 />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!visible.length && (
          <div className="empty-state">
            <Search size={30} />
            <h3>No words found</h3>
            <p>
              {words.length
                ? "Try another search or clear your filters."
                : "Highlight any word on a webpage or open the capture preview to add your first word."}
            </p>
            {words.length ? (
              <Button variant="outline" onClick={onResetFilters}>
                Reset filters
              </Button>
            ) : (
              <Button variant="outline" onClick={onCapture}>
                Capture a word
              </Button>
            )}
          </div>
        )}

        <div className="table-footer">
          <span>
            Showing {visible.length ? 1 : 0}–{visible.length} of {words.length} words
          </span>
          <span>
            <span className="live-dot" />
            Your collection, one word at a time
          </span>
        </div>
      </section>

      <section className="daily-note">
        <div className="daily-art" aria-hidden="true">
          <BookOpen size={45} strokeWidth={1.2} />
          <Sparkles size={18} className="art-spark" />
        </div>
        <div>
          <span className="eyebrow">A LITTLE PROGRESS, EVERY DAY</span>
          <h3>Today's new word. Tomorrow's second nature.</h3>
          <p>Keep collecting the words that catch your eye.</p>
        </div>
        <Button variant="outline" onClick={onCapture}>
          Find your next word
          <ArrowUpRight />
        </Button>
      </section>

      <footer className="workspace-footer">
        <span>Made for curious minds.</span>
        <span>
          VocaVault{" "}
          <span lang="fa" dir="rtl">
            واژه‌بان
          </span>
          <span className="footer-separator">/</span>English, a little closer.
        </span>
      </footer>

      <DetailDialog
        word={detail}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
        onUpdate={(id, patch) => void vault.updateWord(id, patch)}
        onSpeak={onSpeak}
      />
    </div>
  );
}
