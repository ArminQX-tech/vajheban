import { useState } from "react";
import {
  BookOpen,
  LayoutGrid,
  PanelTop,
  MousePointer2,
  ArrowUpRight,
  Download,
  ChevronDown,
  Search,
  Star,
  Settings2,
  Volume2,
  Trash2,
  Plus,
  ArrowUpDown,
  X,
  Check,
  ArrowRight,
  Sparkles,
  Flame,
  Layers,
  CalendarDays,
  ChevronRight,
  Globe,
  ExternalLink,
  FileSpreadsheet,
  FileJson,
  GraduationCap,
  CheckCheck,
  Leaf,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import {
  filterWords,
  exportVocabulary,
  priorities,
  sampleWords,
  selectedWord,
  type Vocabulary,
  type Priority,
} from "./vocabulary";

type View = "dashboard" | "popup" | "tooltip";
function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark">
        <BookOpen strokeWidth={2.1} />
      </span>
      <span className="brand-name">
        VocaVault
        {!compact && (
          <span className="brand-persian" lang="fa" dir="rtl">
            واژه‌بان
          </span>
        )}
      </span>
    </div>
  );
}
function IconButton({
  label,
  onClick,
  children,
  active = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          onClick={onClick}
          className={active ? "icon-button is-favorite" : "icon-button"}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`priority-badge priority-${priority}`}>
      <span className="priority-dot" />
      <span lang="fa" dir="rtl">
        {priorities.find((p) => p.value === priority)?.label}
      </span>
    </span>
  );
}
function SearchBox({
  query,
  onChange,
  placeholder = "Search words, translations, or context...",
}: {
  query: string;
  onChange: (q: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-field">
      <Search size={17} />
      <Input
        aria-label="Search vocabulary"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {query && (
        <IconButton label="Clear search" onClick={() => onChange("")}>
          <X />
        </IconButton>
      )}
    </div>
  );
}
export function VocabularyWorkspace() {
  const [view, setView] = useState<View>("dashboard");
  const [words, setWords] = useState<Vocabulary[]>(sampleWords);
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<Priority[]>([]);
  const [sort, setSort] = useState("newest");
  const [favorites, setFavorites] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportType, setExportType] = useState<"tsv" | "csv" | "json">("tsv");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [detail, setDetail] = useState<Vocabulary | null>(null);
  const [capturePriority, setCapturePriority] = useState<Priority>("medium");
  const [tooltipOpen, setTooltipOpen] = useState(true);
  const visible = filterWords(words, query, tags, favorites, sort);
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = words.filter((w) => w.date === today).length;
  const toggleTag = (tag: Priority) =>
    setTags((current) =>
      current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag],
    );
  const changeView = (next: View) => {
    setView(next);
    setQuery("");
    setTags([]);
    setFavorites(false);
    if (next === "tooltip") setTooltipOpen(true);
  };
  const favorite = (id: string) =>
    setWords((current) => current.map((w) => (w.id === id ? { ...w, favorite: !w.favorite } : w)));
  const remove = (id: string) => {
    const deleted = words.find((w) => w.id === id);
    setWords((current) => current.filter((w) => w.id !== id));
    setChecked((current) => current.filter((i) => i !== id));
    if (deleted)
      toast("Word removed", {
        action: {
          label: "Undo",
          onClick: () =>
            setWords((current) =>
              current.some((w) => w.id === id) ? current : [...current, deleted],
            ),
        },
      });
  };
  const speak = (word: string) => {
    if (!audioEnabled) {
      toast("Pronunciation is turned off in settings.");
      return;
    }
    if (!("speechSynthesis" in window)) {
      toast.error("Pronunciation is unavailable in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  };
  const saveWord = () => {
    if (words.some((w) => w.id === selectedWord.id)) {
      toast("Ubiquitous is already in your vault.");
      return;
    }
    setWords((current) => [
      { ...selectedWord, priority: capturePriority, date: today },
      ...current,
    ]);
    toast.success("Ubiquitous saved to your vocabulary");
  };
  const exportWords = checked.length ? words.filter((w) => checked.includes(w.id)) : words;
  const download = (format: "tsv" | "csv" | "json") => {
    const data = exportVocabulary(exportWords, format);
    const blob = new Blob([data], {
      type:
        format === "json"
          ? "application/json;charset=utf-8"
          : format === "csv"
            ? "text/csv;charset=utf-8"
            : "text/tab-separated-values;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `vocavault.${format}`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`${exportWords.length} words exported`);
  };
  const openExport = () => setExportOpen(true);
  const saved = words.some((w) => w.id === selectedWord.id);
  return (
    <TooltipProvider delayDuration={250}>
      <div className="vault-app">
        <aside className="sidebar">
          <Logo />
          <div className="sidebar-section-label">WORKSPACE</div>
          <nav className="side-nav" aria-label="Workspace">
            <Button
              variant="ghost"
              className={view === "dashboard" && !favorites ? "nav-item active" : "nav-item"}
              onClick={() => {
                changeView("dashboard");
                setFavorites(false);
              }}
            >
              <BookOpen />
              My vocabulary<span className="nav-count">{words.length}</span>
            </Button>
            <Button
              variant="ghost"
              className={favorites ? "nav-item active" : "nav-item"}
              onClick={() => {
                changeView("dashboard");
                setFavorites(true);
              }}
            >
              <Star />
              Favorites
              <span className="nav-count subtle">{words.filter((w) => w.favorite).length}</span>
            </Button>
            <Button variant="ghost" className="nav-item" onClick={openExport}>
              <Download />
              Export center
              <ArrowUpRight className="nav-end" />
            </Button>
          </nav>
          <div className="sidebar-section-label view-label">EXPLORE VIEWS</div>
          <nav className="side-nav" aria-label="Preview views">
            <Button
              variant="ghost"
              className={view === "popup" ? "nav-item active" : "nav-item"}
              onClick={() => changeView("popup")}
            >
              <PanelTop />
              Extension popup
            </Button>
            <Button
              variant="ghost"
              className={view === "tooltip" ? "nav-item active" : "nav-item"}
              onClick={() => changeView("tooltip")}
            >
              <MousePointer2 />
              In-page tooltip
            </Button>
          </nav>
          <div className="sidebar-bottom">
            <div className="vault-note">
              <span className="note-icon">
                <Leaf size={20} />
              </span>
              <strong>Small words. Big worlds.</strong>
              <p>A little curiosity goes a long way.</p>
              <span className="note-line" />
            </div>
            <Button variant="ghost" className="nav-item" onClick={() => setSettingsOpen(true)}>
              <Settings2 />
              Settings
            </Button>
            <div className="account">
              <div className="avatar">A</div>
              <div>
                <strong>My personal vault</strong>
                <span>English → فارسی</span>
              </div>
              <span className="account-dot" />
            </div>
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <div className="breadcrumb">
              <span>Workspace</span>
              <ChevronRight size={14} />
              <strong>
                {view === "dashboard"
                  ? favorites
                    ? "Favorites"
                    : "My vocabulary"
                  : view === "popup"
                    ? "Extension popup"
                    : "In-page tooltip"}
              </strong>
            </div>
            <div className="topbar-right">
              <span className="sample-indicator">
                <span />
                Sample collection
              </span>
              <div className="avatar small">A</div>
            </div>
          </header>
          <main className="workspace">
            <div className="view-switcher" role="group" aria-label="View switcher">
              <Button
                variant="ghost"
                className={view === "dashboard" ? "view-tab selected" : "view-tab"}
                onClick={() => changeView("dashboard")}
              >
                <LayoutGrid />
                Full dashboard
              </Button>
              <Button
                variant="ghost"
                className={view === "popup" ? "view-tab selected" : "view-tab"}
                onClick={() => changeView("popup")}
              >
                <PanelTop />
                Extension popup
              </Button>
              <Button
                variant="ghost"
                className={view === "tooltip" ? "view-tab selected" : "view-tab"}
                onClick={() => changeView("tooltip")}
              >
                <MousePointer2 />
                Floating tooltip
              </Button>
            </div>
            {view === "dashboard" && (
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
                  <Button onClick={openExport} className="export-button">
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
                        {words.filter((w) => w.priority === "urgent").length}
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
                        {words.filter((w) => w.favorite).length}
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
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => changeView("tooltip")}
                      className="capture-button"
                    >
                      <Plus />
                      Capture a word
                    </Button>
                  </div>
                  <div className="collection-toolbar">
                    <SearchBox query={query} onChange={setQuery} />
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
                            <DropdownMenuItem
                              key={value}
                              onSelect={() => setSort(value ?? "newest")}
                            >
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
                          {priorities.map((p) => (
                            <DropdownMenuCheckboxItem
                              key={p.value}
                              checked={tags.includes(p.value)}
                              onCheckedChange={() => toggleTag(p.value)}
                              onSelect={(e) => e.preventDefault()}
                            >
                              <PriorityBadge priority={p.value} />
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
                      onClick={() => setTags([])}
                    >
                      All words <span>{words.length}</span>
                    </Button>
                    <span className="filter-divider" />
                    {priorities.map((p) => (
                      <Button
                        key={p.value}
                        variant="ghost"
                        size="sm"
                        className={`filter-pill ${tags.includes(p.value) ? "active" : ""}`}
                        onClick={() => toggleTag(p.value)}
                        aria-pressed={tags.includes(p.value)}
                      >
                        <span className={`priority-dot dot-${p.value}`} />
                        <span dir="rtl" lang="fa">
                          {p.label}
                        </span>
                        <span>{words.filter((w) => w.priority === p.value).length}</span>
                      </Button>
                    ))}
                    {tags.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="clear-filters"
                        onClick={() => setTags([])}
                      >
                        Clear filters
                        <X />
                      </Button>
                    )}
                  </div>
                  {checked.length > 0 && (
                    <div className="selection-bar">
                      <span>{checked.length} words selected</span>
                      <Button variant="ghost" size="sm" onClick={openExport}>
                        <Download />
                        Export selected
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setChecked([])}>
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
                              checked={
                                visible.length > 0 && visible.every((w) => checked.includes(w.id))
                              }
                              onCheckedChange={(value) =>
                                setChecked(
                                  value
                                    ? [...new Set([...checked, ...visible.map((w) => w.id)])]
                                    : checked.filter((id) => !visible.some((w) => w.id === id)),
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
                        {visible.map((w) => (
                          <tr key={w.id} className={checked.includes(w.id) ? "row-selected" : ""}>
                            <td>
                              <Checkbox
                                aria-label={`Select ${w.word}`}
                                checked={checked.includes(w.id)}
                                onCheckedChange={(value) =>
                                  setChecked((current) =>
                                    value
                                      ? [...current, w.id]
                                      : current.filter((id) => id !== w.id),
                                  )
                                }
                              />
                            </td>
                            <td>
                              <div className="word-cell">
                                <Button
                                  variant="link"
                                  className="word-link"
                                  onClick={() => setDetail(w)}
                                >
                                  {w.word}
                                </Button>
                                <IconButton
                                  label={`Pronounce ${w.word}`}
                                  onClick={() => speak(w.word)}
                                >
                                  <Volume2 />
                                </IconButton>
                              </div>
                              <span className="word-pos">{w.pos}</span>
                            </td>
                            <td>
                              <span className="persian translation" lang="fa" dir="rtl">
                                {w.translation}
                              </span>
                            </td>
                            <td>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <p className="context-cell" tabIndex={0}>
                                    {w.context}
                                  </p>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-80">{w.context}</TooltipContent>
                              </Tooltip>
                            </td>
                            <td>
                              <PriorityBadge priority={w.priority} />
                            </td>
                            <td className="date-cell">
                              {new Date(w.date + "T12:00:00").toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </td>
                            <td>
                              <div className="row-actions">
                                <IconButton
                                  label={`${w.favorite ? "Unfavorite" : "Favorite"} ${w.word}`}
                                  onClick={() => favorite(w.id)}
                                  active={w.favorite}
                                >
                                  <Star fill={w.favorite ? "currentColor" : "none"} />
                                </IconButton>
                                <IconButton label={`Delete ${w.word}`} onClick={() => remove(w.id)}>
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
                          : "Your next great word is waiting to be collected."}
                      </p>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setQuery("");
                          setTags([]);
                          setFavorites(false);
                        }}
                      >
                        Reset filters
                      </Button>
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
                    <h3>Today’s new word. Tomorrow’s second nature.</h3>
                    <p>Keep collecting the words that catch your eye.</p>
                  </div>
                  <Button variant="outline" onClick={() => changeView("tooltip")}>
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
              </div>
            )}
            {view === "popup" && (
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
                  <div className="popup-window">
                    <div className="popup-header">
                      <Logo compact />
                      <IconButton label="Quick settings" onClick={() => setSettingsOpen(true)}>
                        <Settings2 />
                      </IconButton>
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
                      <SearchBox query={query} onChange={setQuery} placeholder="Find a word..." />
                    </div>
                    <div className="popup-filters">
                      <Button
                        variant="ghost"
                        size="sm"
                        className={!tags.length ? "filter-pill active" : "filter-pill"}
                        onClick={() => setTags([])}
                      >
                        All
                      </Button>
                      {priorities.map((p) => (
                        <Button
                          key={p.value}
                          variant="ghost"
                          size="sm"
                          className={`filter-pill ${tags.includes(p.value) ? "active" : ""}`}
                          onClick={() => toggleTag(p.value)}
                        >
                          <span className={`priority-dot dot-${p.value}`} />
                          <span lang="fa" dir="rtl">
                            {p.label}
                          </span>
                        </Button>
                      ))}
                    </div>
                    <div className="popup-word-list">
                      {visible.map((w) => (
                        <article className="popup-word" key={w.id}>
                          <div className="popup-word-top">
                            <div>
                              <strong>{w.word}</strong>
                              <span className="word-pos">({w.pos})</span>
                            </div>
                            <div className="row-actions">
                              <IconButton
                                label={`${w.favorite ? "Unfavorite" : "Favorite"} ${w.word}`}
                                onClick={() => favorite(w.id)}
                                active={w.favorite}
                              >
                                <Star fill={w.favorite ? "currentColor" : "none"} />
                              </IconButton>
                              <IconButton label={`Delete ${w.word}`} onClick={() => remove(w.id)}>
                                <Trash2 />
                              </IconButton>
                            </div>
                          </div>
                          <div className="popup-translation">
                            <span lang="fa" dir="rtl" className="persian">
                              {w.translation}
                            </span>
                            <PriorityBadge priority={w.priority} />
                          </div>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <p className="popup-context" tabIndex={0}>
                                {w.context}
                              </p>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-80">{w.context}</TooltipContent>
                          </Tooltip>
                        </article>
                      ))}
                      {!visible.length && (
                        <div className="empty-state">
                          <Search />
                          <h3>No words found</h3>
                        </div>
                      )}
                    </div>
                    <div className="popup-bottom">
                      <Button variant="ghost" size="sm" onClick={() => changeView("dashboard")}>
                        Open full dashboard
                        <ExternalLink />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm">
                            <Download />
                            Export
                            <ChevronDown />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => download("tsv")}>
                            Anki (.tsv)
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => download("csv")}>
                            Excel / CSV
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => download("json")}>
                            JSON backup
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={openExport}>Export options</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  <span className="stage-caption">
                    <span className="live-dot" />A shared collection across all three views
                  </span>
                </div>
              </div>
            )}
            {view === "tooltip" && (
              <div className="view-content">
                <div className="page-heading">
                  <div>
                    <div className="eyebrow">CURIOSITY, CAPTURED</div>
                    <h1>
                      A word worth keeping<span className="heading-dot">.</span>
                    </h1>
                    <p>A small discovery in the middle of a good read.</p>
                  </div>
                  <span className="preview-label">
                    <MousePointer2 size={15} />
                    Selection preview
                  </span>
                </div>
                <div className="article-stage">
                  <div className="browser-bar">
                    <div className="browser-dots">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span>
                      <Globe size={13} />
                      the-daily-reader.com / a-more-connected-world
                    </span>
                    <ExternalLink size={14} />
                  </div>
                  <article className="mock-article">
                    <div className="article-category">
                      THE DAILY READER <span>·</span> IDEAS & CULTURE
                    </div>
                    <h2>A more connected world</h2>
                    <div className="article-byline">
                      By Emma Collins <span>·</span> 5 min read
                    </div>
                    <div className="article-divider" />
                    <p>
                      The way we live, work, and connect has changed more in the last two decades
                      than at any other point in history. What once felt like science fiction is now
                      simply part of an ordinary day.
                    </p>
                    <div className="selection-area">
                      {tooltipOpen && (
                        <div className="selection-tooltip">
                          <div className="selection-heading">
                            <div>
                              <h3>
                                ubiquitous <span>(adj.)</span>
                              </h3>
                              <div className="phonetic">
                                {selectedWord.pronunciation}
                                <IconButton
                                  label="Pronounce ubiquitous"
                                  onClick={() => speak("ubiquitous")}
                                >
                                  <Volume2 />
                                </IconButton>
                              </div>
                            </div>
                            <IconButton
                              label="Close selection tooltip"
                              onClick={() => setTooltipOpen(false)}
                            >
                              <X />
                            </IconButton>
                          </div>
                          <p className="selection-translation persian" dir="rtl" lang="fa">
                            همه‌جا حاضر، فراگیر
                          </p>
                          <div className="selection-context">“{selectedWord.context}”</div>
                          <div className="selection-priority">
                            <span>Priority</span>
                            <div>
                              {priorities.map((p) => (
                                <Button
                                  key={p.value}
                                  size="sm"
                                  variant="ghost"
                                  className={`priority-choice priority-${p.value} ${capturePriority === p.value ? "chosen" : ""}`}
                                  onClick={() => setCapturePriority(p.value)}
                                  aria-pressed={capturePriority === p.value}
                                >
                                  <span className="priority-dot" />
                                  <span lang="fa" dir="rtl">
                                    {p.label}
                                  </span>
                                  {capturePriority === p.value && <Check size={12} />}
                                </Button>
                              ))}
                            </div>
                          </div>
                          <div className="selection-bottom">
                            <Button variant="ghost" onClick={() => setTooltipOpen(false)}>
                              Close
                            </Button>
                            <Button
                              onClick={saveWord}
                              className={saved ? "save-button saved" : "save-button"}
                            >
                              {saved ? <CheckCheck /> : <Plus />}
                              {saved ? "Saved to list" : "Save to List"}
                            </Button>
                          </div>
                        </div>
                      )}
                      <p>
                        Technology has become{" "}
                        <Button
                          variant="ghost"
                          className="selected-word"
                          onClick={() => setTooltipOpen(true)}
                        >
                          ubiquitous
                        </Button>{" "}
                        in our everyday lives. From the devices in our pockets to the invisible
                        networks connecting our cities, we are surrounded by tools that bring us
                        closer together.
                      </p>
                    </div>
                    <p>
                      Yet in a world that moves so quickly, there is something valuable about
                      slowing down. Noticing a new idea. Learning a new word. Finding a different
                      way to see something familiar.
                    </p>
                    <div className="article-end">
                      <Leaf size={19} />
                      <span>The best discoveries often begin with a little curiosity.</span>
                    </div>
                  </article>
                </div>
              </div>
            )}
          </main>
        </div>
        <Dialog open={exportOpen} onOpenChange={setExportOpen}>
          <DialogContent className="export-dialog">
            <DialogHeader>
              <span className="modal-icon">
                <Download />
              </span>
              <DialogTitle>Take your words with you.</DialogTitle>
              <DialogDescription>
                Export {exportWords.length} {checked.length ? "selected" : "saved"} words from your
                personal vault.
              </DialogDescription>
            </DialogHeader>
            <div className="export-options">
              {[
                {
                  id: "tsv" as const,
                  icon: GraduationCap,
                  title: "Anki deck",
                  subtitle: "Tab-separated file · .tsv",
                },
                {
                  id: "csv" as const,
                  icon: FileSpreadsheet,
                  title: "Excel / CSV",
                  subtitle: "Spreadsheet-ready · .csv",
                },
                {
                  id: "json" as const,
                  icon: FileJson,
                  title: "JSON backup",
                  subtitle: "Your complete collection · .json",
                },
              ].map((option) => (
                <Button
                  key={option.id}
                  variant="outline"
                  className={`export-option ${exportType === option.id ? "chosen" : ""}`}
                  onClick={() => setExportType(option.id)}
                  aria-pressed={exportType === option.id}
                >
                  <option.icon />
                  <span>
                    <strong>{option.title}</strong>
                    <small>{option.subtitle}</small>
                  </span>
                  <span className="radio-circle">{exportType === option.id && <span />}</span>
                </Button>
              ))}
            </div>
            {exportType === "tsv" && (
              <div className="mapping-preview">
                <span className="eyebrow">ANKI FIELD PREVIEW</span>
                <div>
                  <span>FRONT</span>
                  <strong>Word + Context sentence</strong>
                  <p>
                    Ubiquitous
                    <br />
                    Technology has become ubiquitous in our everyday lives.
                  </p>
                </div>
                <div>
                  <span>BACK</span>
                  <strong>Persian translation + Part of speech</strong>
                  <p lang="fa" dir="rtl" className="persian">
                    همه‌جا حاضر، فراگیر <span dir="ltr">(adj.)</span>
                  </p>
                </div>
              </div>
            )}
            <Button
              className="download-button"
              disabled={!exportWords.length}
              onClick={() => download(exportType)}
            >
              <Download />
              Download{" "}
              {exportType === "tsv"
                ? "Anki file"
                : exportType === "csv"
                  ? "CSV file"
                  : "JSON backup"}
              <ArrowRight />
            </Button>
          </DialogContent>
        </Dialog>
        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reading preferences</DialogTitle>
              <DialogDescription>A few things to make your vault feel like home.</DialogDescription>
            </DialogHeader>
            <label className="settings-row">
              <span>
                <strong>English pronunciation</strong>
                <small>Use your browser’s English voice</small>
              </span>
              <Checkbox
                checked={audioEnabled}
                onCheckedChange={(v) => setAudioEnabled(v === true)}
              />
            </label>
            <div className="settings-row">
              <span>
                <strong>Translation language</strong>
                <small>Persian / فارسی</small>
              </span>
              <span className="priority-badge priority-normal">English → فارسی</span>
            </div>
            <p className="settings-note">Sample collection · Changes are kept for this session.</p>
            <Button onClick={() => setSettingsOpen(false)}>
              Done
              <Check />
            </Button>
          </DialogContent>
        </Dialog>
        <Dialog
          open={detail !== null}
          onOpenChange={(open) => {
            if (!open) setDetail(null);
          }}
        >
          <DialogContent>
            {detail && (
              <>
                <DialogHeader>
                  <DialogTitle className="detail-word">{detail.word}</DialogTitle>
                  <DialogDescription>
                    {detail.pronunciation} · {detail.pos}
                  </DialogDescription>
                </DialogHeader>
                <p className="detail-translation persian" dir="rtl" lang="fa">
                  {detail.translation}
                </p>
                <p className="detail-context">“{detail.context}”</p>
                <div className="detail-priorities">
                  <span>Priority</span>
                  {priorities.map((p) => (
                    <Button
                      key={p.value}
                      variant="ghost"
                      size="sm"
                      className={`priority-choice priority-${p.value} ${detail.priority === p.value ? "chosen" : ""}`}
                      onClick={() => {
                        setWords((current) =>
                          current.map((w) =>
                            w.id === detail.id ? { ...w, priority: p.value } : w,
                          ),
                        );
                        setDetail({ ...detail, priority: p.value });
                      }}
                    >
                      <span lang="fa" dir="rtl">
                        {p.label}
                      </span>
                      {detail.priority === p.value && <Check />}
                    </Button>
                  ))}
                </div>
                <Button variant="outline" onClick={() => speak(detail.word)}>
                  <Volume2 />
                  Listen to pronunciation
                </Button>
              </>
            )}
          </DialogContent>
        </Dialog>
        <Toaster position="bottom-right" />
      </div>
    </TooltipProvider>
  );
}
