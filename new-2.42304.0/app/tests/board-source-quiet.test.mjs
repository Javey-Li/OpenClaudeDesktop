import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const app = path.resolve(import.meta.dirname, "..");

test("a disconnected source is a quiet line, not a red warning", () => {
  const jsx = fs.readFileSync(path.join(app, "src/source-board-page.jsx"), "utf8");
  const css = fs.readFileSync(path.join(app, "src/board-levels.css"), "utf8");
  assert.match(jsx, /data-quiet/);
  assert.doesNotMatch(jsx, /data-down/);
  assert.doesNotMatch(css, /\.psl-report-sources\[data-down\]/);
  assert.match(css, /\.psl-report-sources\[data-quiet\][^{]*\{[^}]*var\(--psb-faint\)/);
});
