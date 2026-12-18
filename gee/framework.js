/**
 * FRAMEWORK: runs a whole theme from start to finish.
 *
 * Steps, in simple words:
 *   1. Look up the theme recipe (which layers, which direction, how important).
 *   2. Build each layer for the study area (layers.js).
 *   3. Put every layer on a common scale (prepare.js).
 *   4. Run the chosen methods (methods.js).
 *   5. If known points are given, hold some back and check each map (validate.js).
 *   6. Stretch every map to 0 to 1 and make an agreement map.
 *
 * Example:
 *   var fw = require('users/YOUR_USERNAME/potential-mapping:framework');
 *   var result = fw.run({
 *     theme: 'Groundwater potential',
 *     region: ee.Geometry.Rectangle([74.4, 13.8, 75.2, 14.3]),
 *     methods: ['AHP', 'Fuzzy overlay']
 *   });
 *   Map.addLayer(result.maps['AHP'], {min: 0, max: 1}, 'AHP');
 */

var layerLib = require('users/YOUR_USERNAME/potential-mapping:layers');
var themeLib = require('users/YOUR_USERNAME/potential-mapping:themes');
var prepare = require('users/YOUR_USERNAME/potential-mapping:prepare');
var methods = require('users/YOUR_USERNAME/potential-mapping:methods');
var validate = require('users/YOUR_USERNAME/potential-mapping:validate');

var CORE_METHODS = ['AHP', 'Fuzzy overlay', 'Frequency Ratio', 'Shannon Entropy', 'Random Forest'];
var DATA_DRIVEN = ['Frequency Ratio', 'Shannon Entropy', 'Random Forest'];

var DEFAULTS = {
  scale: 90,             // working resolution in metres for statistics
  gamma: 0.9,            // fuzzy gamma value
  trainShare: 0.7,       // share of known points used to fit the methods (the rest are for testing)
  seed: 42,
  trees: 200,
  absenceCount: 500,     // random points used as "not known" places
  topShare: 0.2,         // top share of cells counted as high potential in the agreement map
  nexusMethod: 'AHP',    // method used for each sector of the nexus theme
  layerOptions: null,    // years and other layer settings, see layers.js
  extraLayers: null,     // your own layers: [{spec: {name, direction, importance}, image: ee.Image}]
  methods: ['AHP', 'Fuzzy overlay']
};

// The seven zones of the water energy food nexus map
var NEXUS_ZONES = [
  {code: 0, name: 'Mixed',                color: '#bdbdbd'},
  {code: 1, name: 'Synergy (all high)',   color: '#1a9850'},
  {code: 2, name: 'Stressed (all low)',   color: '#d73027'},
  {code: 3, name: 'Limited by water',     color: '#4575b4'},
  {code: 4, name: 'Limited by energy',    color: '#fdae61'},
  {code: 5, name: 'Limited by food',      color: '#8c6d31'}
];

function merge(options) {
  var out = {};
  var k;
  for (k in DEFAULTS) { out[k] = DEFAULTS[k]; }
  for (k in options) { out[k] = options[k]; }
  return out;
}

function includes(list, item) { return list.indexOf(item) >= 0; }

