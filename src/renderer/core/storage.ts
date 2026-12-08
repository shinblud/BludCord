// Discord retire window.localStorage après son chargement : on garde la référence dès l'injection.
const LS: Storage | null = (() => { try { return window.localStorage; } catch { return null; } })();
const KEY = "bludcord:settings";

let cache: { enabled: Record<string, boolean> } | null = null;

function load() {
    if (cache) return cache;
    try { cache = JSON.parse(LS?.getItem(KEY) || "{}"); } catch { cache = null; }
    if (!cache || typeof cache !== "object") cache = { enabled: {} };
    if (!cache.enabled) cache.enabled = {};
    return cache;
}

function save() {
    try { LS?.setItem(KEY, JSON.stringify(cache)); } catch {}
}

export function isEnabled(id: string, def: boolean): boolean {
    const v = load().enabled[id];
    return v === undefined ? def : v;
}

// Stockage libre pour les plugins perso (une clé par plugin).
export function getData<T>(key: string, def: T): T {
    try { const raw = LS?.getItem("bludcord:data:" + key); return raw == null ? def : JSON.parse(raw); } catch { return def; }
}
export function setData(key: string, value: unknown) {
    try { LS?.setItem("bludcord:data:" + key, JSON.stringify(value)); } catch {}
}

export function setEnabled(id: string, v: boolean) {
    load().enabled[id] = v;
    save();
}
