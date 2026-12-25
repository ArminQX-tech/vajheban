import { useState, useEffect } from "react";
import { Check, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import type { StorageKind } from "../storage";

/** Default proxy URL for the deployed Cloudflare Worker. */
const DEFAULT_PROXY_URL = "https://vocavault-translate-proxy.vocavault-proxy.workers.dev";

function storageNote(kind: StorageKind): string {
  if (kind === "chrome") return "Saved on this device with chrome.storage.local.";
  if (kind === "local") return "Preview storage: this browser's localStorage.";
  return "Temporary session storage — changes are not kept after a reload.";
}

export function SettingsDialog({
  open,
  onOpenChange,
  audioEnabled,
  onAudioEnabledChange,
  translationProxyUrl,
  onTranslationProxyUrlChange,
  storageKind,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  audioEnabled: boolean;
  onAudioEnabledChange: (enabled: boolean) => void;
  translationProxyUrl: string;
  onTranslationProxyUrlChange: (url: string) => void;
  storageKind: StorageKind;
}) {
  const [localProxyUrl, setLocalProxyUrl] = useState(translationProxyUrl);
  const [isDirty, setIsDirty] = useState(false);

  // Sync local state when prop changes (e.g., initial load)
  useEffect(() => {
    setLocalProxyUrl(translationProxyUrl);
    setIsDirty(false);
  }, [translationProxyUrl]);

  const handleProxyUrlChange = (value: string) => {
    setLocalProxyUrl(value);
    setIsDirty(value !== translationProxyUrl);
  };

  const handleSaveProxy = () => {
    onTranslationProxyUrlChange(localProxyUrl.trim());
    setIsDirty(false);
  };

  const handleResetProxy = () => {
    setLocalProxyUrl(DEFAULT_PROXY_URL);
    onTranslationProxyUrlChange(DEFAULT_PROXY_URL);
    setIsDirty(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reading preferences</DialogTitle>
          <DialogDescription>A few things to make your vault feel like home.</DialogDescription>
        </DialogHeader>
        <label className="settings-row">
          <span>
            <strong>English pronunciation</strong>
            <small>Use your browser's English voice</small>
          </span>
          <Checkbox
            checked={audioEnabled}
            onCheckedChange={(value) => onAudioEnabledChange(value === true)}
          />
        </label>
        <div className="settings-row">
          <span>
            <strong>Translation language</strong>
            <small>Persian / فارسی</small>
          </span>
          <span className="priority-badge priority-normal">English → فارسی</span>
        </div>
        <div className="settings-section">
          <label className="settings-label">
            <strong>Translation proxy URL</strong>
            <small>Server endpoint for secure translation (leave default for best results)</small>
          </label>
          <div className="settings-input-row">
            <Input
              type="url"
              value={localProxyUrl}
              onChange={(e) => handleProxyUrlChange(e.target.value)}
              placeholder={DEFAULT_PROXY_URL}
              className="settings-input"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetProxy}
              title="Reset to default proxy"
              disabled={localProxyUrl === DEFAULT_PROXY_URL}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
          {isDirty && (
            <Button variant="secondary" size="sm" onClick={handleSaveProxy} className="mt-2">
              Save proxy URL
            </Button>
          )}
        </div>
        <p className="settings-note">
          {storageNote(storageKind)}
          {storageKind === "chrome" && (
            <span className="settings-browser-note">
              Browser-level disable lives in <code>chrome://extensions</code>.
            </span>
          )}
        </p>
        <Button onClick={() => onOpenChange(false)}>
          Done
          <Check />
        </Button>
      </DialogContent>
    </Dialog>
  );
}
