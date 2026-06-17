"""
Toilet API routes.
"""
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session
from sqlalchemy import func, text
from typing import List

from ..core.database import get_db
from ..core.redis import get_cached, set_cached, check_rate_limit
from ..models.toilet import Toilet
from ..services.map_service import seed_database_from_external_source
from .schemas import ToiletResponse, SeedRequest, SeedResponse

router = APIRouter(prefix="/api/toilets", tags=["toilets"])


@router.get("", response_model=List[ToiletResponse])
def get_nearby_toilets(
    request: Request,
    lat: float = Query(None, ge=-90, le=90, description="Your latitude"),
    lon: float = Query(None, ge=-180, le=180, description="Your longitude"),
    radius: float = Query(5000, ge=100, le=50000, description="Search radius in meters"),
    bbox: str = Query(None, description="min_lat,min_lon,max_lat,max_lon"),
    db: Session = Depends(get_db),
):
    """
    Find toilets within a given radius (in meters) of a coordinate or inside a bounding box.
    Uses PostGIS spatial envelope index for bounding boxes, or geography ST_DWithin for coordinates.
    Results are cached in Redis for 5 minutes.
    """
    # Rate limiting
    client_ip = request.client.host if request.client else "unknown"
    if not check_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait.")

    # Determine query mode (BBox vs circular proximity)
    if bbox:
        try:
            min_lat, min_lon, max_lat, max_lon = map(float, bbox.split(","))
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid bbox format. Use min_lat,min_lon,max_lat,max_lon")

        # Cache key
        cache_key = f"toilets_bbox:{round(min_lat, 3)}:{round(min_lon, 3)}:{round(max_lat, 3)}:{round(max_lon, 3)}"
        cached = get_cached(cache_key)
        if cached:
            return cached

        # Calculate bounding box center for distance sorting
        center_lat = (min_lat + max_lat) / 2
        center_lon = (min_lon + max_lon) / 2

        results = db.execute(
            text("""
                SELECT
                    id, external_id, name, lat, lon, tags, wheelchair, fee, opening_hours,
                    ST_Distance(
                        geom::geography,
                        ST_MakePoint(:center_lon, :center_lat)::geography
                    ) AS distance_meters
                FROM toilets
                WHERE geom && ST_MakeEnvelope(:min_lon, :min_lat, :max_lon, :max_lat, 4326)
                ORDER BY distance_meters ASC
                LIMIT 100
            """),
            {
                "min_lon": min_lon,
                "min_lat": min_lat,
                "max_lon": max_lon,
                "max_lat": max_lat,
                "center_lon": center_lon,
                "center_lat": center_lat,
            },
        ).fetchall()

        # Auto-seed if 0 results
        if not results:
            bbox_str = f"{min_lat},{min_lon},{max_lat},{max_lon}"
            try:
                seed_database_from_external_source(db, bbox_str)
                results = db.execute(
                    text("""
                        SELECT
                            id, external_id, name, lat, lon, tags, wheelchair, fee, opening_hours,
                            ST_Distance(
                                geom::geography,
                                ST_MakePoint(:center_lon, :center_lat)::geography
                            ) AS distance_meters
                        FROM toilets
                        WHERE geom && ST_MakeEnvelope(:min_lon, :min_lat, :max_lon, :max_lat, 4326)
                        ORDER BY distance_meters ASC
                        LIMIT 100
                    """),
                    {
                        "min_lon": min_lon,
                        "min_lat": min_lat,
                        "max_lon": max_lon,
                        "max_lat": max_lat,
                        "center_lon": center_lon,
                        "center_lat": center_lat,
                    },
                ).fetchall()
            except Exception as e:
                logger.error(f"Auto-seeding bbox failed: {e}")

    else:
        if lat is None or lon is None:
            raise HTTPException(status_code=400, detail="Latitude and Longitude are required when bbox is not specified.")

        # Cache key: round lat/lon to 3 decimals (~111m precision) for cache efficiency
        cache_key = f"toilets:{round(lat, 3)}:{round(lon, 3)}:{int(radius)}"
        cached = get_cached(cache_key)
        if cached:
            return cached

        # PostGIS spatial query
        point_wkt = f"SRID=4326;POINT({lon} {lat})"

        results = db.execute(
            text("""
                SELECT
                    id, external_id, name, lat, lon, tags, wheelchair, fee, opening_hours,
                    ST_Distance(
                        geom::geography,
                        ST_GeomFromEWKT(:point)::geography
                    ) AS distance_meters
                FROM toilets
                WHERE ST_DWithin(
                    geom::geography,
                    ST_GeomFromEWKT(:point)::geography,
                    :radius
                )
                ORDER BY distance_meters ASC
                LIMIT 50
            """),
            {"point": point_wkt, "radius": radius},
        ).fetchall()

        # Auto-seed if 0 results
        if not results:
            delta = radius / 111320.0
            min_lat = lat - delta
            min_lon = lon - delta
            max_lat = lat + delta
            max_lon = lon + delta
            bbox_str = f"{min_lat},{min_lon},{max_lat},{max_lon}"
            try:
                seed_database_from_external_source(db, bbox_str)
                results = db.execute(
                    text("""
                        SELECT
                            id, external_id, name, lat, lon, tags, wheelchair, fee, opening_hours,
                            ST_Distance(
                                geom::geography,
                                ST_GeomFromEWKT(:point)::geography
                    ) AS distance_meters
                        FROM toilets
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_GeomFromEWKT(:point)::geography,
                            :radius
                        )
                        ORDER BY distance_meters ASC
                        LIMIT 50
                    """),
                    {"point": point_wkt, "radius": radius},
                ).fetchall()
            except Exception as e:
                logger.error(f"Auto-seeding lat/lon failed: {e}")

    toilets = [
        ToiletResponse(
            id=r.id,
            external_id=r.external_id,
            name=r.name,
            lat=r.lat,
            lon=r.lon,
            tags=r.tags,
            wheelchair=r.wheelchair,
            fee=r.fee,
            opening_hours=r.opening_hours,
            distance_meters=round(r.distance_meters, 1) if r.distance_meters else None,
        )
        for r in results
    ]

    # Cache for 5 minutes
    set_cached(cache_key, [t.model_dump() for t in toilets], ttl_seconds=300)

    return toilets


@router.post("/seed", response_model=SeedResponse)
def seed_toilets(body: SeedRequest, db: Session = Depends(get_db)):
    """
    Seed the database with restroom data from the public map API.
    Provide a bounding box (min_lat, min_lon, max_lat, max_lon).
    """
    bbox_str = f"{body.min_lat},{body.min_lon},{body.max_lat},{body.max_lon}"
    added = seed_database_from_external_source(db, bbox_str)
    return SeedResponse(message=f"Successfully seeded {added} toilets.", added_count=added)
