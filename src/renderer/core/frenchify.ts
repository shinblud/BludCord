// Section « BludCord » des paramètres (ex-BludCord+) : renommage + traduction française.
// 1) dictionnaire écrit à la main pour l'interface, 2) traductions préparées des plugins
// (vendor/bludcord-plus/fr.json), 3) traduction automatique en secours, mise en cache.
import { Native } from "./native";
import { getData, setData } from "./storage";

const DICT: Record<string, string> = {
    // Barre latérale
    "Equicord Settings": "BludCord",
    "Equicord": "Accueil",
    "Equicord Plugin": "Plugin BludCord",
    "Vencord Plugin": "Plugin BludCord",
    "Modified Vencord Plugin": "Plugin BludCord modifié",
    "User Plugin": "Plugin utilisateur",
    "Themes": "Thèmes",
    "Changelog": "Nouveautés",
    "Cloud": "Cloud",
    "Backup & Restore": "Sauvegarde et restauration",
    "Plugins": "Plugins",
    // Page principale
    "Support the Project": "Soutenir le projet",
    "Please consider supporting the development of Equicord by donating!": "Tu peux soutenir le développement du projet en faisant un don !",
    "Donate": "Faire un don",
    "Invite": "Inviter",
    "Quick Actions": "Actions rapides",
    "Common actions you might want to perform. These shortcuts give you quick access to frequently used features without navigating through menus.": "Les actions les plus courantes, accessibles directement sans passer par les menus.",
    "Notification Log": "Historique des notifications",
    "Edit QuickCSS": "Modifier le QuickCSS",
    "View Source Code": "Voir le code source",
    "Client Settings": "Paramètres du client",
    "Configure how Equicord behaves and integrates with Discord. These settings affect the Discord client's appearance and behavior.": "Règle le comportement de BludCord et son intégration à Discord. Ces réglages modifient l'apparence et le fonctionnement du client.",
    "You can customize where this settings section appears in Discord's settings menu by configuring the": "Tu peux choisir où cette section apparaît dans les paramètres de Discord via le",
    "Settings Plugin": "plugin Settings",
    "Enable Custom CSS": "Activer le CSS personnalisé",
    "Apply your configured QuickCSS": "Applique ton QuickCSS",
    "Block Discord Analytics": "Bloquer les statistiques de Discord",
    "Block Discord's tracking analytics": "Bloque le pistage statistique de Discord",
    "Settings for Notifications sent by Vencord. This does NOT include Discord notifications (messages, etc)": "Réglages des notifications envoyées par BludCord. Les notifications de Discord (messages, etc.) ne sont PAS concernées.",
    "Notification Settings": "Paramètres des notifications",
    "View Notification Log": "Voir l'historique des notifications",
    // Plugins
    "Plugin Management": "Gestion des plugins",
    "Press the cog wheel or info icon to get more info on a plugin": "Clique sur la roue dentée ou l'icône d'info pour en savoir plus sur un plugin",
    "Plugins with a cog wheel have settings you can modify!": "Les plugins avec une roue dentée ont des réglages modifiables !",
    "Disable All Plugins": "Désactiver tous les plugins",
    "Enabled Plugins": "Plugins activés",
    "Total Plugins": "Plugins au total",
    "Total Userplugins": "Plugins utilisateur",
    "Manage plugin UI elements": "Gérer les éléments d'interface des plugins",
    "Allows you to hide buttons you don't like": "Permet de masquer les boutons que tu n'aimes pas",
    "Filters": "Filtres",
    "Show All": "Tout afficher",
    "Show Enabled": "Activés",
    "Show Disabled": "Désactivés",
    "Show New": "Nouveaux",
    "Required Plugins": "Plugins obligatoires",
    "Search for a plugin...": "Rechercher un plugin…",
    "Filter by Tags": "Filtrer par catégorie",
    "No plugins meet the search criteria.": "Aucun plugin ne correspond à la recherche.",
    "No plugins meet search criteria.": "Aucun plugin ne correspond à la recherche.",
    "Restart required": "Redémarrage nécessaire",
    "Restart now": "Redémarrer maintenant",
    "Later!": "Plus tard",
    "Required": "Obligatoire",
    "New": "Nouveau",
    "Settings": "Paramètres",
    "Save": "Enregistrer",
    "Cancel": "Annuler",
    "Close": "Fermer",
    "Reset": "Réinitialiser",
    "Authors": "Auteurs",
    "Author": "Auteur",
    "Dependencies": "Dépendances",
    "There are no settings for this plugin.": "Ce plugin n'a aucun réglage.",
    "This plugin has no settings.": "Ce plugin n'a aucun réglage.",
    // Thèmes
    "Theme Management": "Gestion des thèmes",
    "Customize Discord's appearance with themes. Add local .css files or load themes directly from URLs. Themes with a cog wheel icon have customizable settings you can modify.": "Personnalise l'apparence de Discord avec des thèmes : ajoute des fichiers .css ou charge-les depuis une adresse. Les thèmes avec une roue dentée ont des réglages modifiables.",
    "Shortcuts for managing your themes. Open your themes folder to add new themes, use QuickCSS for quick style tweaks, or reload themes after making changes.": "Raccourcis pour gérer tes thèmes : ouvre le dossier des thèmes pour en ajouter, utilise le QuickCSS pour des retouches rapides, ou recharge les thèmes après une modification.",
    "Upload Theme": "Importer un thème",
    "Load missing Themes": "Charger les thèmes manquants",
    "Open Themes Folder": "Ouvrir le dossier des thèmes",
    "Online Themes": "Thèmes en ligne",
    "Load themes directly from URLs instead of local files. Online themes auto-update when the source changes, so you always have the latest version without manual downloads.": "Charge des thèmes depuis une adresse plutôt que depuis un fichier. Ils se mettent à jour tout seuls quand la source change.",
    "Enable Online Themes": "Activer les thèmes en ligne",
    "Toggle online theme loading. When disabled, all online themes will be turned off and you won't be able to add new ones.": "Active ou coupe le chargement des thèmes en ligne. Désactivé, tous les thèmes en ligne sont coupés et tu ne peux plus en ajouter.",
    "Looking for themes? Check out": "Tu cherches des thèmes ? Va voir",
    "BetterDiscord Themes": "les thèmes en ligne",
    "or search on": "ou cherche sur",
    ". When downloading from BetterDiscord, click \"Download\" and place the .theme.css file into your themes folder.": ". Télécharge le fichier .theme.css et place-le dans ton dossier des thèmes.",
    "Add": "Ajouter",
    "Installed Themes": "Thèmes installés",
    "Manage your themes here. Local themes load from your themes folder, online themes from URLs. Themes with a cog wheel icon have customizable settings.": "Gère tes thèmes ici. Les thèmes locaux viennent de ton dossier des thèmes, les thèmes en ligne d'une adresse. Ceux avec une roue dentée ont des réglages.",
    "theme": "thème",
    "installed (": "installé(s) (",
    "local,": "local,",
    "online) ·": "en ligne) ·",
    "enabled": "activé(s)",
    "No themes installed yet. Add theme files to your themes folder or add an online theme above to get started.": "Aucun thème installé. Ajoute des fichiers dans ton dossier des thèmes ou un thème en ligne ci-dessus pour commencer.",
    "Search for a theme...": "Rechercher un thème…",
    // Nouveautés
    "Fetch Changes": "Chercher les nouveautés",
    "Check the repository for new commits, plugin updates, and code changes. This will compare your current version with the latest available and show you what's new.": "Vérifie le dépôt pour de nouvelles modifications et mises à jour de plugins, et compare ta version à la plus récente.",
    "Repository Up to Date": "Dépôt à jour",
    "Repository": "Dépôt",
    "This is the GitHub repository where Equicord fetches updates from.": "Dépôt GitHub d'où viennent les mises à jour des plugins.",
    "Recent Changes": "Modifications récentes",
    "No commits available ahead of your current version. Click \"Fetch from Repository\" to check for new changes.": "Aucune modification plus récente que ta version. Clique sur « Chercher les nouveautés » pour vérifier.",
    // Cloud
    "Equicord Cloud": "Cloud BludCord",
    "Cloud Integration": "Synchronisation cloud",
    "Equicord's cloud integration allows you to sync your settings across multiple devices and Discord installations. Your data is securely stored and can be easily restored at any time.": "Le cloud permet de synchroniser tes réglages entre plusieurs appareils. Tes données sont stockées de façon sécurisée et peuvent être restaurées à tout moment.",
    "We use our own": "Le service utilisé est",
    "Equicloud backend": "le serveur cloud BludCord",
    "with enhanced features. View our": ", avec des fonctions en plus. Consulte la",
    "privacy policy": "politique de confidentialité",
    "to see what we store and how we use your data. Equicloud is BSD 3.0 licensed, so you can self-host if preferred.": "pour savoir ce qui est stocké et comment. Tu peux aussi héberger ton propre serveur.",
    "Enable Cloud Integration": "Activer le cloud",
    "Connect to the cloud backend for settings synchronization. This will request authorization if you haven't set up cloud integration yet.": "Connecte-toi au serveur cloud pour synchroniser tes réglages. Une autorisation te sera demandée la première fois.",
    "Cloud Backend": "Serveur cloud",
    "Choose which cloud backend to use for storing your settings. You can switch between Equicord's and Vencord's cloud services, or use a self-hosted instance.": "Choisis le serveur qui stocke tes réglages : un des serveurs proposés, ou ton propre serveur.",
    "Reauthorize": "Autoriser à nouveau",
    "Settings Sync": "Synchronisation des réglages",
    "Synchronize your Equicord settings to the cloud. This makes it easy to keep your configuration consistent across multiple devices without manual import/export.": "Synchronise tes réglages BludCord dans le cloud pour garder la même configuration sur tous tes appareils, sans import/export manuel.",
    "Enable Settings Sync": "Activer la synchronisation",
    "When enabled, your settings can be synced to and from the cloud. Use the actions below to manually sync.": "Une fois activée, tes réglages peuvent être envoyés vers le cloud ou récupérés. Utilise les boutons ci-dessous.",
    "Sync Rules for This Device": "Règles de synchronisation de cet appareil",
    "This setting controls how settings move between": "Ce réglage décide comment les réglages circulent entre",
    "this device": "cet appareil",
    "and the cloud. You can let changes flow both ways, or choose one place to be the main source of truth.": "et le cloud : dans les deux sens, ou avec une seule source de référence.",
    "Two-way sync (changes go both directions)": "Synchronisation dans les deux sens",
    "Sync to Cloud": "Envoyer vers le cloud",
    "Sync from Cloud": "Récupérer depuis le cloud",
    "Enable cloud integration above to use settings sync features.": "Active le cloud ci-dessus pour utiliser la synchronisation.",
    "Danger Zone": "Zone dangereuse",
    "Permanently delete all your data from the cloud. This action cannot be undone and will remove all synced settings and any other data stored on the cloud backend.": "Supprime définitivement toutes tes données du cloud. C'est irréversible : tous les réglages synchronisés et autres données stockées seront effacés.",
    "Delete Cloud Settings": "Supprimer les réglages du cloud",
    "Delete Cloud Account": "Supprimer le compte cloud",
    // Sauvegarde
    "Import and export your Equicord settings as a JSON file. This allows you to easily transfer your settings to another device, or recover them after reinstalling Equicord or Discord.": "Importe et exporte tes réglages BludCord dans un fichier JSON, pour les transférer sur un autre appareil ou les récupérer après une réinstallation.",
    "Importing a settings file will overwrite your current settings. Make sure to export a backup first if you want to keep your current configuration.": "Importer un fichier remplace tes réglages actuels. Exporte d'abord une sauvegarde si tu veux les garder.",
    "What's included in a backup": "Contenu d'une sauvegarde",
    "• Custom QuickCSS": "• QuickCSS personnalisé",
    "• Theme Links": "• Liens des thèmes",
    "• Plugin Settings": "• Réglages des plugins",
    "• DataStore Data": "• Données enregistrées (DataStore)",
    "Import Settings": "Importer des réglages",
    "Select a previously exported settings file to restore your configuration. This will replace all your current settings with the ones from the backup.": "Choisis un fichier exporté pour restaurer ta configuration. Tous tes réglages actuels seront remplacés.",
    "Import All Settings": "Tout importer",
    "Import Plugins": "Importer les plugins",
    "Import QuickCSS": "Importer le QuickCSS",
    "Import DataStore": "Importer le DataStore",
    "Export Settings": "Exporter les réglages",
    "Download your current settings as a backup file. You can export everything at once, or choose to export only specific parts of your configuration.": "Télécharge tes réglages dans un fichier de sauvegarde : tout d'un coup, ou seulement certaines parties.",
    "Export All Settings": "Tout exporter",
    "Export Plugins": "Exporter les plugins",
    "Export QuickCSS": "Exporter le QuickCSS",
    "Export DataStore": "Exporter le DataStore"
};

