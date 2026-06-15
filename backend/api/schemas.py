"""
Pydantic schemas for API request/response validation.
"""
from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, Dict, Any, List
from datetime import datetime


# ─── Toilet Schemas ───────────────────────────────────────────────

class ToiletBase(BaseModel):
    external_id: str
    name: Optional[str] = None
    lat: float
    lon: float
    tags: Optional[Dict[str, Any]] = None
    wheelchair: Optional[bool] = None
    fee: Optional[bool] = None
    opening_hours: Optional[str] = None


class ToiletCreate(ToiletBase):
    pass


class ToiletResponse(ToiletBase):
    id: int
    distance_meters: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)


# ─── Request Schemas ──────────────────────────────────────────────

class NearbyRequest(BaseModel):
    lat: float = Field(..., ge=-90, le=90, description="Latitude")
    lon: float = Field(..., ge=-180, le=180, description="Longitude")
    radius: float = Field(5000, ge=100, le=50000, description="Search radius in meters")


class SeedRequest(BaseModel):
    min_lat: float = Field(..., ge=-90, le=90)
    min_lon: float = Field(..., ge=-180, le=180)
    max_lat: float = Field(..., ge=-90, le=90)
    max_lon: float = Field(..., ge=-180, le=180)


# ─── Response Schemas ─────────────────────────────────────────────

class SeedResponse(BaseModel):
    message: str
    added_count: int


class HealthResponse(BaseModel):
    status: str
    database: str
    redis: str
    version: str
