import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  const resolvedApiBase =
    process.env.VITE_API_BASE_URL ||
    process.env.REACT_APP_API_BASE_URL ||
    process.env.API_BASE_URL ||
    env.VITE_API_BASE_URL ||
    env.REACT_APP_API_BASE_URL ||
    env.API_BASE_URL ||
    "http://127.0.0.1:8000";

  const host = process.env.HOST || "127.0.0.1";
  const port = Number(process.env.PORT || 5173);

  return {
    plugins: [react()],
    define: {
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(resolvedApiBase),
    },
    server: {
      host,
      port,
      strictPort: Boolean(process.env.PORT),
    },
    preview: {
      host,
      port,
      strictPort: Boolean(process.env.PORT),
    },
  };
});
