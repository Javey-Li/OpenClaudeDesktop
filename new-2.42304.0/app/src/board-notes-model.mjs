const text = (value) => (typeof value === "string" ? value.trim() : "");
export const MAX_PROJECT_NOTE = 4000;
export const MAX_PROJECT_NOTES = 200;

export function normalizeProjectNote(input = {}, { id = "", now = "" } = {}) {
  const projectId = text(input.projectId);
  const value = text(input.text);
  if (!projectId) return { ok: false, reason: "缺项目。" };
  if (!value) return { ok: false, reason: "先写点什么。" };
  if (value.length > MAX_PROJECT_NOTE) return { ok: false, reason: "这句话太长了。" };
  return {
    ok: true,
    note: {
      id: text(id) || globalThis.crypto?.randomUUID?.() || `${Date.now()}`,
      projectId,
      projectName: text(input.projectName) || projectId,
      text: value,
      at: text(now) || new Date().toISOString(),
    },
  };
}

export function addProjectNote(notes = [], note) {
  if (!note?.id) return notes;
  return [note, ...notes.filter((entry) => entry?.id !== note.id)].slice(0, MAX_PROJECT_NOTES);
}

export function projectNotesFor(notes = [], projectId, limit = 12) {
  const id = text(projectId);
  if (!id) return [];
  return notes
    .filter((note) => note?.projectId === id)
    .sort((left, right) => Date.parse(right.at ?? "") - Date.parse(left.at ?? ""))
    .slice(0, limit);
}
