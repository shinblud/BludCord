# Publier une mise à jour de BludCord

Chaque BludCord vérifie tout seul (au lancement, puis toutes les 3 h) la **dernière Release** publiée sur
`github.com/shinblud/BludCord`. Si elle est plus récente que la version installée, un bouton vert
**« Mise à jour »** apparaît en haut à gauche de la fenêtre. Un clic montre les nouveautés, puis
« Mettre à jour » télécharge, vérifie et installe la nouvelle version, et BludCord redémarre.
Il y a aussi un bouton **« Rechercher une mise à jour »** dans Paramètres → BludCord → Plugins.

## Les étapes à chaque nouvelle version

1. **Change le numéro de version** dans `package.json` (`"version": "1.8.1"`)
   et dans `src/renderer/index.ts` (`version: "1.8.1"`). Il doit être **plus grand** que l'ancien.
2. **Construis l'installateur** :
   ```powershell
   npm run dist
   ```
   Le fichier est créé ici : `release\BludCord-Setup.exe`.
3. **Commite et envoie le code** :
   ```powershell
   git add -A
   git commit -m "BludCord 1.8.1"
   git push
   ```
4. **Crée la Release sur GitHub** : `github.com/shinblud/BludCord` → **Releases** → **Draft a new release**.
   - **Tag** : `v1.8.1` (le même numéro, avec un `v` devant).
   - **Titre** : `BludCord 1.8.1`.
   - **Description** : les nouveautés. C'est ce texte que les utilisateurs verront dans la fenêtre de mise à jour.
     Une ligne par nouveauté avec `- ` devant, par exemple : `- Nouveau plugin : …`
   - **Fichier** : glisse `release\BludCord-Setup.exe` (tu peux le renommer `BludCord-Setup-1.8.1.exe`).
   - Laisse **décochés** « Set as a pre-release » et « draft », puis **Publish release**.

C'est tout : en moins de 3 h (ou tout de suite au prochain lancement), chaque BludCord voit la mise à jour.

## Bon à savoir

- Le dépôt doit rester **public**, sinon BludCord ne peut pas lire les Releases.
- Une Release « pre-release » ou « draft » est ignorée : pratique pour tester avant de publier pour tout le monde.
- Le fichier est vérifié avant l'installation (taille et empreinte SHA-256 fournies par GitHub),
  et il ne peut venir que de `github.com/shinblud/BludCord`.
- Les utilisateurs qui ont une version **avant 1.8.0** n'ont pas encore le bouton : ils doivent installer
  la 1.8.0 une fois à la main. Après, tout se fait avec le bouton.
- Les réglages, comptes et plugins des utilisateurs sont gardés (ils sont dans `%APPDATA%\BludCord`).
