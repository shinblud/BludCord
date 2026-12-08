// Mises à jour de BludCord : on lit la dernière « Release » publiée sur GitHub (shinblud/BludCord),
// on télécharge son installateur BludCord-Setup.exe, on le vérifie, puis on l'installe en silencieux
// et BludCord redémarre tout seul sur la nouvelle version.
import { app, net } from "electron";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const REPO = "shinblud/BludCord";
// Nom de l'installateur dans la Release : « BludCord-Setup.exe » ou « BludCord-Setup-1.8.0.exe ».
const ASSET = /^BludCord[-_. ]?Setup([-_ ]v?\d+(\.\d+)*)?\.exe$/i;
const UA = { "User-Agent": "BludCord-Updater", Accept: "application/vnd.github+json" };
// L'installateur ne peut venir que de GitHub (adresse de téléchargement et redirection).
const ALLOWED_HOSTS = /^(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)$/;

export interface UpdateInfo {
    current: string;
    available: boolean;
    version?: string;
    notes?: string;
    size?: number;
}

type Release = { version: string; notes: string; url: string; size: number; sha256?: string };
let latest: Release | null = null;
let busy = false;

function parse(v: string): number[] { return v.replace(/^v/i, "").split(/[.-]/).slice(0, 3).map(n => parseInt(n, 10) || 0); }
function newer(a: string, b: string): boolean {
    const x = parse(a), y = parse(b);
    for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
    return false;
}

export async function checkForUpdate(): Promise<UpdateInfo> {
    const current = app.getVersion();
    const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: UA });
    if (res.status === 404) return { current, available: false };
    if (!res.ok) throw new Error("GitHub ne répond pas (" + res.status + ")");
    const r = await res.json() as any;
    const version = String(r.tag_name ?? "").replace(/^v/i, "");
    const asset = (r.assets ?? []).find((a: any) => ASSET.test(String(a?.name ?? "")));
    if (!version || !asset || r.draft || r.prerelease || !newer(version, current)) return { current, available: false };
    const url = String(asset.browser_download_url ?? "");
    if (!url.startsWith(`https://github.com/${REPO}/releases/download/`)) return { current, available: false };
    const digest = typeof asset.digest === "string" && asset.digest.startsWith("sha256:") ? asset.digest.slice(7).toLowerCase() : undefined;
    latest = { version, notes: String(r.body ?? "").slice(0, 4000), url, size: Number(asset.size) || 0, sha256: digest };
    return { current, available: true, version, notes: latest.notes, size: latest.size };
}

// Télécharge puis lance l'installation. onProgress reçoit une fraction entre 0 et 1.
export async function downloadAndInstall(onProgress: (pct: number) => void): Promise<void> {
    if (busy) throw new Error("Mise à jour déjà en cours");
    if (!latest) await checkForUpdate();
    const rel = latest;
    if (!rel) throw new Error("Aucune mise à jour disponible");
    busy = true;
    try {
        const res = await net.fetch(rel.url, { headers: { "User-Agent": UA["User-Agent"] } });
        if (!res.ok || !res.body) throw new Error("Téléchargement impossible (" + res.status + ")");
        if (!ALLOWED_HOSTS.test(new URL(res.url || rel.url).hostname)) throw new Error("Adresse de téléchargement refusée");

        const dir = path.join(app.getPath("temp"), "BludCord-Update");
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `BludCord-Setup-${rel.version.replace(/[^\w.-]/g, "")}.exe`);
        const out = fs.createWriteStream(file);
        const hash = createHash("sha256");
        const total = rel.size || Number(res.headers.get("content-length")) || 0;
        let got = 0;
        const reader = res.body.getReader();
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            got += value.length;
            hash.update(value);
            if (!out.write(value)) await new Promise(r => out.once("drain", r));
            if (total) onProgress(Math.min(1, got / total));
        }
        await new Promise<void>((ok, ko) => out.end((e?: Error | null) => e ? ko(e) : ok()));

        // Vérifications : taille annoncée par GitHub et empreinte SHA-256 quand GitHub la fournit.
        if (rel.size && got !== rel.size) { fs.rmSync(file, { force: true }); throw new Error("Fichier incomplet, réessaie"); }
        if (rel.sha256 && hash.digest("hex") !== rel.sha256) { fs.rmSync(file, { force: true }); throw new Error("Fichier corrompu, réessaie"); }

        onProgress(1);
        // Installation silencieuse, puis l'installateur relance BludCord (--force-run).
        spawn(file, ["/S", "--force-run"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
        setTimeout(() => app.quit(), 400);
    } finally {
        busy = false;
    }
}
