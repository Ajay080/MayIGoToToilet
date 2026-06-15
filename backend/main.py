"""
ToiletNearMe — FastAPI Application Entry Point.

Architecture:
    main.py → mounts routers from api/
    core/   → config, database, redis
    models/ → SQLAlchemy ORM models
    services/ → business logic (Overpass extractor)
    api/    → route handlers + Pydantic schemas
"""
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .core.config import get_settings
from .core.database import engine, Base
from .api.routes import router as toilet_router
from .api.schemas import HealthResponse

settings = get_settings()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables on startup (PostGIS extension must exist)."""
    logger.info("Starting up — creating database tables...")
    try:
        Base.metadata.create_all(bind=engine)
        logger.info("Database tables ready.")
    except Exception as e:
        logger.error(f"Database connection failed: {e}")
        logger.warning("App will start but DB features won't work until DB is available.")
    yield
    logger.info("Shutting down...")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

# CORS — allow frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount routes
app.include_router(toilet_router)


@app.get("/", tags=["health"])
def root():
    return {"message": f"Welcome to {settings.APP_NAME}"}


@app.get("/health", response_model=HealthResponse, tags=["health"])
def health_check():
    """Check connectivity to database and Redis."""
    db_status = "unknown"
    redis_status = "unknown"

    # Check DB
    try:
        from .core.database import SessionLocal
        db = SessionLocal()
        db.execute("SELECT 1")
        db.close()
        db_status = "connected"
    except Exception:
        db_status = "disconnected"

    # Check Redis
    try:
        from .core.redis import redis_client
        redis_client.ping()
        redis_status = "connected"
    except Exception:
        redis_status = "disconnected"

    return HealthResponse(
        status="ok",
        database=db_status,
        redis=redis_status,
        version=settings.APP_VERSION,
    )
