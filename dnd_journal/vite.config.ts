import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { diceBoxGlow } from "./vite.diceGlow.mjs";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [diceBoxGlow(), react()],
  optimizeDeps: {
    // Keep the virtual dice renderer and the glow layer on the same Babylon modules in dev.
    exclude: ["@3d-dice/dice-box", "@babylonjs/core", "@babylonjs/materials"],
  },
  build: {
    rollupOptions: {
      input: { journal: "index.html", diceTray: "dice-tray.html" },
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
