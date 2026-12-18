"""Layer library: builds each layer as a one-band image clipped to the study area.

Same layers as gee/layers.js. Dataset names can change over time. If one stops working,
only its ID in this file needs changing.
"""
import math

import ee

DEFAULTS = {"startYear": 2015, "endYear": 2024, "streamThreshold": 1, "densityRadius": 1000}


def dem():
    return ee.Image("USGS/SRTMGL1_003").select("elevation")


def slopeDegrees():
    return ee.Terrain.slope(dem())


def upstreamArea():
    return ee.Image("MERIT/Hydro/v1_0_1").select("upa")


def streams(o):
    return upstreamArea().gt(o["streamThreshold"]).selfMask()


def yearsCount(o):
    return o["endYear"] - o["startYear"] + 1


def dateRange(o):
    return str(o["startYear"]) + "-01-01", str(o["endYear"] + 1) + "-01-01"


def elevation(o):
    return dem().rename("Elevation")


def slope(o):
    return slopeDegrees().rename("Slope")


def aspect(o):
    return ee.Terrain.aspect(dem()).rename("Aspect")


def curvature(o):
    smooth = dem().resample("bilinear")
    return smooth.convolve(ee.Kernel.laplacian8(normalize=True)).rename("Curvature")


def wetnessIndex(o):
    areaM2 = upstreamArea().multiply(1e6)
    tanSlope = slopeDegrees().multiply(math.pi / 180).tan().max(0.001)
    return areaM2.divide(tanSlope).log().rename("Topographic wetness index")


def flowAccumulation(o):
    return upstreamArea().rename("Flow accumulation")


def drainageDensity(o):
    s = streams(o).unmask(0)
    return s.reduceNeighborhood(
        reducer=ee.Reducer.mean(), kernel=ee.Kernel.circle(o["densityRadius"], "meters")
    ).rename("Drainage density")


def distanceToStreams(o):
    s = streams(o).unmask(0)
    dist = s.fastDistanceTransform().sqrt().multiply(ee.Image.pixelArea().sqrt())
    return dist.rename("Distance to streams")


def rainfall(o):
    a, b = dateRange(o)
    return (ee.ImageCollection("UCSB-CHG/CHIRPS/DAILY").filterDate(a, b).select("precipitation")
            .sum().divide(yearsCount(o)).rename("Rainfall"))


def evapotranspiration(o):
    a, b = dateRange(o)
    return (ee.ImageCollection("MODIS/061/MOD16A2GF").filterDate(a, b).select("ET")
            .sum().multiply(0.1).divide(yearsCount(o)).rename("Evapotranspiration"))


def landSurfaceTemperature(o):
    a, b = dateRange(o)
    return (ee.ImageCollection("MODIS/061/MOD11A2").filterDate(a, b).select("LST_Day_1km")
            .mean().multiply(0.02).subtract(273.15).rename("Land surface temperature"))


def landCover(o):
    return ee.ImageCollection("ESA/WorldCover/v200").first().select("Map").rename("Land cover")


def vegetationGreenness(o):
    a, b = dateRange(o)
    return (ee.ImageCollection("MODIS/061/MOD13Q1").filterDate(a, b).select("NDVI")
            .mean().multiply(0.0001).rename("Vegetation greenness"))


def soilTexture(o):
    return (ee.Image("OpenLandMap/SOL/SOL_TEXTURE-CLASS_USDA-TT_M/v02")
            .select("b0").rename("Soil texture"))


def solarRadiation(o):
    a, b = dateRange(o)
    return (ee.ImageCollection("ECMWF/ERA5_LAND/MONTHLY_AGGR").filterDate(a, b)
            .select("surface_solar_radiation_downwards_sum").mean()
            .divide(3.6e6).rename("Solar radiation"))


def windSpeed(o):
    a, b = dateRange(o)

    def speed(img):
        return (img.select("u_component_of_wind_10m").pow(2)
                .add(img.select("v_component_of_wind_10m").pow(2)).sqrt().rename("Wind speed"))

    return (ee.ImageCollection("ECMWF/ERA5_LAND/MONTHLY_AGGR").filterDate(a, b)
            .map(speed).mean().rename("Wind speed"))


def surfaceWaterOccurrence(o):
    return (ee.Image("JRC/GSW1_4/GlobalSurfaceWater").select("occurrence")
            .unmask(0).rename("Surface water occurrence"))


def lineamentDensity(o):
    """APPROXIMATION from shaded relief. For real studies, upload mapped lineaments."""
    hill = ee.Terrain.hillshade(dem())
    edges = ee.Algorithms.CannyEdgeDetector(image=hill, threshold=80, sigma=1)
    return edges.unmask(0).reduceNeighborhood(
        reducer=ee.Reducer.mean(), kernel=ee.Kernel.circle(o["densityRadius"] * 2, "meters")
    ).rename("Lineament density")


BUILDERS = {
    "Elevation": elevation,
    "Slope": slope,
    "Aspect": aspect,
    "Curvature": curvature,
    "Topographic wetness index": wetnessIndex,
    "Flow accumulation": flowAccumulation,
    "Drainage density": drainageDensity,
    "Distance to streams": distanceToStreams,
    "Rainfall": rainfall,
    "Evapotranspiration": evapotranspiration,
    "Land surface temperature": landSurfaceTemperature,
    "Land cover": landCover,
    "Vegetation greenness": vegetationGreenness,
    "Soil texture": soilTexture,
    "Solar radiation": solarRadiation,
    "Wind speed": windSpeed,
    "Surface water occurrence": surfaceWaterOccurrence,
    "Lineament density": lineamentDensity,
}

layerNames = list(BUILDERS.keys())


def mergeOptions(options):
    out = dict(DEFAULTS)
    out.update(options or {})
    return out


def getLayer(name, region, options=None):
    """Build one layer, clipped to the study area."""
    if name not in BUILDERS:
        raise ValueError("Unknown layer: %s. Available layers: %s" % (name, ", ".join(layerNames)))
    return BUILDERS[name](mergeOptions(options)).clip(region)


def buildStack(names, region, options=None):
    """Build several layers into one multi-band image."""
    return ee.Image.cat([getLayer(n, region, options) for n in names])


def customLayer(image, bandName, region):
    """Add a layer you brought yourself (an uploaded asset or any Earth Engine image)."""
    return ee.Image(image).select([0]).rename(bandName).clip(region)
