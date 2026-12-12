import { createRoot } from "react-dom/client";

import { VocabularyWorkspace } from "@/features/vocabulary/workspace";

import "../styles.css";

const container = document.getElementById("root");
if (!container) throw new Error("VocaVault dashboard is missing its #root element.");

createRoot(container).render(<VocabularyWorkspace />);
