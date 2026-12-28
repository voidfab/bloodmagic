# Seattle and Puget Sound

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
These two derived databases are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

* [seattle.pmtiles](seattle.pmtiles) covers central Seattle, zooms 11–15. The
  metadata includes a place index and a pedestrian graph for route sketches.
* [sound.pmtiles](sound.pmtiles) covers Puget Sound, zooms 7–11. The metadata
  includes a place index. Boundaries and names are illustrative.

Both samples use the 2026-01-01 [Washington extract](https://download.geofabrik.de/north-america/us/washington.html)
from Geofabrik. They include selected and simplified features. Routing uses an
undirected connected subset of ways and omits access rules, closures and
accessibility checks. Use the samples for map development only.

The [rebuild script](../../../../scripts/build_street_samples.py) documents
the transformations. Follow the [preparation steps](../../../guides/cartography.md#offline-sources-and-reproduction)
to order the tiles for early display. The ODbL applies to these databases independently of
the software license.
