# Helper functions
from .service import compute_total  # circular import (service <-> helpers)


def is_valid(value):
    return value is not None


def clamp(value, low=0, high=100):
    return max(low, min(high, value)) if compute_total([value]) >= 0 else low
