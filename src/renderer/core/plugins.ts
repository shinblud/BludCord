import { isEnabled, setEnabled } from "./storage";

export interface Plugin {
    id: string;
    name: string;
    description: string;
    defaultEnabled: boolean;
    /** Avertissement affiché sous la description. */
    warning?: string;
    start?(): void;
    stop?(): void;
    /** Réglages affichés sous le plugin (page Plugins) quand il est activé. */
    tool?(root: HTMLElement): void;
}

const list: Plugin[] = [];
const running = new Set<string>();

export function register(...plugins: Plugin[]) { list.push(...plugins); }
export function allPlugins() { return list; }
export function pluginEnabled(p: Plugin) { return isEnabled(p.id, p.defaultEnabled); }

function startP(p: Plugin) {
    if (running.has(p.id)) return;
    try { p.start?.(); running.add(p.id); }
    catch (e) { console.error("[BludCord] échec démarrage", p.id, e); }
}

function stopP(p: Plugin) {
    if (!running.has(p.id)) return;
    try { p.stop?.(); } catch (e) { console.error("[BludCord] échec arrêt", p.id, e); }
    running.delete(p.id);
}

export function unregister(id: string) {
    const i = list.findIndex(p => p.id === id);
    if (i < 0) return;
    stopP(list[i]);
    list.splice(i, 1);
}

export function startOne(p: Plugin) { if (pluginEnabled(p)) startP(p); }

export function startEnabled() {
    for (const p of list) if (pluginEnabled(p)) startP(p);
}

export function setPluginEnabled(p: Plugin, v: boolean) {
    setEnabled(p.id, v);
    if (v) startP(p); else stopP(p);
}
