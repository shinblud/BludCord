import { app, BrowserWindow, Menu, desktopCapturer, dialog, ipcMain, net, session, shell } from "electron";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { checkForUpdate, downloadAndInstall } from "./updater";
import { FOLDER_FILE, folderCode, folderEntry, folderSignature, listFolderFiles } from "../shared/folderPlugin";
import fs from "node:fs";
import path from "node:path";

// Identité d'un Chrome classique, alignée sur la vraie version de Chromium embarquée (pas de décalage détectable).
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome.split(".")[0]}.0.0.0 Safari/537.36`;
const DISCORD_HOST = /(^|\.)(discord\.com|discordapp\.com|discord\.gg|discordapp\.net|discord\.media|discordcdn\.com)$/;
const VIDEO_HOST = /(^|\.)(youtube\.com|youtu\.be|tiktok\.com)$/;

let splash: BrowserWindow | null = null;
let win: BrowserWindow | null = null;

// ---------- Config ----------
const configPath = () => path.join(app.getPath("userData"), "bludcord.json");
type Account = { id: string; name: string };
type Config = { intro: boolean; vencord: boolean; accounts: Account[]; accountsOn: boolean };
const DEFAULT_CONFIG: Config = { intro: true, vencord: true, accounts: [], accountsOn: false };
function readConfig(): Config {
    try { return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(configPath(), "utf8")) }; }
    catch { return { ...DEFAULT_CONFIG }; }
}
function writeConfig(c: Config) {
    try { fs.writeFileSync(configPath(), JSON.stringify(c, null, 2)); } catch {}
}

function hostOf(url: string): string | null {
    try { return new URL(url).hostname; } catch { return null; }
}
const isDiscord = (url: string) => { const h = hostOf(url); return !!h && DISCORD_HOST.test(h) && url.startsWith("https://"); };

function openExternal(url: string) {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

// ---------- Fenêtres ----------
function createSplash() {
    splash = new BrowserWindow({
        width: 560, height: 360, frame: false, transparent: true, resizable: false,
        alwaysOnTop: true, skipTaskbar: true, center: true, show: true,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    });
    splash.loadFile(path.join(__dirname, "splash.html"));
    splash.on("closed", () => { splash = null; });
}

function createMain(withIntro: boolean) {
    win = new BrowserWindow({
        width: 1280, height: 820, minWidth: 940, minHeight: 520,
        show: !withIntro, backgroundColor: "#1e1f22", title: "BludCord", icon: path.join(__dirname, "icon.png"),
        autoHideMenuBar: true,
        // Pas de barre Windows : la barre du haut de Discord sert de barre de titre,
        // avec les boutons natifs réduire / agrandir / fermer superposés à droite.
        titleBarStyle: "hidden",
        titleBarOverlay: { color: "#121214", symbolColor: "#dbdee1", height: 32 },
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: true
        }
    });

    win.webContents.setUserAgent(UA);

    win.webContents.setWindowOpenHandler(({ url }) => {
        if (isDiscord(url)) return { action: "allow" };
        openExternal(url);
        return { action: "deny" };
    });
    win.webContents.on("will-navigate", (e, url) => {
        if (!isDiscord(url)) { e.preventDefault(); openExternal(url); }
    });
    // Une redirection serveur ne doit pas non plus emmener la fenêtre (et son accès à BludNative) hors de Discord.
    win.webContents.on("will-redirect", (e, url) => {
        if (e.isMainFrame && !isDiscord(url)) { e.preventDefault(); openExternal(url); }
    });

    // Menu clic droit natif (barre d'écriture, champs de texte, texte sélectionné) : Discord web n'en a pas.
    win.webContents.on("context-menu", (_e, params) => {
        const wc = win!.webContents;
        const items: Electron.MenuItemConstructorOptions[] = [];
        if (params.isEditable && params.misspelledWord) {
            for (const s of params.dictionarySuggestions.slice(0, 5)) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
            if (params.dictionarySuggestions.length) items.push({ type: "separator" });
            items.push({ label: "Ajouter au dictionnaire", click: () => wc.session.addWordToSpellCheckerDictionary(params.misspelledWord) }, { type: "separator" });
        }
        if (params.isEditable) {
            const f = params.editFlags;
            items.push(
                { label: "Annuler", role: "undo", enabled: f.canUndo },
                { label: "Rétablir", role: "redo", enabled: f.canRedo },
                { type: "separator" },
                { label: "Couper", role: "cut", enabled: f.canCut },
                { label: "Copier", role: "copy", enabled: f.canCopy },
                { label: "Coller", role: "paste", enabled: f.canPaste },
                { label: "Coller sans mise en forme", role: "pasteAndMatchStyle", enabled: f.canPaste },
                { type: "separator" },
                { label: "Tout sélectionner", role: "selectAll", enabled: f.canSelectAll }
            );
        } else if (params.selectionText.trim()) {
            items.push({ label: "Copier", role: "copy" });
        }
        if (!items.length) return;
        Menu.buildFromTemplate(items).popup({ window: win! });
        wc.executeJavaScript(`window.__bludLastNativeMenu = ${JSON.stringify(items.filter(i => i.label).map(i => i.label))}`).catch(() => {});
    });

    const css = fs.readFileSync(path.join(__dirname, "renderer.css"), "utf8");
    const vencordCss = readConfig().vencord ? fs.readFileSync(path.join(__dirname, "vencord", "browser.css"), "utf8") : "";
    win.webContents.on("dom-ready", () => {
        win?.webContents.insertCSS(css).catch(() => {});
        if (vencordCss) win?.webContents.insertCSS(vencordCss).catch(() => {});
    });

    win.on("page-title-updated", (e) => { e.preventDefault(); win?.setTitle("BludCord"); });
    // La fenêtre principale fermée = BludCord se ferme (y compris les comptes en arrière-plan).
    win.on("closed", () => { win = null; quitting = true; app.quit(); });

    win.loadURL("https://discord.com/app");

    if (withIntro) {
        const minTime = new Promise(r => setTimeout(r, 3000));
        const loaded = new Promise(r => win!.webContents.once("did-finish-load", r));
        const safety = new Promise(r => setTimeout(r, 15000));
        Promise.all([minTime, Promise.race([loaded, safety])]).then(() => {
            win?.show();
            splash?.close();
        });
    }

    const menu = Menu.buildFromTemplate([
        {
            label: "BludCord",
            submenu: [
                { label: "Rechercher une mise à jour", click: () => win?.webContents.send("bludcord:update-menu") },
                { type: "separator" },
                { label: "Recharger", accelerator: "Ctrl+R", click: () => win?.webContents.reload() },
                { label: "Outils de développement", accelerator: "Ctrl+Shift+I", click: () => win?.webContents.toggleDevTools() },
                { type: "separator" },
                { label: "Quitter", role: "quit" }
            ]
        },
        { label: "Édition", role: "editMenu" }
    ]);
    Menu.setApplicationMenu(menu);
}

// ---------- CSP : autorise les services utilisés par les plugins BludCord+ ----------
// Liste reprise de la configuration officielle d'BludCord+ (src/main/csp), GPL-3.0.
const C = ["connect-src"], I = [...C, "img-src"], CSS = ["style-src", "font-src"];
// Sécurité : aucun script externe dans la page (CDN publics = n'importe qui peut y publier du code).
const IM = [...I, "media-src"], IC = [...I, ...CSS], IMC = [...IM, ...CSS], ISC = [...IC, "worker-src"];
const CSP_ALLOW: Record<string, string[]> = {
    "*.github.io": IC, "github.com": IMC, "raw.githubusercontent.com": IMC, "*.gitlab.io": IC, "gitlab.com": IC,
    "*.codeberg.page": IC, "codeberg.org": IC, "*.githack.com": IC, "jsdelivr.net": IC,
    "fonts.googleapis.com": [...C, ...CSS], "fonts.gstatic.com": [...C, ...CSS], "fonts.google.com": C,
    "i.imgur.com": I, "i.ibb.co": I, "i.pinimg.com": I, "files.catbox.moe": IC,
    "cdn.discordapp.com": IMC, "media.discordapp.net": I, "images-ext-1.discordapp.net": I, "images-ext-2.discordapp.net": I,
    "cdnjs.cloudflare.com": ISC, "cdn.jsdelivr.net": ISC,
    "api.github.com": C, "avatars.githubusercontent.com": I,
    "ws.audioscrobbler.com": C, "musicbrainz.org": C, "*.listenbrainz.org": C, "coverartarchive.org": C, "archive.org": C, "*.archive.org": C,
    "translate-pa.googleapis.com": C, "translate.googleapis.com": C,
    "*.vencord.dev": I, "manti.vendicated.dev": I, "decor.fieryflames.dev": C, "ugc.decor.fieryflames.dev": I,
    "sponsor.ajay.app": C, "dearrow-thumb.ajay.app": I, "usrbg.is-hardly.online": I, "icons.duckduckgo.com": I,
    "*.tenor.com": IM, "*.tenor.co": IM, "*.giphy.com": IM, "static.klipy.com": IM,
    "equicord.org": I, "*.equicord.org": I,
    "api.spotify.com": C, "*.scdn.co": IM, "*.sndcdn.com": IM, "*.mzstatic.com": I, "audio-ssl.itunes.apple.com": IM,
    "*.tidal.com": IM, "embed.tidal.com": ["frame-src"], "lyrica.thororen.com": C, "dc.songspotlight.nexpid.xyz": C,
    "api.stats.fm": C, "timezone.creations.works": C, "openrouter.ai": C, "embed.sammcheese.net": C, "encrypting.host": C,
    "api.thecatapi.com": C, "api.thedogapi.com": C, "www.reddit.com": C, "nekos.best": C,
    "huggingface.co": C, "*.huggingface.co": C, "*.hf.co": C,
    "st.ayaka.one": I, "placeholder.nin0.dev": I, "twemoji.maxcdn.com": I, "shiggy.thororen.com": I,
    "gb.obamabot.me": I, "nekocord.dev": I, "paicord.llsc12.me": I, "file.coffee": I, "backend.aliucord.com": I, "sysspa.alyxia.dev": I
};

function patchCsp(value: string): string {
    const dirs = new Map<string, string[]>();
    for (const part of value.split(";")) {
        const [k, ...v] = part.trim().split(/\s+/);
        if (k && !dirs.has(k)) dirs.set(k, v);
    }
    for (const [host, directives] of Object.entries(CSP_ALLOW)) {
        for (const d of directives) {
            const list = dirs.get(d) ?? (dirs.has("default-src") ? [...dirs.get("default-src")!] : null);
            if (!list) continue; // directive absente et pas de default-src : déjà tout autorisé
            if (!list.includes(host)) list.push(host);
            dirs.set(d, list);
        }
    }
    // Logo BludCord intégré en data: (images uniquement).
    const img = dirs.get("img-src");
    if (img && !img.includes("data:")) img.push("data:");
    return [...dirs.entries()].map(([k, v]) => [k, ...v].join(" ")).join("; ");
}

// ---------- Permissions & partage d'écran ----------
function setupSession() {
    const ses = session.defaultSession;
    const allowed = new Set(["media", "notifications", "fullscreen", "clipboard-sanitized-write", "clipboard-read", "display-capture"]);

    ses.setPermissionRequestHandler((_wc, perm, cb, details) => {
        cb(allowed.has(perm) && isDiscord(details.requestingUrl || ""));
    });
    ses.setPermissionCheckHandler((_wc, perm, origin) => allowed.has(perm) && isDiscord(origin || ""));

    // Garde en mémoire (jamais sur disque) l'en-tête d'auth des requêtes de la page,
    // pour les appels API de secours des outils BludCord.
    ses.webRequest.onBeforeSendHeaders({ urls: ["https://discord.com/api/*"] }, (d, cb) => {
        const hd = d.requestHeaders;
        const get = (k: string) => hd[k] ?? hd[k.toLowerCase()];
        // On ne copie que des requêtes de Discord lui-même (pas les nôtres, marquées).
        if (get("Authorization") && !get("X-BludCord")) {
            const keep: Record<string, string> = {};
            for (const k of ["Authorization", "X-Super-Properties", "X-Discord-Locale", "X-Discord-Timezone", "X-Debug-Options"]) {
                const v = get(k);
                if (v) keep[k] = v;
            }
            discordHeaders = keep;
        }
        if (get("X-BludCord")) { delete hd["X-BludCord"]; delete hd["x-bludcord"]; }
        cb({ requestHeaders: hd });
    });

    // Pas de badges BludCord+ / BludCord+ (donateurs, contributeurs) : leurs listes ne sont pas chargées.
    ses.webRequest.onBeforeRequest({ urls: ["https://badges.vencord.dev/*", "https://badge.equicord.org/*", "https://badges.equicord.org/*"] },
        (_d, cb) => cb({ cancel: true }));

    ses.webRequest.onHeadersReceived({ urls: ["https://discord.com/*"] }, (d, cb) => {
        const headers = d.responseHeaders ?? {};
        if (d.resourceType === "mainFrame" || d.resourceType === "subFrame") {
            for (const name of Object.keys(headers)) {
                const lower = name.toLowerCase();
                if (lower === "content-security-policy-report-only") delete headers[name];
                else if (lower === "content-security-policy") headers[name] = headers[name].map(patchCsp);
            }
        }
        cb({ responseHeaders: headers });
    });

    // Partage d'écran : toujours demander quoi partager (jamais de capture silencieuse).
    ses.setDisplayMediaRequestHandler(async (req, cb) => {
        try {
            if (!isDiscord(req.frame?.url ?? "") || !win || win.isDestroyed()) return cb({});
            const sources = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 0, height: 0 } });
            const screens = sources.filter(s => s.id.startsWith("screen:"));
            const windows = sources.filter(s => s.id.startsWith("window:") && s.name && !/^BludCord/.test(s.name)).slice(0, 6);
            const choices = [
                ...screens.map((s, i) => ({ s, label: screens.length > 1 ? `Écran ${i + 1}` : "Écran entier" })),
                ...windows.map(s => ({ s, label: s.name.length > 40 ? s.name.slice(0, 39) + "…" : s.name }))
            ];
            if (!choices.length) return cb({});
            const r = await dialog.showMessageBox(win, {
                type: "question", title: "Partage d'écran", noLink: true,
                message: "Que veux-tu partager ?",
                detail: "Discord demande à partager ton écran. Choisis un écran ou une fenêtre, ou annule.",
                buttons: [...choices.map(c => c.label), "Annuler"], cancelId: choices.length, defaultId: choices.length
            });
            const pick = choices[r.response];
            cb(pick ? { video: pick.s } : {});
        } catch {
            cb({});
        }
    });
}

// ---------- IPC ----------
// Seule la page Discord de la fenêtre principale (cadre principal) peut appeler BludCord.
// Ni les fenêtres des autres comptes, ni un iframe, ni une page hors Discord.
function trusted(e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
    const f = e.senderFrame;
    return !!win && !win.isDestroyed() && e.sender === win.webContents && !!f && f === e.sender.mainFrame && isDiscord(f.url);
}
function handle(channel: string, fn: (e: Electron.IpcMainInvokeEvent, ...args: any[]) => any) {
    ipcMain.handle(channel, (e, ...args) => {
        if (!trusted(e)) throw new Error("Origine refusée");
        return fn(e, ...args);
    });
}
async function translate(text: string, lang: string) {
    if (typeof text !== "string" || !text.trim()) throw new Error("Texte vide");
    const tl = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(lang) ? lang : "fr";
    const q = encodeURIComponent(text.slice(0, 4500));
    const key = tl + "|" + text;
    const cached = translateCache.get(key);
    if (cached) return cached;

    let result: { text: string; source: string } | null = null;
    let lastErr = "";
    // Source 1 : Google Translate (gtx)
    try {
        const res = await net.fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=${encodeURIComponent(tl)}&q=${q}`);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data: any = await res.json();
        result = { text: (data?.[0] ?? []).map((c: any[]) => c?.[0] ?? "").join(""), source: String(data?.[2] ?? "?") };
    } catch (e) { lastErr = String((e as Error).message); }
    // Source 2 (secours) : point d'accès de l'extension Chrome de Google
    if (!result) {
        try {
            const res = await net.fetch(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(tl)}&q=${q}`);
            if (!res.ok) throw new Error("HTTP " + res.status);
            const data: any = await res.json();
            const first = Array.isArray(data) ? data[0] : null;
            if (Array.isArray(first)) result = { text: String(first[0] ?? ""), source: String(first[1] ?? "?") };
            else if (typeof first === "string") result = { text: first, source: "?" };
            else throw new Error("réponse inattendue");
        } catch (e) { lastErr += " / " + String((e as Error).message); }
    }
    if (!result || !result.text) throw new Error("services de traduction indisponibles (" + lastErr + ")");
    if (translateCache.size > 300) translateCache.clear();
    translateCache.set(key, result);
    return result;
}
const translateCache = new Map<string, { text: string; source: string }>();

// Vérifie l'empreinte SHA-256 d'un exécutable téléchargé avant de l'utiliser.
const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");
async function expectedHash(url: string, fileName: string | null): Promise<string> {
    const res = await net.fetch(url);
    if (!res.ok) throw new Error("empreinte indisponible (HTTP " + res.status + ")");
    const text = await res.text();
    for (const line of text.split(/\r?\n/)) {
        const m = line.trim().match(/^([a-f0-9]{64})(?:\s+\*?(.+))?$/i);
        if (m && (!fileName || m[2]?.trim() === fileName)) return m[1].toLowerCase();
    }
    throw new Error("empreinte introuvable");
}

function ytDlpPath() { return path.join(app.getPath("userData"), "bin", "yt-dlp.exe"); }

async function ensureYtDlp(progress: (s: string) => void) {
    const p = ytDlpPath();
    if (fs.existsSync(p) && fs.statSync(p).size > 1_000_000) return p;
    progress("Téléchargement de yt-dlp (première utilisation)...");
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const res = await net.fetch("https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe");
    if (!res.ok) throw new Error("Impossible de récupérer yt-dlp (HTTP " + res.status + ")");
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1_000_000) throw new Error("Fichier yt-dlp invalide");
    const want = await expectedHash("https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS", "yt-dlp.exe");
    if (sha256(buf) !== want) throw new Error("yt-dlp téléchargé corrompu ou modifié (empreinte SHA-256 différente) : refusé");
    fs.writeFileSync(p, buf);
    return p;
}

// ffmpeg (build « essentials » de gyan.dev, lié depuis ffmpeg.org) : nécessaire pour
// assembler vidéo + audio, YouTube ne fournissant plus de fichiers déjà assemblés.
function ffmpegPath() { return path.join(app.getPath("userData"), "bin", "ffmpeg.exe"); }

async function ensureFfmpeg(progress: (s: string, pct?: number) => void): Promise<string | null> {
    const p = ffmpegPath();
    if (fs.existsSync(p) && fs.statSync(p).size > 10_000_000) return p;
    try {
        const tmpDir = path.join(app.getPath("temp"), "bludcord-ffmpeg-" + Date.now());
        fs.mkdirSync(tmpDir, { recursive: true });
        const zip = path.join(tmpDir, "ffmpeg.zip");
        const res = await net.fetch("https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip");
        if (!res.ok || !res.body) throw new Error("HTTP " + res.status);
        const total = Number(res.headers.get("content-length")) || 0;
        const out = fs.createWriteStream(zip);
        let got = 0;
        const reader = res.body.getReader();
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            got += value.length;
            out.write(Buffer.from(value));
            if (total) progress(`Téléchargement de ffmpeg (première utilisation) ${Math.round(got / total * 100)} %`, got / total);
        }
        await new Promise<void>(r => out.end(() => r()));
        progress("Vérification de ffmpeg...");
        const want = await expectedHash("https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip.sha256", null);
        if (sha256(fs.readFileSync(zip)) !== want) throw new Error("archive ffmpeg corrompue ou modifiée (empreinte SHA-256 différente)");
        progress("Extraction de ffmpeg...");
        await new Promise<void>((resolve, reject) => {
            const ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
                `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${tmpDir.replace(/'/g, "''")}' -Force`], { windowsHide: true });
            ps.on("error", reject);
            ps.on("close", c => c === 0 ? resolve() : reject(new Error("extraction (code " + c + ")")));
        });
        const find = (dir: string): string | null => {
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, e.name);
                if (e.isDirectory()) { const f = find(full); if (f) return f; }
                else if (e.name.toLowerCase() === "ffmpeg.exe") return full;
            }
            return null;
        };
        const exe = find(tmpDir);
        if (!exe) throw new Error("ffmpeg.exe introuvable dans l'archive");
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.copyFileSync(exe, p);
        fs.rmSync(tmpDir, { recursive: true, force: true });
        return p;
    } catch (e) {
        progress("ffmpeg indisponible (" + String((e as Error).message) + "), qualité réduite");
        return null;
    }
}

function downloadVideo(sender: Electron.WebContents, url: string): Promise<{ folder: string }> {
    return new Promise(async (resolve, reject) => {
        const h = hostOf(url);
        if (!h || !VIDEO_HOST.test(h) || !/^https:\/\//i.test(url)) return reject(new Error("Lien YouTube ou TikTok attendu"));

        const send = (text: string, pct?: number) => { try { sender.send("bludcord:video-progress", { text, pct }); } catch {} };
        let bin: string;
        try { bin = await ensureYtDlp(t => send(t)); } catch (e) { return reject(e); }

        const folder = path.join(app.getPath("downloads"), "BludCord");
        fs.mkdirSync(folder, { recursive: true });

        const ffmpeg = await ensureFfmpeg((t, pct) => send(t, pct));
        const args = ffmpeg
            // H.264 (avc1) en priorité : lisible par tous les lecteurs et par Discord.
            ? ["-f", "bv*[vcodec^=avc1]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b", "-S", "vcodec:h264,res,acodec:m4a",
                "--merge-output-format", "mp4", "--ffmpeg-location", ffmpeg]
            // Sans ffmpeg : formats déjà assemblés (YouTube via d'autres clients, souvent 360p max).
            : ["-f", "b[ext=mp4]/b", "--extractor-args", "youtube:player_client=web_safari,ios,android_vr,default"];
        args.push(
            "--no-playlist", "--newline", "--no-mtime",
            "-o", path.join(folder, "%(title).80s [%(id)s].%(ext)s"),
            url
        );
        const proc = spawn(bin, args, { windowsHide: true });
        let lastErr = "";
        const onLine = (buf: Buffer) => {
            for (const line of buf.toString().split(/\r?\n/)) {
                const m = line.match(/\[download\]\s+([\d.]+)%/);
                if (m) send("Téléchargement " + m[1] + " %", parseFloat(m[1]) / 100);
                if (/ERROR/i.test(line)) lastErr = line.replace(/^ERROR:\s*/i, "");
            }
        };
        proc.stdout.on("data", onLine);
        proc.stderr.on("data", onLine);
        proc.on("error", reject);
        proc.on("close", code => {
            if (code === 0) { shell.openPath(folder); resolve({ folder }); }
            else reject(new Error(lastErr || "yt-dlp a échoué (code " + code + ")"));
        });
    });
}

async function saveEmojis(guildName: string, emojis: { id: string; name: string; animated: boolean }[]) {
    const safe = (s: string) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 60) || "serveur";
    const folder = path.join(app.getPath("downloads"), "BludCord-Emojis", safe(guildName));
    fs.mkdirSync(folder, { recursive: true });
    let ok = 0;
    for (const e of emojis) {
        if (!/^\d{5,25}$/.test(e.id)) continue;
        const ext = e.animated ? "gif" : "png";
        try {
            const res = await net.fetch(`https://cdn.discordapp.com/emojis/${e.id}.${ext}?size=128&quality=lossless`);
            if (!res.ok) continue;
            fs.writeFileSync(path.join(folder, `${safe(e.name)}_${e.id}.${ext}`), Buffer.from(await res.arrayBuffer()));
            ok++;
        } catch {}
    }
    shell.openPath(folder);
    return { folder, count: ok };
}

// En-têtes que le client Discord envoie lui-même (gardés en mémoire uniquement).
// La page s'en sert pour que ses appels soient identiques à ceux de Discord.
let discordHeaders: Record<string, string> | null = null;

// ---------- Multi-comptes : fenêtres Discord cachées, une session isolée par compte ----------
let quitting = false;
const accWindows = new Map<string, BrowserWindow>();
const accState = new Map<string, { loggedIn: boolean; name?: string }>();

function notifyAccounts() { win?.webContents.send("bludcord:accounts-changed"); }

// Lit le nom affiché dans le panneau utilisateur (en bas à gauche) de la fenêtre du compte.
const READ_ACCOUNT_JS = `(() => {
    if (!location.pathname.startsWith("/channels")) return { loggedIn: false };
    const btn = document.querySelector('button[aria-label="Paramètres utilisateur"], button[aria-label="User Settings"]');
    let p = btn, name = null;
    for (let i = 0; i < 8 && p && !name; i++) {
        p = p.parentElement;
        const lines = (p && p.innerText || "").split("\\n").map(s => s.trim()).filter(Boolean);
        if (lines.length >= 2) name = lines[0];
    }
    return { loggedIn: true, name };
})()`;

function openAccountWindow(acc: Account, show: boolean) {
    const existing = accWindows.get(acc.id);
    if (existing && !existing.isDestroyed()) { if (show) { existing.show(); existing.focus(); } return existing; }

    const w = new BrowserWindow({
        width: 1000, height: 720, show, title: "BludCord · compte en arrière-plan",
        backgroundColor: "#1e1f22", autoHideMenuBar: true, icon: path.join(__dirname, "icon.png"),
        webPreferences: { partition: "persist:" + acc.id, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
    });
    w.webContents.setUserAgent(UA);
    // Fenêtre cachée : jamais de micro, caméra ou capture d'écran.
    w.webContents.session.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === "notifications" ? false : perm === "fullscreen"));
    w.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: "deny" }; });
    w.webContents.on("will-navigate", (e, url) => { if (!isDiscord(url)) { e.preventDefault(); openExternal(url); } });
    // Fermer la fenêtre la masque seulement : le compte reste en ligne.
    w.on("close", e => { if (!quitting && accWindows.get(acc.id) === w) { e.preventDefault(); w.hide(); } });
    w.on("closed", () => { if (accWindows.get(acc.id) === w) accWindows.delete(acc.id); accState.delete(acc.id); notifyAccounts(); });
    w.loadURL("https://discord.com/app");
    accWindows.set(acc.id, w);

    // Surveille la connexion ; dès que le compte est connecté pendant l'ajout, on masque la fenêtre.
    let wasLogged = false;
    const timer = setInterval(async () => {
        if (w.isDestroyed()) { clearInterval(timer); return; }
        try {
            const s = await w.webContents.executeJavaScript(READ_ACCOUNT_JS, true);
            accState.set(acc.id, s);
            if (s.loggedIn && s.name && s.name !== acc.name) {
                const cfg = readConfig();
                const a = cfg.accounts.find(x => x.id === acc.id);
                if (a) { a.name = s.name; acc.name = s.name; writeConfig(cfg); }
            }
            if (s.loggedIn && !wasLogged) { wasLogged = true; if (w.isVisible() && show) setTimeout(() => !w.isDestroyed() && w.hide(), 2500); }
            notifyAccounts();
        } catch { /* page en cours de chargement */ }
    }, 4000);
    return w;
}

