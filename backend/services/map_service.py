"""
Map service — extracts toilet data from public datasets.
Free, accurate, no API key required.

How it works:
  1. Sends a query for nodes tagged amenity=toilets within a bounding box.
  2. Parses the JSON response to extract lat, lon, and relevant tags.
  3. Upserts records into PostgreSQL, creating PostGIS POINT geometries.
"""
import logging
import requests
from sqlalchemy.orm import Session
from sqlalchemy import text
from geoalchemy2.elements import WKTElement

from ..models.toilet import Toilet
from ..core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


def fetch_toilets_from_external_source(bbox_str: str) -> list[dict]:
    """
    Query the public map API for toilet nodes within a bounding box.

    Args:
        bbox_str: "south,west,north,east" (e.g. "12.9,77.5,13.1,77.7" for Bangalore)

    Returns:
        List of element dicts with id, lat, lon, tags.
    """
    query = f"""
    [out:json][timeout:60];
    (
      node["amenity"="toilets"]({bbox_str});
      node["amenity"="toilet"]({bbox_str});
    );
    out body;
    >;
    out skel qt;
    """
    try:
        response = requests.post(
            settings.MAP_DATA_API_URL,
            data={"data": query},
            headers={"User-Agent": "ToiletNearMeApp/1.0 (contact: admin@toiletmap.app)"},
            timeout=65,
        )
        response.raise_for_status()
        elements = response.json().get("elements", [])
        logger.info(f"External map service returned {len(elements)} elements for bbox {bbox_str}")
        return elements
    except requests.RequestException as e:
        logger.error(f"External map service API error: {e}")
        return []


def _parse_boolean_tag(tags: dict, key: str) -> bool | None:
    """Convert yes/no tag to Python bool or None."""
    val = tags.get(key)
    if val == "yes":
        return True
    if val == "no":
        return False
    return None


def seed_database_from_external_source(db: Session, bbox_str: str) -> int:
    """
    Fetch toilets from external public source and upsert into the database.

    Returns:
        Number of newly added toilets.
    """
    elements = fetch_toilets_from_external_source(bbox_str)
    added_count = 0

    for el in elements:
        if el.get("type") != "node":
            continue

        external_id = str(el.get("id"))
        lat = el.get("lat")
        lon = el.get("lon")

        if lat is None or lon is None:
            continue

        # Skip if already exists
        existing = db.query(Toilet).filter(Toilet.external_id == external_id).first()
        if existing:
            continue

        tags = el.get("tags", {})
        point_wkt = f"POINT({lon} {lat})"

        toilet = Toilet(
            external_id=external_id,
            name=tags.get("name"),
            lat=lat,
            lon=lon,
            geom=WKTElement(point_wkt, srid=4326),
            tags=tags,
            wheelchair=_parse_boolean_tag(tags, "wheelchair"),
            fee=_parse_boolean_tag(tags, "fee"),
            opening_hours=tags.get("opening_hours"),
        )
        db.add(toilet)
        added_count += 1

    db.commit()
    logger.info(f"Seeded {added_count} new toilets from external source")
    return added_count
