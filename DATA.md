# Data sources

The MIT licence in `LICENSE` covers the code. It does not cover this data, which keeps its own terms:

- **Bridge deck line** (in `world.js`): © OpenStreetMap contributors, way 112477895, available under the [Open Database License](https://www.openstreetmap.org/copyright).
- **Cable car, harbour coastline and islands, lighthouse, runway** (in `world.js`): © OpenStreetMap contributors, ways 112477902, 303067254, 293270476, 293270477, 202137031, 23155305 and adjoining coastline, under the same Open Database License. Tower heights (38 m and 70 m) are the published figures; rope sag and station shapes are estimates.
- **Oriental Village buildings, roads, car parks and pond, the Seven Wells waterfall and the Eagle's Nest SkyWalk** (in `world.js`): © OpenStreetMap contributors, including node and way positions simplified to about 2 m, under the same Open Database License. Heights, roofs and colours are estimates. The waterfall's course follows the steepest line in the elevation data from its mapped point.
- **Elevation** (`dem.js`): derived from [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), which combines SRTM and other sources. See its [attribution list](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- **Live weather**: [Weather data by Open-Meteo.com](https://open-meteo.com/), available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The page turns the values into cloud, rain, wind and fog settings.

## Techniques

The forest, water and reflections were improved after studying [claude-3d-worlds](https://github.com/code-frames/claude-3d-worlds) by code-frames (MIT). The code here was written separately and none was copied.

If you reuse or share this project, keep these credits.
