"""HTTP routes."""
import json
from fastapi import APIRouter

from ..core import config
from ..core.service import compute_total

router = APIRouter()


@router.get("/total")
def total(values: str = "") -> dict:
    """Return the sum of comma separated values."""
    nums = [int(v) for v in values.split(",") if v.strip()]
    return {"total": compute_total(nums), "app": config.APP_NAME, "raw": json.dumps(nums)}
