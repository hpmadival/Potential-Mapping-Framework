"""Framework: runs a whole theme from start to finish (same steps as gee/framework.js)."""
import ee

from . import layers as layerLib
from . import methods as engine
from . import prepare, themes, validate

CORE_METHODS = ["AHP", "Fuzzy overlay", "Frequency Ratio", "Shannon Entropy", "Random Forest"]
DATADRIVEN = ["Frequency Ratio", "Shannon Entropy", "Random Forest"]

DEFAULTS = dict(scale=90, gamma=0.9, trainShare=0.7, seed=42, trees=200, absenceCount=500,
                topShare=0.2, nexusMethod="AHP", layerOptions=None, extraLayers=None)

NEXUS_ZONES = [
    {"code": 0, "name": "Mixed", "color": "#bdbdbd"},
    {"code": 1, "name": "Synergy (all high)", "color": "#1a9850"},
    {"code": 2, "name": "Stressed (all low)", "color": "#d73027"},
    {"code": 3, "name": "Limited by water", "color": "#4575b4"},
    {"code": 4, "name": "Limited by energy", "color": "#fdae61"},
    {"code": 5, "name": "Limited by food", "color": "#8c6d31"},
]


def runLayers(specs, region, points, methodNames, o):
    needsPoints = any(m in DATADRIVEN for m in methodNames)
    if needsPoints and points is None:
        raise ValueError("Frequency Ratio, Shannon Entropy and Random Forest need known points. "
                         "Add a points asset, or choose AHP or Fuzzy overlay.")

    allSpecs = list(specs)
    extras = {}
    for e in (o["extraLayers"] or []):
        allSpecs.append(e["spec"])
        extras[e["spec"]["name"]] = e["image"]
    prepared = []
    for spec in allSpecs:
        if spec["name"] in extras:
            raw = layerLib.customLayer(extras[spec["name"]], spec["name"], region)
        else:
            raw = layerLib.getLayer(spec["name"], region, o["layerOptions"])
        prepared.append(prepare.prepareLayer(spec, raw, region, o["scale"]))

    maps = {}
    ahp = engine.ahpFromSpecs(allSpecs)
    if "AHP" in methodNames:
        maps["AHP"] = engine.weightedSum([p["rating"] for p in prepared], ahp["weights"])
    if "Fuzzy overlay" in methodNames:
        maps["Fuzzy overlay"] = engine.fuzzyGamma([p["membership"] for p in prepared], o["gamma"])

    split = validate.splitPoints(points, o["trainShare"], o["seed"]) if points is not None else None
    tables, forestImportance = None, None
    if needsPoints:
        if "Frequency Ratio" in methodNames or "Shannon Entropy" in methodNames:
            fm = engine.frequencyModels(prepared, split["train"], region, o["scale"])
            if "Frequency Ratio" in methodNames:
                maps["Frequency Ratio"] = fm["frequencyRatio"]
            if "Shannon Entropy" in methodNames:
                maps["Shannon Entropy"] = fm["entropy"]
            tables = {"classTables": fm["tables"], "informationWeights": fm["informationWeights"]}
        if "Random Forest" in methodNames:
            rf = engine.randomForest(prepared, split["train"], region, o["scale"], o["seed"],
                                     o["trees"], o["absenceCount"])
            maps["Random Forest"] = rf["map"]
            forestImportance = rf["importance"]

    maps = {name: prepare.rescale01(m, region, o["scale"]).rename(name) for name, m in maps.items()}
    accuracy = (validate.compare(maps, split["test"], region, o["scale"], o["seed"], o["absenceCount"])
                if split else None)
    agreement = (validate.agreementMap(maps, region, o["scale"], o["topShare"])
                 if len(maps) > 1 else None)
    return {"nexus": False, "maps": maps, "auc": accuracy, "agreement": agreement,
            "agreementOutOf": len(maps),
            "layerInfo": [{"name": s["name"], "direction": s["direction"], "weight": ahp["weights"][i]}
                          for i, s in enumerate(allSpecs)],
            "consistencyRatio": ahp["consistencyRatio"], "layers": prepared, "tables": tables,
            "forestImportance": forestImportance, "testPoints": split["test"] if split else None}


def conflictMap(water, energy, food, region, scale):
    """Nexus zones from the top and bottom thirds of each sector map."""
    sectors = [water, energy, food]
    lows = [m.lte(prepare.percentileCut(m, region, scale, 33)) for m in sectors]
    highs = [m.gte(prepare.percentileCut(m, region, scale, 67)) for m in sectors]
    lowCount = lows[0].add(lows[1]).add(lows[2])
    highCount = highs[0].add(highs[1]).add(highs[2])
    return (ee.Image(0)
            .where(lowCount.eq(1).And(lows[0]), 3)
            .where(lowCount.eq(1).And(lows[1]), 4)
            .where(lowCount.eq(1).And(lows[2]), 5)
            .where(lowCount.eq(3), 2)
            .where(highCount.eq(3), 1)
            .rename("Nexus zone"))


def runNexus(theme, region, o):
    chosen = o["nexusMethod"]
    sectorMaps, sectorInfo = {}, {}
    sub = dict(o)
    sub["extraLayers"] = None
    for sector, recipe in theme["sectors"].items():
        r = runLayers(recipe["layers"], region, None, [chosen], sub)
        sectorMaps[sector] = r["maps"][chosen].rename(sector)
        sectorInfo[sector] = {"layerInfo": r["layerInfo"], "consistencyRatio": r["consistencyRatio"]}
    zones = conflictMap(sectorMaps["Water"], sectorMaps["Energy"], sectorMaps["Food"], region, o["scale"])
    return {"nexus": True, "maps": sectorMaps, "zones": zones, "zoneLegend": NEXUS_ZONES,
            "sectorInfo": sectorInfo, "method": chosen}


def run(theme, region, points=None, methodNames=None, **options):
    """Run a theme. options can be any key in DEFAULTS (scale, gamma, seed, layerOptions and so on)."""
    if theme not in themes.THEMES:
        raise ValueError("Unknown theme: %s. Available: %s" % (theme, ", ".join(themes.themeNames)))
    o = dict(DEFAULTS)
    o.update(options)
    recipe = themes.THEMES[theme]
    if "sectors" in recipe:
        return runNexus(recipe, region, o)
    return runLayers(recipe["layers"], region, points, methodNames or ["AHP", "Fuzzy overlay"], o)
