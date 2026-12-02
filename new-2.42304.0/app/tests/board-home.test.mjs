import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const app = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(app, file), "utf8");

test("a Code window with no restored session lands on the board", () => {
  const main = read("src/main.jsx");
  assert.match(main, /!currentRef\.current && modeRef\.current === 'code'\) setSection\('board'\)/);
});

test("the line detail offers the Codex deep link", () => {
  const page = read("src/source-board-page.jsx");
  assert.match(page, /打开这条线/);
  assert.match(page, /codexThreadHref\(line\.threadId, line\.source\)/);
});

test("the sidebar can be brought back from Settings", () => {
  const settings = read("src/source-settings.jsx");
  assert.match(settings, /Show sidebar/);
  assert.match(settings, /save\('sidebarCollapsed',!value\)/);
  const page = read("src/source-board-page.jsx");
  assert.match(page, /显示边栏/);
  assert.match(page, /onExpandSidebar/);
  const main = read("electron/main.cjs");
  assert.match(main, /sidebarCollapsed: true/);
  assert.match(main, /"codex:"/);
});
