// Reconnaît le format d'un script de plugin et l'adapte à BludCord.
// Formats acceptés :
//  - BludCord     : le script renvoie { start(), stop() }  (return { … })
//  - module JS: module.exports = class { start() {} stop() {} }  (+ en-tête /** @name … */)
//  - BludCord+      : export default definePlugin({ name, description, start, stop, flux })  (JavaScript, sans TypeScript)
//  - Script simple: n'importe quel code ; il s'exécute au démarrage du plugin

export type PluginFormat = "bludcord" | "betterdiscord" | "vencord" | "script";

export const FORMAT_LABEL: Record<PluginFormat, string> = {
    bludcord: "BludCord",
    betterdiscord: "Module JS",
    vencord: "Plugin avancé",
    script: "Script"
};

const META_LINE = /^\s*\/\/\s*@(name|description)\b.*\r?\n?/gm;

function stripMeta(code: string) { return code.replace(META_LINE, ""); }

export function detectFormat(code: string): PluginFormat {
    const c = stripMeta(code);
    if (/\bmodule\.exports\s*=|\bexports\.default\s*=/.test(c)) return "betterdiscord";
    if (/\bdefinePlugin\s*\(|^\s*export\s+default\b|^\s*import\s[\s\S]*?from\s*["']@(utils|api|webpack|components)/m.test(c)) return "vencord";
    // TypeScript sans definePlugin : traité comme BludCord+ (compilé puis exécuté)
    if (/\binterface\s+\w+\s*\{|^\s*import\s+type\b|:\s*(string|number|boolean|void)\s*[,;)=]/m.test(c)) return "vencord";
    if (/^\s*return\s*[{(]|^\s*return\s+\w/m.test(c)) return "bludcord";
    return "script";
}

function str(re: RegExp, code: string): string | undefined {
    const m = code.match(re);
    return m?.[1]?.trim() || undefined;
}

// Nom et description, quel que soit le format.
export function detectMeta(code: string): { name: string; description: string; format: PluginFormat; named: boolean } {
    const format = detectFormat(code);
    const found =
        str(/^[ \t]*\/\/[ \t]*@name[ \t]+(\S.*)$/m, code) ??
        str(/^[ \t]*\*[ \t]*@name[ \t]+(\S.*)$/m, code) ??                       // en-tête JSDoc (BetterDiscord)
        str(/definePlugin\s*\(\s*\{[\s\S]*?\bname\s*:\s*["'`]([^"'`]+)["'`]/, code) ??
        str(/getName\s*\(\s*\)\s*\{\s*return\s*["'`]([^"'`]+)["'`]/, code) ??
        str(/\bclass\s+([A-Z]\w+)/, code);
    const name = found ?? "Mon plugin";
    const description =
        str(/^[ \t]*\/\/[ \t]*@description[ \t]+(\S.*)$/m, code) ??
        str(/^[ \t]*\*[ \t]*@description[ \t]+(\S.*)$/m, code) ??
        str(/definePlugin\s*\(\s*\{[\s\S]*?\bdescription\s*:\s*["'`]([^"'`]+)["'`]/, code) ??
        str(/getDescription\s*\(\s*\)\s*\{\s*return\s*["'`]([^"'`]+)["'`]/, code) ??
        "";
    return { name: name.replace(/[^\w\-. ()À-ÿ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "Mon plugin", description, format, named: !!found };
}

// Corps de fonction exécuté par BludCord (reçoit « api », doit renvoyer { start, stop }).
export function adapt(code: string): { body: string; format: PluginFormat; warnings: string[]; lineOffset: number } {
    const r = adaptInner(code);
    // Décalage de lignes entre le fichier et le code exécuté (pour des numéros d'erreur exacts).
    const at = r.body.indexOf(code);
    return { ...r, lineOffset: at >= 0 ? r.body.slice(0, at).split("\n").length - 1 : 0 };
}

function adaptInner(code: string): { body: string; format: PluginFormat; warnings: string[] } {
    const format = detectFormat(code);
    const src = code; // les lignes « // @name » sont des commentaires : on les garde (numéros de ligne exacts)
    const warnings: string[] = [];

    if (format === "bludcord") return { body: src, format, warnings };

    if (format === "betterdiscord") {
        const meta = detectMeta(code);
        return {
            format, warnings,
            body: `
const module = { exports: {} }; let exports = module.exports;
const BdApi = api.bd; const meta = ${JSON.stringify({ name: meta.name, description: meta.description })};
${src}
;let __E = module.exports && module.exports.default ? module.exports.default : (module.exports !== exports && module.exports) || exports.default || module.exports;
let __inst;
if (typeof __E === "function") { try { __inst = new __E(meta); } catch (e) { if (e instanceof TypeError) __inst = __E(meta); else throw e; } }
else __inst = __E;
return {
    start() { __inst?.load?.(); return __inst?.start?.(); },
    stop() { return __inst?.stop?.(); }
};`
        };
    }

    if (format === "vencord") {
        if (/\bpatches\s*:/.test(src)) warnings.push("Les « patches » ne sont pas pris en charge : seules les parties start/stop et flux fonctionnent.");
        if (/:\s*(string|number|boolean|any)\b|\binterface\s+\w+|<\w+>\(/.test(src)) warnings.push("Ce plugin semble écrit en TypeScript : seul le JavaScript est accepté.");
        const body = src
            .replace(/^\s*import\s[\s\S]*?from\s*["'][^"']+["'];?\s*$/gm, "")   // imports retirés
            .replace(/^\s*import\s*["'][^"']+["'];?\s*$/gm, "")
            .replace(/^\s*export\s+default\s+/m, "__def = ")
            .replace(/^\s*export\s+(const|let|var|function|class)\s/gm, "$1 ");
        return {
            format, warnings,
            body: `
let __def;
const definePlugin = p => p;
const definePluginSettings = d => { const store = new Proxy({}, { get: (_, k) => api.storage.get("setting:" + String(k), d?.[k]?.default), set: (_, k, v) => (api.storage.set("setting:" + String(k), v), true) }); return { def: d, store, use: () => store }; };
const __dev = new Proxy({}, { get: (_, k) => ({ name: String(k), id: 0n }) });
const Devs = __dev, EquicordDevs = __dev;
const OptionType = { STRING: 0, NUMBER: 1, BIGINT: 2, BOOLEAN: 3, SELECT: 4, SLIDER: 5, COMPONENT: 6, CUSTOM: 7 };
${body}
;const __p = __def || {};
return {
    start() {
        for (const [ev, fn] of Object.entries(__p.flux || {})) api.onEvent(ev, e => fn.call(__p, e));
        return __p.start?.call(__p);
    },
    stop() { return __p.stop?.call(__p); }
};`
        };
    }

    // Script simple : le code tourne au démarrage ; ce qu'il crée via api est retiré à l'arrêt.
    return { format, warnings, body: `return { start() {\n${src}\n} };` };
}
