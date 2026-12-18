# Themes

A theme is a recipe: which layers to use, which direction helps, and how important each layer is (1 to 9).

| Group | Theme | Layers used |
|---|---|---|
| Water | Groundwater potential | Rainfall, Slope, Lineament density, Drainage density, Land cover, Soil texture, Topographic wetness index |
| Water | Spring potential | Rainfall, Lineament density, Slope, Topographic wetness index, Drainage density, Land cover, Soil texture |
| Hazards | Flood susceptibility | Elevation, Slope, Topographic wetness index, Distance to streams, Rainfall, Flow accumulation, Land cover |
| Hazards | Landslide susceptibility | Slope, Rainfall, Land cover, Distance to streams, Topographic wetness index |
| Hazards | Soil erosion risk | Slope, Rainfall, Vegetation greenness, Soil texture, Land cover |
| Energy | Solar farm suitability | Solar radiation, Slope, Land cover, Land surface temperature |
| Energy | Wind energy potential | Wind speed, Slope, Land cover, Elevation |
| Food and land | Crop suitability | Rainfall, Soil texture, Slope, Land surface temperature, Vegetation greenness, Land cover |
| Combined | Water energy food nexus | Three sectors, see below |

The exact directions and importance scores are in `tools/buildthemes.py`. They are sensible starting points, not final answers. Change them to match your study area and the literature you follow.

## Water energy food nexus

Water, energy and food depend on each other. The nexus theme runs three sector maps and then compares them cell by cell.

| Sector | Layers |
|---|---|
| Water | Rainfall, Surface water occurrence, Evapotranspiration (lower is better), Topographic wetness index |
| Energy | Solar radiation, Wind speed, Flow accumulation (for hydropower), Slope (lower is better) |
| Food | Rainfall, Soil texture, Slope, Vegetation greenness, Land cover |

### Nexus zones

Each sector map is split into thirds. The top third is "high" and the bottom third is "low".

| Zone | Rule |
|---|---|
| Synergy | All three sectors are high |
| Stressed | All three sectors are low |
| Limited by water, energy or food | Exactly one sector is low |
| Mixed | Everything else |

The nexus uses expert-based methods (AHP by default), because there are no obvious known points for it. Treat its maps as a structured way of thinking about trade-offs, not as a tested prediction.
