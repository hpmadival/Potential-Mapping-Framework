"""Prepare: put every layer on the same scale (ratings, fuzzy memberships and classes)."""
import ee


def pick(dictionary, suffix):
    """Find a value in a dictionary by the END of its key name."""
    d = ee.Dictionary(dictionary)
    keys = d.keys().filter(ee.Filter.stringEndsWith("item", suffix))
    return ee.Number(d.get(keys.get(0)))


def percentiles(image, region, scale, pcts, names):
    return ee.Dictionary(image.reduceRegion(
        reducer=ee.Reducer.percentile(pcts, names), geometry=region, scale=scale,
        maxPixels=1e10, bestEffort=True, tileScale=4))


def ratingContinuous(image, name, region, direction, scale):
    d = percentiles(image, region, scale, [20, 40, 60, 80], ["p20", "p40", "p60", "p80"])
    cls = (ee.Image(1).add(image.gt(pick(d, "p20"))).add(image.gt(pick(d, "p40")))
           .add(image.gt(pick(d, "p60"))).add(image.gt(pick(d, "p80"))))
    if direction == "lower":
        cls = ee.Image(6).subtract(cls)
    return cls.rename(name)


def ratingCategorical(image, name, table):
    fromList = [int(k) for k in table.keys()]
    toList = [table[k] for k in table.keys()]
    return image.toInt().remap(fromList, toList, 3).rename(name)


def membershipContinuous(image, name, region, direction, scale):
    d = percentiles(image, region, scale, [5, 95], ["lowEnd", "highEnd"])
    lo, hi = pick(d, "lowEnd"), pick(d, "highEnd")
    m = image.subtract(lo).divide(hi.subtract(lo).max(1e-9)).clamp(0, 1)
    if direction == "lower":
        m = ee.Image(1).subtract(m)
    return m.rename(name)


def membershipFromRating(rating, name):
    return rating.subtract(1).divide(4).rename(name)


def statClasses(image, name, region, scale):
    return ratingContinuous(image, name, region, "higher", scale)


def rescale01(image, region, scale):
    d = percentiles(image, region, scale, [2, 98], ["lowEnd", "highEnd"])
    lo, hi = pick(d, "lowEnd"), pick(d, "highEnd")
    return image.subtract(lo).divide(hi.subtract(lo).max(1e-9)).clamp(0, 1)


def percentileCut(image, region, scale, pct):
    return pick(percentiles(image, region, scale, [pct], ["cut"]), "cut")


def prepareLayer(spec, raw, region, scale):
    categorical = spec["direction"] == "categorical"
    name = spec["name"]
    if categorical:
        rating = ratingCategorical(raw, name, spec["ratings"])
        membership = membershipFromRating(rating, name)
        statClass = raw.toInt().rename(name)
    else:
        rating = ratingContinuous(raw, name, region, spec["direction"], scale)
        membership = membershipContinuous(raw, name, region, spec["direction"], scale)
        statClass = statClasses(raw, name, region, scale)
    return {"name": name, "categorical": categorical, "raw": raw,
            "rating": rating, "membership": membership, "statClass": statClass}