function startAllAccounts() { for (const a of readConfig().accounts) openAccountWindow(a, false); }
function stopAllAccounts() {
    for (const [id, w] of accWindows) { accWindows.delete(id); if (!w.isDestroyed()) w.destroy(); }
    accState.clear();
    notifyAccounts();
}

function setupAccountsIpc() {
    handle("bludcord:accounts-list", () => readConfig().accounts.map(a => ({
        id: a.id, name: a.name, running: accWindows.has(a.id), loggedIn: !!accState.get(a.id)?.loggedIn
    })));
    handle("bludcord:accounts-add", () => {
        const cfg = readConfig();
        const acc: Account = { id: "acc-" + Date.now(), name: "Nouveau compte" };
        cfg.accounts.push(acc);
        writeConfig(cfg);
        openAccountWindow(acc, true);
        notifyAccounts();
        return acc.id;
    });
    handle("bludcord:accounts-show", (_e, id: string) => {
        const acc = readConfig().accounts.find(a => a.id === id);
        if (acc) openAccountWindow(acc, true);
    });
    handle("bludcord:accounts-remove", async (_e, id: string) => {
        if (!/^acc-\d+$/.test(String(id))) throw new Error("Compte inconnu");
        const cfg = readConfig();
        const w = accWindows.get(id);
        accWindows.delete(id);
        if (w && !w.isDestroyed()) w.destroy();
        cfg.accounts = cfg.accounts.filter(a => a.id !== id);
        writeConfig(cfg);
        // Efface la session de ce compte (déconnexion locale, aucune donnée gardée).
        await session.fromPartition("persist:" + id).clearStorageData().catch(() => {});
        notifyAccounts();
    });
    handle("bludcord:accounts-set-on", (_e, on: boolean) => {
        writeConfig({ ...readConfig(), accountsOn: !!on });
        if (on) startAllAccounts(); else stopAllAccounts();
    });
}

