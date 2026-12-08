import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Caminhos relativos: o mesmo build serve para web, Capacitor e Tauri.
  base: "./",
  plugins: [react()]
});
