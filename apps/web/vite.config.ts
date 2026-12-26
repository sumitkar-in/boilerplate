import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      "@boilerplate/contracts": resolve(
        __dirname,
        "../../packages/contracts/src",
      ),
    },
  },
  server: {
    proxy: {
      "/api": {
        // The address, not "localhost": another program on the IPv6 loopback would otherwise take the calls.
        target: process.env.VITE_API_PROXY_TARGET ?? "http://127.0.0.1:3000",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
