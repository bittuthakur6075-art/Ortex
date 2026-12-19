import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { kitUsagePlugin } from "./scripts/kitUsage.mjs"

// Standalone admin app. Runs independently of the marketing site (its own
// origin/dev server). `base: "./"` keeps built asset paths relative so the
// dist/ can be dropped under any sub-path (e.g. /admin) when co-hosted.
export default defineConfig({
  base: "./",
  // kitUsagePlugin: how often each shared component is used, for the Owner's Components page.
  plugins: [react(), tailwindcss(), kitUsagePlugin(fileURLToPath(new URL("./src", import.meta.url)))],
  resolve: {
    // "@/…" resolves to src/ (mirrored in jsconfig.json for editor intellisense).
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    rollupOptions: {
      output: {
        // Libraries change far less often than the console, so they get their own
        // files: after a release the browser keeps them and fetches only app code.
        manualChunks(id) {
          if (!id.includes("node_modules")) return
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return "vendor-react"
          if (id.includes("@supabase")) return "vendor-supabase"
          if (id.includes("iconsax-react")) return "vendor-icons"
        },
      },
    },
  },
  server: {
    port: 5180,
  },
})
