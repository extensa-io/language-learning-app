import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { msw } from "msw/vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const API_PORT = 3001;

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // Dev server only. Builds never get the plugin, so a build that keeps the
    // development mock branch fails to resolve virtual:msw instead of shipping mocks.
    ...(command === "serve" ? [msw()] : []),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      manifest: {
        name: "Parlot",
        short_name: "Parlot",
        description: "Learn languages with spaced repetition and real content.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: "#1F9D55",
        background_color: "#FFFFFF",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // App shell only: built static assets. No runtime caching, so API responses are never cached.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Supported languages need only Latin font subsets; other subsets still load on demand.
        globIgnores: [
          "**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2",
        ],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
      },
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": `http://localhost:${String(API_PORT)}` },
  },
  build: { outDir: "dist" },
  test: {
    name: "web",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test/setup.ts"],
  },
}));
