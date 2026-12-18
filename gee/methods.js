/**
 * METHODS: the five core ways of turning layers into a potential map.
 *
 *   Expert-based (no known points needed)
 *     1. AHP              weights from pairwise comparison, then a weighted sum of ratings
 *     2. Fuzzy overlay    0 to 1 scores blended with the fuzzy gamma operator
 *
 *   Statistical (need known points)
 *     3. Frequency Ratio  how often known points fall in each class
 *     4. Shannon Entropy  Frequency Ratio, with each layer weighted by how informative it is
 *
 *   Machine learning (needs known points)
 *     5. Random Forest    many decision trees vote together
 */

// ============================================================
// 1. AHP (Analytic Hierarchy Process)
// ============================================================

// Random consistency index from Saaty, for 1 to 10 layers
var RANDOM_INDEX = [0, 0, 0.58, 0.90, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49];

// Round a ratio to the nearest value on Saaty's 1 to 9 scale (and its reciprocals)
function saatyRound(x) {
  if (x >= 1) { return Math.min(9, Math.max(1, Math.round(x))); }
  return 1 / Math.min(9, Math.max(1, Math.round(1 / x)));
}

/** Build a pairwise comparison matrix from importance scores (1 to 9). */
function matrixFromImportance(importance) {
  return importance.map(function (a) {
    return importance.map(function (b) { return saatyRound(a / b); });
  });
}

/**
 * Turn a pairwise comparison matrix into weights.
 * Returns the weights (adding up to 1) and the consistency ratio.
 * A consistency ratio below 0.1 means the comparisons agree with each other well enough.
 */
function ahpWeights(matrix) {
  var n = matrix.length;
  var colSums = [];
  var i, j;
  for (j = 0; j < n; j++) {
    var s = 0;
    for (i = 0; i < n; i++) { s += matrix[i][j]; }
    colSums.push(s);
  }
  var w = [];
  for (i = 0; i < n; i++) {
    var rowTotal = 0;
    for (j = 0; j < n; j++) { rowTotal += matrix[i][j] / colSums[j]; }
    w.push(rowTotal / n);
  }
  var lambda = 0;
  for (i = 0; i < n; i++) {
    var aw = 0;
    for (j = 0; j < n; j++) { aw += matrix[i][j] * w[j]; }
    lambda += aw / w[i];
  }
  lambda = lambda / n;
  var ci = n > 1 ? (lambda - n) / (n - 1) : 0;
  var ri = RANDOM_INDEX[Math.min(n, 10) - 1];
  var cr = ri > 0 ? ci / ri : 0;
  return {weights: w, lambdaMax: lambda, consistencyIndex: ci, consistencyRatio: cr};
}

/** AHP weights for a list of layer specs, using their importance scores. */
function ahpFromSpecs(specs) {
  var matrix = matrixFromImportance(specs.map(function (s) { return s.importance; }));
  var result = ahpWeights(matrix);
  result.matrix = matrix;
  return result;
}

/** Weighted sum of rating images. */
function weightedSum(images, weights) {
  var total = ee.Image(0);
  images.forEach(function (img, i) { total = total.add(img.multiply(weights[i])); });
  return total.rename('AHP');
}

// ============================================================
// 2. Fuzzy overlay (gamma operator)
// ============================================================

/**
 * Blend 0 to 1 scores with the fuzzy gamma operator.
 * gamma = 0 behaves like "all layers must be good" (product).
 * gamma = 1 behaves like "any good layer helps" (sum).
 * A value near 0.9 keeps a balance, and is the usual choice.
 */
function fuzzyGamma(memberships, gamma) {
  var product = ee.Image(1);
  var complement = ee.Image(1);
  memberships.forEach(function (m) {
    product = product.multiply(m);
    complement = complement.multiply(ee.Image(1).subtract(m));
  });
  var algebraicSum = ee.Image(1).subtract(complement);
  return algebraicSum.pow(gamma)
    .multiply(product.pow(1 - gamma))
    .rename('Fuzzy overlay');
}

// ============================================================
// 3 and 4. Frequency Ratio and Shannon Entropy
// ============================================================

/**
 * Frequency Ratio for one layer.
 * For each class: (share of known points in the class) / (share of the area in the class).
 * Above 1 means the class holds more points than its size suggests.
 */