// Vocabulaire de Discord en français (la traduction automatique dit « chaîne », « guilde », « vous »…).
function polish(s: string): string {
    if (/chaînes? (de caractères|de texte|à ne pas)/i.test(s)) return s.replace(/^Vous permet/, "Permet").replace(/\bvous permet\b/g, "permet");
    return s
        .replace(/\bde la chaîne\b/g, "du salon").replace(/\bla chaîne\b/g, "le salon").replace(/\bLa chaîne\b/g, "Le salon")
        .replace(/\bune chaîne\b/g, "un salon").replace(/\bcette chaîne\b/g, "ce salon").replace(/\bchaînes\b/g, "salons")
        .replace(/\bchaîne\b/g, "salon").replace(/\bChaîne\b/g, "Salon")
        .replace(/\bguildes\b/g, "serveurs").replace(/\bguilde\b/g, "serveur").replace(/\bGuilde\b/g, "Serveur")
        .replace(/^Vous permet (de |d['’])/, "Permet $1").replace(/\bvous permet (de |d['’])/g, "permet $1");
}

const PLUGIN_FR: Record<string, string> = Object.fromEntries(
    Object.entries(((Native as any)?.frStrings ?? {}) as Record<string, string>).map(([k, v]) => [k, polish(v)])
);
// Textes déjà en français (pour ne pas les renvoyer à la traduction).
const FR_VALUES = new Set<string>([...Object.values(DICT), ...Object.values(PLUGIN_FR)].map(s => s.trim()));
const LIVE_KEY = "fr-live";
const live: Record<string, string> = getData(LIVE_KEY, {} as Record<string, string>);
const applied = new WeakMap<Node, string>();
const pending = new Set<string>();
let queueRunning = false;
let pluginNames = new Set<string>();

