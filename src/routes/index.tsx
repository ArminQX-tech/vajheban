import { createFileRoute } from "@tanstack/react-router";
import { VocabularyWorkspace } from "@/features/vocabulary/workspace";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VocaVault — My vocabulary" },
      {
        name: "description",
        content:
          "Collect English words, explore Persian translations, and export your vocabulary to Anki, CSV, or JSON.",
      },
      { property: "og:title", content: "VocaVault — My vocabulary" },
      {
        property: "og:description",
        content: "Your personal English–Persian vocabulary collection, one word at a time.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VocabularyWorkspace,
});
