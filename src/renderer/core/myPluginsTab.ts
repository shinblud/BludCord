// Gestionnaire « Mes plugins » : coller un script → plugin reconnu, adapté et ajouté.
// Affiché en haut de la page Plugins (section BludCord des paramètres) et dans le Panneau BludCord.
import { Native } from "./native";
import { detectMeta, FORMAT_LABEL } from "./pluginAdapter";
import { pluginEnabled, setPluginEnabled } from "./plugins";
import { getData, setData } from "./storage";
import { confirmDialog, h, toast } from "./ui";
import { forgetVencordPlugin, getHealth, loadUserPlugins, onHealthChange, pluginIdOf, userPluginObject, userPlugins, type Health, type UserPluginInfo } from "./userPlugins";
import { extensionFor } from "../../shared/tsCompile";

// Libellé du format, avec le langage pour les plugins BludCord+ (TS / TSX).
function formatLabel(format: keyof typeof FORMAT_LABEL, fileOrCode: string, isFile: boolean): string {
    if (format !== "vencord") return FORMAT_LABEL[format];
    const ext = isFile ? (fileOrCode.match(/\.(ts|tsx|jsx|js)$/i)?.[1] ?? "js").toLowerCase() : extensionFor(fileOrCode);
    return `Avancé · ${ext === "tsx" ? "TSX" : ext === "ts" ? "TS" : ext === "jsx" ? "JSX" : "JS"}`;
}

const WARNING_KEY = "myPluginsWarningAccepted";

async function acceptRiskOnce(): Promise<boolean> {
    if (getData(WARNING_KEY, false)) return true;
    const ok = await confirmDialog("Plugins personnels",
        "Un plugin a accès à tout ton compte Discord (messages, amis, jeton de connexion). N'ajoute que du code que tu as écrit ou que tu comprends : un script copié d'Internet peut voler ton compte.",
        "J'ai compris", false);
    if (ok) setData(WARNING_KEY, true);
    return ok;
}

function since(ts?: number) {
    if (!ts) return "";
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return "à l'instant";
    if (s < 3600) return `depuis ${Math.round(s / 60)} min`;
    return `depuis ${Math.round(s / 3600)} h`;
}

function stateOf(hl: Health, enabled: boolean): { cls: string; label: string } {
    if (!enabled) return { cls: "off", label: "Désactivé" };
    switch (hl.status) {
        case "starting": return { cls: "wait", label: "Démarrage…" };
        case "start-error": return { cls: "err", label: "Ne démarre pas" };
        case "runtime-error": return { cls: "warn", label: `Fonctionne, mais ${hl.errors.length} problème${hl.errors.length > 1 ? "s" : ""}` };
        case "ok": return { cls: "ok", label: `Fonctionne ${since(hl.startedAt)}` };
        default: return { cls: "off", label: "Arrêté" };
    }
}

async function addFromCode(code: string): Promise<boolean> {
    if (!code.trim()) { toast("Colle d'abord le script du plugin.", "err"); return false; }
    if (!(await acceptRiskOnce())) return false;
    const meta = detectMeta(code);
    if (!meta.named) {
        // Script sans nom : « Mon plugin 1 », « Mon plugin 2 »…
        const used = new Set(userPlugins().map(i => i.name.toLowerCase()));
        let n = 1; while (used.has(`mon plugin ${n}`)) n++;
        meta.name = `Mon plugin ${n}`;
    }
    const existing = userPlugins().find(i => i.name.toLowerCase() === meta.name.toLowerCase());
    if (existing && !(await confirmDialog("Plugin déjà présent", `Un plugin « ${existing.name} » existe déjà. Le remplacer par ce script ?`, "Remplacer"))) return false;
    try {
        const old = existing ? userPluginObject(existing.file) : null;
        if (old) setPluginEnabled(old, false);
        if (existing) forgetVencordPlugin(existing.file);
        const ext = meta.format === "vencord" ? extensionFor(code) : "js";
        const file = await Native.savePlugin(existing?.file ?? null, meta.name, meta.description, code, ext);
        await loadUserPlugins();
        const p = userPluginObject(file);
        if (p) setPluginEnabled(p, true);
        // Bilan après le démarrage
        setTimeout(() => {
            const hl = getHealth(pluginIdOf(file));
            if (hl.status === "ok") toast(`« ${meta.name} » ajouté (${formatLabel(hl.format, file, true)}) et fonctionne.`, "ok", 5000);
            else if (hl.status === "start-error") toast(`« ${meta.name} » ajouté, mais ne démarre pas. Regarde le détail dans la liste.`, "err", 6000);
        }, 1500);
        return true;
    } catch (e: any) {
        toast("Ajout impossible : " + String(e?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ""), "err");
        return false;
    }
}

