// Génère assets/icon.png (256x256) à partir du logo SVG. Lancer : npx electron tools/make-icon.js
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="256" height="256">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4d6a"/><stop offset="1" stop-color="#b0102e"/></linearGradient></defs>
<rect width="120" height="120" rx="26" fill="#121014"/>
<path fill="url(#g)" d="M60 14 C60 14 28 50 28 72 a32 32 0 0 0 64 0 C92 50 60 14 60 14 Z"/>
<text x="60" y="88" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="40" font-weight="900" fill="#fff">B</text></svg>`;

app.whenReady().then(async () => {
    const win = new BrowserWindow({ width: 256, height: 256, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
    await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(
        `<html><body style="margin:0;background:transparent">${svg}</body></html>`));
    await new Promise(r => setTimeout(r, 400));
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: 256, height: 256 });
    const out = path.join(__dirname, "..", "assets", "icon.png");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, img.resize({ width: 256, height: 256 }).toPNG());
    console.log("icon OK", out);
    app.quit();
});
