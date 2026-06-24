"""
Health endpoint — GET /health
"""

import logging
from fastapi import APIRouter, Request

logger = logging.getLogger("shadownet.health")

router = APIRouter()


@router.get("/health")
async def health_check(request: Request):
    """Return service health status including loaded model info."""
    classifier = request.app.state.classifier

    return {
        "status": "healthy" if classifier.is_loaded else "degraded",
        "service": "ShadowNet Traffic Analyzer",
        "model": classifier.info(),
    }
