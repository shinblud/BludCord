// Traduit en français les textes des plugins BludCord+ (descriptions, options) une fois pour toutes.
// Usage : node tools/translate_fr.mjs <strings.json> [sortie=vendor/bludcord-plus/fr.json]
// strings.json : { strings: string[] } (extrait depuis la liste des plugins BludCord+ dans le client)
import fs from "node:fs";

const [, , input, output = "vendor/bludcord-plus/fr.json"] = process.argv;
const { strings } = JSON.parse(fs.readFileSync(input, "utf8"));
const out = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, "utf8")) : {};
const todo = strings.filter(s => !out[s]);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function gtx(text) {
    for (let i = 0; i < 6; i++) {
        const res = await fetch("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fr&dt=t", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
            body: "q=" + encodeURIComponent(text)
        });
        if (res.status === 429) { await sleep(5000 * (i + 1)); continue; }
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        return (data?.[0] ?? []).map(c => c?.[0] ?? "").join("");
    }
    throw new Error("limite atteinte");
}

// Lots de lignes : une chaîne par ligne (les retours à la ligne internes sont protégés).
const NL = " ⟦n⟧ ";
let batch = [], size = 0, done = 0;
async function flush() {
    if (!batch.length) return;
    const text = batch.map(s => s.replace(/\r?\n/g, NL)).join("\n");
    const tr = (await gtx(text)).split("\n");
    if (tr.length === batch.length) {
        batch.forEach((s, i) => { out[s] = tr[i].replace(/\s*⟦n⟧\s*/g, "\n").trim(); });
    } else {
        for (const s of batch) { out[s] = (await gtx(s.replace(/\r?\n/g, NL))).replace(/\s*⟦n⟧\s*/g, "\n").trim(); await sleep(400); }
    }
    done += batch.length;
    process.stdout.write(`\r${done}/${todo.length}`);
    fs.writeFileSync(output, JSON.stringify(out, null, 0));
    batch = []; size = 0;
    await sleep(900);
}
for (const s of todo) {
    if (size + s.length > 3500) await flush();
    batch.push(s); size += s.length + 1;
}
await flush();
console.log(`\nOK : ${Object.keys(out).length} traductions dans ${output}`);
