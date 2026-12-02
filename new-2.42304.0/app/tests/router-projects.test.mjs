import assert from "node:assert/strict";
import test from "node:test";

import { buildRouterProjectIndex, projectFromRouter } from "../src/router-projects.mjs";
import { projectFor } from "../src/board-view-model.mjs";

const files = [
  { name: "Delicacy.md", text: "- L6（01a21300-6de6-7a12-b8a4-8924d4cfdcf3）\n- L8（codex/l8-delicacy-blocks）" },
  { name: "FretSense.md", text: "- L5（01a21300-3e30）\n- L3（01a212ff-a291）" },
  { name: "Neuma.md", text: "- L7（thread 01a21300-9c2e-7462-a58a-357574bfe45d）\n- L4（thread 01a21300-0f88-7e53-9108-64fee2e717f6）" },
  { name: "Obsidian.md", text: "- L1（01a212ff-2863-7920-8265-3d3f89121d54）" },
  { name: "店序.md", text: "- L2（thread 01a212ff-731a-7792-89a6-8188791804ac）" },
];

const index = buildRouterProjectIndex(files);

test("router files map thread ids to projects", () => {
  assert.equal(projectFromRouter({ threadId: "01a21300-6de6-7a12-b8a4-8924d4cfdcf3", index }), "delicacy");
  assert.equal(projectFromRouter({ threadId: "01a21300-0f88-7e53-9108-64fee2e717f6", index }), "neuma");
  assert.equal(projectFromRouter({ threadId: "01a212ff-2863-7920-8265-3d3f89121d54", index }), "obsidian");
  assert.equal(projectFromRouter({ threadId: "01a212ff-731a-7792-89a6-8188791804ac", index }), "dianxu");
  assert.equal(projectFromRouter({ threadId: "unknown", index }), "");
});

test("line names and thread ids land in the right board project", () => {
  const cases = [
    ["/Users/javeyli/Documents/Codex/2026-11-25/l8-delicacy-ps", "delicacy"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l7-neuma-psa", "neuma"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l2-pr8-psa", "personal-super-agent"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l3-psa", "personal-super-agent"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l6-psa", "personal-super-agent"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l1-p", "personal-super-agent"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l52-dianxu-review", "dianxu"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l9-mission-b7-psa-x20", "mission"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l10-dawdex-psa", "dawdex"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l4-fret", "fretsense"],
    ["/Users/javeyli/Documents/Codex/2026-11-25/l5-fret-psa", "fretsense"],
    ["/Users/javeyli/Documents/Obsidian Vault", "obsidian"],
  ];
  for (const [workspace, expected] of cases) {
    assert.equal(projectFor({ path: workspace, routerIndex: index }).id, expected, workspace);
  }
});

test("a thread id wins over a generic workspace path", () => {
  const home = "/Users/javeyli/Documents/Codex/2026-11-25/l1-p";
  assert.equal(
    projectFor({ path: home, threadId: "01a21300-6de6-7a12-b8a4-8924d4cfdcf3", routerIndex: index }).id,
    "delicacy",
  );
});

test("a project token beside the line number beats a colliding bare number", () => {
  const dianxu = buildRouterProjectIndex([
    ...files,
    { name: "店序.md", text: "- L104（phone）\n- L103（tts）" },
  ]);
  assert.equal(projectFromRouter({ title: "L104 PSA 模拟用户角色第一版", index: dianxu }), "personal-super-agent");
  assert.equal(projectFromRouter({ title: "L5 Fret 自检", index: dianxu }), "fretsense");
  assert.equal(projectFromRouter({ title: "执行 L10 DAWdex 准备工作", index: dianxu }), "dawdex");
});

test("PSA-prefixed coordinating lines still follow their router line", () => {
  assert.equal(projectFromRouter({ title: "PSA L1 早报", index }), "obsidian");
  assert.equal(projectFromRouter({ title: "PSA L6 灵感池交付", index }), "delicacy");
});
