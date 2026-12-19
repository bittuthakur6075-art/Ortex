import { clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// The console's own radius, shadow and text-size names (index.css @theme), so a page's
// rounded-2xl replaces a kit piece's rounded-card instead of both landing in
// the class list and the later CSS rule winning.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ["field", "btn", "btn-sm", "btn-md", "btn-lg", "nav", "card"],
      shadow: ["card", "overlay", "overlay-lg", "menu"],
      text: ["meta", "caption", "ui", "title"],
    },
  },
})

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
