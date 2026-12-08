import type { Plugin } from "../core/plugins";
import { h } from "../core/ui";

let observer: MutationObserver | null = null;
let raf = 0;

function fiberOf(el: Element): any {
    const key = Object.keys(el).find(k => k.startsWith("__reactFiber$"));
    return key ? (el as any)[key] : null;
}

function userOf(el: Element): any {
    let f = fiberOf(el);
    for (let i = 0; f && i < 40; i++, f = f.return) {
        const u = f.memoizedProps?.user;
        if (u?.username && u?.id) return u;
    }
    return null;
}

function scan() {
    const names = document.querySelectorAll<HTMLElement>(
        '[class*="membersWrap"] [class*="nameAndDecorators"], [class*="members_"] [class*="nameAndDecorators"]'
    );
    for (const el of names) {
        const user = userOf(el);
        if (!user) continue;
        const existing = el.querySelector<HTMLElement>(".bc-uname");
        const shown = (el.firstElementChild?.textContent ?? el.textContent ?? "").replace(existing?.textContent ?? "", "").trim();
        if (shown.toLowerCase() === String(user.username).toLowerCase()) { existing?.remove(); continue; }
        const label = ` (${user.username})`;
        if (existing) { if (existing.textContent !== label) existing.textContent = label; continue; }
        const nameEl = el.firstElementChild;
        const span = h("span", { class: "bc-uname" }, label);
        if (nameEl) nameEl.after(span); else el.append(span);
    }
}

export const UsernameInParens: Plugin = {
    id: "UsernameInParens",
    name: "Pseudo entre parenthèses",
    description: "Affiche le nom d'utilisateur entre parenthèses à côté du nom affiché, dans la liste des membres à droite.",
    defaultEnabled: true,
    start() {
        observer = new MutationObserver(() => {
            if (raf) return;
            raf = requestAnimationFrame(() => { raf = 0; scan(); });
        });
        observer.observe(document.body, { childList: true, subtree: true });
        scan();
    },
    stop() {
        observer?.disconnect();
        observer = null;
        document.querySelectorAll(".bc-uname").forEach(e => e.remove());
    }
};
