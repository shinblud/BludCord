import { h } from "./ui";

export interface MessageCtx {
    messageId: string;
    channelId: string;
    root: HTMLElement;
    content: HTMLElement | null;
}

export interface ChannelCtx {
    guildId: string; // "@me" pour les DM et groupes
    channelId: string;
    label: string;
}

type Item = { label: string; action: () => void; danger?: boolean };
type MessageProvider = (ctx: MessageCtx) => Item | null;
type ChannelProvider = (ctx: ChannelCtx) => Item | null;

const msgProviders = new Map<string, MessageProvider>();
const chanProviders = new Map<string, ChannelProvider>();
let installed = false;

function install() {
    if (installed) return;
    installed = true;
    document.addEventListener("contextmenu", onContextMenu, true);
}

// Entrée dans le menu clic droit d'un message.
export function addMessageMenuItem(id: string, p: MessageProvider) { msgProviders.set(id, p); install(); }
export function removeMessageMenuItem(id: string) { msgProviders.delete(id); }

// Entrée dans le menu clic droit d'un DM, d'un groupe ou d'un salon (liste de gauche).
export function addChannelMenuItem(id: string, p: ChannelProvider) { chanProviders.set(id, p); install(); }
export function removeChannelMenuItem(id: string) { chanProviders.delete(id); }

function collect<T>(providers: Map<string, (c: T) => Item | null>, ctx: T): Item[] {
    const out: Item[] = [];
    for (const p of providers.values()) {
        try { const it = p(ctx); if (it) out.push(it); } catch (err) { console.error("[BludCord] menu", err); }
    }
    return out;
}

function onContextMenu(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (!target?.closest) return;
    let items: Item[] = [];

    const li = target.closest<HTMLElement>('[id^="chat-messages-"]');
    if (li && msgProviders.size) {
        const parts = li.id.split("-");
        const messageId = parts[parts.length - 1];
        const channelId = parts[parts.length - 2];
        const content = li.querySelector<HTMLElement>(`[id="message-content-${messageId}"]`);
        items = collect(msgProviders, { messageId, channelId, root: li, content });
    } else if (chanProviders.size) {
        const link = target.closest<HTMLAnchorElement>('a[href^="/channels/"]');
        const m = link?.getAttribute("href")?.match(/^\/channels\/(@me|\d+)\/(\d+)/);
        if (link && m) {
            const label = (link.getAttribute("aria-label") || link.textContent || "").trim().split(/[,(]/)[0].trim();
            items = collect(chanProviders, { guildId: m[1], channelId: m[2], label: label || "cette conversation" });
        }
    }
    if (!items.length) return;

    const before = document.querySelector('[role="menu"]');
    let tries = 0;
    const tick = () => {
        const menu = document.querySelector<HTMLElement>('[role="menu"]');
        if (menu && (menu !== before || tries > 5) && !menu.querySelector(".bc-menu-group")) {
            inject(menu, items);
            return;
        }
        if (++tries < 60) setTimeout(tick, 25);
    };
    // setTimeout plutôt que requestAnimationFrame : fonctionne aussi fenêtre en arrière-plan.
    setTimeout(tick, 16);
}

function closeMenu() {
    const ev = () => new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true });
    document.dispatchEvent(ev());
    window.dispatchEvent(ev());
}

function inject(menu: HTMLElement, items: Item[]) {
    const firstGroup = menu.querySelector('[role="group"]');
    const container = (firstGroup?.parentElement as HTMLElement) ?? menu;

    const group = h("div", { role: "group", class: "bc-menu-group" },
        items.map(it => h("div", {
            role: "menuitem", tabindex: "-1", class: "bc-menu-item" + (it.danger ? " bc-menu-danger" : ""),
            onclick: (ev: MouseEvent) => { ev.preventDefault(); ev.stopPropagation(); closeMenu(); it.action(); }
        }, h("span", { class: "bc-menu-dot" }), h("span", {}, it.label)))
    );
    const sep = h("div", { class: "bc-menu-sep" });
    if (firstGroup) container.insertBefore(group, firstGroup);
    else container.prepend(group);
    group.after(sep);
}
