import "@fontsource/im-fell-english/400.css";
import "@fontsource/im-fell-english/400-italic.css";
import "@fontsource/silkscreen/400.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { detectLocale, TranslateProvider } from "./i18n/i18n.tsx";

const root = document.getElementById("root");
if (root === null) throw new Error("Elemento #root não encontrado");

const locale = detectLocale(navigator.language);
document.documentElement.lang = locale;

createRoot(root).render(
  <StrictMode>
    <TranslateProvider locale={locale}>
      <App />
    </TranslateProvider>
  </StrictMode>
);
