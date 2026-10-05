// One-shot codemod: replace common Tailwind gradient utility combos with
// their solid-color equivalents across the src/ tree. Safe to re-run; no-op
// on files that already have solid colors.
import fs from "node:fs";
import path from "node:path";

const replacements = [
  // Primary brand buttons (the most-used pattern)
  ["bg-gradient-to-r from-blue-600 to-blue-500", "bg-blue-600"],
  ["hover:from-blue-700 hover:to-blue-600", "hover:bg-blue-700"],
  // Other color buttons
  ["bg-gradient-to-r from-emerald-600 to-emerald-500", "bg-emerald-600"],
  ["hover:from-emerald-700 hover:to-emerald-600", "hover:bg-emerald-700"],
  ["bg-gradient-to-r from-red-600 to-red-500", "bg-red-600"],
  ["hover:from-red-700 hover:to-red-600", "hover:bg-red-700"],
  ["bg-gradient-to-r from-rose-500 to-orange-500", "bg-rose-500"],
  // Product image thumbnails
  ["bg-gradient-to-br from-slate-50 to-white dark:from-slate-700 dark:to-slate-600", "bg-slate-50 dark:bg-slate-700"],
  ["bg-gradient-to-br from-slate-50 to-white dark:from-slate-600 dark:to-slate-500", "bg-slate-50 dark:bg-slate-600"],
  // Small colored circle indicators
  ["bg-gradient-to-br from-red-400 to-red-600", "bg-red-500"],
  ["bg-gradient-to-br from-amber-300 to-amber-500", "bg-amber-400"],
  ["bg-gradient-to-br from-emerald-400 to-emerald-600", "bg-emerald-500"],
  ["bg-gradient-to-br from-blue-500 to-blue-600", "bg-blue-600"],
  ["bg-gradient-to-br from-blue-400 to-blue-600", "bg-blue-500"],
  ["bg-gradient-to-br from-amber-400 to-amber-600", "bg-amber-500"],
  ["bg-gradient-to-br from-purple-400 to-purple-600", "bg-purple-500"],
];

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(tsx|astro|ts)$/.test(name)) out.push(full);
  }
  return out;
}

const files = walk("src");
let editedFiles = 0;
let totalReplacements = 0;

for (const f of files) {
  let src = fs.readFileSync(f, "utf8");
  const before = src;
  let localReplacements = 0;
  for (const [from, to] of replacements) {
    const parts = src.split(from);
    if (parts.length > 1) {
      localReplacements += parts.length - 1;
      src = parts.join(to);
    }
  }
  if (src !== before) {
    fs.writeFileSync(f, src, "utf8");
    console.log("  edited:", f.replace(/\\/g, "/"), "—", localReplacements, "replacement(s)");
    totalReplacements += localReplacements;
    editedFiles += 1;
  }
}

console.log("");
console.log("Total:", editedFiles, "files edited,", totalReplacements, "gradient classes replaced.");
