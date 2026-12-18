/**
 * LAYER LIBRARY for the Potential Mapping Framework (Google Earth Engine)
 *
 * What this file does, in simple words:
 *   Every layer (slope, rainfall, land cover and so on) is built here by one small
 *   function. Each function takes a study area and returns ONE image with ONE band,
 *   clipped to that area. The themes and methods later just ask for layers by name.
 *
 * How to use in the Code Editor:
 *   var L = require('users/YOUR_USERNAME/potential-mapping:layers');
 *   var area = ee.Geometry.Rectangle([74.3, 14.1, 74.8, 14.6]);   // example box
 *   var stack = L.buildStack(['Slope', 'Rainfall', 'Land cover'], area);
 *   Map.centerObject(area, 10);
 *   Map.addLayer(stack.select('Slope'), {min: 0, max: 40}, 'Slope');
 *
 * Note: dataset names change over time. If a dataset ID stops working,
 * only the ID in this file needs changing. Nothing else breaks.
 */

// ---------- Settings the user can change ----------
var DEFAULTS = {
  startYear: 2015,          // first year for rainfall, evapotranspiration, NDVI, temperature
  endYear: 2024,            // last year
  streamThreshold: 1,       // a MERIT Hydro cell counts as a stream if its upstream area is above this (square km)
  densityRadius: 1000       // radius in metres for density layers
};

// ---------- Shared building blocks ----------
function dem() {
  return ee.Image('USGS/SRTMGL1_003').select('elevation');
}

function slopeDegrees() {
  return ee.Terrain.slope(dem());
}

function upstreamArea() {
  // Upstream drainage area in square km (MERIT Hydro)
  return ee.Image('MERIT/Hydro/v1_0_1').select('upa');
}

function streams(opts) {
  return upstreamArea().gt(opts.streamThreshold).selfMask();
}

function yearsCount(opts) {
  return opts.endYear - opts.startYear + 1;
}

function dateRange(opts) {
  return [opts.startYear + '-01-01', (opts.endYear + 1) + '-01-01'];
}

// ---------- The 18 starter layers ----------
// Each builder returns an image with one band. The band has a readable name.
var BUILDERS = {

  'Elevation': function (opts) {
    return dem().rename('Elevation');
  },

  'Slope': function (opts) {
    return slopeDegrees().rename('Slope');
  },

  'Aspect': function (opts) {
    return ee.Terrain.aspect(dem()).rename('Aspect');
  },

  'Curvature': function (opts) {
    // Approximate curvature: how much a cell differs from its neighbours.
    // Positive and negative values show bowl-shaped and hill-shaped ground.
    var smooth = dem().resample('bilinear');
    return smooth.convolve(ee.Kernel.laplacian8({normalize: true})).rename('Curvature');
  },

  'Topographic wetness index': function (opts) {
    // TWI = ln( upstream area / tan(slope) ). High value means water collects there.
    var areaM2 = upstreamArea().multiply(1e6);
    var tanSlope = slopeDegrees().multiply(Math.PI / 180).tan().max(0.001);
    return areaM2.divide(tanSlope).log().rename('Topographic wetness index');
  },

  'Flow accumulation': function (opts) {
    return upstreamArea().rename('Flow accumulation');
  },

  'Drainage density': function (opts) {
    // Share of nearby cells that are streams (a simple stand-in for drainage density).
    var s = streams(opts).unmask(0);
    return s.reduceNeighborhood({
      reducer: ee.Reducer.mean(),
      kernel: ee.Kernel.circle(opts.densityRadius, 'meters')
    }).rename('Drainage density');
  },

  'Distance to streams': function (opts) {
    var s = streams(opts).unmask(0);
    var dist = s.fastDistanceTransform().sqrt()
      .multiply(ee.Image.pixelArea().sqrt());
    return dist.rename('Distance to streams');
  },

  'Rainfall': function (opts) {
    // Mean yearly rainfall in mm (CHIRPS)
    var r = dateRange(opts);
    return ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY')
      .filterDate(r[0], r[1]).select('precipitation').sum()
      .divide(yearsCount(opts)).rename('Rainfall');
  },

  'Evapotranspiration': function (opts) {
    // Mean yearly evapotranspiration in mm (MODIS). Raw values are in tenths of mm per 8 days.
    var r = dateRange(opts);
    return ee.ImageCollection('MODIS/061/MOD16A2GF')
      .filterDate(r[0], r[1]).select('ET').sum()
      .multiply(0.1).divide(yearsCount(opts)).rename('Evapotranspiration');
  },

  'Land surface temperature': function (opts) {
    // Mean daytime temperature in degrees Celsius (MODIS)
    var r = dateRange(opts);
    return ee.ImageCollection('MODIS/061/MOD11A2')
      .filterDate(r[0], r[1]).select('LST_Day_1km').mean()
      .multiply(0.02).subtract(273.15).rename('Land surface temperature');
  },

  'Land cover': function (opts) {
    // ESA WorldCover classes: 10 tree, 20 shrub, 30 grass, 40 crop, 50 built-up,
    // 60 bare, 70 snow, 80 water, 90 wetland, 95 mangrove, 100 moss
    return ee.ImageCollection('ESA/WorldCover/v200').first().select('Map').rename('Land cover');
  },

  'Vegetation greenness': function (opts) {
    // Mean NDVI (MODIS), scaled to the usual -1 to 1 range
    var r = dateRange(opts);
    return ee.ImageCollection('MODIS/061/MOD13Q1')
      .filterDate(r[0], r[1]).select('NDVI').mean()
      .multiply(0.0001).rename('Vegetation greenness');
  },

  'Soil texture': function (opts) {
    // USDA texture class at the surface (OpenLandMap), classes 1 to 12
    return ee.Image('OpenLandMap/SOL/SOL_TEXTURE-CLASS_USDA-TT_M/v02')
      .select('b0').rename('Soil texture');
  },

  'Solar radiation': function (opts) {
    // Mean monthly sunlight reaching the ground, in kWh per square metre (ERA5-Land, about 11 km grid).
    // Raw values are joules per square metre, so we divide by 3.6 million.
    var r = dateRange(opts);
    return ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR')
      .filterDate(r[0], r[1]).select('surface_solar_radiation_downwards_sum').mean()
      .divide(3.6e6).rename('Solar radiation');
  },

  'Wind speed': function (opts) {
    // Mean wind speed at 10 m height in metres per second (ERA5-Land, about 11 km grid).
    // Speed is worked out for each month first, then averaged.
    var r = dateRange(opts);
    return ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR')
      .filterDate(r[0], r[1])
      .map(function (img) {
        return img.select('u_component_of_wind_10m').pow(2)
          .add(img.select('v_component_of_wind_10m').pow(2)).sqrt().rename('Wind speed');
      }).mean().rename('Wind speed');
  },

  'Surface water occurrence': function (opts) {
    // Share of time (0 to 100 percent) that each cell was covered by water (JRC Global Surface Water)
    return ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence')
      .unmask(0).rename('Surface water occurrence');
  },

  'Lineament density': function (opts) {
    // APPROXIMATION: straight edges found in a shaded-relief image, then counted nearby.
    // For a real study, upload mapped lineaments and use them instead.
    var hill = ee.Terrain.hillshade(dem());
    var edges = ee.Algorithms.CannyEdgeDetector({image: hill, threshold: 80, sigma: 1});
    return edges.unmask(0).reduceNeighborhood({
      reducer: ee.Reducer.mean(),
      kernel: ee.Kernel.circle(opts.densityRadius * 2, 'meters')
    }).rename('Lineament density');
  }
};