function openEditor(info: UserPluginInfo) {
    const code = h("textarea", { class: "bc-code", spellcheck: "false", "aria-label": "Code du plugin" });
    code.value = info.code.replace(/^\s*\/\/\s*@(name|description)\b.*\r?\n?/gm, "");
    code.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "Tab") { e.preventDefault(); const s = code.selectionStart; code.value = code.value.slice(0, s) + "    " + code.value.slice(code.selectionEnd); code.selectionStart = code.selectionEnd = s + 4; }
        e.stopPropagation();
    });
    const close = () => { overlay.remove(); };
    const save = async () => {
        const meta = detectMeta(code.value);
        const name = /@name|definePlugin|getName|class\s+[A-Z]/.test(code.value) ? meta.name : info.name;
        const p = userPluginObject(info.file);
        const wasOn = p ? pluginEnabled(p) : true;
        if (p) setPluginEnabled(p, false);
        const file = await Native.savePlugin(info.file, name, meta.description || info.description, code.value);
        await loadUserPlugins();
        const np = userPluginObject(file);
        if (np && wasOn) setPluginEnabled(np, true);
        toast(`« ${name} » enregistré.`, "ok");
        close();
    };
    const overlay = h("div", { class: "bc-overlay bc-overlay-top", onmousedown: (e: MouseEvent) => { if (e.target === overlay) close(); } },
        h("div", { class: "bc-dialog bc-up-editor" },
            h("h2", {}, `Modifier « ${info.name} »`),
            code,
            h("div", { class: "bc-dialog-actions" },
                h("button", { class: "bc-btn", onclick: close }, "Annuler"),
                h("button", { class: "bc-btn bc-btn-primary", onclick: save }, "Enregistrer")))
    );
    document.body.append(overlay);
    code.focus();
}

function renderRow(info: UserPluginInfo): HTMLElement {
    const p = userPluginObject(info.file);
    const enabled = p ? pluginEnabled(p) : false;
    const hl = getHealth(pluginIdOf(info.file));
    const st = stateOf(hl, enabled);
    const issues: string[] = [];
    if (hl.startError) issues.push("Au démarrage :\n" + hl.startError);
    for (const w of hl.warnings) issues.push("Attention : " + w);
    for (const e of hl.errors) issues.push(`${new Date(e.at).toLocaleTimeString("fr-FR")} — ${e.message}`);

    const sw = h("input", {
        type: "checkbox", checked: enabled, "aria-label": `Activer ${info.name}`,
        onchange: async (e: Event) => {
            const on = (e.target as HTMLInputElement).checked;
            if (on && !(await acceptRiskOnce())) { (e.target as HTMLInputElement).checked = false; return; }
            if (p) setPluginEnabled(p, on);
        }
    });
    return h("div", { class: "bc-up-row" },
        h("span", { class: "bc-up-dot bc-up-" + st.cls, "aria-hidden": "true" }),
        h("div", { class: "bc-up-main" },
            h("div", { class: "bc-up-name" }, info.name,
                h("span", { class: "bc-chip" }, info.folder ? formatLabel("vencord", info.entry ?? "index.tsx", true) : formatLabel(hl.format, info.file, true)),
                info.folder ? h("span", { class: "bc-chip bc-chip-folder", title: (info.files ?? []).join("\n") }, `dossier · ${info.files?.length ?? 0} fichiers`) : null),
            info.description ? h("div", { class: "bc-up-desc" }, info.description) : null,
            h("div", { class: "bc-up-state bc-up-" + st.cls }, st.label),
            issues.length ? h("details", { class: "bc-up-issues" },
                h("summary", {}, issues.length === 1 ? "Voir le souci" : `Voir les ${issues.length} soucis`),
                h("pre", {}, issues.join("\n\n"))) : null
        ),
        h("div", { class: "bc-up-actions" },
            info.folder
                ? h("button", { class: "bc-btn bc-btn-small", onclick: () => Native.openPlugin(info.file) }, "Ouvrir le dossier")
                : h("button", { class: "bc-btn bc-btn-small", onclick: () => openEditor(info) }, "Modifier"),
            h("button", {
                class: "bc-btn bc-btn-small bc-btn-danger", onclick: async () => {
                    if (!(await confirmDialog("Supprimer le plugin", info.folder
                        ? `« ${info.name} » et son dossier (${info.files?.length ?? 0} fichiers) vont être supprimés.`
                        : `« ${info.name} » et son fichier vont être supprimés.`, "Supprimer"))) return;
                    if (p) setPluginEnabled(p, false);
                    forgetVencordPlugin(info.file);
                    await Native.deletePlugin(info.file);
                    await loadUserPlugins();
                }
            }, "Supprimer"),
            h("label", { class: "bc-switch" }, sw, h("span", { class: "bc-slider" }))
        )
    );
}

