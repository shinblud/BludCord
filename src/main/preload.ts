import { contextBridge, ipcRenderer, webFrame, webUtils } from "electron";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { detectFormat } from "../renderer/core/pluginAdapter";
import { bundleFolder, compile, moduleBody } from "../shared/tsCompile";
import { folderCode, folderEntry, folderSignature, listFolderFiles } from "../shared/folderPlugin";

// Lecture d'un plugin en dossier : { "index.tsx": "...", "components.tsx": "...", "style.css": "..." }
// Nom d'un plugin : un simple nom dans le dossier des plugins (jamais « .. » ni un chemin).
const SAFE_NAME = /^[\w\-. ()À-ÿ]{1,80}$/;
const safeName = (name: string) => SAFE_NAME.test(name) && path.basename(name) === name && name !== "." && name !== "..";

function readFolder(name: string): Record<string, string> | null {
    if (!safeName(name)) return null;
    const root = path.join(config.pluginsDir, name);
    try { if (!fs.statSync(root).isDirectory()) return null; } catch { return null; }
    const out: Record<string, string> = {};
    const walk = (rel: string, depth: number) => {
        if (depth > 4) return;
        for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
            if (e.name.startsWith(".") || e.name === "node_modules") continue;
            const r = rel ? `${rel}/${e.name}` : e.name;
            if (e.isDirectory()) walk(r, depth + 1);
            else if (/\.(tsx|ts|jsx|js|css)$/i.test(e.name)) out[r] = fs.readFileSync(path.join(root, r), "utf8");
        }
    };
    walk("", 0);
    return out;
}

function isFolderPlugin(file: string) { return !/\.(js|jsx|ts|tsx)$/i.test(file); }

function compilePluginSource(code: string, file: string): { js: string } | { error: string } {
    if (isFolderPlugin(file)) {
        const files = readFolder(file);
        if (!files) return { error: "Dossier du plugin introuvable" };
        return bundleFolder(files, "user:" + file);
    }
    return compile(code, file);
}

const config = (ipcRenderer.sendSync("bludcord:get-config-sync") ?? { intro: false, vencord: false, pluginsDir: "" }) as { intro: boolean; vencord: boolean; pluginsDir: string };

// Glisser-déposer : on retient ici les chemins des fichiers réellement déposés par l'utilisateur.
// La page ne peut donc pas faire importer un fichier quelconque du disque en inventant un chemin.
let dropped: { paths: string[]; at: number } = { paths: [], at: 0 };
window.addEventListener("drop", e => {
    if (!e.isTrusted) return;
    const paths: string[] = [];
    for (const f of Array.from(e.dataTransfer?.files ?? [])) { try { const p = webUtils.getPathForFile(f); if (p) paths.push(p); } catch {} }
    dropped = { paths, at: Date.now() };
}, true);

