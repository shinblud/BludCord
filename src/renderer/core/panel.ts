import { renderMyPlugins } from "./myPluginsTab";
import { allPlugins, pluginEnabled, setPluginEnabled } from "./plugins";
import { Native } from "./native";
import { h } from "./ui";

// Logo BludCord (image) avec repli sur la pastille « B ».
function logo(small = false) {
    return Native?.logoUrl
        ? h("img", { class: "bc-brand-img" + (small ? " bc-brand-img-sm" : ""), src: Native.logoUrl, alt: "" })
        : h("span", { class: "bc-brand-logo" + (small ? " bc-brand-logo-sm" : "") }, "B");
}

type Tab = "plugins" | "mine" | "tools" | "about";
let overlay: HTMLElement | null = null;
let current: Tab = "plugins";

function onKey(e: KeyboardEvent) {
    if (e.key === "Escape" && overlay && !document.querySelector(".bc-overlay-top")) { e.stopPropagation(); closePanel(); }
}

export function closePanel() {
    overlay?.remove();
    overlay = null;
    document.removeEventListener("keydown", onKey, true);
}

export function togglePanel() { overlay ? closePanel() : openPanel(); }

export function openPanel(tab: Tab = current) {
    current = tab;
    closePanel();
    const body = h("div", { class: "bc-panel-body" });
    const tabBtn = (id: Tab, label: string) =>
        h("button", { class: "bc-tab" + (id === current ? " bc-tab-on" : ""), onclick: () => openPanel(id) }, label);

    overlay = h("div", { class: "bc-overlay", onmousedown: (e: MouseEvent) => { if (e.target === overlay) closePanel(); } },
        h("div", { class: "bc-panel", role: "dialog", "aria-label": "BludCord" },
            h("div", { class: "bc-panel-head" },
                h("div", { class: "bc-brand" }, logo(), h("span", {},"Blud", h("span", { class: "bc-accent" }, "Cord"))),
                h("div", { class: "bc-tabs" }, tabBtn("plugins", "Plugins"), tabBtn("mine", "Mes plugins"), tabBtn("tools", "Outils"), tabBtn("about", "À propos")),
                h("button", { class: "bc-close", "aria-label": "Fermer", onclick: closePanel }, "×")
            ),
            body
        )
    );

    if (current === "plugins") renderPlugins(body);
    else if (current === "mine") renderMyPlugins(body, () => openPanel("mine"));
    else if (current === "tools") renderTools(body);
    else renderAbout(body);

    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
}

function renderPlugins(body: HTMLElement) {
    body.append(h("p", { class: "bc-muted" }, "Active ou désactive chaque plugin. Le changement s'applique tout de suite."));
    for (const p of allPlugins().filter(x => !x.id.startsWith("user:"))) {
        const input = h("input", {
            type: "checkbox", checked: pluginEnabled(p),
            onchange: (e: Event) => setPluginEnabled(p, (e.target as HTMLInputElement).checked)
        });
        body.append(h("div", { class: "bc-card" },
            h("div", { class: "bc-card-text" },
                h("div", { class: "bc-card-title" }, p.name, p.tool ? h("span", { class: "bc-chip" }, "outil") : null),
                h("div", { class: "bc-card-desc" }, p.description),
                p.warning ? h("div", { class: "bc-card-warn" }, p.warning) : null
            ),
            h("label", { class: "bc-switch" }, input, h("span", { class: "bc-slider" }))
        ));
    }
}

function renderTools(body: HTMLElement) {
    const tools = allPlugins().filter(p => p.tool && pluginEnabled(p));
    if (!tools.length) {
        body.append(h("p", { class: "bc-muted" }, "Aucun outil activé. Active « Nettoyage », « Téléchargeur vidéo » ou « Export d'emojis » dans l'onglet Plugins."));
        return;
    }
    for (const p of tools) {
        const section = h("section", { class: "bc-section" }, h("h3", {}, p.name));
        try { p.tool!(section); } catch (e) { section.append(h("p", { class: "bc-card-warn" }, "Erreur : " + String(e))); }
        body.append(section);
    }
}

function renderAbout(body: HTMLElement) {
    body.append(
        h("div", { class: "bc-section" },
            h("h3", {}, "BludCord 1.0.0"),
            h("p", {}, "Client Discord avec plugins."),
            h("p", {}, "Ouvrir ce panneau : Ctrl + Shift + B, ou l'entrée « BludCord » dans les paramètres Discord."),
            h("p", { class: "bc-card-warn" }, "Les clients modifiés ne sont pas autorisés par les conditions de Discord. Les outils de nettoyage automatisent ton compte : utilise-les avec modération.")
        )
    );
}

// Ajoute une entrée « BludCord » dans la barre latérale des paramètres Discord.
export function watchSettingsSidebar() {
    let scheduled = false;
    const check = () => {
        scheduled = false;
        if (document.querySelector(".bc-settings-entry")) return;

        // Nouvelle fenêtre de paramètres (2025+) : on clone une entrée existante.
        const scroller = document.querySelector('[class*="navScroller_"]');
        const items = scroller ? [...scroller.querySelectorAll<HTMLElement>('li[class*="itemContainer_"]')] : [];
        const sample = items.find(li => !li.querySelector("ul") && !/selected/.test(li.className) && !li.querySelector('[class*="selected"]'));
        const sectionList = items[0]?.parentElement;
        if (sample && sectionList) {
            const clone = sample.cloneNode(true) as HTMLElement;
            while (clone.childElementCount > 1) clone.lastElementChild!.remove();
            clone.classList.add("bc-settings-entry");
            clone.removeAttribute("data-settings-sidebar-item");
            clone.querySelectorAll("[class*='selected']").forEach(e => e.className = e.className.replace(/\S*selected\S*/g, ""));
            const content = clone.querySelector<HTMLElement>('[class*="itemContent_"]');
            if (content) {
                const textEl = [...content.querySelectorAll<HTMLElement>("*")].find(e => e.childElementCount === 0 && e.textContent?.trim());
                const textClass = textEl?.className ?? "";
                content.replaceChildren(
                    logo(true),
                    h("div", { class: textClass }, "Panneau BludCord")
                );
            }
            const open = (e: Event) => { e.preventDefault(); e.stopPropagation(); openPanel("plugins"); };
            clone.addEventListener("click", open, true);
            clone.addEventListener("keydown", e => { if ((e as KeyboardEvent).key === "Enter") open(e); }, true);
            sectionList.prepend(clone);
            return;
        }

        const tab = document.querySelector<HTMLElement>('nav [role="tablist"] [role="tab"], [class*="sidebar"] [role="tablist"] [role="tab"]');
        const list = tab?.closest<HTMLElement>('[role="tablist"]');
        if (!tab || !list || list.querySelector(".bc-settings-entry")) return;
        const entry = h("div", {
            role: "tab", tabindex: "0", class: tab.className + " bc-settings-entry",
            onclick: () => openPanel("plugins"),
            onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter") openPanel("plugins"); }
        }, logo(true), "Panneau BludCord");
        list.prepend(entry);
    };
    new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(check);
    }).observe(document.body, { childList: true, subtree: true });
}
