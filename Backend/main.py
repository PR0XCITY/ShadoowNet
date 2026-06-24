"""
ShadowNet Backend — FastAPI Application Entry Point

Real-time network traffic classification platform.
Loads ML model on startup, exposes REST + WebSocket endpoints.

Start with:
    python -m uvicorn Backend.main:app --host 0.0.0.0 --port 8000 --reload
"""

import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from Backend.services.classifier import ClassifierService
from Backend.routers import health, upload, replay

# ── Logging ────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    datefmt="%H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger("shadownet")

# ── Paths ──────────────────────────────────────────────────────

PROJECT_ROOT = Path(__file__).resolve().parent.parent
UPLOAD_DIR = PROJECT_ROOT / "Backend" / "uploads"


# ── Lifespan ───────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown lifecycle."""
    logger.info("=" * 60)
    logger.info("  ShadowNet Backend starting")
    logger.info("=" * 60)

    # Ensure upload directory exists
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    app.state.upload_dir = UPLOAD_DIR

    # Load ML model
    classifier = ClassifierService()
    try:
        classifier.load()
        app.state.classifier = classifier
        logger.info("ML model ready - %d classes", len(classifier.classes))
    except Exception as exc:
        logger.error("Failed to load ML model: %s", exc)
        raise RuntimeError(f"Cannot start without ML model: {exc}") from exc

    logger.info("ShadowNet Backend ready on all endpoints")

    yield  # ── app is running ──

    logger.info("ShadowNet Backend shutting down gracefully")


# ── App ────────────────────────────────────────────────────────

app = FastAPI(
    title="ShadowNet Traffic Analyzer",
    description="Real-time network traffic classification with ML",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — allow frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(health.router, tags=["Health"])
app.include_router(upload.router, tags=["Upload"])
app.include_router(replay.router, tags=["Replay"])
