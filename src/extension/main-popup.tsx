import { createRoot } from "react-dom/client";

import { PopupApp } from "./PopupApp";

import "../styles.css";
import "./popup.css";

const container = document.getElementById("root");
if (!container) throw new Error("VocaVault popup is missing its #root element.");

createRoot(container).render(<PopupApp />);
