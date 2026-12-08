import { addMessageMenuItem, removeMessageMenuItem, type MessageCtx } from "../core/messageMenu";
import { Native } from "../core/native";
import type { Plugin } from "../core/plugins";
import { h, toast } from "../core/ui";

function discordLang(): string {
    return (document.documentElement.lang || navigator.language || "fr").split("-")[0].toLowerCase();
}

async function translateMessage(ctx: MessageCtx) {
    const text = ctx.content?.innerText?.trim();
    if (!text || !ctx.content) { toast("Ce message n'a pas de texte à traduire.", "err"); return; }
    const lang = discordLang();
    try {
        const r = await Native.translate(text, lang);
        if (r.source.split("-")[0].toLowerCase() === lang) { toast("Ce message est déjà dans ta langue."); return; }
        ctx.root.querySelector(".bc-translation")?.remove();
        const box = h("div", { class: "bc-translation" },
            h("div", { class: "bc-tr-head" },
                h("span", {}, `Traduit (${r.source} → ${lang})`),
                h("button", { class: "bc-tr-close", "aria-label": "Masquer la traduction", onclick: () => box.remove() }, "×")
            ),
            h("div", { class: "bc-tr-text" }, r.text)
        );
        ctx.content.after(box);
    } catch (e) {
        toast("Traduction impossible : " + String((e as any)?.message ?? e), "err");
    }
}

export const Translate: Plugin = {
    id: "Translate",
    name: "Traduction",
    description: "Clic droit sur un message → « Traduire » : la traduction s'affiche sous le message, dans la langue de ton Discord.",
    defaultEnabled: true,
    start() {
        // Uniquement les vrais messages texte (pas les messages système de Discord).
        addMessageMenuItem("translate", ctx =>
            ctx.content?.className.includes("markup") && ctx.content.innerText.trim()
                ? { label: "Traduire", action: () => translateMessage(ctx) } : null);
    },
    stop() {
        removeMessageMenuItem("translate");
        document.querySelectorAll(".bc-translation").forEach(e => e.remove());
    }
};
