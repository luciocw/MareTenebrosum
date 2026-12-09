import "@fontsource/im-fell-english/400.css";
import "@fontsource/im-fell-english/400-italic.css";
import "@fontsource/silkscreen/400.css";
import "@fontsource/alegreya/400.css";
import "@fontsource/alegreya/400-italic.css";
import "@fontsource/alegreya/700.css";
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

// Instalável e offline: o service worker guarda o jogo depois da primeira visita (só no site publicado).
const registerOffline = async (): Promise<void> => {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./sw.js");
  } catch {
    // Sem service worker: o jogo funciona normalmente, só não abre sem internet.
  }
};
void registerOffline();

createRoot(root).render(
  <StrictMode>
    <TranslateProvider>
      <App />
    </TranslateProvider>
  </StrictMode>
);
