import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// The API is proxied so auth cookies stay first-party in development and preview.
const proxy = { "/api": { target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:8000", changeOrigin: true } };

/** The production security headers (deploy/security-headers.conf), so `npm run preview` enforces the same CSP. */
function productionHeaders(): Record<string, string> {
  const conf = readFileSync(new URL("../deploy/security-headers.conf", import.meta.url), "utf8");
  return Object.fromEntries([...conf.matchAll(/^add_header ([\w-]+) "([^"]+)"/gm)].map((m) => [m[1], m[2]]));
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy },
  // `npm run build && npm run preview` serves the production build, the only place the
  // service worker (installable app, offline shell) is active.
  preview: { port: 4173, proxy, headers: productionHeaders() },
});
