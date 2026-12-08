<div align="center">

<img src="docs/banner.png" alt="BludCord" width="100%" />

<br />

**Un client Discord pour Windows, en français, avec des plugins utiles déjà intégrés.**

[![Version](https://img.shields.io/badge/version-1.7.0-4f8fff?style=for-the-badge)](../../releases/latest)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4?style=for-the-badge&logo=windows&logoColor=white)](../../releases/latest)
[![Licence](https://img.shields.io/badge/licence-GPL--3.0-6e40c9?style=for-the-badge)](LICENSE)

[**⬇ Télécharger**](../../releases/latest) · [Fonctionnalités](#-fonctionnalités) · [Installation](#-installation) · [Sécurité](#-sécurité) · [FAQ](#-faq)

</div>

---

## ✨ En bref

BludCord ouvre Discord dans sa propre fenêtre, comme l'application officielle, et y ajoute :

- **des plugins BludCord** (stéréo, traduction, multi-comptes, nettoyage, téléchargeur vidéo…) ;
- **BludCord+**, une bibliothèque de plus de **360 plugins** prêts à activer ;
- **une interface 100 % en français**, réglages compris ;
- **un éditeur de plugins** pour écrire ou importer les tiens (JS, TS, TSX).

Tout s'active en un clic depuis le panneau **BludCord** (`Ctrl` + `Maj` + `B`).

<div align="center">
<img src="docs/screens/fake-cards.png" alt="Panneau des plugins BludCord" width="70%" />
</div>

---

## 🧩 Fonctionnalités

### 🎙️ Voix et son

| Plugin | Ce qu'il fait |
|---|---|
| **Micro stéréo** | Ta voix part en vraie stéréo : micro brut en 2 canaux, 48 kHz, jusqu'à 510 kb/s, sans réduction de bruit, annulation d'écho ni gain auto. Mode « Élargie » pour donner de l'espace à un micro mono. |
| **Stéréo** | Son en stéréo haute qualité pour le micro, le partage d'écran et les vidéos. |
| **Faux casque coupé** | Les autres te voient micro et casque coupés, alors que tu entends tout. |
| **Fausse caméra / Faux partage d'écran** | Discord diffuse une image noire au lieu de ta caméra ou de ton écran. |

<div align="center">
<img src="docs/screens/stereo-card.png" alt="Plugin Stéréo" width="70%" />
</div>

### 💬 Messages et comptes

| Plugin | Ce qu'il fait |
|---|---|
| **Traduction** | Clic droit sur un message → « Traduire » : la traduction s'affiche juste en dessous. |
| **Nettoyage** | Supprime **tes propres** messages dans les DM, groupes ou salons choisis. |
| **Multi-comptes en ligne** | Garde tes autres comptes connectés en arrière-plan, chacun dans une session isolée. |
| **AntiGroupe** | Quitte automatiquement les groupes privés où quelqu'un t'ajoute. |
| **Pseudo entre parenthèses** | Affiche le nom d'utilisateur à côté du nom affiché. |

### 🧰 Outils

| Outil | Ce qu'il fait |
|---|---|
| **Téléchargeur vidéo** | Télécharge une vidéo YouTube ou TikTok depuis son lien (outils de téléchargement officiels, vérifiés). |
| **Export d'emojis** | Enregistre les emojis d'un serveur dont tu es propriétaire. |
| **Mes plugins** | Crée, modifie, importe (glisser-déposer) et active tes propres plugins. |
| **BludCord+** | Plus de 360 plugins à gérer dans *Paramètres Discord → BludCord*. |

<div align="center">
<img src="docs/screens/video-panel.png" alt="Téléchargeur vidéo" width="60%" />
</div>

---

## 📥 Installation

1. Télécharge **`BludCord-Setup.exe`** depuis la page [**Releases**](../../releases/latest).
2. Lance-le : BludCord s'installe tout seul et crée un raccourci sur le bureau.
3. Connecte-toi avec ton compte Discord, comme sur le site.

> [!NOTE]
> L'installateur n'est pas signé numériquement, donc Windows peut afficher
> « Windows a protégé votre ordinateur ». Clique sur **Informations complémentaires**,
> puis sur **Exécuter quand même**.

**Désinstaller :** *Paramètres Windows → Applications → BludCord → Désinstaller*.
Tes réglages restent dans `%APPDATA%\BludCord` ; supprime ce dossier pour tout effacer.

---

## ⌨️ Raccourcis

| Raccourci | Action |
|---|---|
| `Ctrl` + `Maj` + `B` | Ouvrir le panneau BludCord (plugins et outils) |
| `Ctrl` + `R` | Recharger Discord |
| `Ctrl` + `Maj` + `I` | Outils de développement |

---

## 🔒 Sécurité

BludCord est conçu pour que **la page Discord ne puisse pas s'en prendre à ton PC**, même si un script malveillant s'y retrouvait.

- **Isolation** : la page Discord n'a jamais accès directement à ton système ; les fenêtres des autres comptes sont entièrement sandboxées.
- **Pont limité** : seule la page Discord de la fenêtre principale (cadre principal, `https://discord.com`) peut appeler BludCord ; toute autre origine est refusée.
- **Fichiers** : les plugins ne lisent et n'écrivent que dans leur dossier ; aucun chemin inventé par la page n'est accepté (glisser-déposer vérifié côté BludCord).
- **Partage d'écran** : BludCord demande **toujours** quoi partager ; aucune capture silencieuse.
- **Téléchargements** : les outils vidéo viennent de leurs sources officielles et sont **vérifiés par SHA-256** avant usage.
- **Navigation** : les liens et redirections hors de Discord s'ouvrent dans ton navigateur, jamais dans la fenêtre BludCord.
- **Pas de script externe** : la politique de sécurité (CSP) de Discord n'est élargie que pour les images, polices et API des plugins, jamais pour du code.
- **Exécutable durci** : impossible de le détourner pour lancer un autre programme ou un débogueur ; il ne charge que ses propres fichiers, dont l'intégrité est vérifiée.
- **Tes données** : ton jeton Discord n'est jamais écrit sur le disque par BludCord ni envoyé ailleurs qu'à Discord.

Une faille ? Lis [SECURITY.md](SECURITY.md).

---

## 🛠️ Compiler soi-même

Prérequis : **Node.js 20+** et Windows.

```powershell
npm install
npm run build     # compile dans dist/
npm start         # lance BludCord en mode développement
npm run dist      # crée release/BludCord-Setup.exe
```

```text
src/
├─ main/        processus principal (fenêtres, sécurité, IPC, téléchargements)
├─ renderer/    code injecté dans Discord (plugins, panneau, interface)
│  ├─ core/     panneau, stockage, API, éditeur de plugins, compatibilité BludCord+
│  └─ plugins/  plugins BludCord
└─ shared/      code commun (compilation TS/TSX, plugins en dossier)
vendor/      bibliothèque de plugins BludCord+ (GPL-3.0)
```

---

## ❓ FAQ

<details>
<summary><b>Est-ce que je risque quelque chose avec mon compte ?</b></summary>

BludCord charge le Discord officiel (discord.com). Mais comme tout client modifié,
il n'est pas autorisé par les conditions d'utilisation de Discord.
Utilise-le en connaissance de cause.
</details>

<details>
<summary><b>Pourquoi mon statut affiche « Web » ?</b></summary>

BludCord se connecte comme un navigateur. Il ne se fait volontairement pas passer pour
l'application officielle, ce qui pourrait déclencher une déconnexion de ton compte.
</details>

<details>
<summary><b>La stéréo ne marche pas ?</b></summary>

Rejoins à nouveau le salon vocal après avoir activé le plugin, coupe Krisp et la réduction
de bruit dans *Paramètres → Voix et vidéo*, et utilise un casque. Pour un micro Yeti,
mets le sélecteur de directivité sur **stéréo**.
</details>

<details>
<summary><b>Où sont mes plugins perso ?</b></summary>

Dans `%APPDATA%\BludCord\plugins`, ou via *BludCord → Mes plugins → Ouvrir le dossier*.
</details>

---

## 📜 Licence

- BludCord est distribué sous licence **GPL-3.0** (voir [LICENSE](LICENSE)).
- BludCord n'est ni affilié à Discord Inc., ni approuvé par Discord.

<div align="center">
<br />

Créé avec ❤️ par **Shin**

</div>