// ---------- Plugins personnels (fichiers .js dans %APPDATA%\BludCord\plugins) ----------
const pluginsDir = () => path.join(app.getPath("userData"), "plugins");
const EXAMPLE = `// @name Exemple
// @description Plugin d'exemple : ajoute « Copier l'identifiant » au clic droit des messages.
// Un plugin renvoie un objet { start(), stop() }. L'objet « api » donne accès aux outils BludCord.

return {
    start() {
        api.toast("Plugin Exemple démarré");
        api.addMessageMenuItem("Copier l'identifiant", ctx => {
            navigator.clipboard.writeText(ctx.messageId);
            api.toast("Identifiant copié : " + ctx.messageId, "ok");
        });
    },
    stop() {
        // Les entrées de menu, abonnements, styles et minuteurs créés via api sont retirés automatiquement.
    }
};
`;

function ensurePluginsDir() {
    const dir = pluginsDir();
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "Exemple.js"), EXAMPLE);
    }
    return dir;
}

function safePluginFile(file: string): string {
    const base = path.basename(String(file));
    if (base !== file || !PLUGIN_FILE.test(base)) throw new Error("Nom de fichier invalide");
    return path.join(pluginsDir(), base);
}

// Plugins acceptés : .js, .jsx, .ts, .tsx
const PLUGIN_FILE = /^[\w\-. ()À-ÿ]{1,80}\.(js|jsx|ts|tsx)$/i;

