// A Codex line opens in the Codex app through its own deep link. Other board
// sources (T3, superagent) have thread ids too, but they are not Codex threads.
export function codexThreadHref(threadId, source = "codex") {
  const id = typeof threadId === "string" ? threadId.trim() : "";
  if (!id || source !== "codex") return "";
  return `codex://threads/${encodeURIComponent(id)}`;
}
