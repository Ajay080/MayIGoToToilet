# MayIGoToToilet — Application Logic

This document explains the end-to-end logic flow of the MayIGoToToilet application.

---

## 1. High-Level Architecture

```
┌──────────────┐     HTTP/REST      ┌─────────────────┐     SQL/PostGIS      ┌──────────────┐
│   Frontend   │ ◄──────────────► │   Backend API   │ ◄────────────────► │  PostgreSQL   │
│  (React/TS)  │                    │   (FastAPI)     │                      │  + PostGIS    │
│  Leaflet Map │                    │                 │ ◄──── cache ──────► │    Redis      │
└──────┬───────┘                    └────────┬────────┘                      └──────────────┘
       │                                     │
       │  (fallback if backend offline)      │ HTTP
       │                                     ▼
       └──────────────────────────► ┌─────────────────┐
                                    │  Map Data API   │
                                    │ (External Map)  │
                                    └─────────────────┘
```

### Key Design Decisions
- **Fallback-first**: The frontend can work _without_ the backend by querying the public map data API directly. This means the app is functional even before you deploy the backend.
- **Cache layer**: Redis caches spatial query results for 5 minutes, keyed by rounded lat/lon grid cells. This prevents hammering the database for nearby requests.
- **Rate limiting**: Redis-based sliding window rate limiter (60 requests/minute per IP).

---

## 2. Data Flow

### 2.1 User Opens App
1. Browser loads the React SPA.
2. `useGeolocation` hook calls `navigator.geolocation.getCurrentPosition()`.
3. User grants location permission → receives `(lat, lon)`.
4. Map pans to user location with `flyTo()` animation.

### 2.2 Fetching Nearby Toilets
1. Position change triggers `fetchNearbyToilets(lat, lon, radius=5000)`.
2. **Primary path**: Axios calls `GET /api/toilets?lat=X&lon=Y&radius=5000`.
   - Backend checks Redis cache (key: `toilets:{rounded_lat}:{rounded_lon}:{radius}`).
   - Cache HIT → return cached JSON immediately.
   - Cache MISS → execute PostGIS spatial query:
     ```sql
     SELECT *, ST_Distance(geom::geography, point::geography) AS distance_meters
     FROM toilets
     WHERE ST_DWithin(geom::geography, point::geography, 5000)
     ORDER BY distance_meters ASC
     LIMIT 50
     ```
   - Results cached in Redis (TTL = 300s).
3. **Fallback path** (backend offline):
   - Frontend directly queries the public map database endpoint.
   - Constructs a bounding box from radius.
   - Parses elements, calculates Haversine distance client-side.
   - Sorts by distance.

### 2.3 Displaying Results
1. Toilets are rendered as custom indigo pin markers on the Leaflet map.
2. Sidebar displays a scrollable list of `ToiletCard` components.
3. Each card displays: name, distance, accessibility (wheelchair), fee (free/paid), gender badges, and opening hours.
4. Clicking a card slides open the **Toilet Detail Panel** (drawer) in the sidebar. This drawer displays:
   - Restroom badges (wheelchair accessibility, fee, opening hours, gender tags parsed from map data).
   - **Travel Mode Selector** (Walk, Cycle, Drive) to toggle travel profiles.
   - **Listing Verification**: A report form pointing to our backend report system where users can submit feedback.

### 2.4 Routing / Directions
1. User clicks "Get Directions" on a selected toilet card or inside the detail drawer.
2. `RoutingMachine` creates a Leaflet Routing Machine control.
3. Sends the route request to public routing servers based on the active **travel mode**:
   - 🚶 **Walk:** Queries foot-routing instance with profile `'foot'` (Green route path)
   - 🚴 **Cycle:** Queries bike-routing instance with profile `'bicycle'` (Orange route path)
   - 🚗 **Drive:** Queries car-routing instance with profile `'driving'` (Indigo route path)
4. Routing engine returns a polyline route.
5. The route is drawn on the map with a color representing the travel mode.
6. The `RouteInfoBar` overlay appears at the bottom, displaying total distance and travel duration for the active mode.
7. Switching the travel mode chip dynamically tear downs the current route control and redraws the new modal path.

---

## 3. Data Extraction (Public Map API)

### How the Toilet Data Extractor Works

The database is seeded using a public mapping service that provides structured data on infrastructure.

**Backend extractor** (`services/map_service.py`):
```python
# Query QL — fetches all toilet nodes in a bounding box
[out:json][timeout:60];
(
  node["amenity"="toilets"](south,west,north,east);
  node["amenity"="toilet"](south,west,north,east);
);
out body;
```

