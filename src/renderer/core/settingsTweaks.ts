// Section BludCord des paramètres (ex-BludCord+) :
//  - ajoute « Plugins BludCord » (plugins intégrés + réglages) et « Mes plugins » en haut de la page Plugins
//  - masque les auteurs des plugins, les liens vers le code source et le bouton « Voir le code source »
import { renderUserPluginsManager } from "./myPluginsTab";
import { filterBuiltin, renderBuiltinPlugins } from "./builtinSection";

const HIDE_TEXT = /^(Voir le code source|View Source Code)$/;
const AUTHOR_TITLES = /^(Auteurs?|Authors?)$/;

function injectManager() {
    for (const tab of document.querySelectorAll<HTMLElement>("section.vc-settings-tab")) {
        // La page Plugins se reconnaît à sa carte de statistiques.
        if (!tab.querySelector('[class*="vc-plugin-stats-card"]')) continue;
        if (tab.querySelector(":scope > .bc-up-wrap")) continue;
        const wrap = document.createElement("div");
        wrap.className = "bc-up-wrap";
        tab.prepend(wrap);
        renderBuiltinPlugins(wrap);
        renderUserPluginsManager(wrap);
        // La recherche de la page filtre aussi les plugins BludCord.
        const search = [...tab.querySelectorAll<HTMLInputElement>("input")].find(i => !i.closest(".bc-up-wrap") && (i.type === "text" || i.type === "search" || !i.type));
        if (search) {
            filterBuiltin(tab, search.value);
            search.addEventListener("input", () => filterBuiltin(tab, search.value));
        }
    }
}

function hideAuthorsAndSource() {
    // Fenêtre d'un plugin : section « Auteurs »
    for (const h3 of document.querySelectorAll<HTMLElement>('[role="dialog"] h3, [class*="vc-plugin-modal"] h3')) {
        if (AUTHOR_TITLES.test(h3.textContent?.trim() ?? "")) (h3.closest("section") ?? h3.parentElement)?.classList.add("bc-hidden");
    }
    // Page Accueil : bouton « Voir le code source »
    for (const tab of document.querySelectorAll<HTMLElement>("section.vc-settings-tab")) {
        for (const el of tab.querySelectorAll<HTMLElement>('button, a, [role="button"]')) {
            if (HIDE_TEXT.test(el.textContent?.trim() ?? "")) el.classList.add("bc-hidden");
        }
    }
}

export function startSettingsTweaks() {
    let scheduled = false;
    const run = () => { scheduled = false; injectManager(); hideAuthorsAndSource(); };
    new MutationObserver(() => {
        if (scheduled) return;
        if (!document.querySelector('section.vc-settings-tab, [class*="vc-plugin-modal"]')) return;
        scheduled = true;
        setTimeout(run, 80);
    }).observe(document.body, { childList: true, subtree: true });
}
