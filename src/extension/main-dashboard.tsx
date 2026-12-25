import { createRoot } from "react-dom/client";

import { VocabularyWorkspace } from "@/features/vocabulary/workspace";

// Import the @fontsource CSS from this entry module (not through an
// intermediate side-effect-only module) so Vite keeps the @font-face rules in
// the CSS bundle instead of tree-shaking them away from the .woff2 assets.
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "../styles.css";

const container = document.getElementById("root");
if (!container) throw new Error("VocaVault dashboard is missing its #root element.");

createRoot(container).render(<VocabularyWorkspace />);
