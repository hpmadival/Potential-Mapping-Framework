"""Checks the AHP maths against a textbook example (no Earth Engine needed)."""
from potentialmapping import ahp


def test_two_layers():
    result = ahp.ahpWeights([[1, 3], [1 / 3, 1]])
    assert abs(result["weights"][0] - 0.75) < 1e-9
    assert abs(sum(result["weights"]) - 1) < 1e-9


def test_three_layers_textbook_example():
    matrix = [[1, 3, 5], [1 / 3, 1, 3], [1 / 5, 1 / 3, 1]]
    result = ahp.ahpWeights(matrix)
    assert abs(sum(result["weights"]) - 1) < 1e-9
    assert result["weights"][0] > result["weights"][1] > result["weights"][2]
    assert abs(result["weights"][0] - 0.637) < 0.02
    assert result["consistencyRatio"] < 0.1


def test_equal_importance_gives_equal_weights():
    result = ahp.ahpFromSpecs([{"importance": 5}, {"importance": 5}, {"importance": 5}])
    for w in result["weights"]:
        assert abs(w - 1 / 3) < 1e-9
    assert result["consistencyRatio"] < 1e-9


def test_matrix_is_reciprocal():
    m = ahp.matrixFromImportance([9, 4, 2, 7])
    for i in range(4):
        for j in range(4):
            assert abs(m[i][j] * m[j][i] - 1) < 1e-9
