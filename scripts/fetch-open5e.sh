#!/usr/bin/env bash
# Скачивает дополнительные открытые материалы (OGL 1.0a) из репозитория Open5e
# в data/open5e-raw/: Tome of Heroes (Kobold Press) и Open5e Originals.
# Коммит зафиксирован, чтобы сборка справочника была воспроизводимой.
set -euo pipefail
REPO=open5e/open5e-api
SHA=50dbe59810ddfeed79b74ee8b434f57202f09ef5
BASE="https://raw.githubusercontent.com/$REPO/$SHA/data/v2"
OUT="$(cd "$(dirname "$0")/.." && pwd)/data/open5e-raw"

fetch() { # путь/документ имя
  local dir="$OUT/$1"; mkdir -p "$dir"
  curl -sSf -o "$dir/$2.json" "$BASE/$1/$2.json"
}

rm -rf "$OUT"; mkdir -p "$OUT"
for n in Document CharacterClass ClassFeature ClassFeatureItem Background BackgroundBenefit Species SpeciesTrait; do
  fetch kobold-press/toh "$n"
  fetch open5e/open5e "$n"
done
for n in Feat FeatBenefit; do fetch kobold-press/toh "$n"; done
curl -sSf -o "$OUT/License.json" "$BASE/License.json"
echo "$REPO@$SHA" > "$OUT/SOURCE"
du -sh "$OUT"; find "$OUT" -name '*.json' | wc -l
