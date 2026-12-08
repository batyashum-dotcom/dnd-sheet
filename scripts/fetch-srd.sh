#!/usr/bin/env bash
# Скачивает исходные JSON SRD (5e-bits/5e-srd-api, MIT; тексты SRD — CC-BY-4.0)
# в data/srd-raw/. Коммит зафиксирован, чтобы сборка справочника была воспроизводимой.
set -euo pipefail
REPO=5e-bits/5e-srd-api
SHA=a2a71c47850b401b1b125c3fddae12aa1e83e4f9
BASE="https://raw.githubusercontent.com/$REPO/$SHA/packages/5e-database/src"
OUT="$(cd "$(dirname "$0")/.." && pwd)/data/srd-raw"

CORE_2014="Ability-Scores Alignments Backgrounds Classes Conditions Damage-Types Equipment-Categories Equipment Feats Features Languages Levels Magic-Items Magic-Schools Proficiencies Races Skills Spells Subclasses Subraces Traits Weapon-Properties"
CORE_2024="Ability-Scores Alignments Backgrounds Classes Conditions Damage-Types Equipment-Categories Equipment Feats Features Languages Levels Magic-Items Magic-Schools Proficiencies Skills Species Spells Subclasses Subspecies Traits Weapon-Mastery-Properties Weapon-Properties"

fetch() { # edition lang name
  local dir="$OUT/$1/$2"; mkdir -p "$dir"
  local code; code=$(curl -sS -w '%{http_code}' -o "$dir/$3.json" "$BASE/$1/$2/5e-SRD-$3.json")
  if [ "$code" != 200 ]; then rm -f "$dir/$3.json"; echo "  нет: $1/$2/$3 ($code)"; fi
}

rm -rf "$OUT"; mkdir -p "$OUT"
for n in $CORE_2014; do fetch 2014 en "$n"; fetch 2014 ru "$n"; done
for n in $CORE_2024; do fetch 2024 en "$n"; done
curl -sSf -o "$OUT/LICENSE.md" "https://raw.githubusercontent.com/$REPO/$SHA/LICENSE.md"
echo "$REPO@$SHA" > "$OUT/SOURCE"
du -sh "$OUT"; find "$OUT" -name '*.json' | wc -l
