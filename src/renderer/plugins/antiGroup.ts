import { api, errMsg, myId } from "../core/api";
import type { Plugin } from "../core/plugins";
import { toast } from "../core/ui";
import { Modules, waitFor } from "../core/webpack";

let active = false;
let flux: any = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
const handled = new Set<string>();

async function leaveIfAdded(ch: any) {
    if (!active || !ch || ch.type !== 3 || handled.has(ch.id)) return;
    handled.add(ch.id);
    try {
        const me = await myId();
        const owner = ch.ownerId ?? ch.owner_id;
        if (owner === me) return; // groupe créé par toi : on garde
        await api("del", `/channels/${ch.id}`);
        toast("AntiGroupe : tu as quitté un groupe où l'on t'avait ajouté.", "ok");
    } catch (err) {
        toast("AntiGroupe : impossible de quitter le groupe (" + errMsg(err) + ")", "err");
    }
}

const onChannelCreate = (e: any) => { leaveIfAdded(e?.channel); };

// Secours si le module d'événements de Discord est introuvable : on compare la liste des groupes.
async function startPolling() {
    try {
        const first = await api("get", "/users/@me/channels");
        for (const c of first) if (c.type === 3) handled.add(c.id);
    } catch { /* pas encore connecté */ }
    pollTimer = setInterval(async () => {
        try {
            const list = await api("get", "/users/@me/channels");
            for (const c of list) if (c.type === 3 && !handled.has(c.id)) leaveIfAdded(c);
        } catch {}
    }, 20_000);
}

export const AntiGroupe: Plugin = {
    id: "AntiGroupe",
    name: "AntiGroupe",
    description: "Quitte automatiquement les groupes privés dans lesquels quelqu'un t'ajoute (pas ceux que tu crées).",
    defaultEnabled: false,
    start() {
        active = true;
        waitFor(() => Modules.Flux, 30_000).then(f => {
            if (!active) return;
            flux = f;
            flux.subscribe("CHANNEL_CREATE", onChannelCreate);
        }).catch(() => { if (active) startPolling(); });
    },
    stop() {
        active = false;
        flux?.unsubscribe("CHANNEL_CREATE", onChannelCreate);
        flux = null;
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = null;
    }
};
