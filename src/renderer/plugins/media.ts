import { api, currentLocation, errMsg, myId } from "../core/api";
import { addMessageMenuItem, removeMessageMenuItem } from "../core/messageMenu";
import { Native } from "../core/native";
import type { Plugin } from "../core/plugins";
import { h, jobStatus, toast } from "../core/ui";

const VIDEO_RE = /^https:\/\/(?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be|tiktok\.com)\//i;
let downloading = false;

export async function downloadVideo(url: string) {
    url = url.trim();
    if (!VIDEO_RE.test(url)) { toast("Colle un lien YouTube ou TikTok (https://...).", "err"); return; }
    if (downloading) { toast("Un téléchargement est déjà en cours.", "err"); return; }
    downloading = true;
    const st = jobStatus("Téléchargement vidéo");
    const off = Native.onVideoProgress(d => st.update(d.text, d.pct));
    try {
        const r = await Native.downloadVideo(url);
        st.done("Vidéo enregistrée dans " + r.folder);
    } catch (e) {
        st.done("Échec : " + String((e as any)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ""), true);
    } finally {
        off();
        downloading = false;
    }
}

export const VideoDownloader: Plugin = {
    id: "VideoDownloader",
    name: "Téléchargeur vidéo",
    description: "Télécharge une vidéo YouTube ou TikTok à partir de son lien (onglet Outils, ou clic droit sur un message qui contient le lien). Fichiers dans Téléchargements\\BludCord.",
    defaultEnabled: true,
    start() {
        addMessageMenuItem("video", ctx => {
            const link = [...ctx.root.querySelectorAll<HTMLAnchorElement>("a[href]")].map(a => a.href).find(u => VIDEO_RE.test(u));
            return link ? { label: "Télécharger la vidéo", action: () => downloadVideo(link) } : null;
        });
    },
    stop() { removeMessageMenuItem("video"); },
    tool(root) {
        const input = h("input", { class: "bc-input", type: "url", placeholder: "https://www.youtube.com/watch?v=... ou https://www.tiktok.com/@.../video/...", "aria-label": "Lien de la vidéo" });
        const go = () => downloadVideo(input.value);
        input.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
        root.append(
            h("p", { class: "bc-muted" }, "La première fois, BludCord récupère l'outil yt-dlp (version officielle sur GitHub)."),
            h("div", { class: "bc-input-row" }, input, h("button", { class: "bc-btn bc-btn-primary", onclick: go }, "Télécharger"))
        );
    }
};

async function exportEmojis() {
    const loc = currentLocation();
    if (!loc || loc.guild === "@me") { toast("Ouvre d'abord un de tes serveurs.", "err"); return; }
    try {
        const [me, guild] = await Promise.all([myId(), api("get", `/guilds/${loc.guild}`)]);
        if (guild.owner_id !== me) { toast("Export réservé aux serveurs dont tu es propriétaire.", "err"); return; }
        const emojis = (guild.emojis ?? []).map((e: any) => ({ id: e.id, name: e.name, animated: !!e.animated }));
        if (!emojis.length) { toast("Ce serveur n'a aucun emoji."); return; }
        toast(`Export de ${emojis.length} emoji(s)...`);
        const r = await Native.saveEmojis(guild.name, emojis);
        toast(`${r.count} emoji(s) enregistrés dans ${r.folder}`, "ok", 7000);
    } catch (e) {
        toast("Export impossible : " + errMsg(e), "err");
    }
}

export const EmojiExport: Plugin = {
    id: "EmojiExport",
    name: "Export d'emojis",
    description: "Enregistre sur ton PC les emojis d'un serveur dont tu es propriétaire (Téléchargements\\BludCord-Emojis).",
    defaultEnabled: true,
    tool(root) {
        root.append(
            h("div", { class: "bc-tool-row" },
                h("div", {}, h("div", { class: "bc-card-title" }, "Exporter les emojis du serveur ouvert"), h("div", { class: "bc-card-desc" }, "Uniquement tes serveurs.")),
                h("button", { class: "bc-btn bc-btn-primary", onclick: exportEmojis }, "Exporter"))
        );
    }
};

export const VencordPlugins: Plugin = {
    id: "Vencord",
    name: "Plugins BludCord+",
    description: "Active la bibliothèque de plus de 360 plugins BludCord+. Ils se gèrent dans Paramètres Discord → BludCord → Plugins. Le changement s'applique après redémarrage.",
    defaultEnabled: true,
    start() { Native.setVencord(true).then(() => { if (!Native.vencordLoaded) toast("Redémarre BludCord (Ctrl+R) pour charger les plugins BludCord+."); }); },
    stop() { Native.setVencord(false).then(() => { if (Native.vencordLoaded) toast("Les plugins BludCord+ seront retirés au prochain redémarrage (Ctrl+R)."); }); }
};

export const Intro: Plugin = {
    id: "Intro",
    name: "Intro BludCord",
    description: "Affiche l'animation du logo BludCord au lancement du client.",
    defaultEnabled: true,
    start() { Native.setIntro(true); },
    stop() { Native.setIntro(false); }
};