contextBridge.exposeInMainWorld("BludNative", {
    translate: (text: string, lang: string) => ipcRenderer.invoke("bludcord:translate", text, lang),
    getIntro: () => ipcRenderer.invoke("bludcord:get-intro"),
    setIntro: (v: boolean) => ipcRenderer.invoke("bludcord:set-intro", v),
    setVencord: (v: boolean) => ipcRenderer.invoke("bludcord:set-vencord", v),
    vencordLoaded: !!config?.vencord,
    downloadVideo: (url: string) => ipcRenderer.invoke("bludcord:download-video", url),
    onVideoProgress: (cb: (d: { text: string; pct?: number }) => void) => {
        const h = (_e: unknown, d: any) => cb(d);
        ipcRenderer.on("bludcord:video-progress", h);
        return () => ipcRenderer.removeListener("bludcord:video-progress", h);
    },
    saveEmojis: (name: string, list: any[]) => ipcRenderer.invoke("bludcord:save-emojis", name, list),
    apiHeaders: () => ipcRenderer.invoke("bludcord:api-headers"),
    checkUpdate: () => ipcRenderer.invoke("bludcord:update-check"),
    installUpdate: () => ipcRenderer.invoke("bludcord:update-install"),
    onUpdateProgress: (cb: (pct: number) => void) => {
        const h = (_e: unknown, p: number) => cb(p);
        ipcRenderer.on("bludcord:update-progress", h);
        return () => ipcRenderer.removeListener("bludcord:update-progress", h);
    },
    onUpdateMenu: (cb: () => void) => { ipcRenderer.on("bludcord:update-menu", () => cb()); },
    setTitlebarColors: (bg: string, fg: string) => ipcRenderer.send("bludcord:titlebar-colors", bg, fg),
    accountsList: () => ipcRenderer.invoke("bludcord:accounts-list"),
    accountsAdd: () => ipcRenderer.invoke("bludcord:accounts-add"),
    accountsShow: (id: string) => ipcRenderer.invoke("bludcord:accounts-show", id),
    accountsRemove: (id: string) => ipcRenderer.invoke("bludcord:accounts-remove", id),
    accountsSetOn: (on: boolean) => ipcRenderer.invoke("bludcord:accounts-set-on", on),
    onAccountsChanged: (cb: () => void) => {
        const h = () => cb();
        ipcRenderer.on("bludcord:accounts-changed", h);
        return () => ipcRenderer.removeListener("bludcord:accounts-changed", h);
    },
    frStrings: (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "vencord", "fr.json"), "utf8")); } catch { return {}; } })(),
    logoUrl: (() => { try { return "data:image/png;base64," + fs.readFileSync(path.join(__dirname, "logo-64.png")).toString("base64"); } catch { return ""; } })(),
    listPlugins: () => ipcRenderer.invoke("bludcord:plugins-list"),
    savePlugin: (oldFile: string | null, name: string, description: string, code: string, ext?: string) =>
        ipcRenderer.invoke("bludcord:plugins-save", oldFile, name, description, code, ext),
    // Compilation TS / TSX / JSX (Sucrase) → JavaScript exécutable. Un dossier est assemblé en un module.
    compilePlugin: (code: string, file: string) => {
        if (!safeName(String(file))) return { error: "Nom de plugin invalide" };
        return compilePluginSource(String(code), String(file));
    },
    importDropped: () => {
        const ok = Date.now() - dropped.at < 10_000 ? dropped.paths : [];
        dropped = { paths: [], at: 0 };
        return ipcRenderer.invoke("bludcord:plugins-import", ok);
    },
    pickPlugins: (mode: "folder" | "files") => ipcRenderer.invoke("bludcord:plugins-pick", mode),
    openPlugin: (name: string) => ipcRenderer.invoke("bludcord:plugins-open", name),
    deletePlugin: (file: string) => ipcRenderer.invoke("bludcord:plugins-delete", file),
    openPluginsFolder: () => ipcRenderer.invoke("bludcord:plugins-open-folder"),
    insertCss: (css: string) => ipcRenderer.invoke("bludcord:insert-css", css),
    removeCss: (key: string) => ipcRenderer.invoke("bludcord:remove-css", key),
    // Exécute le code d'un plugin perso dans la page (hors CSP). Le résultat est rangé dans
    // window.__bludUserPlugins[id] ; on ne renvoie ici que le succès ou l'erreur.
    runUserPlugin: async (id: string, code: string, lineOffset = 0) => {
        // Vérification de syntaxe avant exécution, pour un message précis (ligne + cause).
        try { new vm.Script(`(function (api) {\n${String(code)}\n})`, { filename: String(id).slice(5) }); }
        catch (e: any) {
            const line = String(e?.stack ?? "").match(/:(\d+)\n/)?.[1];
            const n = line ? Number(line) - 1 - lineOffset : 0;
            return { ok: false, error: `Erreur de syntaxe${n > 0 ? ` ligne ${n}` : ""} : ${e?.message ?? e}` };
        }
        const key = JSON.stringify(String(id));
        const wrapped = `(() => {
            const store = (window.__bludUserPlugins = window.__bludUserPlugins || {});
            try {
                const api = window.BludCord.makePluginApi(${key});
                store[${key}] = { ok: true, value: (function (api) {\n${String(code)}\n}).call(undefined, api) };
            } catch (e) { store[${key}] = { ok: false, error: String((e && e.stack) || e) }; }
            return true;
        })();
//# sourceURL=bludcord-plugin/${String(id).replace(/[^\w:\-. ()À-ÿ]/g, "_")}`;
        try { await webFrame.executeJavaScript(wrapped); return { ok: true }; }
        catch (e: any) { return { ok: false, error: "Erreur de syntaxe : " + String(e?.message ?? e) }; }
    },
    reload: () => location.reload()
});

// Injection avant les scripts de Discord : d'abord BludCord+ (il patche webpack),
// puis BludCord (patchs voix/médias, plugins).
function inject(file: string) {
    try {
        const code = fs.readFileSync(path.join(__dirname, file), "utf8");
        webFrame.executeJavaScript(code).catch(e => console.error("[BludCord] injection", file, e));
    } catch (e) {
        console.error("[BludCord] fichier introuvable", file, e);
    }
}

