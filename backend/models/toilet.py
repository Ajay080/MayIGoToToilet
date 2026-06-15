"""
SQLAlchemy model for toilet locations.
"""
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime
from sqlalchemy.types import JSON
from sqlalchemy.sql import func
from geoalchemy2 import Geometry
from ..core.database import Base


class Toilet(Base):
    __tablename__ = "toilets"

    id = Column(Integer, primary_key=True, index=True)
    external_id = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, index=True, nullable=True)
    lat = Column(Float, nullable=False)
    lon = Column(Float, nullable=False)
    geom = Column(Geometry(geometry_type="POINT", srid=4326), index=True)

    # Amenity details
    tags = Column(JSON, nullable=True)
    wheelchair = Column(Boolean, nullable=True)
    fee = Column(Boolean, nullable=True)
    opening_hours = Column(String, nullable=True)

    # Metadata
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
