# Sécurité de BludCord

## Signaler une faille

Merci de **ne pas** publier une faille dans une issue publique.
Utilise l'onglet **Security → Report a vulnerability** de ce dépôt (signalement privé GitHub)
en décrivant :

- la version de BludCord (*BludCord → À propos*) ;
- les étapes pour reproduire ;
- l'impact (ce qu'un attaquant peut faire).

Tu recevras une réponse dès que possible ; les correctifs sortent dans une nouvelle version
sur la page Releases.

## Versions suivies

Seule la **dernière version** reçoit des correctifs de sécurité.

## Modèle de sécurité

| Élément | Protection |
|---|---|
| Page Discord | `contextIsolation`, pas de `nodeIntegration`, CSP de Discord conservée (aucun script externe ajouté) |
| Pont `BludNative` | Accepté uniquement depuis le cadre principal de la fenêtre principale, sur `https://discord.com` |
| Fenêtres multi-comptes | Sandbox complète, sans preload, session isolée par compte, aucun accès micro / caméra / écran |
| Fichiers | Plugins limités à `%APPDATA%\BludCord\plugins` ; noms validés (pas de `..` ni de chemin) ; import par glisser-déposer vérifié dans le preload |
| Partage d'écran | Choix explicite de l'écran ou de la fenêtre à chaque demande |
| Outils téléchargés | Outils vidéo pris à leur source officielle et vérifiés par SHA-256 avant usage |
| Exécutable | Durci : aucun mode de détournement (exécution de script, débogueur) ; chargement uniquement depuis son archive, intégrité vérifiée |
| Navigation | Liens et redirections hors Discord ouverts dans le navigateur |

## Limites connues

- Les **plugins personnels** (onglet *Mes plugins*) et les plugins BludCord+ s'exécutent dans
  la page Discord avec les mêmes droits qu'elle. N'installe que des plugins dont tu as lu le code.
- L'installateur n'est pas signé numériquement (avertissement SmartScreen).
