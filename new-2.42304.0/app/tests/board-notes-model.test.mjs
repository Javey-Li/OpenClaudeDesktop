import assert from "node:assert/strict";
import test from "node:test";

import { addProjectNote, normalizeProjectNote, projectNotesFor } from "../src/board-notes-model.mjs";

test("a project note carries its project tag and time", () => {
  const result = normalizeProjectNote({ projectId: "fretsense", projectName: "FretSense", text: "  先修第 51 页  " }, { id: "n1", now: "2026-12-03T01:00:00.000Z" });
  assert.equal(result.ok, true);
  assert.deepEqual(result.note, { id: "n1", projectId: "fretsense", projectName: "FretSense", text: "先修第 51 页", at: "2026-12-03T01:00:00.000Z" });
});

test("empty notes are refused", () => {
  assert.equal(normalizeProjectNote({ projectId: "fretsense", text: "   " }).ok, false);
  assert.equal(normalizeProjectNote({ text: "hi" }).ok, false);
});

test("new notes come first, stay capped and filter by project", () => {
  const notes = [
    { id: "old", projectId: "fretsense", text: "old", at: "2026-12-01T00:00:00.000Z" },
    { id: "other", projectId: "dawdex", text: "other", at: "2026-12-02T00:00:00.000Z" },
  ];
  const added = addProjectNote(notes, { id: "new", projectId: "fretsense", text: "new", at: "2026-12-03T00:00:00.000Z" });
  assert.deepEqual(added.map((note) => note.id), ["new", "old", "other"]);
  assert.deepEqual(projectNotesFor(added, "fretsense").map((note) => note.id), ["new", "old"]);
});
