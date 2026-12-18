/**
 * APP: the point-and-click version of the framework.
 *
 * How to use it:
 *   1. Draw your study area on the map (use the shape tools at the top left of the map).
 *      If you draw nothing, the app uses what you can see on the screen.
 *   2. Choose a theme and the methods you want.
 *   3. (Optional) Type the asset ID of your known points, for example users/you/springs.
 *      This is needed for Frequency Ratio, Shannon Entropy and Random Forest.
 *   4. Press Run.
 *
 * To publish it as a web app: Code Editor, Apps button, New App.
 */

var themes = require('users/YOUR_USERNAME/potential-mapping:themes');
var framework = require('users/YOUR_USERNAME/potential-mapping:framework');

var PALETTE = ['#440154', '#3b528b', '#21908d', '#5dc863', '#fde725'];
var METHODS = framework.CORE_METHODS;

var drawing = Map.drawingTools();
drawing.setShown(true);

// ---------- Panel ----------
var panel = ui.Panel({style: {width: '380px', padding: '10px'}});
ui.root.insert(0, panel);

panel.add(ui.Label('Potential Mapping Framework', {fontSize: '20px', fontWeight: 'bold'}));
panel.add(ui.Label('Draw your study area on the map, choose a theme and methods, then press Run.'));

panel.add(ui.Label('1. Theme', {fontWeight: 'bold'}));
var themeSelect = ui.Select({items: themes.themeNames, value: 'Groundwater potential', style: {stretch: 'horizontal'}});
panel.add(themeSelect);
var themeNote = ui.Label(themes.THEMES['Groundwater potential'].description, {color: '#555555'});
panel.add(themeNote);

panel.add(ui.Label('2. Methods', {fontWeight: 'bold'}));
var boxes = METHODS.map(function (name) {
  var box = ui.Checkbox(name, name === 'AHP' || name === 'Fuzzy overlay');
  panel.add(box);
  return box;
});
panel.add(ui.Label('The last three methods need known points. The nexus theme uses AHP only.',
  {color: '#555555', fontSize: '12px'}));

panel.add(ui.Label('3. Known points (optional)', {fontWeight: 'bold'}));
var pointsBox = ui.Textbox({placeholder: 'users/your-name/springs', style: {stretch: 'horizontal'}});
panel.add(pointsBox);
var pointsNote = ui.Label('', {color: '#555555', fontSize: '12px'});
panel.add(pointsNote);

var runButton = ui.Button({label: 'Run', style: {stretch: 'horizontal'}});
panel.add(runButton);
var status = ui.Label('', {color: '#555555'});
panel.add(status);
var results = ui.Panel();
panel.add(results);

function updateThemeNotes() {
  var t = themes.THEMES[themeSelect.getValue()];
  themeNote.setValue(t.description);
  pointsNote.setValue('Good points for this theme: ' + t.pointsHint);
}
themeSelect.onChange(updateThemeNotes);
updateThemeNotes();

// ---------- Helpers ----------
function getRegion() {
  var layers = drawing.layers();
  if (layers.length() > 0 && layers.get(0).geometries().length() > 0) {
    return layers.get(0).toGeometry();
  }
  return Map.getBounds(true);
}

function legendRow(color, text) {
  var swatch = ui.Label('', {backgroundColor: color, padding: '8px', margin: '0 6px 4px 0'});
  return ui.Panel([swatch, ui.Label(text, {margin: '0 0 4px 0'})], ui.Panel.Layout.Flow('horizontal'));
}

function percent(x) { return (100 * x).toFixed(1) + '%'; }

// ---------- Run ----------
runButton.onClick(function () {
  results.clear();
  status.setValue('Working. Large areas can take a minute.');
  try {
    var chosen = METHODS.filter(function (name, i) { return boxes[i].getValue(); });
    var points = pointsBox.getValue() ? ee.FeatureCollection(pointsBox.getValue()) : null;
    var region = getRegion();
    var result = framework.run({
      theme: themeSelect.getValue(),
      region: region,
      points: points,
      methods: chosen.length ? chosen : ['AHP']
    });

    Map.layers().reset();
    Map.centerObject(region);

    if (result.nexus) {
      Object.keys(result.maps).forEach(function (sector) {
        Map.addLayer(result.maps[sector], {min: 0, max: 1, palette: PALETTE}, sector + ' potential');
      });
      var zonePalette = framework.NEXUS_ZONES.map(function (z) { return z.color; });
      Map.addLayer(result.zones, {min: 0, max: 5, palette: zonePalette}, 'Nexus zones');
      results.add(ui.Label('Nexus zones', {fontWeight: 'bold'}));
      framework.NEXUS_ZONES.forEach(function (z) { results.add(legendRow(z.color, z.name)); });
      results.add(ui.Label('Zones come from the top and bottom thirds of each sector map.',
        {color: '#555555', fontSize: '12px'}));
    } else {
      Object.keys(result.maps).forEach(function (name) {
        Map.addLayer(result.maps[name], {min: 0, max: 1, palette: PALETTE}, name);
      });
      if (result.agreement) {
        Map.addLayer(result.agreement, {min: 0, max: result.agreementOutOf, palette: PALETTE}, 'Agreement');
      }
      results.add(ui.Label('Layer weights (AHP)', {fontWeight: 'bold'}));
      result.layerInfo.forEach(function (l) {
        results.add(ui.Label(l.name + ': ' + percent(l.weight), {margin: '0 0 2px 0'}));
      });
      var crText = 'Consistency ratio: ' + result.consistencyRatio.toFixed(3) +
        (result.consistencyRatio < 0.1 ? ' (acceptable)' : ' (above 0.1, review the importance scores)');
      results.add(ui.Label(crText, {color: '#555555'}));

      if (result.auc) {
        var aucLabel = ui.Label('Checking accuracy on test points...');
        results.add(ui.Label('Accuracy (AUC)', {fontWeight: 'bold'}));
        results.add(aucLabel);
        result.auc.evaluate(function (d, error) {
          if (error) { aucLabel.setValue('Could not compute: ' + error); return; }
          aucLabel.setValue(Object.keys(d).map(function (k) { return k + ': ' + d[k].toFixed(3); }).join('\n'));
        });
      }
    }
    status.setValue('Done. Use the Layers box on the map to switch maps on and off.');
  } catch (e) {
    status.setValue('Problem: ' + e.message);
  }
});