/** Run one set of layers (one theme, or one sector of the nexus). */
function runLayers(specs, o) {
  var wanted = o.methods;
  var needsPoints = wanted.some(function (m) { return includes(DATA_DRIVEN, m); });
  if (needsPoints && !o.points) {
    throw new Error('Frequency Ratio, Shannon Entropy and Random Forest need known points. ' +
      'Add a points asset, or choose AHP or Fuzzy overlay.');
  }

  // Steps 2 and 3: build and prepare the layers
  var allSpecs = specs.slice();
  var extras = {};
  (o.extraLayers || []).forEach(function (e) {
    allSpecs.push(e.spec);
    extras[e.spec.name] = e.image;
  });
  var prepared = allSpecs.map(function (spec) {
    var raw = extras[spec.name]
      ? layerLib.customLayer(extras[spec.name], spec.name, o.region)
      : layerLib.getLayer(spec.name, o.region, o.layerOptions);
    return prepare.prepareLayer(spec, raw, o.region, o.scale);
  });

  // Step 4: run the methods
  var raw = {};
  var ahp = methods.ahpFromSpecs(allSpecs);
  if (includes(wanted, 'AHP')) {
    raw['AHP'] = methods.weightedSum(prepared.map(function (p) { return p.rating; }), ahp.weights);
  }
  if (includes(wanted, 'Fuzzy overlay')) {
    raw['Fuzzy overlay'] = methods.fuzzyGamma(prepared.map(function (p) { return p.membership; }), o.gamma);
  }

  var split = null;
  var tables = null;
  var forestImportance = null;
  if (o.points) { split = validate.splitPoints(o.points, o.trainShare, o.seed); }
  if (needsPoints) {
    if (includes(wanted, 'Frequency Ratio') || includes(wanted, 'Shannon Entropy')) {
      var fm = methods.frequencyModels(prepared, split.train, o.region, o.scale);
      if (includes(wanted, 'Frequency Ratio')) { raw['Frequency Ratio'] = fm.frequencyRatio; }
      if (includes(wanted, 'Shannon Entropy')) { raw['Shannon Entropy'] = fm.entropy; }
      tables = {classTables: fm.tables, informationWeights: fm.informationWeights};
    }
    if (includes(wanted, 'Random Forest')) {
      var rf = methods.randomForest(prepared, split.train, o.region,
        {scale: o.scale, seed: o.seed, trees: o.trees, absenceCount: o.absenceCount});
      raw['Random Forest'] = rf.map;
      forestImportance = rf.importance;
    }
  }

  // Step 6: stretch every map to 0 to 1 so they can be compared
  var maps = {};
  Object.keys(raw).forEach(function (name) {
    maps[name] = prepare.rescale01(raw[name], o.region, o.scale).rename(name);
  });

  // Step 5: accuracy on test points, and agreement between methods
  var accuracy = split ? validate.compare(maps, split.test, o.region,
    {scale: o.scale, seed: o.seed, absenceCount: o.absenceCount}) : null;
  var agreement = Object.keys(maps).length > 1
    ? validate.agreementMap(maps, o.region, o.scale, o.topShare) : null;

  return {
    nexus: false,
    maps: maps,
    auc: accuracy,
    agreement: agreement,
    agreementOutOf: Object.keys(maps).length,
    layerInfo: allSpecs.map(function (s, i) {
      return {name: s.name, direction: s.direction, weight: ahp.weights[i]};
    }),
    consistencyRatio: ahp.consistencyRatio,
    layers: prepared,
    tables: tables,
    forestImportance: forestImportance,
    testPoints: split ? split.test : null
  };
}

/** Make the nexus conflict map from the three sector maps (each 0 to 1). */
function conflictMap(water, energy, food, region, scale) {
  var sectors = [water, energy, food];
  var lows = sectors.map(function (m) { return m.lte(prepare.percentileCut(m, region, scale, 33)); });
  var highs = sectors.map(function (m) { return m.gte(prepare.percentileCut(m, region, scale, 67)); });
  var lowCount = lows[0].add(lows[1]).add(lows[2]);
  var highCount = highs[0].add(highs[1]).add(highs[2]);
  return ee.Image(0)
    .where(lowCount.eq(1).and(lows[0]), 3)
    .where(lowCount.eq(1).and(lows[1]), 4)
    .where(lowCount.eq(1).and(lows[2]), 5)
    .where(lowCount.eq(3), 2)
    .where(highCount.eq(3), 1)
    .rename('Nexus zone');
}

function runNexus(theme, o) {
  var sectorMaps = {};
  var sectorInfo = {};
  var chosen = o.nexusMethod;
  Object.keys(theme.sectors).forEach(function (sector) {
    var sub = {};
    Object.keys(o).forEach(function (k) { sub[k] = o[k]; });
    sub.methods = [chosen];
    sub.points = null;                // the nexus uses expert-based methods only
    sub.extraLayers = null;
    var r = runLayers(theme.sectors[sector].layers, sub);
    sectorMaps[sector] = r.maps[chosen].rename(sector);
    sectorInfo[sector] = {layerInfo: r.layerInfo, consistencyRatio: r.consistencyRatio};
  });
  return {
    nexus: true,
    maps: sectorMaps,
    zones: conflictMap(sectorMaps['Water'], sectorMaps['Energy'], sectorMaps['Food'], o.region, o.scale),
    zoneLegend: NEXUS_ZONES,
    sectorInfo: sectorInfo,
    method: chosen
  };
}

/**
 * Run a theme.
 * Options: theme (name), region (ee.Geometry), points (optional ee.FeatureCollection),
 * methods (list), and any key listed in DEFAULTS above.
 */
function run(options) {
  var o = merge(options);
  var theme = themeLib.THEMES[o.theme];
  if (!theme) {
    throw new Error('Unknown theme: ' + o.theme + '. Available: ' + themeLib.themeNames.join(', '));
  }
  if (!o.region) { throw new Error('Please give a study area (region).'); }
  return theme.sectors ? runNexus(theme, o) : runLayers(theme.layers, o);
}

exports.run = run;
exports.CORE_METHODS = CORE_METHODS;
exports.DATA_DRIVEN = DATA_DRIVEN;
exports.NEXUS_ZONES = NEXUS_ZONES;
exports.DEFAULTS = DEFAULTS;
