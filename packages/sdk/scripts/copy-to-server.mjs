import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "..", "dist");
const dest = path.resolve(here, "..", "..", "..", "apps", "server", "public", "sdk");
if (!fs.existsSync(src)) {
  console.error(`[voctica-sdk] dist not found at ${src}; run the build first`);
  process.exit(0);
}
fs.mkdirSync(dest, { recursive: true });
for (const f of fs.readdirSync(src)) {
  if (f.endsWith(".js") || f.endsWith(".js.map")) {
    fs.copyFileSync(path.join(src, f), path.join(dest, f));
  }
}
console.log(`[voctica-sdk] copied bundle to ${dest}`);
