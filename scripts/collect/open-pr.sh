#!/usr/bin/env bash
# Propose les dates collectées dans une Pull Request, fusionnée toute seule quand la CI est verte (§6, D4).
# Lancé chaque nuit par .github/workflows/collect-dates.yml, depuis une copie à jour de main.
# Attend GH_TOKEN (le secret COLLECTE_TOKEN), GITHUB_REPOSITORY et GITHUB_REPOSITORY_OWNER.
set -euo pipefail

# Branche réservée au robot : elle est réécrite à chaque passage, ne rien y déposer à la main.
readonly BRANCH="robot/dates"

# Affiche l'erreur en rouge dans GitHub Actions, puis arrête tout.
fail() {
	echo "::error::$1"
	exit 1
}

if [ -z "${GH_TOKEN:-}" ]; then
	fail "Le secret COLLECTE_TOKEN est absent : les dates ne peuvent pas être publiées. À faire : créer un jeton GitHub à portée fine limité à ce dépôt (Contents et Pull requests en lecture et écriture), puis lancer « gh secret set COLLECTE_TOKEN -R $GITHUB_REPOSITORY » et coller le jeton."
fi

# 1. Y a-t-il du nouveau par rapport à main ?
git add data/events
if git diff --cached --quiet; then
	echo "Aucun changement à enregistrer."
	exit 0
fi

# 2. Un seul commit, posé sur main. Il remplace celui de la veille s'il n'a pas été fusionné.
title="chore(dates): collecte du $(date -u +%F)"
git switch --quiet -C "$BRANCH"
git -c user.name="github-actions[bot]" \
	-c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
	commit --quiet -m "$title"
commit=$(git rev-parse HEAD)

# 3. Envoi. Le « + » (réécriture) ne vise que la branche du robot.
# Git demande le jeton à gh au moment de l'envoi : il n'est écrit dans aucun fichier.
git -c credential.helper= -c credential.helper='!gh auth git-credential' \
	push --quiet origin "+HEAD:refs/heads/$BRANCH" ||
	fail "Envoi de la branche $BRANCH refusé. Vérifier que le jeton COLLECTE_TOKEN n'a pas expiré et qu'il a le droit « Contents » en écriture."

# 4. Une seule Pull Request : on met à jour celle qui est ouverte, sinon on en crée une.
# « propriétaire:branche » écarte une PR venue d'une copie (fork) du dépôt avec le même nom de branche.
body="Dates relevées par la collecte de nuit (\`collect-dates.yml\`), déjà validées : données, tests et build.

Rien à faire : cette Pull Request se fusionne toute seule quand la CI est verte. Si elle reste ouverte, regarder quelle vérification est en rouge. La prochaine collecte la mettra à jour."
pulls="repos/$GITHUB_REPOSITORY/pulls"
number=$(gh api "$pulls?state=open&base=main&head=$GITHUB_REPOSITORY_OWNER:$BRANCH" --jq '.[0].number // empty')
if [ -n "$number" ]; then
	echo "::warning::La Pull Request n° $number n'était pas encore fusionnée : elle est mise à jour avec la collecte du jour."
	gh api --method PATCH "$pulls/$number" -f title="$title" -f body="$body" --silent
else
	number=$(gh api --method POST "$pulls" -f title="$title" -f body="$body" -f head="$BRANCH" -f base=main --jq .number) ||
		fail "Création de la Pull Request refusée. Vérifier que le jeton COLLECTE_TOKEN a le droit « Pull requests » en écriture."
	echo "Pull Request n° $number créée."
fi

# 5. Fusion automatique, et seulement pour le commit que l'on vient d'envoyer.
gh pr merge "$number" --repo "$GITHUB_REPOSITORY" --auto --merge --match-head-commit "$commit" ||
	fail "Fusion automatique refusée pour la Pull Request n° $number. Vérifier le réglage du dépôt : gh repo edit $GITHUB_REPOSITORY --enable-auto-merge"
echo "La Pull Request n° $number sera fusionnée quand la CI sera verte."
