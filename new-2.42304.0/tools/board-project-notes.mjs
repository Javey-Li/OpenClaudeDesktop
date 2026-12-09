#!/usr/bin/env node
// Read-only: print the board's project notes for the manager line.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import {fileURLToPath} from "node:url";

const DEFAULT_FILE = path.join(os.homedir(), "Library/Application Support/OpenClaude Desktop/preferences.json");
const text = (value) => (typeof value === "string" ? value.trim() : "");

export function resolvePreferencesFile({ file = "", data = "", env = process.env, home = os.homedir() } = {}) {
  if (text(file)) return path.resolve(file);
  const root = text(data) || text(env.CODE_DESKTOP_DATA);
  if (root) return path.resolve(root.replace(/^~(?=$|\/)/, home), "preferences.json");
  return path.join(home, "Library/Application Support/OpenClaude Desktop/preferences.json");
}

export function formatProjectNotes(notes = [], { project = "", now = new Date() } = {}) {
  const filter = text(project).toLowerCase();
  const rows = (Array.isArray(notes) ? notes : [])
    .filter((note) => note && text(note.projectId) && text(note.text))
    .filter((note) => !filter || text(note.projectId).toLowerCase() === filter || text(note.projectName).toLowerCase() === filter)
    .sort((left, right) => Date.parse(right.at ?? "") - Date.parse(left.at ?? ""));
  if (!rows.length) return "没有留言。\n";

  const groups = new Map();
  for (const note of rows) {
    const id = text(note.projectId);
    if (!groups.has(id)) groups.set(id, { id, name: text(note.projectName) || id, notes: [] });
    groups.get(id).notes.push(note);
  }
  const ordered = [...groups.values()].sort((left, right) =>
    Date.parse(right.notes[0]?.at ?? "") - Date.parse(left.notes[0]?.at ?? "") || left.name.localeCompare(right.name));
  const stamp = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(now);
  const lines = [`总看板留言 · ${stamp}`, `共 ${ordered.length} 个项目 · ${rows.length} 条`, ""];
  for (const group of ordered) {
    lines.push(`${group.name} · ${group.id}`);
    for (const note of group.notes) {
      const at = new Date(note.at ?? "");
      const when = Number.isFinite(at.getTime())
        ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short" }).format(at)
        : text(note.at) || "时间未知";
      const body = text(note.text).replace(/\s*\n\s*/g, " / ");
      lines.push(`  ${when}  ${body}`);
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function readConfig(file) {
  const raw = fs.readFileSync(file, "utf8");
  const config = JSON.parse(raw);
  return config && typeof config === "object" ? config : {};
}

export function parseArgs(argv = []) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--help" || token === "-h") { args.help = true; continue; }
    if (token === "--json") { args.json = true; continue; }
    if (token === "--file" || token === "--data" || token === "--project") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`${token} 缺少值`);
      args[token.slice(2)] = value;
      index += 1;
      continue;
    }
    throw new Error(`不认识的参数：${token}`);
  }
  return args;
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    process.stdout.write("用法：node tools/board-project-notes.mjs [--project 项目] [--file preferences.json] [--data 数据目录] [--json]\n");
    return;
  }
  const file = resolvePreferencesFile(args);
  if (!fs.existsSync(file)) throw new Error(`没找到 ${file}`);
  const config = readConfig(file);
  const notes = config.projectNotes ?? [];
  if (args.json) {
    const filtered = notes.filter((note) => !args.project || [note.projectId, note.projectName].some((value) => text(value).toLowerCase() === args.project.toLowerCase()));
    process.stdout.write(`${JSON.stringify({ file, count: filtered.length, notes: filtered }, null, 2)}\n`);
    return;
  }
  process.stdout.write(formatProjectNotes(notes, { project: args.project }));
}

const entry = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entry === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { process.stderr.write(`${error.message}\n`); process.exitCode = 1; }
}
