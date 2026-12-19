import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { StorageKind } from "../storage";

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
  storageKind,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  audioEnabled: boolean;
  onAudioEnabledChange: (enabled: boolean) => void;
  storageKind: StorageKind;
}) {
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
