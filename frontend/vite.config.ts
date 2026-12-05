import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, "");
  const apiTarget = env.VITE_API_PROXY_TARGET ?? "http://localhost:5000";
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      // Same-origin in dev: the refresh-token cookie and API calls need no CORS.
      proxy: { "/api": { target: apiTarget, changeOrigin: false } },
    },
    build: {
      outDir: "dist",
      sourcemap: true,
      rolldownOptions: {
        output: {
          // Long-lived vendor chunks: app updates do not force phones to re-download React or Zod.
          codeSplitting: {
            groups: [
              { name: "react", test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
              { name: "data", test: /node_modules[\\/](@tanstack|axios|zod)[\\/]/ },
              { name: "icons", test: /node_modules[\\/]lucide-react[\\/]/ },
            ],
          },
        },
      },
    },
  };
});
