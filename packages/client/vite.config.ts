import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/**
 * Lista todos os arquivos do build em precache.json: o service worker baixa
 * tudo de uma vez na instalação, e o jogo abre inteiro mesmo sem internet
 * (inclusive as partes que o navegador só carrega ao começar a partida).
 */
const precacheList = (): Plugin => ({
  name: "mare-precache-list",
  apply: "build",
  generateBundle(_options, bundle) {
    const files = Object.keys(bundle).map((file) => `./${file}`);
    this.emitFile({ type: "asset", fileName: "precache.json", source: JSON.stringify(files) });
  }
});

export default defineConfig({
  // Caminhos relativos: o mesmo build serve para web, Capacitor e Tauri.
  base: "./",
  plugins: [react(), precacheList()]
});
