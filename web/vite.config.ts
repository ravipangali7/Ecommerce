import path from "path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import { componentTagger } from "lovable-tagger";
import { chatWithLeadProxyPlugin } from "./vite-plugins/chatwithleadProxy";
import { firebaseMessagingSwPlugin } from "./vite-plugins/firebaseMessagingSw";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const chatWithLeadApiKey = env.CHATWITHLEAD_API_KEY ?? "";
  const chatWithLeadClientId = env.CHATWITHLEAD_CLIENT_ID ?? "";
  const chatWithLeadConfigured = Boolean(chatWithLeadApiKey.trim() && chatWithLeadClientId.trim());
  const cwlToggle = env.VITE_CHATWITHLEAD_WIDGET;
  /** Explicit "0" hides; explicit "1" shows; omitted → show when both server env secrets are set. */
  const chatWithLeadUiEnabled =
    cwlToggle === "0" ? false : cwlToggle === "1" ? true : chatWithLeadConfigured;

  return {
    define: {
      __CHATWITHLEAD_WIDGET__: JSON.stringify(chatWithLeadUiEnabled),
    },
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
      proxy: {
        "/api": {
          target: "http://127.0.0.1:8000",
          changeOrigin: true,
        },
      },
    },
    plugins: [
      firebaseMessagingSwPlugin(env),
      react(),
      mode === "development" && componentTagger(),
      chatWithLeadProxyPlugin({ apiKey: chatWithLeadApiKey, clientId: chatWithLeadClientId }),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
    },
  };
});
