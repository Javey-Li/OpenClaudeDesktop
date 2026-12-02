// One-time home-page default: an existing profile that has never seen this
// version starts with the sidebar collapsed and the board in front. After the
// first save the owner's own choice wins, so View > Show Sidebar or the
// Settings row keeps the sidebar open on later launches.
export const SIDEBAR_HOME_VERSION = 1;

export function applySidebarHomeDefault(config = {}) {
  if (config?.sidebarHomeDefault === SIDEBAR_HOME_VERSION) return { config, changed: false };
  return {
    config: { ...config, sidebarCollapsed: true, sidebarHomeDefault: SIDEBAR_HOME_VERSION },
    changed: true,
  };
}
