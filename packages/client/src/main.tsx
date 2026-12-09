import "@fontsource/im-fell-english/400.css";
import "@fontsource/im-fell-english/400-italic.css";
import "@fontsource/silkscreen/400.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { TranslateProvider } from "./i18n/i18n.tsx";

const root = document.getElementById("root");
if (root === null) throw new Error("Elemento #root não encontrado");

// Pede ao navegador para não apagar o save por falta de uso (o Safari apaga após alguns dias).
const keepSave = async (): Promise<void> => {
  try {
    if ("storage" in navigator && typeof navigator.storage.persist === "function") await navigator.storage.persist();
  } catch {
    // Sem suporte: o save continua no armazenamento comum.
  }
};
void keepSave();

createRoot(root).render(
  <StrictMode>
    <TranslateProvider>
      <App />
    </TranslateProvider>
  </StrictMode>
);
