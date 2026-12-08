import { h } from "./ui";

export interface PickItem {
    id: string;
    label: string;
    sub?: string;
    avatar?: string | null;
}

export interface PickOptions {
    title: string;
    description: string;
    items: PickItem[];
    okLabel: string;
    danger?: boolean;
    preselectAll?: boolean;
}

// Fenêtre de sélection multiple : recherche, tout cocher / décocher, compteur.
export function pickItems(o: PickOptions): Promise<string[] | null> {
    return new Promise(resolve => {
        const selected = new Set<string>(o.preselectAll ? o.items.map(i => i.id) : []);
        let filter = "";

        const list = h("div", { class: "bc-pick-list", role: "listbox", "aria-multiselectable": "true" });
        const count = h("span", { class: "bc-pick-count" });
        const ok = h("button", { class: "bc-btn " + (o.danger === false ? "bc-btn-primary" : "bc-btn-danger") }, o.okLabel);

        const visible = () => o.items.filter(i => !filter || (i.label + " " + (i.sub ?? "")).toLowerCase().includes(filter));

        const refresh = () => {
            count.textContent = `${selected.size} sélectionné(s) sur ${o.items.length}`;
            ok.disabled = selected.size === 0;
            list.replaceChildren();
            const vis = visible();
            if (!vis.length) list.append(h("div", { class: "bc-pick-empty" }, "Aucun résultat."));
            for (const it of vis) {
                const cb = h("input", { type: "checkbox", checked: selected.has(it.id), tabindex: "-1" });
                const row = h("label", { class: "bc-pick-row" + (selected.has(it.id) ? " bc-pick-on" : ""), role: "option", "aria-selected": String(selected.has(it.id)) },
                    cb,
                    it.avatar ? h("img", { class: "bc-pick-av", src: it.avatar, alt: "", loading: "lazy" }) : h("span", { class: "bc-pick-av bc-pick-av-empty" }, it.label.slice(0, 1).toUpperCase()),
                    h("span", { class: "bc-pick-text" }, h("span", { class: "bc-pick-label" }, it.label), it.sub ? h("span", { class: "bc-pick-sub" }, it.sub) : null)
                );
                cb.addEventListener("change", () => {
                    if (cb.checked) selected.add(it.id); else selected.delete(it.id);
                    row.classList.toggle("bc-pick-on", cb.checked);
                    row.setAttribute("aria-selected", String(cb.checked));
                    count.textContent = `${selected.size} sélectionné(s) sur ${o.items.length}`;
                    ok.disabled = selected.size === 0;
                });
                list.append(row);
            }
        };

        const search = h("input", { class: "bc-input", type: "search", placeholder: "Rechercher...", "aria-label": "Rechercher" });
        search.addEventListener("input", () => { filter = search.value.trim().toLowerCase(); refresh(); });

        const finish = (v: string[] | null) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); finish(null); } };
        ok.addEventListener("click", () => finish([...selected]));

        const overlay = h("div", { class: "bc-overlay bc-overlay-top", onmousedown: (e: MouseEvent) => { if (e.target === overlay) finish(null); } },
            h("div", { class: "bc-dialog bc-pick" },
                h("h2", {}, o.title),
                h("p", {}, o.description),
                h("div", { class: "bc-pick-tools" },
                    search,
                    h("button", { class: "bc-btn bc-btn-small", onclick: () => { visible().forEach(i => selected.add(i.id)); refresh(); } }, "Tout cocher"),
                    h("button", { class: "bc-btn bc-btn-small", onclick: () => { visible().forEach(i => selected.delete(i.id)); refresh(); } }, "Tout décocher")
                ),
                list,
                h("div", { class: "bc-dialog-actions bc-pick-foot" },
                    count,
                    h("span", { class: "bc-grow" }),
                    h("button", { class: "bc-btn", onclick: () => finish(null) }, "Annuler"),
                    ok
                )
            )
        );
        document.addEventListener("keydown", onKey, true);
        document.body.append(overlay);
        refresh();
        search.focus();
    });
}
