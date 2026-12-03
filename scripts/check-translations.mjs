#!/usr/bin/env node
/**
 * Every t("…") with no Spanish yet, and Spanish whose {fill-ins} don't match
 * the English. See src/lib/i18n/index.ts.
 *
 *   node scripts/check-translations.mjs            report, exit 1 on a problem
 *   node scripts/check-translations.mjs --unused   also list Spanish no t("…") uses
 *
 * It reads t("…"), translate(lang, "…"), translator(lang)("…") and
 * t(cond ? "…" : "…") with plain string literals. A t(`…${x}…`) is reported:
 * fill-ins go in {name} so the sentence can be looked up.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const DICT_DIR = path.join(SRC, "lib", "i18n", "es");

/** Read a dictionary file's object literal: "English": "Spanish" pairs */
function readDict(file) {
  const text = fs.readFileSync(file, "utf8");
  const out = new Map();
  const pair = /(?:^|[\s{,])("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_$][\w$]*)\s*:\s*\n?\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)\s*,/g;
  const body = text.slice(text.indexOf("{", text.indexOf("Record<string, string>")));
  for (const m of body.matchAll(pair)) {
    const key = unquote(m[1]);
    const value = unquote(m[2]);
    if (out.has(key) && out.get(key) !== value) out.set(key + "\u0000dup", value);
    out.set(key, value);
  }
  return out;
}

function unquote(lit) {
  if (/^[A-Za-z_$]/.test(lit)) return lit;
  const q = lit[0];
  const inner = lit.slice(1, -1);
  if (q === "`") return inner;
  return JSON.parse(q === '"' ? lit : `"${inner.replace(/\\'/g, "'").replace(/"/g, '\\"')}"`);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

const STR = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`;
// t("…"), t('…'), translate(x, "…"), and both arms of t(c ? "…" : "…")
const COND = String.raw`[^()\n]{1,80}?\?\s*(${STR})\s*:\s*(${STR})`;
const CALLS = [
  new RegExp(String.raw`(?<![\w$.])t\(\s*(${STR})`, "g"),
  new RegExp(String.raw`(?<![\w$.])t\(\s*${COND}`, "g"),
  new RegExp(String.raw`(?<![\w$.])translate\(\s*[\w$.]+\s*,\s*(${STR})`, "g"),
  new RegExp(String.raw`(?<![\w$.])translate\(\s*[\w$.]+\s*,\s*${COND}`, "g"),
  new RegExp(String.raw`(?<![\w$.])translator\([^()]*\)\(\s*(${STR})`, "g"),
];

/** Comments out, line numbers kept: examples in doc comments aren't calls */
function code(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
    .replace(/^(\s*)\/\/.*$/gm, (c, lead) => lead + " ".repeat(c.length - lead.length));
}
const TEMPLATE_CALL = /(?<![\w$.])t\(\s*`[^`]*\$\{/g;

const dict = new Map();
const dupes = [];
for (const f of fs.readdirSync(DICT_DIR)) {
  if (!f.endsWith(".ts") || f === "index.ts") continue;
  for (const [k, v] of readDict(path.join(DICT_DIR, f))) {
    if (k.endsWith("\u0000dup")) {
      dupes.push(`${f}: "${k.slice(0, -4)}" twice with different Spanish`);
      continue;
    }
    if (dict.has(k) && dict.get(k).value !== v) dupes.push(`"${k}" is "${dict.get(k).value}" in ${dict.get(k).file} but "${v}" in ${f}`);
    dict.set(k, { value: v, file: f });
  }
}

const used = new Set();
const missing = [];
const templated = [];
const fills = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const badFills = [];

for (const file of walk(SRC)) {
  if (file.startsWith(DICT_DIR)) continue;
  const text = code(fs.readFileSync(file, "utf8"));
  if (!/\b(t|translate|translator)\(/.test(text)) continue;
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  for (const re of CALLS) {
    for (const m of text.matchAll(re)) {
      for (const lit of m.slice(1).filter(Boolean)) {
        const en = unquote(lit);
        used.add(en);
        const line = text.slice(0, m.index).split("\n").length;
        const hit = dict.get(en);
        if (!hit) missing.push(`${rel}:${line}  ${JSON.stringify(en)}`);
        else if (fills(en) !== fills(hit.value)) badFills.push(`${rel}:${line}  ${JSON.stringify(en)} → ${JSON.stringify(hit.value)}`);
      }
    }
  }
  for (const m of text.matchAll(TEMPLATE_CALL)) {
    templated.push(`${rel}:${text.slice(0, m.index).split("\n").length}`);
  }
}

const show = (title, list) => {
  if (!list.length) return;
  console.log(`\n${title} (${list.length})`);
  for (const l of [...new Set(list)]) console.log("  " + l);
};
show("No Spanish yet", missing);
show("Fill-ins differ between English and Spanish", badFills);
show("t(`…${…}…`): use {fill-ins} so the sentence can be looked up", templated);
show("Same English, different Spanish", dupes);
if (process.argv.includes("--unused")) {
  show("Spanish no t(\"…\") uses", [...dict.keys()].filter((k) => !used.has(k)).map((k) => `${dict.get(k).file}  ${JSON.stringify(k)}`));
}
const problems = new Set(missing).size + badFills.length + templated.length + dupes.length;
console.log(`\n${dict.size} Spanish sentences, ${used.size} used in code, ${problems} problem${problems === 1 ? "" : "s"}.`);
process.exit(problems ? 1 : 0);
