# MayIGoToToilet — Commands Reference

All commands you need to develop, run, and deploy the application.

---

## 🖥️ Local Development

### Prerequisites
- **Node.js** >= 18
- **Python** >= 3.10
- **Docker** (for PostgreSQL + Redis)

---

### 1. Start Database & Redis (Docker)

```bash
# From the project root: /ToiletMap/
sudo docker compose up -d
```

This starts:
- **PostgreSQL 15 + PostGIS 3.3** on port `5432`
- **Redis 7** on port `6379`

```bash
# Check containers are running
sudo docker compose ps

# View logs
sudo docker compose logs -f

# Stop everything
sudo docker compose down

# Stop and remove data volumes
sudo docker compose down -v
```

---

### 2. Backend (FastAPI)

```bash
# Navigate to backend
cd backend

# Create virtual environment (first time only)
python3 -m venv venv

# Activate virtual environment
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy environment config (first time only)
cp .env.example .env

# Run the server (with auto-reload)
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

> **Note**: Run `uvicorn` from the **project root** (`/ToiletMap/`), not from inside `backend/`, because the package uses relative imports.

```bash
# From project root:
cd /path/to/ToiletMap
source backend/venv/bin/activate
uvicorn backend.main:app --reload
```

**API docs** will be available at:
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

---

### 3. Seed Toilet Data

Once the backend is running, seed your area with toilet data:

```bash
# Example: Seed Bangalore, India
curl -X POST "http://localhost:8000/api/toilets/seed" \
  -H "Content-Type: application/json" \
  -d '{"min_lat": 12.85, "min_lon": 77.45, "max_lat": 13.15, "max_lon": 77.75}'

# Example: Seed London, UK
curl -X POST "http://localhost:8000/api/toilets/seed" \
  -H "Content-Type: application/json" \
  -d '{"min_lat": 51.40, "min_lon": -0.20, "max_lat": 51.60, "max_lon": 0.05}'

# Example: Seed New York City, USA
curl -X POST "http://localhost:8000/api/toilets/seed" \
  -H "Content-Type: application/json" \
  -d '{"min_lat": 40.60, "min_lon": -74.05, "max_lat": 40.90, "max_lon": -73.85}'
```

---

### 4. Frontend (React + Vite)

```bash
# Navigate to frontend
cd frontend

# Install dependencies (first time only)
npm install

# Start dev server
npm run dev
```

Frontend runs at: http://localhost:5173

```bash
# Build for production
npm run build

# Preview production build
npm run preview

# Run linter
npm run lint
```

---

### 5. Query the API

```bash
# Health check
curl http://localhost:8000/health

# Find toilets near a location (lat, lon, radius in meters)
curl "http://localhost:8000/api/toilets?lat=12.97&lon=77.59&radius=3000"

# Find toilets near London
curl "http://localhost:8000/api/toilets?lat=51.505&lon=-0.09&radius=5000"
```

---

## 🚀 Deployment

Please refer to [deployment.md](file:///home/ajay/Documents/personal/Projects/ToiletMap/deployment.md) for detailed deployment steps on Vercel, Render, Supabase, and Upstash.

---

## 📁 Project Structure

```
ToiletMap/
├── docker-compose.yml          # PostgreSQL + Redis for local dev
├── logic.md                    # Application logic documentation
├── command.md                  # This file — all commands
├── deployment.md               # Step-by-step deployment guide
│
├── backend/                    # FastAPI backend
│   ├── __init__.py
│   ├── main.py                 # App entry point, lifespan, CORS
│   ├── requirements.txt        # Python dependencies
│   ├── .env.example            # Environment variable template
│   ├── core/                   # Core infrastructure
│   │   ├── config.py           # settings (env vars)
│   │   ├── database.py         # SQLAlchemy engine + session
│   │   └── redis.py            # Redis client + caching + rate limit
│   ├── models/                 # Database models
│   │   └── toilet.py           # Toilet table (PostGIS)
│   ├── api/                    # API layer
│   │   ├── schemas.py          # Pydantic request/response models
│   │   └── routes.py           # Toilet endpoints
│   └── services/               # Business logic
│       └── map_service.py      # Map data fetcher & seeder
│
└── frontend/                   # React + TypeScript frontend
    ├── index.html              # HTML shell
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx            # React entry
        ├── App.tsx             # Root component
        ├── App.css             # Component styles
        ├── index.css           # Design tokens + resets
        ├── types.ts            # Shared TypeScript types
        ├── hooks/
        │   └── useGeolocation.ts
        ├── components/
        │   ├── ToiletCard.tsx
        │   ├── RoutingMachine.tsx
        │   └── RouteInfoBar.tsx
        ├── utils/
        │   └── toiletHelpers.ts
        └── services/
            └── api.ts          # API client + fallback seeder
```

---

## 🔧 Troubleshooting

| Problem | Solution |
|---------|----------|
| `docker: permission denied` | Run with `sudo` or add your user to the `docker` group |
| Backend can't connect to DB | Make sure Docker containers are running: `sudo docker compose ps` |
| Map API timeout | The API may be rate-limited. Wait a minute and try again. |
| Map tiles not loading | Check internet connection. CartoDB Voyager tiles require internet. |
| Frontend shows "No toilets found" | Make sure to seed data first using the seed API endpoint. |
| CORS error in browser | Ensure `CORS_ORIGINS` in `.env` includes your frontend URL. |
