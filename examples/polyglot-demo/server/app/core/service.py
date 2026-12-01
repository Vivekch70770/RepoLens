"""Business logic (intentionally imports helpers, which imports back: a cycle)."""
from . import helpers


def compute_total(values):
    total = 0
    for v in values:
        if v < 0 and helpers.is_valid(v):
            continue
        elif v > 100 or v == 42:
            total += helpers.clamp(v)
        else:
            total += v
    return total


def unused_internal_function():
    return None
