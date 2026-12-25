import { Languages } from "lucide-react";
import { toast } from "sonner";

import type { VocabularyVault } from "../use-vocabulary";
import { QuickTranslator } from "./quick-translator";

/**
 * Dedicated Translator tab in the full dashboard workspace. Translation only
 * runs on explicit user action (Translate / Ctrl+Enter / Save).
 */
export function TranslatorView({ vault }: { vault: VocabularyVault }) {
  return (
    <div className="view-content translator-view">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ENGLISH ↔ PERSIAN · EXPLICIT TRANSLATION</div>
          <h1>
            Translator<span className="heading-dot">.</span>
          </h1>
          <p>Translate a word or phrase between English and Persian, then save it to your vault.</p>
        </div>
        <span className="preview-label translator-label">
          <Languages size={15} />
          Dashboard workspace
        </span>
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

      <p className="translator-note">
        Nothing is translated until you press <strong>Translate</strong> or use{" "}
        <strong>Ctrl/⌘+Enter</strong>. Saved words keep the English word together with its Persian
        meaning.
      </p>
    </div>
  );
}