// Renomme BludCord+ / BludCord+ en BludCord dans les textes affichés (pas les dépôts ni les adresses).
function rebrand(s: string): string {
    if (/\w\/\w|https?:|\.dev\b|\.org\b/.test(s)) return s;
    return s.replace(/\bEquicloud\b/g, "cloud BludCord").replace(/\b(Equicord|Vencord|BetterDiscord|LightCord|Lightcord|Vesktop)(?!\/)/g, "BludCord");
}

function shouldSkip(t: string): boolean {
    if (!/[A-Za-z]{2}/.test(t)) return true;
    if (pluginNames.has(t)) return true;                       // noms de plugins : inchangés
    if (/^[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+$/.test(t)) return true; // identifiants CamelCase
    if (/^https?:\/\//.test(t) || /^[\w.-]+\/[\w.-]+$/.test(t)) return true;
    if (/^[\d\s.,:%()+-]+$/.test(t)) return true;
    return false;
}

function translateText(raw: string): string | null {
    const lead = raw.match(/^\s*/)![0], trail = raw.match(/\s*$/)![0];
    const t = raw.trim();
    if (!t || shouldSkip(t) || FR_VALUES.has(t)) return t ? lead + rebrand(t) + trail : null;
    const fr = DICT[t] ?? PLUGIN_FR[t] ?? live[t];
    if (fr != null) return lead + rebrand(fr) + trail;
    if (t.length < 400) pending.add(t);
    return lead + rebrand(t) + trail;
}

function processText(n: Text) {
    const cur = n.nodeValue ?? "";
    if (applied.get(n) === cur) return;
    const out = translateText(cur);
    if (out != null && out !== cur) n.nodeValue = out;
    applied.set(n, n.nodeValue ?? "");
}

function processAttrs(el: Element) {
    for (const a of ["placeholder", "aria-label", "title", "alt"]) {
        const v = el.getAttribute(a);
        if (!v) continue;
        const out = a === "alt" ? rebrand(v) : translateText(v);
        if (out && out !== v) el.setAttribute(a, out);
    }
}

function processRoot(root: Element) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: n => {
            const p = (n as Text).parentElement;
            if (!p || p.closest("input, textarea, code, pre, [contenteditable='true'], .bc-code, [data-bc-noi18n], .bc-overlay")) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    for (let n; (n = w.nextNode());) processText(n as Text);
    root.querySelectorAll("[placeholder], [aria-label], [title], img[alt]").forEach(el => { if (!el.closest("[data-bc-noi18n]")) processAttrs(el); });
}

function roots(): Element[] {
    const out: Element[] = [];
    // Section de la barre latérale
    const sec = [...document.querySelectorAll('[class*="navScroller_"] li[class*="section_"]')]
        .find(s => /Equicord Settings|Equicord|BludCord/.test(s.textContent ?? "") && s.querySelector('li[class*="itemContainer_"]') && !s.querySelector(".bc-settings-entry"));
    if (sec) out.push(sec);
    // Contenu des pages de la section (et son titre)
    document.querySelectorAll("section.vc-settings-tab").forEach(t => out.push(t.closest('[class*="content_"]') ?? t));
    // Fenêtres et éléments des plugins (classes vc-* / eq-*), hors barre latérale
    document.querySelectorAll('[class*="vc-"][class*="modal"], [class*="vc-"][role="dialog"], [class*="eq-"][class*="modal"]').forEach(m => out.push(m.closest('[role="dialog"]') ?? m));
    return out;
}

async function runQueue() {
    if (queueRunning) return;
    queueRunning = true;
    try {
        while (pending.size) {
            const t = pending.values().next().value as string;
            pending.delete(t);
            if (DICT[t] ?? PLUGIN_FR[t] ?? live[t]) continue;
            try {
                const r = await Native.translate(t, "fr");
                live[t] = r.source.startsWith("fr") ? t : polish(r.text);
                setData(LIVE_KEY, live);
            } catch { live[t] = t; }
            await new Promise(r => setTimeout(r, 250));
        }
    } finally { queueRunning = false; }
    pass();
}

function pass() {
    if (!pluginNames.size) {
        try { pluginNames = new Set(Object.keys((window as any).Vencord?.Plugins?.plugins ?? {})); } catch {}
    }
    for (const r of roots()) processRoot(r);
    if (pending.size) runQueue();
}

export function startFrenchify() {
    // Descriptions des plugins en français à la source (s'affichent ainsi partout).
    try {
        for (const p of Object.values((window as any).Vencord?.Plugins?.plugins ?? {}) as any[]) {
            const fr = PLUGIN_FR[p.description?.trim?.()];
            if (fr) p.description = fr;
            if (typeof p.description === "string") p.description = rebrand(p.description);
        }
    } catch {}
    let scheduled = false;
    new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(() => { scheduled = false; if (document.querySelector('[class*="navScroller_"], section.vc-settings-tab, [class*="vc-"][role="dialog"]')) pass(); }, 120);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