function frLayer(classImage, name, points, region, scale) {
  var img = classImage.toInt().rename(name);
  var areaHist = ee.Dictionary(ee.Dictionary(img.reduceRegion({
    reducer: ee.Reducer.frequencyHistogram(),
    geometry: region,
    scale: scale,
    maxPixels: 1e10,
    bestEffort: true,
    tileScale: 4
  })).get(name));
  var pointHist = ee.Dictionary(
    img.sampleRegions({collection: points, scale: scale, geometries: false})
      .aggregate_histogram(name));

  var keys = areaHist.keys();
  var totalArea = ee.Number(ee.List(areaHist.values()).reduce(ee.Reducer.sum()));
  var totalPoints = ee.Number(ee.List(pointHist.values()).add(0).reduce(ee.Reducer.sum()));

  var fr = keys.map(function (k) {
    var areaShare = ee.Number(areaHist.get(k)).divide(totalArea);
    var pointShare = ee.Number(ee.Algorithms.If(pointHist.contains(k), pointHist.get(k), 0))
      .divide(totalPoints.max(1));
    return pointShare.divide(areaShare);
  });
  var from = keys.map(function (k) { return ee.Number.parse(k); });
  return {
    image: img.remap(from, fr, 0).rename(name),
    classes: from,
    ratios: fr
  };
}

/**
 * Information coefficient for one layer, from its Frequency Ratios (Shannon Entropy).
 * 0 means the layer tells us nothing about where the points are.
 * Close to 1 means the layer is very informative.
 */
function entropyInfo(ratios) {
  var total = ee.Number(ee.List(ratios).reduce(ee.Reducer.sum()));
  var entropy = ee.Number(ee.List(ratios).map(function (f) {
    var p = ee.Number(f).divide(total.max(1e-12)).max(1e-12);
    return p.multiply(p.log()).divide(Math.log(2)).multiply(-1);
  }).reduce(ee.Reducer.sum()));
  var maxEntropy = ee.Number(ee.List(ratios).size()).log().divide(Math.log(2));
  return maxEntropy.subtract(entropy).divide(maxEntropy.max(1e-12));
}

/**
 * Fit both statistical methods at once, using the training points only.
 * Returns the two maps plus the class tables, which are useful for papers.
 */
function frequencyModels(prepared, points, region, scale) {
  var frTotal = ee.Image(0);
  var entropyTotal = ee.Image(0);
  var tables = {};
  var infoWeights = {};
  prepared.forEach(function (p) {
    var m = frLayer(p.statClass, p.name, points, region, scale);
    var info = entropyInfo(m.ratios);
    frTotal = frTotal.add(m.image);
    entropyTotal = entropyTotal.add(m.image.multiply(info));
    tables[p.name] = {classes: m.classes, ratios: m.ratios};
    infoWeights[p.name] = info;
  });
  return {
    frequencyRatio: frTotal.rename('Frequency Ratio'),
    entropy: entropyTotal.rename('Shannon Entropy'),
    tables: tables,
    informationWeights: infoWeights
  };
}

// ============================================================
// 5. Random Forest
// ============================================================

/**
 * Random Forest on the raw layer values.
 * Known points are labelled 1. Random points in the study area are labelled 0
 * (called pseudo-absences, because we do not know for sure that nothing is there).
 * The map shows the average vote of the trees, from 0 to 1.
 */
function randomForest(prepared, trainPoints, region, options) {
  var o = options || {};
  var scale = o.scale || 90;
  var seed = o.seed || 42;
  var bands = prepared.map(function (p) { return p.name; });
  var stack = ee.Image.cat(prepared.map(function (p) { return p.raw; }));

  var presence = trainPoints.map(function (f) { return ee.Feature(f.geometry(), {label: 1}); });
  var absence = ee.FeatureCollection.randomPoints(region, o.absenceCount || 500, seed)
    .map(function (f) { return ee.Feature(f.geometry(), {label: 0}); });

  var samples = stack.sampleRegions({
    collection: presence.merge(absence),
    properties: ['label'],
    scale: scale,
    geometries: false
  });
  var classifier = ee.Classifier.smileRandomForest({numberOfTrees: o.trees || 200, seed: seed})
    .setOutputMode('REGRESSION')
    .train({features: samples, classProperty: 'label', inputProperties: bands});

  return {
    map: stack.classify(classifier).rename('Random Forest'),
    importance: ee.Dictionary(classifier.explain()).get('importance')
  };
}

exports.matrixFromImportance = matrixFromImportance;
exports.ahpWeights = ahpWeights;
exports.ahpFromSpecs = ahpFromSpecs;
exports.weightedSum = weightedSum;
exports.fuzzyGamma = fuzzyGamma;
exports.frLayer = frLayer;
exports.entropyInfo = entropyInfo;
exports.frequencyModels = frequencyModels;
exports.randomForest = randomForest;
