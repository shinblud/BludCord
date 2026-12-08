// Barre de titre façon Discord desktop : la barre du haut de Discord (32 px) devient
// la zone de déplacement de la fenêtre ; les boutons Windows sont superposés à droite.
import { Native } from "./native";

let lastColors = "";
let strip: HTMLElement | null = null;

function toHex(rgb: string): string | null {
    const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m || (m[4] !== undefined && Number(m[4]) < 0.5)) return null;
    return "#" + [m[1], m[2], m[3]].map(n => Number(n).toString(16).padStart(2, "0")).join("");
}

// Couleur de fond réellement visible derrière un élément.
function backgroundOf(el: Element | null): string | null {
    for (let e = el; e; e = e.parentElement) {
        const c = toHex(getComputedStyle(e).backgroundColor);
        if (c) return c;
    }
    return toHex(getComputedStyle(document.body).backgroundColor);
}

function findBar(): HTMLElement | null {
    // elementsFromPoint : ignore notre propre bande de déplacement posée par-dessus.
    for (const hit of document.elementsFromPoint(innerWidth / 2, 12)) {
        if (hit === strip) continue;
        let e = hit as HTMLElement | null;
        for (let i = 0; e && i < 8; i++, e = e.parentElement) {
            const r = e.getBoundingClientRect();
            if (r.top <= 0 && r.height >= 24 && r.height <= 48 && r.width >= innerWidth - 2 && /\bbar_/.test(String(e.className))) return e;
        }
    }
    return null;
}

function update() {
    const old = document.querySelector(".bc-titlebar");
    const bar = findBar();
    if (old && old !== bar) old.classList.remove("bc-titlebar");
    if (bar) {
        bar.classList.add("bc-titlebar");
        strip?.remove(); strip = null;
    } else if (!strip) {
        // Pages sans barre Discord (connexion, chargement) : bande invisible pour déplacer la fenêtre.
        strip = document.createElement("div");
        strip.className = "bc-dragstrip";
        document.body.append(strip);
    }

    const bg = backgroundOf(bar ?? document.elementFromPoint(innerWidth / 2, 4)) ?? "#121214";
    const fg = toHex(getComputedStyle(bar ?? document.body).color) ?? "#dbdee1";
    const key = bg + fg;
    if (key !== lastColors) { lastColors = key; Native?.setTitlebarColors?.(bg, fg); }
}

export function startTitlebar() {
    let scheduled = false;
    const schedule = () => { if (scheduled) return; scheduled = true; setTimeout(() => { scheduled = false; update(); }, 150); };
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    addEventListener("resize", schedule);
    setInterval(update, 3000);
    update();
}
