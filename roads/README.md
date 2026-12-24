# Road map

These scripts make the two files in `web/public/data`. You only need them to change the places or refresh the roads.

```bash
pip install -r requirements.txt   # and osmium-tool from your system's packages
./build.sh
```

1. `read_roads.py` reads motorways, trunk, primary and secondary roads from OpenStreetMap, one region at a time. It
   gives each road an average truck speed and leaves out those closed to trucks.
2. `pick_roads.py` joins the regions and finds the fastest routes between the places in `places.json`, then looks for
   other ways round, so that there is a detour when a road closes.
3. `simplify.py` merges close junctions and smooths the lines. It prints how driving times compare with the full
   network.
4. `states.py` turns IBGE's state borders into outlines.

A new download has newer roads, so the result changes a little each time.

Roads © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the
[ODbL](https://opendatacommons.org/licenses/odbl/). `web/public/data/roads.json` is made from that data and stays under the same
licence. State borders are from [IBGE](https://www.ibge.gov.br/).
