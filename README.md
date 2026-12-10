# Ademyst

Ademyst est une application web construite avec Nuxt, Vue, PostgreSQL et Cloudflare Workers.

## 🚀 Démarrage local

### Prérequis

- Node.js 22 LTS et npm
- Une base PostgreSQL accessible
- Git

Pour les fonctions qui en dépendent, il faut aussi une clé Resend pour les e-mails et un compte Cloudflare R2 pour les fichiers.

### Installation

Depuis la racine du dépôt :

```bash
npm ci
```

Créez `.env` à partir du modèle. Sous PowerShell :

```powershell
Copy-Item .env.example .env
```

Sous macOS, Linux ou Git Bash :

```bash
cp .env.example .env
```

Renseignez au minimum ces variables dans `.env` :

```dotenv
APP_URL=http://localhost:3000
DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/DATABASE
DIRECT_URL=postgres://USER:PASSWORD@HOST:5432/DATABASE
JWT_SECRET=
JWT_ISSUER=ademyst-local
JWT_AUDIENCE=ademyst-local
```

`DATABASE_URL` sert à l'application. `DIRECT_URL` sert à Drizzle pour configurer le schéma ; préférez une connexion PostgreSQL directe, sans pooler. Générez un secret JWT aléatoire avec :

```bash
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))"
```

Collez la valeur obtenue dans `JWT_SECRET`. Ne partagez pas le fichier `.env` et ne commitez jamais ses secrets.

### Créer le schéma et les données de base

```bash
npm run db:push
npm run db:seed
```

`db:push` active `pg_trgm` si nécessaire, met à jour l'enum des notifications sur les bases existantes et pousse le schéma Drizzle. Le rôle PostgreSQL utilisé par `DIRECT_URL` doit pouvoir créer l'extension. La commande Drizzle utilise `--force` : sur une base existante, elle peut supprimer ou recréer des éléments lorsque des changements de type ne peuvent pas être convertis automatiquement. Faites une sauvegarde avant de l'utiliser sur une base contenant des données importantes.

`db:seed` exécute les scripts de `dev/seed/` (équivalent à `sh dev/seed.sh`) :

- `entitlements.ts` initialise les niveaux et les badges de référence nécessaires notamment à la création des profils ;
- `blog.ts` crée les sections racines `blog`, `press` et `help` (sans elles, `/blog`, `/press` et `/help` répondent 404) ainsi que quelques contenus d'exemple. Le script est idempotent et ne modifie jamais ce qui existe déjà. Pour ne créer que les sections racines, par exemple en production : `node --env-file=.env --import=tsx ./dev/seed/blog.ts --roots-only`.

Les éditeurs de niveau 6 ou supérieur peuvent gérer les sections et pages du blog depuis `/blog/editor`. Le seed crée une page d'index pour chacune des trois sections racines. Toute section peut définir son propre index ; sans index publié, le site affiche sa page de section par défaut.

### Lancer l'application

```bash
npm run dev
```

Ouvrez [http://localhost:3000](http://localhost:3000).

## ⚙️ Configuration

Toutes les clés et leur format sont listés dans [.env.example](./.env.example). Les variables utiles sont :

| Variable | Utilisation |
| --- | --- |
| `APP_URL` | URL publique de l'application ; utilisée dans les liens d'e-mail. |
| `DATABASE_URL` | Connexion PostgreSQL de l'application. |
| `DIRECT_URL` | Connexion directe utilisée par `npm run db:push`. |
| `JWT_SECRET` | Secret obligatoire pour signer et vérifier les sessions. Gardez-le privé et utilisez une valeur aléatoire. |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Identifiants de jetons ; gardez les mêmes valeurs entre les environnements de signature et de vérification. |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | Durées de validité facultatives ; valeurs par défaut : `15m` et `30d`. |
| `RESEND_API_KEY` | Clé Resend nécessaire aux e-mails de confirmation, de récupération et de notification. |
| `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Accès S3 compatible, utilisé pour les fichiers et les images. Pour le déploiement Cloudflare, configurez l'accès à R2. |
| `S3_REGION` | Région S3 ; Cloudflare R2 utilise `auto`. |

Les variables `CLOUDFLARE_ACCOUNT_ID` et `CLOUDFLARE_API_TOKEN` servent à l'authentification Wrangler et au déploiement automatisé ; elles ne sont pas nécessaires pour `npm run dev`.

## 🧰 Commandes

| Commande | Action |
| --- | --- |
| `npm run dev` | Lance le serveur Nuxt de développement. |
| `npm run build` | Génère le build de production Cloudflare. |
| `npm run preview` | Prévisualise le build Nuxt localement. |
| `npm run dev:cf` | Construit l'application puis lance Wrangler en local. |
| `npm run preview:cf` | Prévisualise le Worker Cloudflare déjà construit par `npm run build`. |
| `npm run db:push` | Active les prérequis PostgreSQL puis pousse le schéma Drizzle. |
| `npm run db:seed` | Initialise les données de référence (niveaux, badges, sections du blog). |
| `npm run deploy` | Construit puis déploie l'application sur Cloudflare. |
| `npm run deploy:staging` | Construit puis déploie l'environnement Cloudflare `staging`. |
| `npm run deploy:cron` | Déploie le Worker de tâches planifiées. |

`npm run cron:prefire` lance les tâches planifiées localement sous macOS ou Linux. Sous PowerShell, utilisez plutôt :

```powershell
Copy-Item .env cron/.dev.vars
npx wrangler dev -c cron/wrangler.toml --test-scheduled
```

## ☁️ Déploiement Cloudflare

1. Connectez Wrangler avec `npx wrangler login`, ou fournissez `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.
2. Configurez les variables et secrets de l'application dans les paramètres du Worker Cloudflare. Les valeurs de `.env` local ne sont pas déployées automatiquement.
3. Créez et configurez les buckets R2 utilisés par l'application : `files`, `avatars`, `badges` et `data-exports`. Renseignez leurs identifiants d'accès dans les variables S3 du Worker.
4. Lancez `npm run deploy`.

Pour déployer le Worker planifié, configurez également `DATABASE_URL` dans ce Worker, puis lancez `npm run deploy:cron`. Le dépôt dispose aussi d'un workflow GitHub qui déploie le Worker cron sur `main` lorsque des fichiers de `cron/` changent ; il nécessite les secrets GitHub `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.

Le Worker cron est configuré avec `DRY_RUN=true` par défaut et n'effectue donc pas de suppression réelle. Ne désactivez ce mode qu'après avoir vérifié la configuration et les journaux d'exécution.

## 🩺 Dépannage

- **`pg_trgm` ou `gin_trgm_ops` introuvable** : vérifiez que le rôle de `DIRECT_URL` peut créer l'extension, ou activez `pg_trgm` dans la console de votre fournisseur PostgreSQL, puis relancez `npm run db:push`.
- **`DATABASE_URL is not defined`** : vérifiez que `.env` est à la racine du dépôt et contient une URL PostgreSQL valide.
- **Les e-mails ne partent pas** : vérifiez `RESEND_API_KEY` et la configuration de l'expéditeur dans Resend.
- **Les fichiers ou images ne se chargent pas** : vérifiez les identifiants R2, l'endpoint S3 et l'existence des buckets requis.