// Construit le gestionnaire dans « root ». Se met à jour tout seul tant qu'il est affiché.
export function renderUserPluginsManager(root: HTMLElement) {
    const input = h("textarea", {
        class: "bc-code bc-up-input", spellcheck: "false", "aria-label": "Script du plugin",
        placeholder: "Colle ici le script de ton plugin : .ts / .tsx, .js ou simple script…"
    });
    const detect = h("div", { class: "bc-up-detect" });
    const list = h("div", { class: "bc-up-list" });
    const count = h("span", { class: "bc-up-count" });

    const updateDetect = () => {
        const code = input.value;
        if (!code.trim()) { detect.textContent = ""; return; }
        const m = detectMeta(code);
        detect.replaceChildren("Détecté : ", h("strong", {}, m.named ? m.name : "sans nom (sera « Mon plugin »)"), ` · format ${formatLabel(m.format, code, false)}`, m.description ? ` · ${m.description}` : "");
    };
    input.addEventListener("input", updateDetect);
    input.addEventListener("keydown", (e: KeyboardEvent) => { e.stopPropagation(); });

    // Import de dossiers / fichiers (fenêtre de sélection ou glisser-déposer) puis activation.
    const finishImport = async (r: { imported: string[]; errors: string[]; canceled?: boolean }) => {
        if (r.canceled) return;
        for (const e of r.errors) toast("Import : " + e, "err", 7000);
        if (!r.imported.length) return;
        if (!(await acceptRiskOnce())) return;
        for (const f of r.imported) forgetVencordPlugin(f);
        await loadUserPlugins();
        for (const f of r.imported) { const p = userPluginObject(f); if (p) setPluginEnabled(p, true); }
        setTimeout(() => {
            for (const f of r.imported) {
                const hl = getHealth(pluginIdOf(f));
                const name = userPlugins().find(i => i.file === f)?.name ?? f;
                if (hl.status === "start-error") toast(`« ${name} » importé, mais ne démarre pas. Regarde le détail dans la liste.`, "err", 6000);
                else if (hl.status === "ok") toast(`« ${name} » importé et fonctionne.`, "ok", 5000);
            }
        }, 2500);
    };
    const pick = async (mode: "folder" | "files") => finishImport(await Native.pickPlugins(mode));

    const refresh = () => {
        const all = userPlugins();
        const ok = all.filter(i => { const p = userPluginObject(i.file); const s = getHealth(pluginIdOf(i.file)).status; return p && pluginEnabled(p) && s === "ok"; }).length;
        count.textContent = all.length ? `${all.length} plugin${all.length > 1 ? "s" : ""} · ${ok} qui fonctionne${ok > 1 ? "nt" : ""}` : "";
        list.replaceChildren(...(all.length ? all.map(renderRow) : [h("p", { class: "bc-muted" }, "Aucun plugin ajouté pour l'instant.")]));
    };

    const box = h("div", { class: "bc-up", "data-bc-noi18n": "" },
        h("div", { class: "bc-up-head" },
            Native?.logoUrl ? h("img", { class: "bc-brand-img", src: Native.logoUrl, alt: "" }) : null,
            h("div", {},
                h("div", { class: "bc-up-title" }, "Mes plugins"),
                h("div", { class: "bc-up-sub" }, "Importe le dossier d'un plugin (index.tsx, components.tsx, style.css, README.md…), choisis ses fichiers, glisse-les ici ou colle un script : il est reconnu, adapté et ajouté automatiquement."))
        ),
        h("div", { class: "bc-up-import" },
            h("button", { class: "bc-btn bc-btn-primary", onclick: () => pick("folder") }, "Importer un dossier"),
            h("button", { class: "bc-btn bc-btn-primary", onclick: () => pick("files") }, "Importer des fichiers"),
            h("span", { class: "bc-up-hint" }, "… ou glisse-dépose un dossier ou des fichiers ici (.ts, .tsx, .js, .jsx, .css, .md)")
        ),
        input,
        detect,
        h("div", { class: "bc-up-bar" },
            h("button", { class: "bc-btn", onclick: async () => { if (await addFromCode(input.value)) { input.value = ""; updateDetect(); } } }, "Ajouter le script collé"),
            h("button", { class: "bc-btn", onclick: () => Native.openPluginsFolder() }, "Ouvrir le dossier des plugins"),
            h("button", { class: "bc-btn", onclick: async () => { await loadUserPlugins(); toast("Plugins rechargés.", "ok"); } }, "Recharger"),
            h("span", { class: "bc-grow" }),
            count
        ),
        list
    );
    // Glisser-déposer
    box.addEventListener("dragover", (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); box.classList.add("bc-up-drop"); });
    box.addEventListener("dragleave", (e: DragEvent) => { if (!box.contains(e.relatedTarget as Node)) box.classList.remove("bc-up-drop"); });
    box.addEventListener("drop", async (e: DragEvent) => {
        e.preventDefault(); e.stopPropagation();
        box.classList.remove("bc-up-drop");
        // Les chemins sont lus par BludCord lui-même (preload), jamais fournis par la page.
        const r = await Native.importDropped();
        if (!r.imported.length && !r.errors.length) { toast("Dépose des fichiers ou un dossier depuis l'Explorateur Windows.", "err"); return; }
        finishImport(r);
    });
    root.append(box);

    refresh();
    const timer = setInterval(() => { if (!root.isConnected) stop(); else refresh(); }, 30_000); // « depuis X min »
    const off = onHealthChange(() => { if (!root.isConnected) stop(); else refresh(); });
    function stop() { clearInterval(timer); off(); }
}

// Onglet « Mes plugins » du Panneau BludCord.
export function renderMyPlugins(body: HTMLElement, _rerender: () => void) {
    renderUserPluginsManager(body);
}
