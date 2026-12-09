import assert from "node:assert/strict";
import test from "node:test";

import { formatProjectNotes, resolvePreferencesFile } from "./board-project-notes.mjs";

test("preferences path follows file, data dir and default", () => {
  assert.equal(resolvePreferencesFile({ file: "/tmp/a.json" }), "/tmp/a.json");
  assert.equal(resolvePreferencesFile({ data: "/tmp/profile" }), "/tmp/profile/preferences.json");
  assert.equal(resolvePreferencesFile({ env: { CODE_DESKTOP_DATA: "/tmp/env-profile" } }), "/tmp/env-profile/preferences.json");
  assert.match(resolvePreferencesFile({ home: "/Users/example" }), /Library\/Application Support\/OpenClaude Desktop\/preferences\.json$/);
});

test("notes print by project, newest first, and can filter by id or name", () => {
  const notes = [
    { id: "1", projectId: "fretsense", projectName: "FretSense", text: "旧的", at: "2026-12-03T01:00:00.000Z" },
    { id: "2", projectId: "fretsense", projectName: "FretSense", text: "新的", at: "2026-12-04T01:00:00.000Z" },
    { id: "3", projectId: "dawdex", projectName: "DAWdex", text: "另一条", at: "2026-12-03T02:00:00.000Z" },
  ];
  const all = formatProjectNotes(notes, { now: new Date("2026-12-04T03:00:00Z") });
  assert.match(all, /FretSense · fretsense/);
  assert.ok(all.indexOf("新的") < all.indexOf("旧的"));
  assert.match(all, /DAWdex · dawdex/);
  const filtered = formatProjectNotes(notes, { project: "FretSense" });
  assert.doesNotMatch(filtered, /DAWdex/);
  assert.match(filtered, /新的/);
});
