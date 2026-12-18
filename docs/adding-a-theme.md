# Adding a theme

A new theme takes four steps. Both the Earth Engine app and the Python version pick it up automatically.

1. Open `tools/buildthemes.py`.
2. Add an entry to `THEMES`. For example, a theme for rainwater harvesting sites:

```python
"Rainwater harvesting sites": {
    "group": "Water",
    "description": "Where rainwater is best collected and stored.",
    "pointsHint": "Existing tanks or check dams",
    "layers": [
        layer("Rainfall", "higher", 8),
        layer("Slope", "lower", 7),
        layer("Soil texture", "categorical", 5, SOIL["infiltration"]),
        layer("Flow accumulation", "higher", 6),
        layer("Land cover", "categorical", 4, LANDCOVER["recharge"]),
    ],
},
```

3. Run `python tools/buildthemes.py`. This rewrites `gee/themes.js` and `python/potentialmapping/themes.json`.
4. Copy the new `themes.js` into your Earth Engine repository.

## What the three numbers mean

`layer(name, direction, importance, ratings)`

- **name:** one of the layer names in `layers.js`.
- **direction:** `higher` if higher values help potential, `lower` if lower values help, `categorical` if the layer is made of classes.
- **importance:** 1 (least) to 9 (most important).
- **ratings:** only for categorical layers. A table from class code to rating (1 to 5). Tables for land cover and soil texture are at the top of `buildthemes.py`.

## Adding a layer

1. Write a builder in `gee/layers.js` and in `python/potentialmapping/layers.py`. It must return one band, named exactly like the layer.
2. Add it to the `BUILDERS` list (and to `CATALOGUE` in `layers.js`).
3. Use its name in a theme.

Run `python -m pytest` afterwards. It checks that every theme only uses layers that exist.
