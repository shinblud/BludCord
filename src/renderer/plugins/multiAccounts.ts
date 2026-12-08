// Multi-comptes : garde d'autres comptes connectés (donc « en ligne ») dans des fenêtres
// Discord cachées et isolées, pendant que tu utilises un seul compte dans BludCord.
import { Native } from "../core/native";
import type { Plugin } from "../core/plugins";
import { confirmDialog, h, toast } from "../core/ui";

let offChange: (() => void) | null = null;

async function renderList(box: HTMLElement) {
    const list = await Native.accountsList();
    box.replaceChildren();
    if (!list.length) {
        box.append(h("p", { class: "bc-muted" }, "Aucun compte ajouté. Clique sur « Ajouter un compte » puis connecte-toi dans la fenêtre qui s'ouvre."));
        return;
    }
    for (const a of list) {
        const state = !a.running ? "arrêté" : a.loggedIn ? "en ligne" : "connexion en attente";
        box.append(h("div", { class: "bc-acc" + (a.running && a.loggedIn ? " bc-acc-on" : "") },
            h("span", { class: "bc-acc-dot" }),
            h("span", { class: "bc-acc-name" }, a.name),
            h("span", { class: "bc-acc-state" }, state),
            h("button", { class: "bc-btn bc-btn-small", onclick: () => Native.accountsShow(a.id) }, "Afficher"),
            h("button", {
                class: "bc-btn bc-btn-small bc-btn-danger", onclick: async () => {
                    if (!(await confirmDialog("Retirer le compte", `« ${a.name} » sera déconnecté de BludCord et ses données locales effacées.`, "Retirer"))) return;
                    await Native.accountsRemove(a.id);
                    renderList(box);
                }
            }, "Retirer")
        ));
    }
}

export const MultiAccounts: Plugin = {
    id: "MultiAccounts",
    name: "Multi-comptes en ligne",
    description: "Garde tes autres comptes connectés et en ligne en arrière-plan, pendant que tu utilises un seul compte. Gestion dans ses réglages, sous le plugin.",
    warning: "Chaque compte en arrière-plan est une fenêtre Discord cachée (environ 300 Mo de mémoire). Ces comptes peuvent passer « Inactif » après un moment sans activité.",
    defaultEnabled: false,
    start() { Native.accountsSetOn(true); },
    stop() { Native.accountsSetOn(false); },
    tool(root) {
        const box = h("div", {});
        root.append(
            h("p", { class: "bc-muted" }, "Tu te connectes toi-même dans la fenêtre du compte ; elle se masque ensuite et le compte reste en ligne. « Afficher » la rouvre pour répondre ou régler le statut."),
            box,
            h("div", { class: "bc-mine-actions" },
                h("button", { class: "bc-btn bc-btn-primary", onclick: async () => { await Native.accountsAdd(); toast("Connecte-toi dans la nouvelle fenêtre."); } }, "+ Ajouter un compte")
            )
        );
        renderList(box);
        offChange?.();
        offChange = Native.onAccountsChanged(() => { if (box.isConnected) renderList(box); else { offChange?.(); offChange = null; } });
    }
};
