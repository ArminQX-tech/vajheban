import { STORAGE_KEYS } from "@/features/vocabulary/storage";

type PrintSessionArea = {
  get(keys: string[]): Promise<Record<string, unknown>>;
  remove?(keys: string[]): Promise<void> | void;
};

type ChromeWithSession = {
  storage?: { session?: PrintSessionArea };
};

function showMessage(message: string): void {
  document.body.replaceChildren();
  const paragraph = document.createElement("p");
  paragraph.style.cssText = "font-family: sans-serif; padding: 24px; color: #333; font-size: 14px;";
  paragraph.textContent = message;
  document.body.appendChild(paragraph);
}

/**
 * Dedicated extension tab that receives the printable table from the popup or
 * dashboard and opens Chrome's native print dialog (where the user can save it
 * as a PDF). Printing from a normal tab avoids popup focus/close limitations.
 */
async function run(): Promise<void> {
  const area = (globalThis as { chrome?: ChromeWithSession }).chrome?.storage?.session;
  if (!area) {
    showMessage("Printing is unavailable outside the extension.");
    return;
  }

  try {
    const data = await area.get([STORAGE_KEYS.print]);
    const html = data[STORAGE_KEYS.print];
    if (typeof html !== "string" || !html.trim()) {
      showMessage("No PDF export was found. Reopen the Export center and try again.");
      return;
    }
    await area.remove?.([STORAGE_KEYS.print]);

    document.open();
    document.write(html);
    document.close();

    await document.fonts?.ready;
    setTimeout(() => {
      window.focus();
      window.print();
    }, 120);
  } catch (error) {
    console.warn("[vocavault] could not open the PDF print view", error);
    showMessage("Could not prepare the PDF print view. Reopen the Export center and try again.");
  }
}

void run();
