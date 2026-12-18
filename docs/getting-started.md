# Getting started

You need a free Google Earth Engine account. Sign up at https://earthengine.google.com if you do not have one.

## Option A: the Code Editor (JavaScript)

1. Open https://code.earthengine.google.com.
2. In the left panel, click **New**, then **Repository**, and name it `potential-mapping`.
3. Inside it, create one script for each file in the `gee` folder. Use the same names without `.js`: `layers`, `themes`, `prepare`, `methods`, `validate`, `framework`, `app`, `example`. Paste in the code.
4. In every script, use **Find and replace** to change `YOUR_USERNAME` to your Earth Engine username.
5. Open `example` and press **Run**. You should see maps for groundwater potential.
6. Open `app` and press **Run** to get the menus. Draw your study area, choose a theme, press **Run** in the panel.

**Tip:** start with a small study area (a few tens of kilometres across). Big areas take longer and may hit Earth Engine limits.

## Option B: Colab (Python)

1. Open `notebooks/potential-mapping-colab.ipynb` in Google Colab.
2. In the set-up cell, replace `YOUR-GOOGLE-CLOUD-PROJECT` with your project name.
3. Run the cells from top to bottom. The first run asks you to sign in to Earth Engine.
4. Change `THEME`, `REGION`, `METHODS` and `POINTS` in the settings cell to your own choices.

## Using your own known points

For Frequency Ratio, Shannon Entropy and Random Forest you need known points, such as springs, landslides or solar plants.

1. Put them in a table with a location for each point (a shapefile or CSV with longitude and latitude).
2. Upload it as an Earth Engine asset (Code Editor, **Assets**, **New**, **Table upload**).
3. Use the asset ID, for example `users/yourname/springs`, as the points.

The framework keeps 70 percent of the points to fit the methods and holds back 30 percent to test them.

## Using your own layers

If you have a layer that Earth Engine does not hold (such as mapped geology), upload it as an asset and add it to a run. See Example 4 in `gee/example.js`.

## If something fails

- **Dataset not found:** Earth Engine sometimes renames datasets. Update the ID in `layers.js` (and `layers.py`).
- **Computation timed out:** use a smaller area, or a larger `scale` such as 200 metres.
- **Known points needed:** you picked a data-driven method without giving points.
