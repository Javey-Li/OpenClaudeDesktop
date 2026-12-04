import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const app = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(app, file), "utf8");

test("the project page can leave a tagged note and shows it at once", () => {
  const page = read("src/source-board-page.jsx");
  assert.match(page, /给这个项目的总管留句话/);
  assert.match(page, /loadNotesRef\.current\?\.\(project\.id\)/);
  assert.match(page, /leaveNote\?\.\(\{ projectId: project\.id, projectName: project\.name, text: value \}\)/);
  assert.match(page, /result\.note\) setNotes\(\(previous\) => \[result\.note, \.\.\.previous\]\)/);
  const main = read("electron/main.cjs");
  assert.match(main, /case "board-note"/);
  assert.match(main, /case "board-notes"/);
  assert.match(main, /projectNotes: \[\]/);
});

test("Codex failures are plain language and the title is not the raw URL", () => {
  const page = read("src/source-board-page.jsx");
  assert.match(page, /没打开 Codex。确认它装在这台 Mac 上，再试一次。/);
  assert.match(page, /title="在 Codex 中打开这条线"/);
  assert.doesNotMatch(page, /title=\{codexHref\}/);
  const main = read("src/main.jsx");
  assert.match(main, /url\.startsWith\("codex:"\)/);
});

test("show-sidebar is available on today, project and line", () => {
  const page = read("src/source-board-page.jsx");
  assert.ok((page.match(/>显示边栏<\/SourceSettingsButton>/g) ?? []).length >= 2);
  assert.ok((page.match(/>显示边栏<\/button>/g) ?? []).length >= 1);
});
