import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { kitUsagePlugin } from "./scripts/kitUsage.mjs"
import { slimIconsPlugin } from "./scripts/slimIcons.mjs"

// Standalone admin app at the root of its own origin (ortex-admin.vercel.app). `base` must
// stay "/": with relative paths a page two levels deep (/enquiries/<id>) asks for
// /enquiries/assets/... after a refresh, gets index.html back, and is blank.
export default defineConfig({
  base: "/",
  // slimIconsPlugin: drops the icon styles the console never shows.
  // kitUsagePlugin: how often each shared component is used, for the Owner's Components page.
  plugins: [react(), tailwindcss(), slimIconsPlugin(), kitUsagePlugin(fileURLToPath(new URL("./src", import.meta.url)))],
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
