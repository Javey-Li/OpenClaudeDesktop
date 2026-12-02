import assert from "node:assert/strict";
import test from "node:test";

import { SIDEBAR_HOME_VERSION, applySidebarHomeDefault } from "../electron/sidebar-home-default.mjs";

test("an old profile gets the board home once: sidebar collapsed", () => {
  const result = applySidebarHomeDefault({ sidebarCollapsed: false, theme: "light" });
  assert.equal(result.changed, true);
  assert.equal(result.config.sidebarCollapsed, true);
  assert.equal(result.config.sidebarHomeDefault, SIDEBAR_HOME_VERSION);
  assert.equal(result.config.theme, "light");
});

test("the owner's later Show Sidebar choice is kept", () => {
  const saved = { sidebarCollapsed: false, sidebarHomeDefault: SIDEBAR_HOME_VERSION };
  const result = applySidebarHomeDefault(saved);
  assert.equal(result.changed, false);
  assert.equal(result.config, saved);
});
