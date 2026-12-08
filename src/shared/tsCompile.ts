// Compilation des plugins TypeScript / TSX / JSX (Sucrase), partagée entre la page et le preload.
import { transform } from "sucrase";

export type SourceKind = "ts" | "tsx" | "js";

export function looksTypeScript(code: string): boolean {
    return /^\s*import\s[\s\S]*?from\s*["']@(utils|api|webpack|components|vencord|equicord)/m.test(code) ||
        /\binterface\s+\w+\s*\{|\btype\s+\w+\s*=|:\s*(string|number|boolean|any|void|unknown|never)\b[\s,;)=|]|\bas\s+(const|any|string|number)\b|\bimport\s+type\b/.test(code);
}

export function hasJsx(code: string): boolean {
    return /<\/[A-Za-z][\w.]*\s*>|<[A-Z][\w.]*[\s/>]|<>|<\/>|return\s*\(?\s*<[a-z]/.test(code);
}

export function kindOf(file: string, code: string): SourceKind {
    if (/\.tsx$/i.test(file)) return "tsx";
    if (/\.ts$/i.test(file)) return "ts";
    if (/\.jsx$/i.test(file)) return "tsx";
    return "js";
}

// Extension à donner à un script collé.
export function extensionFor(code: string): "ts" | "tsx" | "js" {
    const jsx = hasJsx(code);
    if (looksTypeScript(code)) return jsx ? "tsx" : "ts";
    return jsx ? "tsx" : "js";
}

// Renvoie du JavaScript CommonJS (require / exports) prêt à être exécuté.
export function compile(code: string, file: string): { js: string } | { error: string } {
    const kind = kindOf(file, code);
    const jsx = kind === "tsx" || (kind === "js" && hasJsx(code));
    try {
        const out = transform(code, {
            transforms: [...(kind !== "js" || looksTypeScript(code) ? ["typescript" as const] : []), ...(jsx ? ["jsx" as const] : []), "imports"],
            jsxPragma: "React.createElement",
            jsxFragmentPragma: "React.Fragment",
            production: true,
            disableESTransforms: true,
            filePath: file
        });
        return { js: out.code };
    } catch (e: any) {
        const loc = e?.loc ? ` (ligne ${e.loc.line})` : "";
        return { error: `Erreur de compilation${loc} : ${String(e?.message ?? e).replace(/\s*\(\d+:\d+\)\s*$/, "")}` };
    }
}

// ---------- Plugins en plusieurs fichiers (dossier) ----------
// Tous les fichiers sont compilés et assemblés en un seul module : les imports relatifs
// (./components, ../utils) sont résolus dans le dossier ; les .css deviennent des styles BludCord+.
const CODE_EXT = /\.(tsx|ts|jsx|js)$/i;

export function entryOf(files: string[]): string | null {
    for (const name of ["index.tsx", "index.ts", "index.jsx", "index.js"]) if (files.includes(name)) return name;
    const code = files.filter(f => CODE_EXT.test(f) && !f.includes("/"));
    return code.length === 1 ? code[0] : null;
}

export function bundleFolder(files: Record<string, string>, pluginId: string): { js: string } | { error: string } {
    const names = Object.keys(files);
    const entry = entryOf(names);
    if (!entry) return { error: "Aucun fichier d'entrée : il faut un index.tsx (ou index.ts / index.js) dans le dossier." };
    let out = `const __mods = {}, __cache = {}, __css = {}; const __pluginId = ${JSON.stringify(pluginId)}; const __outerRequire = require;\n`;
    for (const name of names) {
        if (CODE_EXT.test(name)) {
            const r = compile(files[name], name);
            if ("error" in r) return { error: `${name} : ${r.error}` };
            out += `__mods[${JSON.stringify(name)}] = function (module, exports, require) {\n${r.js}\n};\n`;
        } else if (/\.css$/i.test(name)) {
            out += `__css[${JSON.stringify(name)}] = ${JSON.stringify(files[name])};\n`;
        }
    }
    out += `
function __resolve(from, spec) {
    const parts = from.split("/").slice(0, -1);
    for (const p of spec.split("/")) { if (p === "." || p === "") continue; if (p === "..") parts.pop(); else parts.push(p); }
    const base = parts.join("/");
    for (const c of [base, base + ".tsx", base + ".ts", base + ".jsx", base + ".js", base + "/index.tsx", base + "/index.ts", base + "/index.jsx", base + "/index.js"])
        if (c in __mods || c in __css) return c;
    return null;
}
function __require(from, spec) {
    if (!spec.startsWith(".")) return __outerRequire(spec);
    const managed = /\\?managed$/.test(spec);
    const r = __resolve(from, spec.replace(/\\?managed$/, ""));
    if (!r) throw new Error("Fichier introuvable dans le plugin : " + spec + " (importé par " + (from || "l'entrée") + ")");
    if (r in __css) return window.__bludPluginCss(__pluginId, r, __css[r], managed);
    if (__cache[r]) return __cache[r].exports;
    const m = { exports: {} }; __cache[r] = m;
    __mods[r](m, m.exports, s => __require(r, s));
    return m.exports;
}
module.exports = __require("", ${JSON.stringify("./" + entry)});
`;
    return { js: out };
}

// Corps de fonction qui exécute le module compilé et renvoie son export par défaut.
export function moduleBody(js: string): string {
    return `
const exports = {}; const module = { exports };
const require = window.__bludRequire;
const React = require("react").default;
const IS_WEB = true, IS_DISCORD_DESKTOP = false, IS_VESKTOP = false, IS_EQUIBOP = false, IS_DEV = false,
      IS_STANDALONE = true, IS_UPDATER_DISABLED = true, IS_REPORTER = false, IS_COMPANION_TEST = false, VERSION = "BludCord";
${js}
;const __m = module.exports;
return (__m && __m.default) || exports.default || __m;`;
}
