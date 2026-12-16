import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { Logo } from "@/features/vocabulary/components/logo";
import { ExtensionPopup } from "@/features/vocabulary/components/popup-view";
import { SettingsDialog } from "@/features/vocabulary/components/settings-dialog";
import { downloadVocabularyExport, type ExportFormat } from "@/features/vocabulary/export-download";
import { useVocabulary } from "@/features/vocabulary/use-vocabulary";
import type { Priority } from "@/features/vocabulary/vocabulary";

function openDashboardTab() {
  const api = (globalThis as { chrome?: typeof chrome }).chrome;
  if (api?.tabs?.create) {
    void api.tabs.create({ url: api.runtime.getURL("index.html") });
    return;
  }
  window.open("./index.html", "_blank", "noopener");
}

/** The real action popup: 380 × 560, sharing the dashboard's storage. */
export function PopupApp() {
  const vault = useVocabulary();
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<Priority[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const toggleTag = (tag: Priority) =>
    setTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    );

  const download = (format: ExportFormat) => {
    downloadVocabularyExport(vault.words, format);
    toast.success(`${vault.words.length} words exported`);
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

  return (
    <>
      {vault.status === "ready" ? (
        <ExtensionPopup
          vault={vault}
          query={query}
          onQueryChange={setQuery}
          tags={tags}
          onToggleTag={toggleTag}
          onClearTags={() => setTags([])}
          onOpenDashboard={openDashboardTab}
          onOpenSettings={() => setSettingsOpen(true)}
          onSpeak={speak}
          onDownload={download}
          onOpenExport={openDashboardTab}
        />
      ) : vault.status === "error" ? (
        <div className="popup-window popup-state" role="alert">
          <Logo compact />
          <p>Your vault could not be opened on this device.</p>
          <Button variant="outline" size="sm" onClick={() => void vault.reload()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="popup-window popup-state" role="status">
          <Logo compact />
          <span>Opening your vault…</span>
        </div>
      )}

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        audioEnabled={vault.settings.audioEnabled}
        onAudioEnabledChange={(enabled) => void vault.setAudioEnabled(enabled)}
        storageKind={vault.storageKind}
      />

      <Toaster position="bottom-center" />
    </>
  );
}
