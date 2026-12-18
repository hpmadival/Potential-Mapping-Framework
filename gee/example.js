/**
 * EXAMPLE: use the framework in a script, without the app.
 *
 * Before running, replace YOUR_USERNAME in every file of this repo with your
 * Earth Engine username (use find and replace in the Code Editor).
 */

var fw = require('users/YOUR_USERNAME/potential-mapping:framework');

// A study area. This box is an example around the Sharavati basin. Change it freely.
var region = ee.Geometry.Rectangle([74.4, 13.8, 75.2, 14.3]);
Map.centerObject(region, 9);

var palette = ['#440154', '#3b528b', '#21908d', '#5dc863', '#fde725'];

// ---------- Example 1: no known points, expert-based methods ----------
var result = fw.run({
  theme: 'Groundwater potential',
  region: region,
  methods: ['AHP', 'Fuzzy overlay']
});

Map.addLayer(result.maps['AHP'], {min: 0, max: 1, palette: palette}, 'Groundwater potential, AHP');
Map.addLayer(result.maps['Fuzzy overlay'], {min: 0, max: 1, palette: palette}, 'Groundwater potential, fuzzy');
Map.addLayer(result.agreement, {min: 0, max: 2, palette: palette}, 'Agreement');
print('Layer weights', result.layerInfo);
print('Consistency ratio (below 0.1 is good)', result.consistencyRatio);

// ---------- Example 2: with known points, all five methods ----------
// Uncomment and use your own asset. Each point needs only a location.
//
// var springs = ee.FeatureCollection('users/YOUR_USERNAME/springs');
// var full = fw.run({
//   theme: 'Spring potential',
//   region: region,
//   points: springs,
//   methods: fw.CORE_METHODS
// });
// Object.keys(full.maps).forEach(function (name) {
//   Map.addLayer(full.maps[name], {min: 0, max: 1, palette: palette}, name, false);
// });
// print('Accuracy (AUC) on test points', full.auc);
// print('Random Forest layer importance', full.forestImportance);

// ---------- Example 3: water energy food nexus ----------
// var nexus = fw.run({theme: 'Water energy food nexus', region: region});
// Map.addLayer(nexus.maps['Water'],  {min: 0, max: 1, palette: palette}, 'Water potential', false);
// Map.addLayer(nexus.maps['Energy'], {min: 0, max: 1, palette: palette}, 'Energy potential', false);
// Map.addLayer(nexus.maps['Food'],   {min: 0, max: 1, palette: palette}, 'Food potential', false);
// Map.addLayer(nexus.zones, {min: 0, max: 5,
//   palette: fw.NEXUS_ZONES.map(function (z) { return z.color; })}, 'Nexus zones');

// ---------- Example 4: bring your own layer (such as mapped geology or lineaments) ----------
// var geology = ee.Image('users/YOUR_USERNAME/geology_rating');   // any single-band image
// var custom = fw.run({
//   theme: 'Groundwater potential',
//   region: region,
//   extraLayers: [{spec: {name: 'Geology', direction: 'higher', importance: 7}, image: geology}]
// });
