// Compatibilité avec les plugins BludCord+ / BludCord+ (TS, TSX, JS) :
//  - window.__bludRequire : les imports (@utils/*, @api/*, @webpack, @components/*, react…) pointent
//    vers le BludCord+ chargé dans BludCord
//  - window.__bludRegisterVencordPlugin : enregistre le plugin dans BludCord+ (réglages, flux, menus,
//    commandes, patches) ; installé dès l'injection, avant le chargement de Discord.
const V = () => (window as any).Vencord;
const missing = new Set<string>();

// Enumérations de @utils/types (valeurs identiques à BludCord+).
const OptionType = { STRING: 0, NUMBER: 1, BIGINT: 2, BOOLEAN: 3, SELECT: 4, SLIDER: 5, COMPONENT: 6, CUSTOM: 7 };
const StartAt = { Init: "Init", DOMContentLoaded: "DOMContentLoaded", WebpackReady: "WebpackReady" };
const ReporterTestable = { None: 1, Start: 2, Patches: 4, FluxEvents: 8, ContextMenu: 16 };
const definePlugin = (p: any) => p;

function esm(named: Record<string, any>, def?: any) {
    return new Proxy({ __esModule: true }, {
        get(t: any, k) {
            if (k === "__esModule") return true;
            if (k === "default") return def !== undefined ? def : named;
            if (k in t) return t[k];
            return named?.[k as any];
        },
        has(_t, k) { return k === "__esModule" || k === "default" || (named != null && k in named); }
    });
}

// Tout ce qui est exposé par BludCord+, à plat (pour les imports inconnus).
function everything() {
    const v = V();
    return new Proxy({}, {
        get(_t, k: any) {
            for (const src of [v?.Util, v?.Webpack?.Common, v?.Webpack, v?.Components, v?.Api?.Settings, ...Object.values(v?.Api ?? {})]) {
                try { if (src && k in src) return src[k]; } catch {}
            }
            return undefined;
        }
    });
}

export function bludRequire(name: string): any {
    const v = V();
    const last = name.split("/").pop()!.replace(/\.\w+$/, "");
    if (name === "react") return esm(v?.Webpack?.Common?.React, v?.Webpack?.Common?.React);
    if (name === "react-dom" || name === "react-dom/client") return esm(v?.Webpack?.Common?.ReactDOM, v?.Webpack?.Common?.ReactDOM);
    if (name === "@utils/types") return esm({ ...(v?.Util ?? {}), OptionType, StartAt, ReporterTestable, definePlugin }, definePlugin);
    if (name === "@api/Settings") return esm(v?.Api?.Settings, v?.Api?.Settings?.Settings);
    if (name === "@webpack/common") return esm(v?.Webpack?.Common);
    if (name === "@webpack" || name === "@webpack/wreq.d" || name.startsWith("@webpack/")) return name === "@webpack/types" ? esm({}) : esm(v?.Webpack);
    if (name.startsWith("@api/")) {
        const api = v?.Api?.[last];
        if (api) return esm(api, api.default ?? api);
    }
    if (name.startsWith("@components/")) {
        const C = v?.Components ?? {};
        const comp = C[last] ?? C[last.replace(/^./, c => c.toUpperCase())];
        return esm({ ...C, ...(v?.Util ?? {}) }, comp);
    }
    if (name.startsWith("@utils/")) {
        const U = v?.Util ?? {};
        return esm({ ...U, OptionType, StartAt, definePlugin }, U[last]);
    }
    if (name.startsWith("@vencord/discord-types") || name.startsWith("discord-types") || name.startsWith("@types/")) return esm({});
    if (/\.(css|scss)(\?managed)?$/.test(name) || name.endsWith("?managed")) {
        missing.add(name);
        return esm({}, "");
    }
    if (name.startsWith("@plugins/")) {
        const p = v?.Plugins?.plugins?.[last];
        if (p) return esm(p, p);
    }
    missing.add(name);
    return esm(everything(), everything());
}

export function missingImports() { return [...missing]; }

// Enregistre un plugin BludCord+ dans BludCord.
export function registerVencordPlugin(p: any, file: string, enabled: boolean, early: boolean): string[] {
    const v = V();
    if (!p || typeof p !== "object" || !p.name) throw new Error("Le plugin doit exporter « export default definePlugin({ name, … }) ».");
    const notes: string[] = [];
    p.authors ??= [];
    p.description ??= "";
    p.__bludFile = file;
    if (p.settings) { p.settings.pluginName = p.name; p.options ??= p.settings.def; }

    const plugins = v.Plugins.plugins;
    if (plugins[p.name] && plugins[p.name].__bludFile !== file) throw new Error(`Un plugin « ${p.name} » existe déjà dans BludCord.`);
    plugins[p.name] = p;

    const s = v.Settings.plugins[p.name] ?? (v.Settings.plugins[p.name] = { enabled: false });
    for (const [k, def] of Object.entries<any>(p.options ?? {})) {
        if (s[k] === undefined && def && "default" in def) s[k] = def.default;
    }
    s.enabled = enabled;

    if (p.patches?.length) {
        if (early && enabled) for (const patch of p.patches) v.Plugins.addPatch(patch, p.name);
        else if (!early) notes.push(`Ce plugin modifie le code de Discord (${p.patches.length} patch${p.patches.length > 1 ? "es" : ""}) : redémarre BludCord (Ctrl+R) pour les appliquer.`);
    }
    return notes;
}

export function unregisterVencordPlugin(name: string) {
    const v = V();
    const p = v?.Plugins?.plugins?.[name];
    if (!p) return;
    try { if (p.started) v.Plugins.stopPlugin(p); } catch {}
    if (v.Settings.plugins[name]) v.Settings.plugins[name].enabled = false;
    delete v.Plugins.plugins[name];
}

// ---------- CSS des plugins en dossier ----------
// « import "./style.css" » : activé automatiquement tant que le plugin tourne.
// « import style from "./style.css?managed" » : renvoie le nom du style ; le plugin appelle enableStyle(style).
const pluginStyles = new Map<string, { name: string; auto: boolean }[]>();

function pluginCss(pluginId: string, file: string, source: string, managed: boolean) {
    const name = `bludcord:${pluginId}:${file}`;
    const map: Map<string, any> = ((window as any).VencordStyles ??= new Map());
    const existing = map.get(name);
    if (existing) existing.source = source;
    else map.set(name, { name, source, classNames: {}, dom: null });
    const list = pluginStyles.get(pluginId) ?? [];
    if (!list.some(s => s.name === name)) list.push({ name, auto: !managed });
    pluginStyles.set(pluginId, list);
    return { __esModule: true, default: managed ? name : source };
}

export function enablePluginStyles(pluginId: string) {
    const S = V()?.Api?.Styles;
    for (const s of pluginStyles.get(pluginId) ?? []) if (s.auto) { try { S?.enableStyle(s.name); } catch {} }
}

export function disablePluginStyles(pluginId: string) {
    const S = V()?.Api?.Styles;
    for (const s of pluginStyles.get(pluginId) ?? []) { try { S?.disableStyle(s.name); } catch {} }
}

(window as any).__bludPluginCss = pluginCss;
(window as any).__bludRequire = bludRequire;
(window as any).__bludRegisterVencordPlugin = registerVencordPlugin;
