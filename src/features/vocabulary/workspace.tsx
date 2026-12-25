import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Download,
  Languages,
  LayoutGrid,
  Leaf,
  MousePointer2,
  PanelTop,
  Settings2,
  Star,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import { DashboardView } from "./components/dashboard-view";
import { ExportDialog } from "./components/export-dialog";
import { ExtensionToggle } from "./components/extension-toggle";
import { Logo } from "./components/logo";
import { PopupView } from "./components/popup-view";
import { SelectionPreview } from "./components/selection-preview";
import { SettingsDialog } from "./components/settings-dialog";
import { TranslatorView } from "./components/translator-view";
import { useVocabulary } from "./use-vocabulary";
import type { Priority } from "./vocabulary";

type View = "dashboard" | "translator" | "popup" | "tooltip";

function storageLabel(kind: "chrome" | "local" | "memory", status: string): string {
  if (status === "loading") return "Opening your vault…";
  if (status === "error") return "Storage unavailable";
  if (kind === "chrome") return "Saved on this device";
  if (kind === "local") return "Preview storage";
  return "Temporary session";
}

export function VocabularyWorkspace() {
  const vault = useVocabulary();
  const [view, setView] = useState<View>("dashboard");
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<Priority[]>([]);
  const [sort, setSort] = useState("newest");
  const [favorites, setFavorites] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(true);

  const words = vault.words;
  const activeChecked = checked.filter((id) => words.some((word) => word.id === id));

  const toggleTag = (tag: Priority) =>
    setTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    );

  const changeView = (next: View) => {
    setView(next);
    setQuery("");
    setTags([]);
    setFavorites(false);
    if (next === "tooltip") setTooltipOpen(true);
  };

  const resetFilters = () => {
    setQuery("");
    setTags([]);
    setFavorites(false);
  };

  const speak = (word: string) => {
    if (!vault.settings.audioEnabled) {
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

  const openDashboard = () => changeView("dashboard");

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
              className={view === "translator" ? "nav-item active" : "nav-item"}
              onClick={() => changeView("translator")}
            >
              <Languages />
              Translator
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
              <span className="nav-count subtle">
                {words.filter((word) => word.favorite).length}
              </span>
            </Button>
            <Button variant="ghost" className="nav-item" onClick={() => setExportOpen(true)}>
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
                  : view === "translator"
                    ? "Translator"
                    : view === "popup"
                      ? "Extension popup"
                      : "In-page tooltip"}
              </strong>
            </div>
            <div className="topbar-right">
              <span className="sample-indicator">
                <span />
                {storageLabel(vault.storageKind, vault.status)}
              </span>
              <div className="avatar small">A</div>
              <ExtensionToggle
                enabled={vault.settings.extensionEnabled}
                onToggle={(enabled) => void vault.setExtensionEnabled(enabled)}
                disabled={vault.status !== "ready"}
              />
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
                className={view === "translator" ? "view-tab selected" : "view-tab"}
                onClick={() => changeView("translator")}
              >
                <Languages />
                Translator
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

            {vault.status === "loading" && (
              <div className="vault-loading" role="status">
                <Logo />
                <p>Opening your vault…</p>
              </div>
            )}

            {vault.status === "error" && (
              <div className="vault-loading" role="alert">
                <Logo />
                <p>Your vault could not be opened on this device.</p>
                <Button variant="outline" onClick={() => void vault.reload()}>
                  Try again
                </Button>
              </div>
            )}

            {vault.status === "ready" && view === "dashboard" && (
              <DashboardView
                vault={vault}
                favorites={favorites}
                query={query}
                onQueryChange={setQuery}
                tags={tags}
                onToggleTag={toggleTag}
                onClearTags={() => setTags([])}
                sort={sort}
                onSortChange={setSort}
                checked={checked}
                onCheckedChange={setChecked}
                onResetFilters={resetFilters}
                onCapture={() => changeView("tooltip")}
                onOpenExport={() => setExportOpen(true)}
                onSpeak={speak}
              />
            )}

            {vault.status === "ready" && view === "translator" && <TranslatorView vault={vault} />}

            {vault.status === "ready" && view === "popup" && (
              <PopupView
                vault={vault}
                query={query}
                onQueryChange={setQuery}
                tags={tags}
                onToggleTag={toggleTag}
                onClearTags={() => setTags([])}
                onOpenDashboard={openDashboard}
                onOpenSettings={() => setSettingsOpen(true)}
                onSpeak={speak}
              />
            )}

            {vault.status === "ready" && view === "tooltip" && (
              <SelectionPreview
                vault={vault}
                tooltipOpen={tooltipOpen}
                onTooltipOpenChange={setTooltipOpen}
                onSpeak={speak}
              />
            )}
          </main>
        </div>

        <ExportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          words={words}
          initialSelectedIds={activeChecked}
        />

        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          audioEnabled={vault.settings.audioEnabled}
          onAudioEnabledChange={(enabled) => void vault.setAudioEnabled(enabled)}
          translationProxyUrl={vault.settings.translationProxyUrl ?? ""}
          onTranslationProxyUrlChange={(url) => void vault.setTranslationProxyUrl(url)}
          storageKind={vault.storageKind}
        />

        <Toaster position="bottom-right" />
      </div>
    </TooltipProvider>
  );
}
