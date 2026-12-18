"""AHP maths in plain Python (no Earth Engine needed), so it can be tested anywhere."""

RANDOM_INDEX = [0, 0, 0.58, 0.90, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49]


def saatyRound(x):
    """Round a ratio to the nearest value on Saaty's 1 to 9 scale (or its reciprocal)."""
    if x >= 1:
        return float(min(9, max(1, round(x))))
    return 1.0 / min(9, max(1, round(1.0 / x)))


def matrixFromImportance(importance):
    """Build a pairwise comparison matrix from importance scores (1 to 9)."""
    return [[saatyRound(a / b) for b in importance] for a in importance]


def ahpWeights(matrix):
    """Turn a pairwise comparison matrix into weights and a consistency ratio."""
    n = len(matrix)
    colSums = [sum(matrix[i][j] for i in range(n)) for j in range(n)]
    weights = [sum(matrix[i][j] / colSums[j] for j in range(n)) / n for i in range(n)]
    lam = sum(sum(matrix[i][j] * weights[j] for j in range(n)) / weights[i] for i in range(n)) / n
    ci = (lam - n) / (n - 1) if n > 1 else 0.0
    ri = RANDOM_INDEX[min(n, 10) - 1]
    cr = ci / ri if ri > 0 else 0.0
    return {"weights": weights, "lambdaMax": lam, "consistencyIndex": ci, "consistencyRatio": cr}


def ahpFromSpecs(specs):
    """AHP weights for a list of layer specs, using their importance scores."""
    matrix = matrixFromImportance([s["importance"] for s in specs])
    result = ahpWeights(matrix)
    result["matrix"] = matrix
    return result
