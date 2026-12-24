#!/usr/bin/env bash
# Rebuilds web/public/data from OpenStreetMap and IBGE. Needs osmium-tool, curl
# and the packages in requirements.txt, and about 6 GB of disk for the downloads.
set -euo pipefail
cd "$(dirname "$0")"
work=${WORK_DIR:-work}
out=../web/public/data
regions=(norte sul sudeste nordeste centro-oeste)
roads=motorway,motorway_link,trunk,trunk_link,primary,primary_link,secondary,secondary_link
mkdir -p "$work"

read_region() {
  local region=$1
  if [ ! -f "$work/$region-roads.pbf" ]; then
    [ -f "$work/$region.pbf" ] ||
      { curl -fsSL -o "$work/$region.part" "https://download.geofabrik.de/south-america/brazil/$region-latest.osm.pbf" &&
        mv "$work/$region.part" "$work/$region.pbf"; }
    osmium tags-filter --overwrite -o "$work/$region-roads.pbf" "$work/$region.pbf" "w/highway=$roads"
  fi
  python3 read_roads.py "$work/$region-roads.pbf" "$work/$region.pickle"
}

jobs=()
for region in "${regions[@]}"; do
  read_region "$region" &
  jobs+=($!)
done
for job in "${jobs[@]}"; do wait "$job"; done

python3 pick_roads.py "$work/picked.pickle" "${regions[@]/#/$work/}"
python3 simplify.py "$work/picked.pickle" "$out/roads.json"

[ -f "$work/states.json" ] || curl -fsS -o "$work/states.json" \
  'https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?intrarregiao=UF&qualidade=intermediaria&formato=application/vnd.geo+json'
python3 states.py "$work/states.json" "$out/states.json"