function parsePlugin(file: string, code: string) {
    const meta = (k: string) => code.match(new RegExp(`^[ \\t]*//[ \\t]*@${k}[ \\t]+(\\S.*)$`, "m"))?.[1].trim();
    return { file, name: meta("name") || file.replace(/\.(js|jsx|ts|tsx)$/i, ""), description: meta("description") || "", code };
}

// ---------- Plugins en dossier (index.tsx + components.tsx + style.css + README.md…) ----------
const FOLDER_NAME = /^[\w\-. ()À-ÿ]{1,80}$/;
const MAX_FOLDER_BYTES = 8 * 1024 * 1024;

function safePluginFolder(name: string): string {
    if (path.basename(String(name)) !== name || !FOLDER_NAME.test(name) || /\.(js|jsx|ts|tsx)$/i.test(name)) throw new Error("Nom de dossier invalide");
    return path.join(pluginsDir(), name);
}

function parseFolder(name: string) {
    const root = path.join(pluginsDir(), name);
    const files = listFolderFiles(root);
    const entry = folderEntry(files);
    if (!entry) return null;
    const code = fs.readFileSync(path.join(root, entry), "utf8");
    const base = parsePlugin(entry, code);
    let description = base.description;
    let title: string | undefined;
    const readme = files.find(f => /^readme\.md$/i.test(f));
    if (readme) {
        const lines = fs.readFileSync(path.join(root, readme), "utf8").split(/\r?\n/).map(l => l.trim());
        title = lines.find(l => /^#\s+/.test(l))?.replace(/^#\s+/, "");
        description ||= lines.find(l => l && !l.startsWith("#") && !l.startsWith("!") && !l.startsWith("<")) ?? "";
    }
    const sig = folderSignature(root, files);
    const metaName = code.match(/^[ \t]*\/\/[ \t]*@name[ \t]+(\S.*)$/m)?.[1].trim();
    const defName = code.match(/definePlugin\s*\(\s*\{[\s\S]*?\bname\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
    const defDesc = code.match(/definePlugin\s*\(\s*\{[\s\S]*?\bdescription\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
    return {
        file: name, folder: true, entry, files,
        name: metaName || defName || title || name,
        description: description || defDesc || "",
        code: folderCode(code, sig)
    };
}

function copyFolder(src: string, dest: string) {
    const files = listFolderFiles(src);
    let total = 0;
    for (const f of files) total += fs.statSync(path.join(src, f)).size;
    if (total > MAX_FOLDER_BYTES) throw new Error("Dossier trop lourd (plus de 8 Mo de code)");
    fs.rmSync(dest, { recursive: true, force: true });
    for (const f of files) {
        fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true });
        fs.copyFileSync(path.join(src, f), path.join(dest, f));
    }
    return files;
}

// Importe des dossiers ou des fichiers choisis par l'utilisateur dans le dossier des plugins.
function importPaths(paths: string[]): { imported: string[]; errors: string[] } {
    const dir = ensurePluginsDir();
    const imported: string[] = [], errors: string[] = [];
    const looseFiles: string[] = [];
    for (const p of paths) {
        try {
            const st = fs.statSync(p);
            if (st.isDirectory()) {
                const name = path.basename(p).replace(/[^\w\-. ()À-ÿ]/g, "_").slice(0, 60);
                const files = listFolderFiles(p);
                if (!folderEntry(files)) { errors.push(`${path.basename(p)} : aucun index.tsx / index.ts / index.js dans le dossier`); continue; }
                copyFolder(p, safePluginFolder(name));
                imported.push(name);
            } else if (FOLDER_FILE.test(p)) looseFiles.push(p);
            else errors.push(`${path.basename(p)} : type de fichier non pris en charge`);
        } catch (e: any) { errors.push(`${path.basename(p)} : ${e?.message ?? e}`); }
    }
    if (looseFiles.length) {
        const code = looseFiles.filter(f => /\.(tsx|ts|jsx|js)$/i.test(f));
        if (looseFiles.length === 1 && code.length === 1) {
            // Un seul fichier de code : plugin d'un seul fichier.
            const base = path.basename(code[0]).replace(/[^\w\-. ()À-ÿ]/g, "_");
            fs.copyFileSync(code[0], safePluginFile(base));
            imported.push(base);
        } else if (code.length) {
            // Plusieurs fichiers (index.tsx, components.tsx, style.css…) : regroupés dans un dossier
            // portant le nom de leur dossier d'origine.
            const names = looseFiles.map(f => path.basename(f));
            if (!folderEntry(names)) errors.push("Plusieurs fichiers choisis mais aucun index.tsx / index.ts / index.js parmi eux");
            else {
                const name = path.basename(path.dirname(looseFiles[0])).replace(/[^\w\-. ()À-ÿ]/g, "_").slice(0, 60) || "Plugin";
                const dest = safePluginFolder(name);
                fs.rmSync(dest, { recursive: true, force: true });
                fs.mkdirSync(dest, { recursive: true });
                for (const f of looseFiles) fs.copyFileSync(f, path.join(dest, path.basename(f)));
                imported.push(name);
            }
        } else errors.push("Aucun fichier de code (.ts, .tsx, .js, .jsx) parmi les fichiers choisis");
    }
    return { imported, errors };
}

function setupIpc() {
    handle("bludcord:plugins-list", () => {
        const dir = ensurePluginsDir();
        const out: any[] = [];
        for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            try {
                if (e.isFile() && PLUGIN_FILE.test(e.name)) out.push(parsePlugin(e.name, fs.readFileSync(path.join(dir, e.name), "utf8")));
                else if (e.isDirectory() && FOLDER_NAME.test(e.name)) { const f = parseFolder(e.name); if (f) out.push(f); }
            } catch { /* fichier illisible : ignoré */ }
        }
        return out;
    });
    // Glisser-déposer : le preload ne transmet que des chemins de fichiers réellement déposés.
    handle("bludcord:plugins-import", (_e, paths: string[]) => importPaths((Array.isArray(paths) ? paths : []).map(String).filter(p => path.isAbsolute(p))));
    handle("bludcord:plugins-pick", async (e, mode: "folder" | "files") => {
        const w = BrowserWindow.fromWebContents(e.sender) ?? undefined;
        const r = await dialog.showOpenDialog(w!, mode === "folder"
            ? { title: "Choisis le dossier du plugin", properties: ["openDirectory", "multiSelections"] }
            : {
                title: "Choisis les fichiers du plugin", properties: ["openFile", "multiSelections"],
                filters: [{ name: "Plugins (.ts, .tsx, .js, .jsx, .css, .md)", extensions: ["ts", "tsx", "js", "jsx", "css", "md"] }, { name: "Tous les fichiers", extensions: ["*"] }]
            });
        if (r.canceled || !r.filePaths.length) return { imported: [], errors: [], canceled: true };
        return importPaths(r.filePaths);
    });
    handle("bludcord:plugins-open", (_e, name: string) => {
        const p = /\.(js|jsx|ts|tsx)$/i.test(name) ? safePluginFile(name) : safePluginFolder(name);
        if (fs.statSync(p).isDirectory()) return shell.openPath(p);
        shell.showItemInFolder(p);
        return "";
    });
    handle("bludcord:plugins-save", (_e, oldFile: string | null, name: string, description: string, code: string, ext?: string) => {
        ensurePluginsDir();
        const clean = String(name).trim().replace(/[^\w\-. ()À-ÿ]/g, "_").slice(0, 60);
        if (!clean) throw new Error("Donne un nom au plugin");
        const e = /^(js|jsx|ts|tsx)$/i.test(String(ext)) ? String(ext).toLowerCase() : (oldFile?.match(/\.(js|jsx|ts|tsx)$/i)?.[1] ?? "js");
        const file = `${clean}.${e}`;
        const body = String(code).replace(/^\s*\/\/\s*@(name|description)\b.*\r?\n?/gm, "");
        const desc = String(description).trim().replace(/\r?\n/g, " ");
        const content = `// @name ${String(name).trim().replace(/\r?\n/g, " ")}\n${desc ? `// @description ${desc}\n` : ""}${body}`;
        fs.writeFileSync(safePluginFile(file), content);
        if (oldFile && oldFile !== file) { try { fs.unlinkSync(safePluginFile(oldFile)); } catch {} }
        return file;
    });
    handle("bludcord:plugins-delete", (_e, file: string) => {
        if (/\.(js|jsx|ts|tsx)$/i.test(file)) fs.unlinkSync(safePluginFile(file));
        else fs.rmSync(safePluginFolder(file), { recursive: true, force: true });
        return true;
    });
    handle("bludcord:plugins-open-folder", () => shell.openPath(ensurePluginsDir()));
    handle("bludcord:insert-css", (e, css: string) => e.sender.insertCSS(String(css)));
    handle("bludcord:remove-css", (e, key: string) => e.sender.removeInsertedCSS(String(key)));

    handle("bludcord:api-headers", () => discordHeaders);
    handle("bludcord:translate", (_e, text: string, lang: string) => translate(text, lang));
    // Couleurs des boutons de fenêtre, alignées sur le thème Discord.
    ipcMain.on("bludcord:titlebar-colors", (e, bg: string, fg: string) => {
        if (!trusted(e)) return;
        const w = BrowserWindow.fromWebContents(e.sender);
        const ok = (c: string) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
        if (w && ok(bg) && ok(fg)) { try { w.setTitleBarOverlay({ color: bg, symbolColor: fg, height: 32 }); } catch {} }
    });
    // Appelé par le preload au démarrage de la page : on vérifie au moins la fenêtre.
    ipcMain.on("bludcord:get-config-sync", e => {
        e.returnValue = win && e.sender === win.webContents ? { ...readConfig(), pluginsDir: ensurePluginsDir() } : null;
    });
    handle("bludcord:set-vencord", (_e, v: boolean) => { writeConfig({ ...readConfig(), vencord: !!v }); return !!v; });
    handle("bludcord:get-intro", () => readConfig().intro);
    handle("bludcord:set-intro", (_e, v: boolean) => { writeConfig({ ...readConfig(), intro: !!v }); return !!v; });
    handle("bludcord:download-video", (e, url: string) => downloadVideo(e.sender, String(url)));
    handle("bludcord:save-emojis", (_e, name: string, list: any[]) => saveEmojis(String(name), Array.isArray(list) ? list : []));
    handle("bludcord:update-check", () => checkForUpdate());
    handle("bludcord:update-install", e => downloadAndInstall(p => { if (!e.sender.isDestroyed()) e.sender.send("bludcord:update-progress", p); }));
}

// ---------- Démarrage ----------
if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

    app.whenReady().then(() => {
        setupSession();
        setupIpc();
        setupAccountsIpc();
        const cfg = readConfig();
        if (cfg.intro) createSplash();
        createMain(cfg.intro);
        if (cfg.accountsOn) setTimeout(startAllAccounts, 5000);
    });

    app.on("before-quit", () => { quitting = true; });

    app.on("window-all-closed", () => app.quit());
}