**Parsed fields per toilet**:
| Map Tag          | DB Column       | Purpose                         |
|------------------|-----------------|---------------------------------|
| `id`             | `external_id`   | Unique map feature ID           |
| `lat`, `lon`     | `lat`, `lon`, `geom` | Position + PostGIS geometry |
| `name`           | `name`          | Human-readable name             |
| `wheelchair`     | `wheelchair`    | Accessibility (yes/no)          |
| `fee`            | `fee`           | Whether payment is required     |
| `opening_hours`  | `opening_hours` | Operating hours                 |
| all tags         | `tags` (JSON)   | Full tag set for future use     |

**Seeding**: The `POST /api/toilets/seed` endpoint accepts a bounding box and downloads all toilet data for that area into PostgreSQL. Duplicates are skipped via `external_id` uniqueness.

---

## 4. Database Design

### Toilets Table
```sql
CREATE TABLE toilets (
    id              SERIAL PRIMARY KEY,
    external_id     VARCHAR UNIQUE NOT NULL,
    name            VARCHAR,
    lat             FLOAT NOT NULL,
    lon             FLOAT NOT NULL,
    geom            GEOMETRY(POINT, 4326),  -- PostGIS spatial column
    tags            JSONB,
    wheelchair      BOOLEAN,
    fee             BOOLEAN,
    opening_hours   VARCHAR,
    created_at      TIMESTAMPTZ DEFAULT now(),
    updated_at      TIMESTAMPTZ
);

-- Spatial index for fast proximity queries
CREATE INDEX idx_toilets_geom ON toilets USING GIST (geom);
```

### Why PostGIS?
- `ST_DWithin(geom::geography, point::geography, meters)` uses **real geodesic distance** (not Euclidean approximation).
- GIST index makes spatial queries O(log n) instead of O(n).
- Sorting by `ST_Distance` gives accurate "nearest first" results.

---

## 5. Redis Usage

| Feature            | Key Pattern                        | TTL    | Purpose                          |
|--------------------|------------------------------------|--------|----------------------------------|
| Query caching      | `toilets:{lat}:{lon}:{radius}`     | 300s   | Avoid repeated DB hits           |
| Rate limiting      | `ratelimit:{client_ip}`            | 60s    | 60 requests/minute per IP        |

Redis is **optional** — if it's down, the app degrades gracefully (no caching, no rate limiting).

---

## 6. Routing Engine

| Component           | Technology                          | Cost   | Profile Segment / Endpoint |
|---------------------|-------------------------------------|--------|----------------------------|
| Map tiles           | CARTO Voyager                       | Free   | -                          |
| Toilet data         | Public map data API                 | Free   | node["amenity"="toilets"]  |
| Walk routing        | Public route services (Foot)        | Free   | `routed-foot/route/v1/foot` |
| Cycle routing       | Public route services (Bicycle)     | Free   | `routed-bike/route/v1/bicycle` |
| Drive routing       | Public route services (Driving)     | Free   | `routed-car/route/v1/driving` |

Routing utilizes community-operated instances of public routing engines. For production, self-hosting a routing instance (using regional map extracts in Docker) is recommended to ensure high availability and remove dependency on public servers.

---

## 7. Frontend Architecture

```
frontend/src/
├── main.tsx                    # Entry point
├── App.tsx                     # Root component — map, detail drawer, routing states
├── App.css                     # All component styles (vanilla CSS, mode themes)
├── index.css                   # Resets
├── types.ts                    # Shared TypeScript interfaces
├── hooks/
│   └── useGeolocation.ts       # Browser Geolocation API hook
├── components/
│   ├── ToiletCard.tsx          # Individual toilet card with gender info
│   ├── RoutingMachine.tsx      # Multi-modal routing wrapper
│   └── RouteInfoBar.tsx        # Dynamic distance/time mode overlay bar
├── utils/
│   └── toiletHelpers.ts        # Parse gender tags and structured amenities
└── services/
    └── api.ts                  # Backend API client + fallback data fetcher
```

---

## 8. Security Considerations

- **CORS**: Restricted to allowed origins in production (configured via `CORS_ORIGINS` env var).
- **Rate Limiting**: Per-IP rate limiting via Redis prevents abuse.
- **Input Validation**: Pydantic schemas validate all API inputs (lat/lon bounds, radius limits).
- **No secrets in code**: All sensitive values come from `.env` file.
