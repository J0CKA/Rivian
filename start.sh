#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

log() { printf '\n[%s] %s\n' "$(date '+%H:%M:%S')" "$1"; }
fail() { printf '\nGREŠKA: %s\n' "$1" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || fail "Docker nije instaliran ili nije dostupan u PATH-u."
docker compose version >/dev/null 2>&1 || fail "Potrebna je Docker Compose v2."

if [[ ! -f .env ]]; then
  if [[ -f .env.example ]]; then
    printf 'Nedostaje .env fajl. Napravi ga komandom: cp .env.example .env\n'
    printf 'Zatim upiši svoj OCM_API_KEY u .env i ponovo pokreni ./start.sh.\n'
  fi
  fail "Nije pronađen .env fajl; API ključ se ne sme ugrađivati u kod."
fi

if ! grep -Eq '^OCM_API_KEY=.{8,}$' .env; then
  fail "OCM_API_KEY nedostaje ili je prazan u .env fajlu."
fi

chmod +x bin/npm bin/node bin/npx bin/sls bin/_run

log "Pokrećem MiniStack i StackDeck..."
docker compose up -d --wait

log "Instaliram Node zavisnosti..."
./bin/npm install

log "Postavljam infrastrukturu (Lambda, API Gateway, DynamoDB i S3)..."
./bin/npm run deploy

log "Preuzimam aktuelne podatke sa Open Charge Map-a..."
./bin/npm run invoke -- syncChargers

log "Objavljujem web stranicu u S3..."
./bin/npm run upload

log "Aplikacija je postavljena. Otvori URL prikazan iznad."
