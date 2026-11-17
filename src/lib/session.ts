const KEY = "agentcart_session";
export function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  const fromUrl = new URLSearchParams(window.location.search).get("session");
  if (fromUrl && /^[\w-]{4,64}$/.test(fromUrl)) { localStorage.setItem(KEY, fromUrl); return fromUrl; }
  let id = localStorage.getItem(KEY);
  if (!id) { id = `s_${crypto.randomUUID().slice(0, 12)}`; localStorage.setItem(KEY, id); }
  return id;
}
