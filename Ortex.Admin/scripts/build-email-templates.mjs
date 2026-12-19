// Writes supabase/templates/magic-link.html from resetCodeEmail() in
// supabase/functions/_shared/emails.ts, so the Supabase Auth template and the
// functions' emails share one design. `npm run build:emails` writes it;
// `--check` only fails when the file is out of step. Then `npm run push:emails`
// (or paste the file into Authentication -> Emails -> Magic Link).
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))
const { resetCodeEmail } = await import(pathToFileURL(root + "supabase/functions/_shared/emails.ts").href)
const target = root + "supabase/templates/magic-link.html"
const old = readFileSync(target, "utf8")
// The doctype stays first (a comment before it puts browsers in quirks mode),
// then the file's own header comment (subject line, how to push), then the email.
const header = old.match(/<!--[\s\S]*?-->/)?.[0] || ""
const body = resetCodeEmail({ token: "{{ .Token }}", email: "{{ .Email }}" }).replace(/^<!doctype html>\n/, "")
const html = `<!doctype html>\n${header}\n${body}\n`

if (process.argv.includes("--check")) {
  if (html !== old) {
    console.error("magic-link.html is out of step with emails.ts: run npm run build:emails")
    process.exit(1)
  }
  console.log("magic-link.html is in step")
} else {
  writeFileSync(target, html)
  console.log("wrote supabase/templates/magic-link.html")
}
