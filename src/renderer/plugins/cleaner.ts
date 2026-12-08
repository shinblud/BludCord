// Nettoyage du compte : messages (DM, groupes, salons), amis, groupes, conversations privées.
// Sélection dans une fenêtre dédiée, confirmation, exécution lente avec bouton Arrêter.
import { api, currentLocation, errMsg, myId, sleep } from "../core/api";
import { addChannelMenuItem, addMessageMenuItem, removeChannelMenuItem, removeMessageMenuItem } from "../core/messageMenu";
import { pickItems, type PickItem } from "../core/picker";
import type { Plugin } from "../core/plugins";
import { confirmDialog, h, jobStatus, toast, type JobStatus } from "../core/ui";

type Ctl = { stop: boolean };
type Loc = { guild: string; channel: string; label: string };
let job: Ctl | null = null;

async function runJob(title: string, fn: (ctl: Ctl, st: JobStatus) => Promise<string>) {
    if (job) { toast("Une tâche de nettoyage est déjà en cours.", "err"); return; }
    const ctl: Ctl = { stop: false };
    job = ctl;
    const st = jobStatus(title, () => { ctl.stop = true; });
    try { st.done(await fn(ctl, st)); }
    catch (e) { st.done("Erreur : " + errMsg(e), true); }
    finally { job = null; }
}

// ---------- Données ----------
const userName = (u: any) => u?.global_name || u?.username || "Utilisateur";
const userAvatar = (u: any) => u?.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : null;
const groupName = (c: any) => c.name || (c.recipients ?? []).map(userName).join(", ") || "Groupe sans nom";

async function loadPrivateChannels() {
    const list: any[] = await api("get", "/users/@me/channels");
    // Plus récents d'abord (les identifiants Discord sont chronologiques).
    return list.sort((a, b) => (BigInt(b.last_message_id ?? 0) > BigInt(a.last_message_id ?? 0) ? 1 : -1));
}

function channelItem(c: any): PickItem {
    if (c.type === 1) {
        const u = c.recipients?.[0];
        return { id: c.id, label: userName(u), sub: u?.username ? "@" + u.username : "Message privé", avatar: userAvatar(u) };
    }
    return {
        id: c.id, label: groupName(c), sub: `Groupe · ${(c.recipients?.length ?? 0) + 1} membres`,
        avatar: c.icon ? `https://cdn.discordapp.com/channel-icons/${c.id}/${c.icon}.png?size=64` : null
    };
}

// ---------- Suppression de messages ----------
// Types de messages que l'auteur peut supprimer (normal, épinglage, réponse, commandes...).
const DELETABLE = new Set([0, 6, 19, 20, 21, 23, 24, 46]);

// Parcourt l'historique du plus récent au plus ancien (fiable même si la recherche
// Discord n'a pas encore indexé la conversation).
async function* myMessages(channel: string, me: string, ctl: Ctl, onScan: (n: number) => void) {
    let before: string | undefined;
    let scanned = 0;
    while (!ctl.stop) {
        const query: Record<string, string> = { limit: "100" };
        if (before) query.before = before;
        const batch: any[] = await api("get", `/channels/${channel}/messages`, { query });
        if (!batch?.length) return;
        scanned += batch.length;
        onScan(scanned);
        for (const m of batch) if (m.author?.id === me && DELETABLE.has(m.type)) yield m;
        before = batch[batch.length - 1].id;
        if (batch.length < 100) return;
        await sleep(700);
    }
}

async function deleteMessagesIn(locs: Loc[]) {
    const names = locs.length === 1 ? `« ${locs[0].label} »` : `${locs.length} conversations`;
    const ok = await confirmDialog("Supprimer tes messages",
        `Tous TES messages dans ${names} vont être supprimés, un par un (environ 1 par seconde). C'est irréversible. Tu peux arrêter à tout moment.`,
        "Supprimer mes messages");
    if (!ok) return;

    runJob("Suppression de tes messages", async (ctl, st) => {
        const me = await myId();
        let deleted = 0;
        for (let i = 0; i < locs.length && !ctl.stop; i++) {
            const loc = locs[i];
            const prefix = locs.length > 1 ? `[${i + 1}/${locs.length}] ${loc.label} · ` : "";
            let here = 0, scanned = 0;
            st.update(prefix + "lecture de l'historique...");
            for await (const m of myMessages(loc.channel, me, ctl, n => { scanned = n; st.update(prefix + `${here} supprimé(s) · ${scanned} messages parcourus`); })) {
                if (ctl.stop) break;
                try { await api("del", `/channels/${loc.channel}/messages/${m.id}`); here++; deleted++; }
                catch { /* message non supprimable : on passe */ }
                st.update(prefix + `${here} supprimé(s) · ${scanned} messages parcourus`);
                await sleep(1100);
            }
        }
        return (ctl.stop ? "Arrêté" : "Terminé") + ` : ${deleted} message(s) supprimé(s).`;
    });
}

async function pickConversationsForMessages() {
    let channels: any[];
    try { channels = await loadPrivateChannels(); } catch (e) { toast("Erreur : " + errMsg(e), "err"); return; }
    const items = channels.filter(c => c.type === 1 || c.type === 3).map(channelItem);
    const cur = currentLocation();
    if (cur && cur.guild !== "@me") items.unshift({ id: "current", label: "Salon ouvert actuellement", sub: "Salon de serveur affiché à l'écran" });
    if (!items.length) { toast("Aucune conversation trouvée."); return; }

    const ids = await pickItems({
        title: "Supprimer mes messages",
        description: "Coche les conversations où effacer tes messages. Pour un salon de serveur, fais clic droit dessus dans la liste de gauche.",
        items, okLabel: "Continuer"
    });
    if (!ids?.length) return;
    const byId = new Map(items.map(i => [i.id, i]));
    const locs: Loc[] = ids.map(id => id === "current"
        ? { guild: cur!.guild, channel: cur!.channel, label: "salon ouvert" }
        : { guild: "@me", channel: id, label: byId.get(id)?.label ?? id });
    deleteMessagesIn(locs);
}

