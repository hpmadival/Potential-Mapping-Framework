"""Methods: AHP, fuzzy overlay, Frequency Ratio, Shannon Entropy and Random Forest."""
import math

import ee

from .ahp import ahpFromSpecs, ahpWeights, matrixFromImportance  # noqa: F401


def weightedSum(images, weights):
    total = ee.Image(0)
    for img, w in zip(images, weights):
        total = total.add(img.multiply(w))
    return total.rename("AHP")


def fuzzyGamma(memberships, gamma):
    """Fuzzy gamma operator. Near 0.9 keeps a balance between 'all must be good' and 'any helps'."""
    product = ee.Image(1)
    complement = ee.Image(1)
    for m in memberships:
        product = product.multiply(m)
        complement = complement.multiply(ee.Image(1).subtract(m))
    algebraicSum = ee.Image(1).subtract(complement)
    return algebraicSum.pow(gamma).multiply(product.pow(1 - gamma)).rename("Fuzzy overlay")


def frLayer(classImage, name, points, region, scale):
    """Frequency Ratio for one layer: share of known points in a class / share of area in it."""
    img = classImage.toInt().rename(name)
    areaHist = ee.Dictionary(ee.Dictionary(img.reduceRegion(
        reducer=ee.Reducer.frequencyHistogram(), geometry=region, scale=scale,
        maxPixels=1e10, bestEffort=True, tileScale=4)).get(name))
    pointHist = ee.Dictionary(
        img.sampleRegions(collection=points, scale=scale, geometries=False).aggregate_histogram(name))

    keys = areaHist.keys()
    totalArea = ee.Number(ee.List(areaHist.values()).reduce(ee.Reducer.sum()))
    totalPoints = ee.Number(ee.List(pointHist.values()).add(0).reduce(ee.Reducer.sum()))

    def ratio(k):
        areaShare = ee.Number(areaHist.get(k)).divide(totalArea)
        pointShare = ee.Number(ee.Algorithms.If(pointHist.contains(k), pointHist.get(k), 0)).divide(
            totalPoints.max(1))
        return pointShare.divide(areaShare)

    fr = keys.map(ratio)
    fromList = keys.map(lambda k: ee.Number.parse(k))
    return {"image": img.remap(fromList, fr, 0).rename(name), "classes": fromList, "ratios": fr}


def entropyInfo(ratios):
    """Information coefficient: 0 means the layer tells nothing, near 1 means very informative."""
    total = ee.Number(ee.List(ratios).reduce(ee.Reducer.sum()))

    def term(f):
        p = ee.Number(f).divide(total.max(1e-12)).max(1e-12)
        return p.multiply(p.log()).divide(math.log(2)).multiply(-1)

    entropy = ee.Number(ee.List(ratios).map(term).reduce(ee.Reducer.sum()))
    maxEntropy = ee.Number(ee.List(ratios).size()).log().divide(math.log(2))
    return maxEntropy.subtract(entropy).divide(maxEntropy.max(1e-12))


def frequencyModels(prepared, points, region, scale):
    frTotal = ee.Image(0)
    entropyTotal = ee.Image(0)
    tables, infoWeights = {}, {}
    for p in prepared:
        m = frLayer(p["statClass"], p["name"], points, region, scale)
        info = entropyInfo(m["ratios"])
        frTotal = frTotal.add(m["image"])
        entropyTotal = entropyTotal.add(m["image"].multiply(info))
        tables[p["name"]] = {"classes": m["classes"], "ratios": m["ratios"]}
        infoWeights[p["name"]] = info
    return {"frequencyRatio": frTotal.rename("Frequency Ratio"),
            "entropy": entropyTotal.rename("Shannon Entropy"),
            "tables": tables, "informationWeights": infoWeights}


def randomForest(prepared, trainPoints, region, scale=90, seed=42, trees=200, absenceCount=500):
    """Random Forest on raw layer values. Known points are 1, random points are 0 (pseudo-absences)."""
    bands = [p["name"] for p in prepared]
    stack = ee.Image.cat([p["raw"] for p in prepared])
    presence = trainPoints.map(lambda f: ee.Feature(f.geometry(), {"label": 1}))
    absence = ee.FeatureCollection.randomPoints(region, absenceCount, seed).map(
        lambda f: ee.Feature(f.geometry(), {"label": 0}))
    samples = stack.sampleRegions(collection=presence.merge(absence), properties=["label"],
                                  scale=scale, geometries=False)
    classifier = (ee.Classifier.smileRandomForest(numberOfTrees=trees, seed=seed)
                  .setOutputMode("REGRESSION")
                  .train(features=samples, classProperty="label", inputProperties=bands))
    return {"map": stack.classify(classifier).rename("Random Forest"),
            "importance": ee.Dictionary(classifier.explain()).get("importance")}
