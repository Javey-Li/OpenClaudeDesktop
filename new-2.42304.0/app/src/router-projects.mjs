// Map a Codex thread or line to a board project.
//
// The routers/*.md files in the PSA governance folder name the thread ids and
// line names for each project. That is the owner's current source of truth for
// "which line belongs to which project"; path guessing alone misses line names
// such as l8-delicacy-ps or l2-pr8-psa.
import fs from "node:fs/promises";
import path from "node:path";

const ALIASES = Object.freeze({
  Delicacy: "delicacy",
  FretSense: "fretsense",
  Neuma: "neuma",
  Obsidian: "obsidian",
  店序: "dianxu",
  GuitarOS: "guitaros",
  mission: "mission",
  DAWdex: "dawdex",
  "personal-super-agent": "personal-super-agent",
});

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const SHORT_UUID = /\b([0-9a-f]{8}-[0-9a-f]{4})\b/gi;
const LINE = /\b(L\d{1,4})\b/g;
const LINE_NAMED = /\bL\d{1,4}\b\s*[-·:：]?\s*(PSA|FretSense|Fret\s*Sense|Fret|Delicacy|Neuma|Obsidian|GuitarOS|Guitar\s*OS|GuitarBrain|DAWdex|Mission|店序)\b/i;

const NAMED = Object.freeze([
  [/\bFretSense\b|\bFret\s*Sense\b|\bFret\b/i, "fretsense"],
  [/\bDelicacy\b/i, "delicacy"],
  [/\bNeuma\b/i, "neuma"],
  [/\bObsidian\b/i, "obsidian"],
  [/\bGuitarOS\b|\bGuitar\s*OS\b|\bGuitarBrain\b/i, "guitaros"],
  [/\bDAWdex\b/i, "dawdex"],
  [/\bMission\b/i, "mission"],
  [/店序/, "dianxu"],
]);
const PSA_PATH = /personal-super-agent|\bOpenClaudeDesktop\b|\bOpenClaude Desktop\b/i;

const text = (value) => (typeof value === "string" ? value.trim() : "");

export function buildRouterProjectIndex(files = []) {
  const threads = [];
  const lines = new Map();
  for (const file of files) {
    const projectId = ALIASES[path.basename(text(file?.name), ".md")];
    if (!projectId) continue;
    const body = text(file?.text);
    for (const match of body.matchAll(UUID)) threads.push({ prefix: match[0].toLowerCase(), projectId });
    for (const match of body.matchAll(SHORT_UUID)) threads.push({ prefix: match[1].toLowerCase(), projectId });
    for (const match of body.matchAll(LINE)) {
      const line = match[1];
      if (!lines.has(line)) lines.set(line, new Set());
      lines.get(line).add(projectId);
    }
  }
  threads.sort((left, right) => right.prefix.length - left.prefix.length);
  return { threads, lines };
}

export async function readRouterProjectIndex(dir) {
  if (!dir) return buildRouterProjectIndex([]);
  let names;
  try {
    names = await fs.readdir(dir);
  } catch {
    return buildRouterProjectIndex([]);
  }
  const files = [];
  for (const name of names) {
    if (!name.endsWith(".md")) continue;
    try {
      files.push({ name, text: await fs.readFile(path.join(dir, name), "utf8") });
    } catch {
      /* a router file left during the read */
    }
  }
  return buildRouterProjectIndex(files);
}

export function projectFromRouter({ threadId = "", title = "", path: workspace = "", index } = {}) {
  const id = text(threadId).toLowerCase();
  if (id && index?.threads?.length) {
    const hit = index.threads.find((entry) => id.startsWith(entry.prefix));
    if (hit) return hit.projectId;
  }
  // A line number is scoped to one project in its router file, but the same
  // number can mean different work elsewhere ("L104 PSA…" vs 店序 L104). The
  // project token written next to the line number wins over the bare number.
  const lineNamed = LINE_NAMED.exec(text(title));
  if (lineNamed) {
    const name = lineNamed[1].toLowerCase().replace(/\s+/g, "");
    if (name === "psa") return "personal-super-agent";
    for (const [pattern, projectId] of NAMED) {
      if (pattern.test(lineNamed[1])) return projectId;
    }
  }
  const heading = text(title);
  for (const [pattern, projectId] of NAMED) {
    if (pattern.test(heading)) return projectId;
  }
  const hay = `${heading} ${text(workspace)}`;
  for (const match of hay.matchAll(LINE)) {
    const owners = index?.lines?.get(match[1]);
    if (owners?.size === 1) return [...owners][0];
  }
  // A governance path says PSA even when the title only names a line number.
  // Titles such as "PSA L6 …" name the coordinating line, not the product.
  if (PSA_PATH.test(text(workspace))) return "personal-super-agent";
  return "";
}