// ---------- Amis / groupes / DM ----------
async function bulkRemove(o: {
    title: string; pickTitle: string; pickDesc: string; okLabel: string; confirmBody: (n: number) => string;
    items: PickItem[]; remove: (id: string) => Promise<void>; delay: number; noneText: string;
}) {
    if (!o.items.length) { toast(o.noneText); return; }
    const ids = await pickItems({ title: o.pickTitle, description: o.pickDesc, items: o.items, okLabel: o.okLabel });
    if (!ids?.length) return;
    if (!(await confirmDialog(o.pickTitle, o.confirmBody(ids.length), o.okLabel))) return;
    const labels = new Map(o.items.map(i => [i.id, i.label]));

    runJob(o.title, async (ctl, st) => {
        let done = 0, failed = 0;
        for (const id of ids) {
            if (ctl.stop) break;
            try { await o.remove(id); done++; } catch { failed++; }
            st.update(`${done}/${ids.length} · ${labels.get(id) ?? id}`, (done + failed) / ids.length);
            await sleep(o.delay);
        }
        return (ctl.stop ? "Arrêté" : "Terminé") + ` : ${done}/${ids.length}` + (failed ? `, ${failed} échec(s)` : "") + ".";
    });
}

async function clearFriends() {
    let rels: any[];
    try { rels = await api("get", "/users/@me/relationships"); } catch (e) { toast("Erreur : " + errMsg(e), "err"); return; }
    const items = rels.filter(r => r.type === 1)
        .map(r => ({ id: r.id, label: userName(r.user), sub: "@" + (r.user?.username ?? ""), avatar: userAvatar(r.user) }))
        .sort((a, b) => a.label.localeCompare(b.label));
    bulkRemove({
        title: "Suppression des amis", pickTitle: "Retirer des amis",
        pickDesc: "Coche les amis à retirer de ta liste. Ils ne sont pas prévenus.",
        okLabel: "Retirer", noneText: "Tu n'as aucun ami à retirer.", delay: 2000, items,
        confirmBody: n => `${n} ami(s) vont être retirés (environ 1 toutes les 2 secondes). C'est irréversible.`,
        remove: async id => { await api("del", `/users/@me/relationships/${id}`); }
    });
}

async function clearChannels(type: 1 | 3) {
    let channels: any[];
    try { channels = await loadPrivateChannels(); } catch (e) { toast("Erreur : " + errMsg(e), "err"); return; }
    const items = channels.filter(c => c.type === type).map(channelItem);
    const groups = type === 3;
    bulkRemove({
        title: groups ? "Sortie des groupes" : "Fermeture des DM",
        pickTitle: groups ? "Quitter des groupes" : "Fermer des conversations privées",
        pickDesc: groups ? "Coche les groupes à quitter. Pour revenir, il faudra qu'on t'y rajoute."
            : "Coche les DM à retirer de ta liste. L'historique n'est pas effacé : utilise « Supprimer mes messages » pour ça.",
        okLabel: groups ? "Quitter" : "Fermer", delay: groups ? 1500 : 1000, items,
        noneText: groups ? "Tu n'es dans aucun groupe." : "Aucune conversation privée ouverte.",
        confirmBody: n => groups ? `Tu vas quitter ${n} groupe(s).` : `${n} conversation(s) vont être retirées de ta liste.`,
        remove: async id => { await api("del", `/channels/${id}`); }
    });
}

export const Cleaner: Plugin = {
    id: "Cleaner",
    name: "Nettoyage",
    description: "Clic droit sur un DM, un groupe ou un salon → « Supprimer mes messages ». Dans ses réglages : choisir les conversations, amis, groupes ou DM à nettoyer.",
    warning: "Automatise ton compte : Discord peut sanctionner un usage massif. Chaque action demande confirmation et va lentement.",
    defaultEnabled: true,
    start() {
        addChannelMenuItem("cleaner", ctx => ({
            label: "Supprimer mes messages", danger: true,
            action: () => deleteMessagesIn([{ guild: ctx.guildId, channel: ctx.channelId, label: ctx.label }])
        }));
        addMessageMenuItem("cleaner", ctx => {
            const loc = currentLocation();
            if (!loc || loc.channel !== ctx.channelId) return null;
            return {
                label: "Supprimer mes messages ici", danger: true,
                action: () => deleteMessagesIn([{ guild: loc.guild, channel: loc.channel, label: loc.guild === "@me" ? "cette conversation" : "ce salon" }])
            };
        });
    },
    stop() {
        removeChannelMenuItem("cleaner");
        removeMessageMenuItem("cleaner");
    },
    tool(root) {
        const row = (label: string, desc: string, action: () => void) =>
            h("div", { class: "bc-tool-row" },
                h("div", {}, h("div", { class: "bc-card-title" }, label), h("div", { class: "bc-card-desc" }, desc)),
                h("button", { class: "bc-btn bc-btn-danger", onclick: action }, "Choisir..."));
        root.append(
            row("Supprimer mes messages", "Choisis les DM et groupes (ou le salon ouvert) où effacer tes messages.", pickConversationsForMessages),
            row("Retirer des amis", "Choisis les amis à retirer, ou coche tout.", clearFriends),
            row("Quitter des groupes", "Choisis les groupes privés à quitter.", () => clearChannels(3)),
            row("Fermer des DM", "Choisis les conversations privées à retirer de ta liste.", () => clearChannels(1))
        );
    }
};
