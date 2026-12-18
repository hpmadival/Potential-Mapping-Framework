/**
 * VALIDATE: check how good each map is, and where the methods agree.
 *
 * How the accuracy check works, in simple words:
 *   We hold back some known points (the test points) that no method has seen.
 *   For each map we ask: "If I pick one test point and one random place, how often
 *   does the map give the test point the higher score?"
 *   That share is the AUC. 0.5 is a coin toss. 1.0 is perfect.
 *   Rough guide: above 0.7 is acceptable, above 0.8 is good, above 0.9 is excellent.
 */

var prepare = require('users/YOUR_USERNAME/potential-mapping:prepare');

/** Split known points into training points (to fit the methods) and test points (to check them). */
function splitPoints(points, trainShare, seed) {
  var withRandom = points.randomColumn('rand', seed || 42);
  return {
    train: withRandom.filter(ee.Filter.lt('rand', trainShare)),
    test: withRandom.filter(ee.Filter.gte('rand', trainShare))
  };
}

/** AUC of one map, using test points as "present" and random points as "not known". */
function auc(map, testPoints, region, options) {
  var o = options || {};
  var scale = o.scale || 90;
  var seed = o.seed || 42;
  var img = ee.Image(map).select([0]).rename('score');

  var presence = ee.List(img.sampleRegions({collection: testPoints, scale: scale, geometries: false})
    .filter(ee.Filter.notNull(['score'])).aggregate_array('score'));
  var randomPoints = ee.FeatureCollection.randomPoints(region, o.absenceCount || 500, seed + 1);
  var absence = ee.List(img.sampleRegions({collection: randomPoints, scale: scale, geometries: false})
    .filter(ee.Filter.notNull(['score'])).aggregate_array('score'));

  // For every pair (test point, random point): 1 if the test point scores higher, half if equal
  var wins = presence.map(function (p) {
    return ee.List(absence.map(function (a) {
      var pn = ee.Number(p);
      var an = ee.Number(a);
      return ee.Number(ee.Algorithms.If(pn.gt(an), 1, ee.Algorithms.If(pn.eq(an), 0.5, 0)));
    })).reduce(ee.Reducer.sum());
  });
  var total = ee.Number(ee.List(wins).reduce(ee.Reducer.sum()));
  return total.divide(ee.Number(presence.size()).multiply(absence.size()));
}

/** AUC for several maps at once. Returns an ee.Dictionary of name to AUC. */
function compare(maps, testPoints, region, options) {
  var out = {};
  Object.keys(maps).forEach(function (name) {
    out[name] = auc(maps[name], testPoints, region, options);
  });
  return ee.Dictionary(out);
}

/**
 * Agreement map: for each method, mark the top share of cells (for example the top 20 percent)
 * as "high potential", then count how many methods agree. A value of 5 means all five methods agree.
 */
function agreementMap(maps, region, scale, topShare) {
  var share = topShare || 0.2;
  var total = ee.Image(0);
  Object.keys(maps).forEach(function (name) {
    var m = ee.Image(maps[name]).select([0]);
    var cut = prepare.percentileCut(m, region, scale, 100 * (1 - share));
    total = total.add(m.gte(cut));
  });
  return total.rename('Agreement');
}

exports.splitPoints = splitPoints;
exports.auc = auc;
exports.compare = compare;
exports.agreementMap = agreementMap;
