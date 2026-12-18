"""Loads the theme recipes. They are written by tools/buildthemes.py into themes.json."""
import json
import pathlib

PATH = pathlib.Path(__file__).with_name("themes.json")


def fixLayer(spec):
    if "ratings" in spec:
        spec["ratings"] = {int(k): v for k, v in spec["ratings"].items()}
    return spec


def loadThemes():
    with open(PATH, encoding="utf-8") as f:
        data = json.load(f)
    for theme in data.values():
        if "layers" in theme:
            theme["layers"] = [fixLayer(s) for s in theme["layers"]]
        for sector in theme.get("sectors", {}).values():
            sector["layers"] = [fixLayer(s) for s in sector["layers"]]
    return data


THEMES = loadThemes()
themeNames = list(THEMES.keys())
