import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";

// Local dev convenience: also read variables from the parent Job_tracker/.env.
// Values already set in the environment (or in src/.env.local) take precedence.
// Only NEXT_PUBLIC_* values are ever exposed to the browser.
function loadParentEnv() {
  const file = path.resolve(process.cwd(), "..", ".env");
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
loadParentEnv();

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
