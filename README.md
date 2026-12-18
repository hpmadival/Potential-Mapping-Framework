# Potential Mapping Framework

One framework to map the **potential** of almost anything, using layers that are already in Google Earth Engine.

Pick a theme (groundwater, springs, floods, landslides, solar sites, crops, the water energy food nexus and more), pick a study area, and the framework builds the layers, runs up to five methods, checks their accuracy and shows where the methods agree.

It comes in three forms that share the same logic:

| Form | Where | Best for |
|---|---|---|
| **GEE app** | `gee/app.js` | Quick maps with menus and buttons, easy to share |
| **GEE scripts** | `gee/` | Using the framework in your own Code Editor scripts |
| **Colab notebook and Python package** | `notebooks/` and `python/` | Research work, figures for papers, larger studies |

> **Status: version 0.1.0, first draft.** The code has passed syntax checks and the AHP tests, but it has not yet been run against live Earth Engine data. Test it on a small area first, and see [Known limits](#known-limits).

## What you can map

| Group | Themes |
|---|---|
| Water | Groundwater potential, Spring potential |
| Hazards | Flood susceptibility, Landslide susceptibility, Soil erosion risk |
| Energy | Solar farm suitability, Wind energy potential |
| Food and land | Crop suitability |
| Combined | Water energy food nexus (three sector maps plus a zone map) |

A theme is only a short recipe: which layers, which direction helps, and how important each one is. Adding a new theme takes a few lines. See [docs/adding-a-theme.md](docs/adding-a-theme.md).

## The five methods

| Method | Known points needed? | In simple words |
|---|---|---|
| AHP | No | You say how important each layer is. The maths turns that into weights and adds the layers up. |
| Fuzzy overlay | No | Each layer gives a score from 0 to 1. The scores are blended so one weak layer does not wipe out the rest. |
| Frequency Ratio | Yes | Checks how often known points fall in each class of each layer. |
| Shannon Entropy | Yes | Like Frequency Ratio, but layers that tell us more about where the points are count for more. |
| Random Forest | Yes | A machine learning model that learns the pattern from the known points. |

More detail is in [docs/methods.md](docs/methods.md).

## Quick start

### Option A: Earth Engine Code Editor

1. In the Code Editor, create a new repository called `potential-mapping`.
2. Copy each file from the `gee/` folder into it (same file names, without `.js`).
3. In every file, find and replace `YOUR_USERNAME` with your Earth Engine username.
4. Open `example` and press Run, or open `app` and press Run to get the menus.

### Option B: Google Colab

1. Open `notebooks/potential-mapping-colab.ipynb` in Colab.
2. Put your Google Cloud project name in the set-up cell.
3. Choose a theme and a study area, then run the cells from top to bottom.

Step by step help is in [docs/getting-started.md](docs/getting-started.md).

## How it works

1. **Layers** are built from Earth Engine datasets (`layers`).
2. **Prepare** puts every layer on a common scale (`prepare`).
3. **Methods** turn the layers into potential maps (`methods`).
4. **Validate** holds back test points, measures accuracy (AUC) and makes an agreement map (`validate`).
5. **Framework** runs steps 1 to 4 for a theme (`framework`).

## Folder map

```
Potential-Mapping-Framework/
  gee/              Earth Engine scripts and the app
  python/           Python package for Colab (same logic as gee/)
  notebooks/        Colab notebook
  docs/             Guides in plain English
  tools/            buildthemes.py writes the theme files for both versions
  tests/            Checks for the AHP maths and the theme recipes
```

## The 18 starter layers

Elevation, Slope, Aspect, Curvature, Topographic wetness index, Flow accumulation, Drainage density, Distance to streams, Rainfall, Evapotranspiration, Land surface temperature, Land cover, Vegetation greenness, Soil texture, Solar radiation, Wind speed, Surface water occurrence and Lineament density.

You can add your own layers (such as mapped geology) for any run. See `extraLayers` in `gee/example.js`.

## Known limits

- **Not every layer exists in Earth Engine.** Geology, soil depth, roads and the power grid are missing, so upload your own for serious studies.
- **Lineament density and drainage density are approximations** made from the elevation data.
- **Solar radiation and wind speed come from a coarse grid** (about 11 km), so they vary little across a small study area.
- **Expert-based maps are judgement, not proof.** AHP and fuzzy overlay depend on the importance scores. Only methods tested against known points can be checked for accuracy.
- **Random points stand in for "no point here".** These pseudo-absences can land on places that do matter, which lowers accuracy a little.
- **The nexus theme uses expert-based methods only**, because there are no obvious known points for it.
- **Earth Engine dataset names change over time.** If a layer fails, update its dataset ID in `layers.js` and `layers.py`.

## Credit and licence

Made by Harshit Prakash Madival, NITK Surathkal. Released under the MIT licence (see `LICENSE`). If you use it in your work, please cite it using `CITATION.cff`.
