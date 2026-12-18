"""Potential Mapping Framework for Google Earth Engine (Python version).

Same ideas as the JavaScript version in the gee folder:
layers, themes, prepare, methods, validate and framework.

Function names use camelCase so they match the JavaScript version line by line.
Quick start:

    import ee
    from potentialmapping import framework
    ee.Initialize(project='your-project')
    result = framework.run('Groundwater potential', region, methodNames=['AHP', 'Fuzzy overlay'])
"""

__version__ = "0.1.0"
