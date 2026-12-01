from app.core.service import compute_total


def test_total():
    assert compute_total([1, 2, 3]) == 6