// Plugins BludCord+ retirés de BludCord : surveillance d'autres personnes, spam,
// contournement de règles de serveur ou de services payants.
const BLOCKED = [
    "MessageNotifier", "FollowVoiceUser", "VoiceChannelLog",
    "RepeatMessages", "UniversalMention", "NoPushToTalk",
    "SpotifyCrack", "BetterYouTubeEmbeds", "BetterForwards", "Questify",
    // Fenêtre « New Plugins » d'BludCord+ (en anglais, proposait aussi les plugins bloqués ci-dessus)
    "NewPluginsManager"
];

// BludCord d'abord : ses patchs média/voix sont alors ceux que voient les plugins BludCord+.
inject("renderer.js");

if (config?.vencord) {
    // 1) Force ces plugins désactivés AVANT le chargement (aucun patch ne sera appliqué).
    webFrame.executeJavaScript(`(() => { try {
        const b = ${JSON.stringify(BLOCKED)};
        const s = JSON.parse(localStorage.getItem("EquicordSettings") || "{}");
        const o = typeof s === "string" ? JSON.parse(s) : s;
        o.plugins = o.plugins || {};
        for (const n of b) o.plugins[n] = Object.assign({}, o.plugins[n], { enabled: false });
        // Pas de badges BludCord+ / BludCord+ (logos) sur les profils.
        o.plugins.ShowBadgesInChat = Object.assign({}, o.plugins.ShowBadgesInChat, { showEquicordContributor: false, showEquicordDonor: false, showVencordContributor: false, showVencordDonor: false });
        localStorage.setItem("EquicordSettings", JSON.stringify(o));
    } catch (e) { console.error("[BludCord] garde Equicord", e); } })();`);
    inject(path.join("vencord", "browser.js"));
    // 2) Les retire de la liste des plugins pour qu'ils ne puissent pas être activés.
    webFrame.executeJavaScript(`(() => { try {
        const p = window.Vencord && window.Vencord.Plugins && window.Vencord.Plugins.plugins;
        if (p) for (const n of ${JSON.stringify(BLOCKED)}) delete p[n];
    } catch (e) { console.error("[BludCord] garde Equicord", e); } })();`);
    registerEarlyVencordPlugins();
}

// Plugins personnels au format BludCord+ (TS / TSX / JS) : compilés et enregistrés dans BludCord+
// AVANT le chargement de Discord, pour que leurs « patches » s'appliquent comme pour un plugin intégré.
function registerEarlyVencordPlugins() {
    let enabled: Record<string, boolean> = {};
    try { enabled = JSON.parse(localStorage.getItem("bludcord:settings") || "{}").enabled || {}; } catch {}
    let files: string[] = [];
    try {
        files = fs.readdirSync(config.pluginsDir, { withFileTypes: true })
            .filter(e => (e.isFile() && /\.(js|jsx|ts|tsx)$/i.test(e.name)) || (e.isDirectory() && !e.name.startsWith(".")))
            .map(e => e.name);
    } catch { return; }
    for (const file of files) {
        let code: string;
        if (isFolderPlugin(file)) {
            const root = path.join(config.pluginsDir, file);
            let list: string[];
            try { list = listFolderFiles(root); } catch { continue; }
            const entry = folderEntry(list);
            if (!entry) continue;
            // Même « code » que celui vu par la page (entrée + empreinte) : pas de recompilation inutile.
            code = folderCode(fs.readFileSync(path.join(root, entry), "utf8"), folderSignature(root, list));
        } else {
            try { code = fs.readFileSync(path.join(config.pluginsDir, file), "utf8"); } catch { continue; }
            if (!/\.(ts|tsx|jsx)$/i.test(file) && detectFormat(code) !== "vencord") continue;
        }
        const id = "user:" + file;
        const out = compilePluginSource(code, file);
        const key = JSON.stringify(id);
        if ("error" in out) {
            webFrame.executeJavaScript(`(window.__bludEarly = window.__bludEarly || {})[${key}] = { ok: false, error: ${JSON.stringify(out.error)} };`);
            continue;
        }
        webFrame.executeJavaScript(`(() => {
            const early = (window.__bludEarly = window.__bludEarly || {});
            try {
                const p = (function () {\n${moduleBody(out.js)}\n})();
                p.__bludCode = ${JSON.stringify(code)};
                const notes = window.__bludRegisterVencordPlugin(p, ${JSON.stringify(file)}, ${!!enabled[id]}, true);
                early[${key}] = { ok: true, name: p.name, notes };
            } catch (e) { early[${key}] = { ok: false, error: String((e && e.stack) || e) }; }
        })();
//# sourceURL=bludcord-plugin/${id.replace(/[^\w:\-. ()À-ÿ]/g, "_")}`).catch(e => console.error("[BludCord] plugin", file, e));
    }
}
