import assert from "node:assert/strict";
import test from "node:test";

import { codexThreadHref } from "../src/board-open-model.mjs";

test("a Codex thread opens through codex://threads/<id>", () => {
  assert.equal(codexThreadHref("01a21302-49ad-7430-8321-dc4ad8a7b197"), "codex://threads/01a21302-49ad-7430-8321-dc4ad8a7b197");
  assert.equal(codexThreadHref("  thread id  "), "codex://threads/thread%20id");
});

test("other sources and empty ids have no Codex link", () => {
  assert.equal(codexThreadHref("01a21302-49ad-7430-8321-dc4ad8a7b197", "t3"), "");
  assert.equal(codexThreadHref("", "codex"), "");
  assert.equal(codexThreadHref(null), "");
});
