// Plugins personnels : fichiers .js dans %APPDATA%\BludCord\plugins.
// Le script est reconnu (BludCord, module JS, BludCord+, script simple), adapté, exécuté,
// et son état (fonctionne / erreur au démarrage / problèmes pendant l'utilisation) est suivi.
import { api as discordApi, currentLocation } from "./api";
import { addChannelMenuItem, addMessageMenuItem, removeChannelMenuItem, removeMessageMenuItem, type ChannelCtx, type MessageCtx } from "./messageMenu";
import { Native } from "./native";
import { adapt, detectFormat, type PluginFormat } from "./pluginAdapter";
import { disablePluginStyles, enablePluginStyles, missingImports, registerVencordPlugin, unregisterVencordPlugin } from "./vencordCompat";
import { moduleBody } from "../../shared/tsCompile";
import { allPlugins, pluginEnabled, register, startOne, unregister, type Plugin } from "./plugins";
import { getData, setData } from "./storage";
import { confirmDialog, h, toast } from "./ui";
import { Modules, waitFor } from "./webpack";

export interface UserPluginInfo { file: string; name: string; description: string; code: string; folder?: boolean; entry?: string; files?: string[] }

export type HealthStatus = "off" | "starting" | "ok" | "start-error" | "runtime-error";
export interface Health {
    status: HealthStatus;
    format: PluginFormat;
    startedAt?: number;
    startError?: string;
    errors: { at: number; message: string }[];
    warnings: string[];
}

const disposers = new Map<string, (() => void)[]>();
const health = new Map<string, Health>();
const listeners = new Set<() => void>();
let infos: UserPluginInfo[] = [];

export const pluginIdOf = (file: string) => "user:" + file;
export function onHealthChange(cb: () => void) { listeners.add(cb); return () => listeners.delete(cb); }
function emit() { for (const cb of listeners) { try { cb(); } catch {} } }

export function getHealth(id: string): Health {
    if (!health.has(id)) health.set(id, { status: "off", format: "bludcord", errors: [], warnings: [] });
    return health.get(id)!;
}

function recordError(id: string, err: unknown) {
    const h = getHealth(id);
    const message = String((err as any)?.stack ?? (err as any)?.message ?? err).split("\n").slice(0, 4).join("\n");
    h.errors.unshift({ at: Date.now(), message });
    h.errors.length = Math.min(h.errors.length, 20);
    if (h.status === "ok") h.status = "runtime-error";
    console.error(`[BludCord] plugin ${id}`, err);
    emit();
}

// Toute fonction fournie par un plugin passe par ici : une erreur est attribuée au plugin.
function guard<T extends (...a: any[]) => any>(id: string, fn: T): T {
    return function (this: unknown, ...args: any[]) {
        try {
            const r = fn.apply(this, args);
            if (r && typeof r.then === "function") r.then(undefined, (e: unknown) => recordError(id, e));
            return r;
        } catch (e) { recordError(id, e); }
    } as T;
}

// Erreurs non rattrapées : attribuées au plugin grâce au nom de fichier virtuel du script.
function attributeGlobal(err: any) {
    const stack = String(err?.stack ?? "");
    const m = stack.match(/bludcord-plugin\/(user:[^:)\n]+?\.js)/);
    if (m) recordError(m[1], err);
}
addEventListener("error", e => attributeGlobal(e.error));
addEventListener("unhandledrejection", e => attributeGlobal(e.reason));

const addDisposer = (id: string, fn: () => void) => {
    if (!disposers.has(id)) disposers.set(id, []);
    disposers.get(id)!.push(fn);
};

function cleanup(id: string) {
    for (const fn of (disposers.get(id) ?? []).reverse()) { try { fn(); } catch (e) { console.error("[BludCord] nettoyage", id, e); } }
    disposers.delete(id);
}

