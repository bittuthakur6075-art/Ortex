// iconsax-react packs six drawings of every icon into one module and picks one
// at run time, so the bundler cannot drop the styles the console never shows.
// This removes their branches at build time; the bundler then drops the
// drawings. Every page load fetches the icon file, so the saving is on first open.
//
// A style outside KEPT_VARIANTS would fall back to Linear in a build:
// slimIcons.test.js fails when one is used in src/. Add it here first.

export const KEPT_VARIANTS = ["Bold", "Bulk", "Linear"]
const DROPPED = ["Broken", "Outline", "TwoTone"]

export function slimIcon(code) {
  return DROPPED.reduce((out, v) => out.replace(new RegExp(`case ['"]${v}['"]:\\s*return [^;]*;`, "g"), ""), code)
}

export function slimIconsPlugin() {
  return {
    name: "ortex-slim-icons",
    apply: "build",
    transform(code, id) {
      if (!/iconsax-react[\\/]dist[\\/]esm[\\/]/.test(id) || !code.includes("chooseVariant")) return null
      return { code: slimIcon(code), map: null }
    },
  }
}
