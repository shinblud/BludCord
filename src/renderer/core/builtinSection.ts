// Section « Plugins BludCord » : les plugins intégrés de BludCord, affichés en haut de la page
// Plugins (Paramètres Discord → BludCord → Plugins), avec leurs réglages juste en dessous.
import { allPlugins, pluginEnabled, setPluginEnabled, type Plugin } from "./plugins";
import { Native } from "./native";
import { h } from "./ui";
import { checkUpdatesNow } from "./updates";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function row(p: Plugin): HTMLElement {
    const settings = h("div", { class: "bc-bi-tool" });
    const renderTool = () => {
        settings.replaceChildren();
        if (!p.tool || !pluginEnabled(p)) { settings.hidden = true; return; }
        settings.hidden = false;
        try { p.tool(settings); } catch (e) { settings.append(h("div", { class: "bc-card-warn" }, "Erreur : " + String(e))); }
    };
    const input = h("input", {
        type: "checkbox", checked: pluginEnabled(p), "aria-label": p.name,
        onchange: (e: Event) => { setPluginEnabled(p, (e.target as HTMLInputElement).checked); renderTool(); }
    });
    const el = h("div", { class: "bc-bi-row", "data-search": norm(p.name + " " + p.description) },
        h("div", { class: "bc-bi-line" },
            h("div", { class: "bc-up-main" },
                h("div", { class: "bc-up-name" }, p.name, p.tool ? h("span", { class: "bc-chip" }, "réglages") : null),
                h("div", { class: "bc-up-desc" }, p.description),
                p.warning ? h("div", { class: "bc-card-warn" }, p.warning) : null
            ),
            h("label", { class: "bc-switch" }, input, h("span", { class: "bc-slider" }))
        ),
        settings
    );
    renderTool();
    return el;
}

export function renderBuiltinPlugins(root: HTMLElement) {
    const list = h("div", { class: "bc-up-list" });
    for (const p of allPlugins().filter(x => !x.id.startsWith("user:"))) list.append(row(p));
    const empty = h("div", { class: "bc-up-hint", hidden: true }, "Aucun plugin BludCord ne correspond à ta recherche.");
    root.append(h("div", { class: "bc-up bc-bi" },
        h("div", { class: "bc-up-head" },
            Native?.logoUrl ? h("img", { class: "bc-brand-img", src: Native.logoUrl, alt: "" }) : null,
            h("div", {},
                h("div", { class: "bc-up-title" }, "Plugins BludCord"),
                h("div", { class: "bc-up-sub" }, "Les plugins intégrés à BludCord. Le changement s'applique tout de suite ; les réglages apparaissent sous le plugin quand il est activé.")
            )
        ),
        h("div", { class: "bc-up-bar" },
            h("button", { class: "bc-btn bc-btn-primary bc-btn-small", onclick: (e: MouseEvent) => {
                const b = e.currentTarget as HTMLButtonElement;
                b.disabled = true;
                checkUpdatesNow().finally(() => { b.disabled = false; });
            } }, "Rechercher une mise à jour"),
            h("span", { class: "bc-up-count" }, "Version installée : " + ((window as any).BludCord?.version ?? ""))
        ),
        list, empty
    ));
}

// Applique le filtre de recherche de la page Plugins à la section BludCord.
export function filterBuiltin(tab: HTMLElement, query: string) {
    const q = norm(query.trim());
    let shown = 0;
    for (const r of tab.querySelectorAll<HTMLElement>(".bc-bi-row")) {
        const ok = !q || (r.dataset.search ?? "").includes(q);
        r.hidden = !ok;
        if (ok) shown++;
    }
    const empty = tab.querySelector<HTMLElement>(".bc-bi .bc-up-hint");
    if (empty) empty.hidden = shown > 0;
}
