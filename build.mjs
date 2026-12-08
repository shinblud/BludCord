import { build } from "esbuild";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("dist", { recursive: true });

const common = { bundle: true, minify: false, sourcemap: false, logLevel: "info" };

await build({
    ...common,
    entryPoints: { main: "src/main/main.ts", preload: "src/main/preload.ts" },
    outdir: "dist",
    platform: "node",
    format: "cjs",
    target: "node20",
    external: ["electron"]
});

await build({
    ...common,
    entryPoints: { renderer: "src/renderer/index.ts" },
    outdir: "dist",
    platform: "browser",
    format: "iife",
    target: "chrome120"
});

copyFileSync("src/main/splash.html", "dist/splash.html");
copyFileSync("assets/logo-256.png", "dist/logo-256.png");
copyFileSync("assets/logo-64.png", "dist/logo-64.png");
copyFileSync("assets/icon.png", "dist/icon.png");
copyFileSync("src/renderer/style.css", "dist/renderer.css");

mkdirSync("dist/bludcore", { recursive: true });
for (const f of ["browser.css", "LICENSE", "fr.json"]) {
    copyFileSync(`vendor/bludcord-plus/${f}`, `dist/bludcore/${f}`);
}

{
    const logo = "data:image/png;base64," + readFileSync("assets/logo-64.png").toString("base64");
    let js = readFileSync("vendor/bludcord-plus/browser.js", "utf8");
    let count = 0;
    for (const u of [
        "https://bludcord.invalid/assets/favicon.png",
        "https://bludcord.invalid/assets/icons/bludcore/icon-light.png",
        "https://bludcord.invalid/assets/icons/bludplus/modified.png"
    ]) {
        const n = js.split(u).length - 1;
        js = js.split(u).join(logo);
        count += n;
    }
    for (const vb of ["0 0 442.07 442.46", "0 0 610 586"]) {
        const re = new RegExp(`function (\\w+)\\(e\\)\\{return (\\w+)\\((\\w+),\\{\\.\\.\\.e,viewBox:"${vb.replace(/\./g, "\\.")}"\\}`);
        const m = js.match(re);
        if (!m) { console.warn("⚠ icône introuvable pour viewBox", vb); continue; }
        const [all, fn, h] = m;
        js = js.replace(all, `function ${fn}(e){return ${h}("img",{src:${JSON.stringify(logo)},alt:"BludCord",width:e?.width??24,height:e?.height??24,className:e?.className,style:{borderRadius:"50%",objectFit:"cover",...(e?.style||{})}});` + all.slice(`function ${fn}(e){`.length));
        count++;
    }
    writeFileSync("dist/bludcore/browser.js", js);
    console.log(`BludPlus : ${count} logo(s) remplacé(s) par BludCord`);
}
console.log("Build BludCord OK");
