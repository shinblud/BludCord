// Petits utilitaires d'interface (aucun innerHTML : tout passe par des nœuds texte).
export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K, props: Record<string, any> = {}, ...children: any[]
): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === "class") e.className = v;
        else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === "checked" || k === "value" || k === "disabled") (e as any)[k] = v;
        else e.setAttribute(k, String(v));
    }
    for (const c of children.flat(Infinity)) {
        if (c == null || c === false) continue;
        e.append(c instanceof Node ? c : String(c));
    }
    return e;
}

function ensureRoot(): HTMLElement {
    let root = document.getElementById("bc-toasts");
    if (!root) {
        root = h("div", { id: "bc-toasts" });
        document.body.append(root);
    }
    return root;
}

export function toast(text: string, kind: "info" | "ok" | "err" = "info", ms = 4000) {
    const t = h("div", { class: "bc-toast bc-toast-" + kind }, text);
    ensureRoot().append(t);
    setTimeout(() => { t.classList.add("bc-out"); setTimeout(() => t.remove(), 300); }, ms);
}

export interface JobStatus {
    update(text: string, pct?: number): void;
    done(text: string, error?: boolean): void;
}

// Encadré persistant pour les tâches longues, avec bouton Arrêter.
export function jobStatus(title: string, onStop?: () => void): JobStatus {
    const label = h("div", { class: "bc-job-text" }, "Préparation...");
    const fill = h("div", { class: "bc-job-fill" });
    const stop = onStop ? h("button", { class: "bc-btn bc-btn-small bc-btn-danger", onclick: () => { onStop(); stop!.disabled = true; stop!.textContent = "Arrêt..."; } }, "Arrêter") : null;
    const box = h("div", { class: "bc-job" },
        h("div", { class: "bc-job-head" }, h("strong", {}, title), stop),
        label,
        h("div", { class: "bc-job-bar" }, fill)
    );
    ensureRoot().append(box);
    return {
        update(text, pct) {
            label.textContent = text;
            if (pct != null) fill.style.width = Math.max(0, Math.min(100, pct * 100)) + "%";
        },
        done(text, error) {
            label.textContent = text;
            fill.style.width = "100%";
            box.classList.add(error ? "bc-job-err" : "bc-job-ok");
            stop?.remove();
            const close = h("button", { class: "bc-btn bc-btn-small", onclick: () => box.remove() }, "OK");
            box.querySelector(".bc-job-head")!.append(close);
            setTimeout(() => box.remove(), 15000);
        }
    };
}

export function confirmDialog(title: string, body: string, okLabel = "Confirmer", danger = true): Promise<boolean> {
    return new Promise(resolve => {
        const finish = (v: boolean) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); finish(false); } };
        const overlay = h("div", { class: "bc-overlay bc-overlay-top", onmousedown: (e: MouseEvent) => { if (e.target === overlay) finish(false); } },
            h("div", { class: "bc-dialog" },
                h("h2", {}, title),
                h("p", {}, body),
                h("div", { class: "bc-dialog-actions" },
                    h("button", { class: "bc-btn", onclick: () => finish(false) }, "Annuler"),
                    h("button", { class: "bc-btn " + (danger ? "bc-btn-danger" : "bc-btn-primary"), onclick: () => finish(true) }, okLabel)
                )
            )
        );
        document.addEventListener("keydown", onKey, true);
        document.body.append(overlay);
    });
}
