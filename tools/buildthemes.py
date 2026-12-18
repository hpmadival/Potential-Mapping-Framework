"""
Builds the theme recipes used by BOTH the Earth Engine app and the Python package.

Why this file exists:
    A theme (such as groundwater potential) is just a recipe: which layers to use,
    which direction helps, and how important each layer is. We keep every recipe
    here, once. Running this file writes two outputs:
        gee/themes.js                          (for the Code Editor and the app)
        python/potentialmapping/themes.json    (for Colab and Python)

How to add a theme:
    1. Add an entry to THEMES below.
    2. Run:  python tools/buildthemes.py
    3. Commit the two generated files.

Layer settings:
    direction   'higher'      a higher value means higher potential
                'lower'       a lower value means higher potential
                'categorical' classes, each given a rating from 1 (low) to 5 (high)
    importance  a number from 1 (least) to 9 (most) used to build the AHP weights
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

# ESA WorldCover class codes:
# 10 trees, 20 shrub, 30 grass, 40 cropland, 50 built-up, 60 bare, 70 snow and ice,
# 80 water, 90 wetland, 95 mangrove, 100 moss and lichen
LANDCOVER = {
    "recharge":  {10: 4, 20: 4, 30: 3, 40: 5, 50: 1, 60: 2, 70: 1, 80: 5, 90: 5, 95: 4, 100: 2},
    "landslide": {10: 1, 20: 2, 30: 3, 40: 4, 50: 3, 60: 5, 70: 1, 80: 1, 90: 1, 95: 1, 100: 3},
    "flood":     {10: 1, 20: 2, 30: 3, 40: 4, 50: 5, 60: 4, 70: 1, 80: 5, 90: 5, 95: 2, 100: 3},
    "erosion":   {10: 1, 20: 2, 30: 3, 40: 4, 50: 2, 60: 5, 70: 1, 80: 1, 90: 1, 95: 1, 100: 3},
    "solar":     {10: 1, 20: 3, 30: 4, 40: 2, 50: 1, 60: 5, 70: 1, 80: 1, 90: 1, 95: 1, 100: 3},
    "wind":      {10: 1, 20: 3, 30: 5, 40: 4, 50: 1, 60: 5, 70: 1, 80: 1, 90: 1, 95: 1, 100: 3},
    "crop":      {10: 1, 20: 2, 30: 3, 40: 5, 50: 1, 60: 1, 70: 1, 80: 1, 90: 2, 95: 1, 100: 1},
}

# USDA soil texture classes (OpenLandMap):
# 1 clay, 2 silty clay, 3 sandy clay, 4 clay loam, 5 silty clay loam, 6 sandy clay loam,
# 7 loam, 8 silt loam, 9 sandy loam, 10 silt, 11 loamy sand, 12 sand
SOIL = {
    "infiltration": {1: 1, 2: 1, 3: 2, 4: 2, 5: 2, 6: 3, 7: 3, 8: 3, 9: 4, 10: 3, 11: 5, 12: 5},
    "erosion":      {1: 2, 2: 3, 3: 2, 4: 3, 5: 4, 6: 3, 7: 3, 8: 5, 9: 3, 10: 5, 11: 2, 12: 1},
    "crop":         {1: 3, 2: 3, 3: 2, 4: 4, 5: 4, 6: 3, 7: 5, 8: 5, 9: 4, 10: 4, 11: 2, 12: 1},
}


def layer(name, direction, importance, ratings=None):
    spec = {"name": name, "direction": direction, "importance": importance}
    if ratings is not None:
        spec["ratings"] = {str(k): v for k, v in ratings.items()}
    return spec


WATER = [
    layer("Rainfall", "higher", 8),
    layer("Surface water occurrence", "higher", 6),
    layer("Evapotranspiration", "lower", 4),
    layer("Topographic wetness index", "higher", 3),
]
ENERGY = [
    layer("Solar radiation", "higher", 7),
    layer("Wind speed", "higher", 6),
    layer("Flow accumulation", "higher", 3),
    layer("Slope", "lower", 4),
]
FOOD = [
    layer("Rainfall", "higher", 6),
    layer("Soil texture", "categorical", 7, SOIL["crop"]),
    layer("Slope", "lower", 6),
    layer("Vegetation greenness", "higher", 5),
    layer("Land cover", "categorical", 5, LANDCOVER["crop"]),
]

THEMES = {
    "Groundwater potential": {
        "group": "Water",
        "description": "Where rain is most likely to soak in and be stored underground.",
        "pointsHint": "Wells or borewells with good yield",
        "layers": [
            layer("Rainfall", "higher", 7),
            layer("Slope", "lower", 8),
            layer("Lineament density", "higher", 6),
            layer("Drainage density", "lower", 5),
            layer("Land cover", "categorical", 4, LANDCOVER["recharge"]),
            layer("Soil texture", "categorical", 6, SOIL["infiltration"]),
            layer("Topographic wetness index", "higher", 3),
        ],
    },
    "Spring potential": {
        "group": "Water",
        "description": "Where springs are most likely to emerge, such as in the Western Ghats.",
        "pointsHint": "Mapped springs",
        "layers": [
            layer("Rainfall", "higher", 7),
            layer("Lineament density", "higher", 8),
            layer("Slope", "lower", 5),
            layer("Topographic wetness index", "higher", 6),
            layer("Drainage density", "lower", 4),
            layer("Land cover", "categorical", 5, LANDCOVER["recharge"]),
            layer("Soil texture", "categorical", 5, SOIL["infiltration"]),
        ],
    },
    "Flood susceptibility": {
        "group": "Hazards",
        "description": "Where floods are most likely to happen.",
        "pointsHint": "Past flood locations or flooded areas from satellite radar",
        "layers": [
            layer("Elevation", "lower", 7),
            layer("Slope", "lower", 7),
            layer("Topographic wetness index", "higher", 8),
            layer("Distance to streams", "lower", 9),
            layer("Rainfall", "higher", 6),
            layer("Flow accumulation", "higher", 5),
            layer("Land cover", "categorical", 4, LANDCOVER["flood"]),
        ],
    },
    "Landslide susceptibility": {
        "group": "Hazards",
        "description": "Where slopes are most likely to fail during heavy rain.",
        "pointsHint": "Mapped landslide locations",
        "layers": [
            layer("Slope", "higher", 9),
            layer("Rainfall", "higher", 7),
            layer("Land cover", "categorical", 5, LANDCOVER["landslide"]),
            layer("Distance to streams", "lower", 4),
            layer("Topographic wetness index", "higher", 4),
        ],
    },
    "Soil erosion risk": {
        "group": "Hazards",
        "description": "Where soil is most likely to be washed away.",
        "pointsHint": "Mapped erosion sites such as gullies",
        "layers": [
            layer("Slope", "higher", 8),
            layer("Rainfall", "higher", 7),
            layer("Vegetation greenness", "lower", 8),
            layer("Soil texture", "categorical", 5, SOIL["erosion"]),
            layer("Land cover", "categorical", 5, LANDCOVER["erosion"]),
        ],
    },
    "Solar farm suitability": {
        "group": "Energy",
        "description": "Where a solar farm would get a lot of sun on easy, open land.",
        "pointsHint": "Existing solar plants",
        "layers": [
            layer("Solar radiation", "higher", 9),
            layer("Slope", "lower", 8),
            layer("Land cover", "categorical", 6, LANDCOVER["solar"]),
            layer("Land surface temperature", "lower", 3),
        ],
    },
    "Wind energy potential": {
        "group": "Energy",
        "description": "Where winds are strong and the land is open.",
        "pointsHint": "Existing wind farms",
        "layers": [
            layer("Wind speed", "higher", 9),
            layer("Slope", "lower", 6),
            layer("Land cover", "categorical", 4, LANDCOVER["wind"]),
            layer("Elevation", "higher", 3),
        ],
    },
    "Crop suitability": {
        "group": "Food and land",
        "description": "Where crops are most likely to grow well.",
        "pointsHint": "Existing fields of the crop",
        "layers": [
            layer("Rainfall", "higher", 7),
            layer("Soil texture", "categorical", 8, SOIL["crop"]),
            layer("Slope", "lower", 7),
            layer("Land surface temperature", "lower", 3),
            layer("Vegetation greenness", "higher", 4),
            layer("Land cover", "categorical", 5, LANDCOVER["crop"]),
        ],
    },
    "Water energy food nexus": {
        "group": "Combined",
        "description": "Maps water, energy and food separately, then shows where they agree or clash.",
        "pointsHint": "Not used. The nexus uses the expert-based methods.",
        "sectors": {
            "Water": {"layers": WATER},
            "Energy": {"layers": ENERGY},
            "Food": {"layers": FOOD},
        },
    },
}


def main():
    jsonPath = ROOT / "python" / "potentialmapping" / "themes.json"
    jsPath = ROOT / "gee" / "themes.js"
    text = json.dumps(THEMES, indent=2, ensure_ascii=False)
    jsonPath.write_text(text + "\n", encoding="utf-8")
    js = (
        "/**\n"
        " * THEME RECIPES. Do not edit this file by hand.\n"
        " * It is generated from tools/buildthemes.py. Edit that file, then run it again.\n"
        " *\n"
        " * A theme says which layers to use, which direction helps, and how important each is.\n"
        " * The Water energy food nexus theme has three sectors instead of one list of layers.\n"
        " */\n"
        "exports.THEMES = " + text + ";\n\n"
        "exports.themeNames = Object.keys(exports.THEMES);\n"
    )
    jsPath.write_text(js, encoding="utf-8")
    print("Wrote", jsPath.relative_to(ROOT), "and", jsonPath.relative_to(ROOT))


if __name__ == "__main__":
    main()
