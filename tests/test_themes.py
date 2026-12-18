"""Checks that every theme only uses layers that exist, and that recipes are complete."""
from potentialmapping import layers, themes


def allSpecs():
    for name, theme in themes.THEMES.items():
        if "sectors" in theme:
            for sector, recipe in theme["sectors"].items():
                for spec in recipe["layers"]:
                    yield name + "/" + sector, spec
        else:
            for spec in theme["layers"]:
                yield name, spec


def test_every_layer_exists():
    for where, spec in allSpecs():
        assert spec["name"] in layers.BUILDERS, where + " uses unknown layer " + spec["name"]


def test_specs_are_complete():
    for where, spec in allSpecs():
        assert spec["direction"] in ("higher", "lower", "categorical"), where
        assert 1 <= spec["importance"] <= 9, where
        if spec["direction"] == "categorical":
            assert spec["ratings"], where
            assert all(1 <= v <= 5 for v in spec["ratings"].values()), where
        else:
            assert "ratings" not in spec, where


def test_every_theme_has_description_and_group():
    for name, theme in themes.THEMES.items():
        assert theme["description"] and theme["group"], name


def test_nexus_has_three_sectors():
    assert set(themes.THEMES["Water energy food nexus"]["sectors"]) == {"Water", "Energy", "Food"}
