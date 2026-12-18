# ADR 0004 — Retour sur GitHub Pages

- **Date** : 18/12/2026
- **Statut** : accepté (décision D3, modifiée)
- **Remplace** : l'ADR 0003

## Contexte

Faustine n'a plus accès au compte Vercel relié au dépôt. Elle ne peut ni ouvrir les aperçus des Pull Requests, ni changer un réglage. GitHub Pages était resté actif sur le dépôt, avec la version d'octobre.

## Options

| Option | Pour | Contre |
| --- | --- | --- |
| **GitHub Pages** | Gratuit ; aucun compte en plus ; déjà actif ; visible sans connexion | Site servi dans `/station-0` ; pas d'aperçu par Pull Request |
| Nouveau compte Vercel ou Cloudflare | Aperçu par Pull Request, site à la racine | Encore un compte à gérer, et un import à refaire |

## Décision

**GitHub Pages**, publié par `.github/workflows/deploy.yml` à chaque push sur `main`. Adresse : `https://galichetfaustine.github.io/station-0/`.

## Conséquences

- `deploy.yml` passe `SITE_URL` et `SITE_BASE` au build, d'après le réglage GitHub Pages. En local et dans les tests, le site reste à la racine (`http://localhost:4321/`).
- Tous les liens internes passent par `withBase()`.
- Les aperçus se regardent en local (`npm run dev`).
- L'ancien site `station-0.vercel.app` reste en ligne et se met encore à jour tant que l'application Vercel est reliée au dépôt. La détacher se fait dans les réglages GitHub de Faustine, sans compte Vercel.
- L'hébergeur à citer dans les mentions légales (US4.4) est GitHub.

## Complément du 18/12/2026 : adresse principale

Faustine garde **`https://station-0.vercel.app`** comme adresse principale ; GitHub Pages devient une **copie de secours**. Les deux se publient à chaque fusion sur `main` (Vercel tant que son application reste reliée au dépôt, GitHub Pages par `deploy.yml`).

- L'adresse principale est écrite une seule fois : `SITE.url` dans `src/lib/site.ts`.
- `SITE_URL` et `SITE_BASE` ne servent plus qu'à construire les liens internes (`withBase()`) de chaque copie.
- L'adresse canonique, le plan du site, `robots.txt`, les images de partage et les balises `Event` pointent toujours vers l'adresse principale (US4.1), pour que les moteurs de recherche ne voient pas deux sites en double.
