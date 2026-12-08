// Mises à jour côté interface : vérification automatique, petit bouton « Mise à jour » en haut
// de la fenêtre, et fenêtre avec les nouveautés + barre de progression.
import { Native } from "./native";
import { h, toast } from "./ui";

type Info = Awaited<ReturnType<NonNullable<typeof Native>["checkUpdate"]>>;

const FIRST_CHECK_MS = 10_000;
const EVERY_MS = 3 * 60 * 60 * 1000; // toutes les 3 h

let pill: HTMLElement | null = null;
let announced = "";
let dialogOpen = false;

// Notes de version GitHub (Markdown) → texte lisible, sans HTML.
function plainNotes(md: string): string {
    return md
        .replace(/\r/g, "")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")          // images
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")       // liens → texte
        .replace(/^#{1,6}\s*/gm, "")                   // titres
        .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, "$1$2")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/^\s*[-*]\s+/gm, "• ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function showPill(info: Info) {
    if (pill?.isConnected) { pill.title = `BludCord ${info.version} est disponible`; return; }
    pill = h("button", { class: "bc-update-pill", title: `BludCord ${info.version} est disponible`, onclick: () => openUpdateDialog(info) },
        h("span", { class: "bc-update-dot" }), "Mise à jour");
    document.body.append(pill);
}

export function openUpdateDialog(info: Info) {
    if (dialogOpen || !info.available) return;
    dialogOpen = true;
    const notes = plainNotes(info.notes ?? "");
    const status = h("div", { class: "bc-update-status", hidden: true });
    const fill = h("div", { class: "bc-job-fill" });
    const bar = h("div", { class: "bc-job-bar", hidden: true }, fill);
    const later = h("button", { class: "bc-btn", onclick: () => close() }, "Plus tard");
    const go = h("button", { class: "bc-btn bc-btn-primary", onclick: () => install() }, "Mettre à jour");
    const overlay = h("div", { class: "bc-overlay bc-overlay-top", onmousedown: (e: MouseEvent) => { if (e.target === overlay && !go.disabled) close(); } },
        h("div", { class: "bc-dialog bc-update-dialog" },
            h("h2", {}, `BludCord ${info.version} est disponible`),
            h("p", {}, `Tu as la version ${info.current}. La mise à jour s'installe toute seule, puis BludCord redémarre (tes réglages et tes plugins sont gardés).`),
            notes ? h("div", { class: "bc-update-notes-title" }, "Nouveautés") : null,
            notes ? h("div", { class: "bc-update-notes" }, notes) : null,
            status, bar,
            h("div", { class: "bc-dialog-actions" }, later, go)
        )
    );
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !go.disabled) { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);

    function close() { overlay.remove(); document.removeEventListener("keydown", onKey, true); dialogOpen = false; }

    async function install() {
        go.disabled = true; later.disabled = true;
        status.hidden = false; bar.hidden = false;
        status.textContent = "Téléchargement… 0 %";
        const off = Native.onUpdateProgress(p => {
            fill.style.width = Math.round(p * 100) + "%";
            status.textContent = p >= 1 ? "Installation… BludCord va redémarrer." : `Téléchargement… ${Math.round(p * 100)} %`;
        });
        try {
            await Native.installUpdate();
            status.textContent = "Installation… BludCord va redémarrer.";
        } catch (e) {
            off();
            status.textContent = "Échec : " + String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
            status.classList.add("bc-update-err");
            go.disabled = false; later.disabled = false;
            go.textContent = "Réessayer";
        }
    }
}

async function check(manual: boolean) {
    if (!Native?.checkUpdate) return;
    try {
        const info = await Native.checkUpdate();
        if (!info.available) {
            pill?.remove(); pill = null;
            if (manual) toast(`BludCord est à jour (version ${info.current}).`, "ok");
            return;
        }
        showPill(info);
        if (manual) openUpdateDialog(info);
        else if (announced !== info.version) {
            announced = info.version!;
            toast(`BludCord ${info.version} est disponible : clique sur « Mise à jour » en haut de la fenêtre.`, "info", 8000);
        }
    } catch (e) {
        if (manual) toast("Impossible de vérifier les mises à jour : " + String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ""), "err");
    }
}

export function checkUpdatesNow() { return check(true); }

export function startUpdates() {
    if (!Native?.checkUpdate) return;
    Native.onUpdateMenu(() => check(true));
    setTimeout(() => check(false), FIRST_CHECK_MS);
    setInterval(() => check(false), EVERY_MS);
}
