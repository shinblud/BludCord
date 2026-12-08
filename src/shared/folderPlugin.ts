// Plugins en dossier : liste des fichiers et empreinte, identiques côté principal et preload.
import fs from "node:fs";
import path from "node:path";

export const FOLDER_FILE = /\.(js|jsx|ts|tsx|css|md|json)$/i;

export function listFolderFiles(root: string, rel = "", depth = 0): string[] {
    if (depth > 4) return [];
    const out: string[] = [];
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (e.name.startsWith(".") || e.name === "node_modules") continue;
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) out.push(...listFolderFiles(root, r, depth + 1));
        else if (FOLDER_FILE.test(e.name)) out.push(r);
    }
    return out;
}

export function folderEntry(files: string[]): string | null {
    for (const n of ["index.tsx", "index.ts", "index.jsx", "index.js"]) if (files.includes(n)) return n;
    const code = files.filter(f => /\.(tsx|ts|jsx|js)$/i.test(f) && !f.includes("/"));
    return code.length === 1 ? code[0] : null;
}

// Empreinte : un changement dans n'importe quel fichier relance le plugin.
export function folderSignature(root: string, files: string[]): string {
    return files.map(f => { const s = fs.statSync(path.join(root, f)); return `${f}:${s.size}:${Math.round(s.mtimeMs)}`; }).join("|");
}

// « Code » d'un plugin en dossier tel que vu par BludCord : fichier d'entrée + empreinte.
export function folderCode(entryCode: string, sig: string): string {
    return `${entryCode}\n// @bludsig ${sig}`;
}
