import assert from "node:assert/strict";
import test from "node:test";

import { codexReferenceNow, codexStatusFor } from "../electron/board-aggregator.mjs";

const MINUTE = 60_000;

test("the board clock follows the newest session when the system clock is behind", () => {
  const system = Date.parse("2026-11-20T00:00:00Z");
  const session = Date.parse("2026-12-01T16:25:00Z");
  assert.equal(codexReferenceNow(system, [session]), session);
  assert.equal(codexReferenceNow(system, []), system);
});

test("open turns run, idle open turns become suspected", () => {
  assert.equal(codexStatusFor({ openTurn: true, idleFor: 5 * MINUTE }), "running");
  assert.equal(codexStatusFor({ openTurn: true, idleFor: 40 * MINUTE }), "suspected");
});

test("a turn that just completed counts as running; an older one is done", () => {
  assert.equal(codexStatusFor({ openTurn: false, lastCompleted: 10, lastAborted: 0, idleFor: 5 * MINUTE }), "running");
  assert.equal(codexStatusFor({ openTurn: false, lastCompleted: 10, lastAborted: 0, idleFor: 40 * MINUTE }), "done");
});

test("an aborted turn stays stuck", () => {
  assert.equal(codexStatusFor({ openTurn: false, lastCompleted: 10, lastAborted: 20, idleFor: 5 * MINUTE }), "stuck");
});
