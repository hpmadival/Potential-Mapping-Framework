/**
 * PREPARE: put every layer on the same scale so layers can be combined.
 *
 * Layers come in very different units (metres, millimetres, degrees, class codes).
 * To add them together we first turn each one into a common scale. This file makes
 * three versions of every layer:
 *
 *   rating      1 to 5, where 5 means "most helpful for high potential".
 *               Used by the AHP method.
 *   membership  0 to 1, a smooth version of the same idea. Used by the fuzzy overlay.
 *   statClass   classes 1 to 5 by equal-sized groups of cells (continuous layers) or the
 *               original class codes (categorical layers). Used by Frequency Ratio
 *               and Shannon Entropy.
 *
 * Before using, replace YOUR_USERNAME elsewhere in this repo (find and replace)
 * with your Earth Engine username.
 */

// Find a value in a dictionary by the END of its key name.
// (Earth Engine sometimes adds the band name in front of the key.)
function pick(dictionary, suffix) {
  var d = ee.Dictionary(dictionary);
  var keys = d.keys();
  var matched = keys.filter(ee.Filter.stringEndsWith('item', suffix));
  // When only ONE value is asked for (for example a single percentile), Earth Engine
  // names the key after the band alone, so no key ends with our suffix.
  // In that case we simply take the only key there is.
  var chosen = ee.List(ee.Algorithms.If(matched.size().gt(0), matched, keys));
  return ee.Number(d.get(chosen.get(0)));
}

function percentiles(image, region, scale, pcts, names) {
  return ee.Dictionary(image.reduceRegion({
    reducer: ee.Reducer.percentile(pcts, names),
    geometry: region,
    scale: scale,
    maxPixels: 1e10,
    bestEffort: true,
    tileScale: 4
  }));
}

/** Rating 1 to 5 for a continuous layer, using five equal-sized groups of cells. */
function ratingContinuous(image, name, region, direction, scale) {
  var d = percentiles(image, region, scale, [20, 40, 60, 80], ['p20', 'p40', 'p60', 'p80']);
  var cls = ee.Image(1)
    .add(image.gt(pick(d, 'p20')))
    .add(image.gt(pick(d, 'p40')))
    .add(image.gt(pick(d, 'p60')))
    .add(image.gt(pick(d, 'p80')));
  if (direction === 'lower') { cls = ee.Image(6).subtract(cls); }
  return cls.rename(name);
}

/** Rating 1 to 5 for a layer made of classes, using a table such as {10: 4, 40: 5}. */
function ratingCategorical(image, name, table) {
  var from = Object.keys(table).map(Number);
  var to = from.map(function (k) { return table[k]; });
  // Any class missing from the table gets a middle rating of 3
  return image.toInt().remap(from, to, 3).rename(name);
}

/** Smooth 0 to 1 score, stretched between the 5th and 95th percentile. */
function membershipContinuous(image, name, region, direction, scale) {
  var d = percentiles(image, region, scale, [5, 95], ['lowEnd', 'highEnd']);
  var lo = pick(d, 'lowEnd');
  var hi = pick(d, 'highEnd');
  var m = image.subtract(lo).divide(hi.subtract(lo).max(1e-9)).clamp(0, 1);
  if (direction === 'lower') { m = ee.Image(1).subtract(m); }
  return m.rename(name);
}

function membershipFromRating(rating, name) {
  return rating.subtract(1).divide(4).rename(name);
}

/** Classes 1 to 5 by equal-sized groups, with no direction (used by the data-driven methods). */
function statClasses(image, name, region, scale) {
  return ratingContinuous(image, name, region, 'higher', scale);
}

/** Stretch any map to 0 to 1 so maps from different methods can be compared. */
function rescale01(image, region, scale) {
  var d = percentiles(image, region, scale, [2, 98], ['lowEnd', 'highEnd']);
  var lo = pick(d, 'lowEnd');
  var hi = pick(d, 'highEnd');
  return image.subtract(lo).divide(hi.subtract(lo).max(1e-9)).clamp(0, 1);
}

/** The value below which a given percent of cells fall. */
function percentileCut(image, region, scale, pct) {
  return pick(percentiles(image, region, scale, [pct], ['cut']), 'cut');
}

/**
 * Prepare one layer.
 *   spec  one entry from a theme: {name, direction, importance, ratings}
 *   raw   the layer image from layers.js
 */
function prepareLayer(spec, raw, region, scale) {
  var categorical = spec.direction === 'categorical';
  var rating = categorical
    ? ratingCategorical(raw, spec.name, spec.ratings)
    : ratingContinuous(raw, spec.name, region, spec.direction, scale);
  var membership = categorical
    ? membershipFromRating(rating, spec.name)
    : membershipContinuous(raw, spec.name, region, spec.direction, scale);
  var statClass = categorical
    ? raw.toInt().rename(spec.name)
    : statClasses(raw, spec.name, region, scale);
  return {
    name: spec.name,
    categorical: categorical,
    raw: raw,
    rating: rating,
    membership: membership,
    statClass: statClass
  };
}

exports.pick = pick;
exports.ratingContinuous = ratingContinuous;
exports.ratingCategorical = ratingCategorical;
exports.membershipContinuous = membershipContinuous;
exports.membershipFromRating = membershipFromRating;
exports.statClasses = statClasses;
exports.rescale01 = rescale01;
exports.percentileCut = percentileCut;
exports.prepareLayer = prepareLayer;
