"""Validate: accuracy (AUC) on held-back test points, and the agreement map."""
import ee

from . import prepare


def splitPoints(points, trainShare=0.7, seed=42):
    withRandom = points.randomColumn("rand", seed)
    return {"train": withRandom.filter(ee.Filter.lt("rand", trainShare)),
            "test": withRandom.filter(ee.Filter.gte("rand", trainShare))}


def auc(mapImage, testPoints, region, scale=90, seed=42, absenceCount=500):
    """Share of (test point, random point) pairs where the test point scores higher."""
    img = ee.Image(mapImage).select([0]).rename("score")
    presence = ee.List(img.sampleRegions(collection=testPoints, scale=scale, geometries=False)
                       .filter(ee.Filter.notNull(["score"])).aggregate_array("score"))
    randomPoints = ee.FeatureCollection.randomPoints(region, absenceCount, seed + 1)
    absence = ee.List(img.sampleRegions(collection=randomPoints, scale=scale, geometries=False)
                      .filter(ee.Filter.notNull(["score"])).aggregate_array("score"))

    def pair(a, p):
        pn, an = ee.Number(p), ee.Number(a)
        return ee.Number(ee.Algorithms.If(pn.gt(an), 1, ee.Algorithms.If(pn.eq(an), 0.5, 0)))

    wins = presence.map(lambda p: ee.List(absence.map(lambda a: pair(a, p))).reduce(ee.Reducer.sum()))
    total = ee.Number(ee.List(wins).reduce(ee.Reducer.sum()))
    return total.divide(ee.Number(presence.size()).multiply(absence.size()))


def compare(maps, testPoints, region, scale=90, seed=42, absenceCount=500):
    return ee.Dictionary({name: auc(m, testPoints, region, scale, seed, absenceCount)
                          for name, m in maps.items()})


def agreementMap(maps, region, scale=90, topShare=0.2):
    """Count how many methods place each cell in their top share (for example the top 20 percent)."""
    total = ee.Image(0)
    for m in maps.values():
        m = ee.Image(m).select([0])
        cut = prepare.percentileCut(m, region, scale, 100 * (1 - topShare))
        total = total.add(m.gte(cut))
    return total.rename("Agreement")