// ---------- Catalogue: what each layer is, for the app menus ----------
var CATALOGUE = {
  'Elevation':                  {group: 'Terrain',  unit: 'metres',           type: 'continuous'},
  'Slope':                      {group: 'Terrain',  unit: 'degrees',          type: 'continuous'},
  'Aspect':                     {group: 'Terrain',  unit: 'degrees',          type: 'continuous'},
  'Curvature':                  {group: 'Terrain',  unit: 'relative',         type: 'continuous'},
  'Topographic wetness index':  {group: 'Terrain',  unit: 'index',            type: 'continuous'},
  'Flow accumulation':          {group: 'Water',    unit: 'square km',        type: 'continuous'},
  'Drainage density':           {group: 'Water',    unit: 'share of cells',   type: 'continuous'},
  'Distance to streams':        {group: 'Water',    unit: 'metres',           type: 'continuous'},
  'Rainfall':                   {group: 'Climate',  unit: 'mm per year',      type: 'continuous'},
  'Evapotranspiration':         {group: 'Climate',  unit: 'mm per year',      type: 'continuous'},
  'Land surface temperature':   {group: 'Climate',  unit: 'degrees Celsius',  type: 'continuous'},
  'Land cover':                 {group: 'Land',     unit: 'class code',       type: 'categorical'},
  'Vegetation greenness':       {group: 'Land',     unit: 'NDVI',             type: 'continuous'},
  'Soil texture':               {group: 'Land',     unit: 'class code',       type: 'categorical'},
  'Lineament density':          {group: 'Geology',  unit: 'share of cells',   type: 'continuous'},
  'Solar radiation':            {group: 'Energy',   unit: 'kWh per square metre per month', type: 'continuous'},
  'Wind speed':                 {group: 'Energy',   unit: 'metres per second', type: 'continuous'},
  'Surface water occurrence':   {group: 'Water',    unit: 'percent of time',  type: 'continuous'}
};

// ---------- Public functions ----------

/** Build one layer, clipped to the study area. */
function getLayer(name, region, options) {
  if (!BUILDERS[name]) {
    throw new Error('Unknown layer: ' + name + '. Available layers: ' + Object.keys(BUILDERS).join(', '));
  }
  var opts = mergeOptions(options);
  return BUILDERS[name](opts).clip(region);
}

/** Build several layers into one multi-band image. */
function buildStack(names, region, options) {
  var layers = names.map(function (n) { return getLayer(n, region, options); });
  return ee.Image.cat(layers);
}

/** Add a layer the user brought themselves (an uploaded asset or any GEE image). */
function customLayer(image, bandName, region) {
  return ee.Image(image).select([0]).rename(bandName).clip(region);
}

function mergeOptions(options) {
  var out = {};
  for (var k in DEFAULTS) { out[k] = DEFAULTS[k]; }
  if (options) { for (var j in options) { out[j] = options[j]; } }
  return out;
}

exports.DEFAULTS = DEFAULTS;
exports.CATALOGUE = CATALOGUE;
exports.layerNames = Object.keys(BUILDERS);
exports.getLayer = getLayer;
exports.buildStack = buildStack;
exports.customLayer = customLayer;