// Compatibilité module JS (BdApi) : l'essentiel, nettoyé automatiquement à l'arrêt.
function makeBdApi(id: string, base: ReturnType<typeof makePluginApi>) {
    const W = () => (window as any).Vencord?.Webpack;
    const styles = new Map<string, string | null>();
    const patches: (() => void)[] = [];
    addDisposer(id, () => { for (const k of styles.values()) if (k) Native.removeCss(k); styles.clear(); });
    addDisposer(id, () => { while (patches.length) patches.pop()!(); });
    const addStyle = (sid: string, css: string) => {
        const old = styles.get(sid); if (old) Native.removeCss(old);
        styles.set(sid, null);
        Native.insertCss(css).then(k => { if (styles.has(sid)) styles.set(sid, k); else Native.removeCss(k); });
    };
    const removeStyle = (sid: string) => { const k = styles.get(sid); styles.delete(sid); if (k) Native.removeCss(k); };
    const toastBd = (t: string, o?: { type?: string }) => toast(String(t), o?.type === "error" || o?.type === "danger" ? "err" : o?.type === "success" ? "ok" : "info");
    const patch = (kind: "before" | "after" | "instead") => (_caller: string, obj: any, method: string, cb: (...a: any[]) => any) => {
        const orig = obj?.[method];
        if (typeof orig !== "function") throw new Error(`Patcher : ${method} n'est pas une fonction`);
        const safe = guard(id, cb);
        const wrapped = function (this: any, ...args: any[]) {
            if (kind === "before") { safe(this, args); return orig.apply(this, args); }
            if (kind === "instead") return safe(this, args, orig.bind(this));
            const ret = orig.apply(this, args); const r = safe(this, args, ret); return r === undefined ? ret : r;
        };
        Object.assign(wrapped, orig);
        obj[method] = wrapped;
        const undo = () => { if (obj[method] === wrapped) obj[method] = orig; };
        patches.push(undo);
        return undo;
    };
    const data = {
        load: (_n: string, key: string) => base.storage.get("bd:" + key, undefined),
        save: (_n: string, key: string, v: unknown) => base.storage.set("bd:" + key, v),
        delete: (_n: string, key: string) => base.storage.set("bd:" + key, undefined)
    };
    return {
        version: "BludCord",
        UI: {
            showToast: toastBd,
            alert: (title: string, content: unknown) => confirmDialog(String(title), typeof content === "string" ? content : "", "OK", false),
            showConfirmationModal: (title: string, content: unknown, o: any = {}) =>
                confirmDialog(String(title), typeof content === "string" ? content : "", o.confirmText ?? "Confirmer", !!o.danger)
                    .then(ok => ok ? o.onConfirm?.() : o.onCancel?.())
        },
        showToast: toastBd,
        DOM: { addStyle, removeStyle },
        injectCSS: addStyle, clearCSS: removeStyle,
        Data: data, loadData: data.load, saveData: data.save, deleteData: data.delete,
        get React() { return W()?.Common?.React; },
        get ReactDOM() { return W()?.Common?.ReactDOM; },
        Webpack: {
            getModule: (filter: (m: any) => boolean, o: any = {}) => o.first === false ? W()?.findAll(filter) : W()?.find(filter),
            getByKeys: (...k: string[]) => W()?.findByProps(...k),
            getByStrings: (...s: string[]) => W()?.findByCode(...s),
            getStore: (n: string) => W()?.findStore(n),
            Filters: {
                byKeys: (...k: string[]) => (m: any) => k.every(x => m?.[x] !== undefined),
                byProps: (...k: string[]) => (m: any) => k.every(x => m?.[x] !== undefined),
                byStrings: (...s: string[]) => (m: any) => { const src = typeof m === "function" ? String(m) : ""; return s.every(x => src.includes(x)); },
                byStoreName: (n: string) => (m: any) => m?.getName?.() === n
            }
        },
        Patcher: { before: patch("before"), after: patch("after"), instead: patch("instead"), unpatchAll: () => { while (patches.length) patches.pop()!(); } },
        Plugins: { isEnabled: () => true, getAll: () => [] },
        Utils: { escapeHTML: (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`) }
    };
}

// API donnée à chaque plugin. Tout ce qui est créé via elle est retiré à l'arrêt du plugin.
export function makePluginApi(id: string) {
    let n = 0;
    const g = <T extends (...a: any[]) => any>(fn: T) => guard(id, fn);
    const base = {
        id,
        toast,
        h,
        confirm: confirmDialog,
        log: (...a: unknown[]) => console.log(`%c[${id.slice(5)}]`, "color:#5865f2;font-weight:bold", ...a),
        get modules() { return Modules; },
        get Vencord() { return (window as any).Vencord; },
        currentLocation,
        request: (method: "get" | "post" | "put" | "patch" | "del", url: string, opts?: Record<string, unknown>) => discordApi(method, url, opts),
        addMessageMenuItem(label: string, action: (ctx: MessageCtx) => void, filter?: (ctx: MessageCtx) => boolean) {
            const key = `${id}#m${n++}`; const a = g(action), f = filter && g(filter);
            addMessageMenuItem(key, ctx => (!f || f(ctx)) ? { label, action: () => a(ctx) } : null);
            addDisposer(id, () => removeMessageMenuItem(key));
        },
        addChannelMenuItem(label: string, action: (ctx: ChannelCtx) => void, filter?: (ctx: ChannelCtx) => boolean) {
            const key = `${id}#c${n++}`; const a = g(action), f = filter && g(filter);
            addChannelMenuItem(key, ctx => (!f || f(ctx)) ? { label, action: () => a(ctx) } : null);
            addDisposer(id, () => removeChannelMenuItem(key));
        },
        onEvent(type: string, cb: (e: any) => void) {
            let flux: any = null, active = true; const safe = g(cb);
            waitFor(() => Modules.Flux).then(f => { if (!active) return; flux = f; flux.subscribe(type, safe); }).catch(e => recordError(id, e));
            addDisposer(id, () => { active = false; flux?.unsubscribe(type, safe); });
        },
        css(text: string) {
            let key: string | null = null, active = true;
            Native.insertCss(text).then(k => { if (active) key = k; else Native.removeCss(k); });
            addDisposer(id, () => { active = false; if (key) Native.removeCss(key); });
        },
        interval(fn: () => void, ms: number) { const t = setInterval(g(fn), ms); addDisposer(id, () => clearInterval(t)); return t; },
        timeout(fn: () => void, ms: number) { const t = setTimeout(g(fn), ms); addDisposer(id, () => clearTimeout(t)); return t; },
        observe(cb: (m: MutationRecord[]) => void) { const o = new MutationObserver(g(cb)); o.observe(document.body, { childList: true, subtree: true }); addDisposer(id, () => o.disconnect()); return o; },
        storage: {
            get: <T>(key: string, def: T): T => getData(`user:${id}:${key}`, def),
            set: (key: string, value: unknown) => setData(`user:${id}:${key}`, value)
        }
    };
    let bd: ReturnType<typeof makeBdApi> | null = null;
    return Object.assign(base, { get bd() { return (bd ??= makeBdApi(id, base)); } });
}

function toPlugin(info: UserPluginInfo): Plugin {
    const id = pluginIdOf(info.file);
    return {
        id,
        name: info.name,
        description: info.description || "Plugin personnel",
        defaultEnabled: false,
        async start() {
            const h = getHealth(id);
            if (isVencordFile(info)) return startVencord(id, info, h);
            const { body, format, warnings, lineOffset } = adapt(info.code);
            Object.assign(h, { status: "starting", format, startedAt: Date.now(), startError: undefined, errors: [], warnings });
            emit();
            const store = ((window as any).__bludUserPlugins ||= {});
            delete store[id];
            const res = await Native.runUserPlugin(id, body, lineOffset);
            const out = store[id];
            if (!res.ok || !out) return fail(id, res.error ?? "Erreur de syntaxe (détails dans la console : Ctrl+Shift+I)");
            if (!out.ok) return fail(id, out.error);
            try { await out.value?.start?.(); }
            catch (e: any) { return fail(id, String(e?.stack ?? e)); }
            if (h.status === "starting") h.status = "ok";
            emit();
        },
        stop() {
            if (isVencordFile(info)) {
                const p = vencordPluginOf(info.file);
                const v = (window as any).Vencord;
                if (p) {
                    if (v.Settings.plugins[p.name]) v.Settings.plugins[p.name].enabled = false;
                    try { if (p.started) v.Plugins.stopPlugin(p); } catch (e) { recordError(id, e); }
                }
                disablePluginStyles(id);
                cleanup(id);
                getHealth(id).status = "off";
                emit();
                return;
            }
            const out = (window as any).__bludUserPlugins?.[id];
            try { out?.value?.stop?.(); } catch (e) { recordError(id, e); }
            cleanup(id);
            const h = getHealth(id);
            h.status = "off";
            emit();
        }
    } as Plugin;
}

// ---------- Plugins au format BludCord+ / BludCord+ (TS, TSX, JS) : lancés par BludCord+ ----------
export function isVencordFile(info: UserPluginInfo) {
    return !!info.folder || /\.(ts|tsx|jsx)$/i.test(info.file) || detectFormat(info.code) === "vencord";
}

export function vencordPluginOf(file: string): any {
    const plugins = (window as any).Vencord?.Plugins?.plugins ?? {};
    return Object.values(plugins).find((x: any) => x?.__bludFile === file);
}

export function forgetVencordPlugin(file: string) {
    const p = vencordPluginOf(file);
    if (p) unregisterVencordPlugin(p.name);
}

async function startVencord(id: string, info: UserPluginInfo, h: Health) {
    const v = (window as any).Vencord;
    Object.assign(h, { status: "starting", format: "vencord", startedAt: Date.now(), startError: undefined, errors: [], warnings: [] });
    emit();
    if (!v?.Plugins) return fail(id, "Les plugins avancés sont désactivés : active « Plugins BludCord+ » dans le Panneau BludCord, puis redémarre.");

    let p = vencordPluginOf(info.file);
    if (p && p.__bludCode !== info.code) { unregisterVencordPlugin(p.name); p = null; }   // code modifié
    const early = (window as any).__bludEarly?.[id];

    if (!p) {
        if (early && !early.ok && !(window as any).__bludEarlyRetried?.[id]) {
            // L'enregistrement au démarrage a échoué : on réessaie maintenant pour avoir l'erreur à jour.
            ((window as any).__bludEarlyRetried ||= {})[id] = true;
        }
        const before = new Set(missingImports());
        const out = Native.compilePlugin(info.code, info.file);
        if ("error" in out) {
            // Numéro de ligne aligné sur le code affiché dans l'éditeur (sans l'en-tête // @name …).
            const header = (info.code.match(/^(?:[ \t]*\/\/[ \t]*@(?:name|description)\b.*\r?\n)*/)?.[0].match(/\n/g) ?? []).length;
            const msg = out.error
                .replace(/Error transforming [^:]+:\s*/, "")
                .replace(/ligne (\d+)/, (_m, n) => `ligne ${Math.max(1, Number(n) - header)}`);
            return fail(id, msg);
        }
        const store = ((window as any).__bludUserPlugins ||= {});
        delete store[id];
        const res = await Native.runUserPlugin(id, moduleBody(out.js));
        const got = store[id];
        if (!res.ok || !got) return fail(id, res.error ?? "Le code compilé ne s'exécute pas (détails : Ctrl+Shift+I)");
        if (!got.ok) return fail(id, got.error);
        p = got.value;
        if (p && typeof p === "object") p.__bludCode = info.code;
        try { h.warnings.push(...registerVencordPlugin(p, info.file, true, false)); }
        catch (e: any) { return fail(id, String(e?.message ?? e)); }
        const unknown = missingImports().filter(m => !before.has(m));
        if (unknown.length) h.warnings.push("Imports non reconnus (remplacés au mieux) : " + unknown.join(", "));
    } else {
        v.Settings.plugins[p.name].enabled = true;
        if (early?.notes?.length) h.warnings.push(...early.notes);
    }

    // Capture des erreurs : démarrage et événements Discord du plugin.
    if (!p.__bludWrapped) {
        p.__bludWrapped = true;
        const s = p.start;
        if (typeof s === "function") p.start = function (this: any, ...a: any[]) { try { return s.apply(this, a); } catch (e) { p.__bludStartError = e; throw e; } };
        for (const k of Object.keys(p.flux ?? {})) { const f = p.flux[k]; if (typeof f === "function") p.flux[k] = guard(id, f); }
    }
    try { await v.Webpack.onceReady; } catch {}
    if (!p.started) {
        p.__bludStartError = undefined;
        let ok = false;
        try { ok = v.Plugins.startPlugin(p) !== false; } catch (e) { p.__bludStartError = e; }
        if (!ok || !p.started) {
            const e = p.__bludStartError;
            return fail(id, e ? String(e.stack ?? e) : "Le plugin n'a pas pu démarrer (détails dans la console : Ctrl+Shift+I)");
        }
    }
    enablePluginStyles(id);   // « import "./style.css" » du plugin
    h.status = "ok";
    emit();
}

function fail(id: string, msg: string) {
    const h = getHealth(id);
    h.status = "start-error";
    h.startError = msg.split("\n").slice(0, 5).join("\n");
    cleanup(id);
    console.error(`[BludCord] plugin ${id}`, msg);
    toast(`« ${id.slice(5).replace(/\.(js|jsx|ts|tsx)$/i, "")} » ne démarre pas : ${msg.split("\n")[0]}`, "err", 7000);
    emit();
}

export function userPlugins() { return infos; }
export function userPluginObject(file: string) { return allPlugins().find(p => p.id === pluginIdOf(file)); }
export function formatOf(info: UserPluginInfo) { return detectFormat(info.code); }

// (Re)charge la liste depuis le dossier et démarre ceux qui sont activés.
export async function loadUserPlugins() {
    for (const p of [...allPlugins()]) if (p.id.startsWith("user:")) unregister(p.id);
    try { infos = await Native.listPlugins(); } catch (e) { infos = []; console.error("[BludCord] liste des plugins", e); }
    for (const info of infos) {
        const p = toPlugin(info);
        register(p);
        const h = getHealth(p.id);
        h.format = isVencordFile(info) ? "vencord" : detectFormat(info.code);
        if (!pluginEnabled(p)) h.status = "off";
        startOne(p);
    }
    emit();
}
