import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function offlineServiceWorker() {
  const setFiles = readdirSync(path.resolve(__dirname, "public/sets"))
    .filter((file) => file.endsWith(".json"))
    .map((file) => `/sets/${file}`);

  return {
    name: "offline-service-worker",
    apply: "build",
    generateBundle(_, bundle) {
      const appFiles = Object.keys(bundle)
        .filter(
          (file) =>
            /\.(js|css|woff2|svg)$/.test(file) &&
            !/PdfChartViewer-|pdf\.worker/.test(file),
        )
        .map((file) => `/${file}`);
      const precacheFiles = [
        "/",
        "/index.html",
        "/songs.json",
        "/favicon.svg",
        "/icons.svg",
        "/manifest.webmanifest",
        ...setFiles,
        ...appFiles,
      ];
      const source = `
const CACHE_NAME = "fortyfive-shell-v1";
const PRECACHE_FILES = ${JSON.stringify(precacheFiles)};

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("fortyfive-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/lyric-sheets/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(new URL("/index.html", self.location.origin).href),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === "basic") {
          const responseCopy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, responseCopy));
        }
        return response;
      });
    }),
  );
});
`;
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlineServiceWorker()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
