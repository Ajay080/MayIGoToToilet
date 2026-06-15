# MayIGoToToilet — Deployment Guide

This guide walks you through deploying the **MayIGoToToilet** application for free using cloud platforms.

---

## 💾 1. Database Setup (Supabase — Free Tier)

1. Sign up/log in at [supabase.com](https://supabase.com/).
2. Click **New Project** and select a name, database password, and your nearest geographic region.
3. Once the database is initialized, navigate to **Project Settings** → **Database**.
4. Under the **Connection String** section, choose **URI** and copy the link (looks like: `postgresql://postgres:[YOUR-PASSWORD]@db.[REF].supabase.co:5432/postgres`).
5. Ensure PostGIS is enabled. Run the following command in the Supabase SQL Editor if it is not:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   ```

---

## ⚡ 2. Cache Setup (Upstash Redis — Free Tier)

1. Sign up/log in at [upstash.com](https://upstash.com/).
2. Click **Create Database**.
3. Select a region close to your database/backend, and select **Redis**.
4. Once created, copy the **Redis URL** from the database dashboard (looks like: `redis://default:[PASSWORD]@host.upstash.io:6379`).

---

## 🖥️ 3. Backend Deployment (Render.com — Free Tier)

1. Push your codebase to a public or private GitHub repository.
2. Sign up/log in at [render.com](https://render.com/).
3. Click **New +** → **Web Service**.
4. Connect your GitHub repository.
5. Fill out the service details:
   - **Name**: `may-i-go-to-toilet-backend`
   - **Environment**: `Python`
   - **Root Directory**: `backend`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
6. Click **Advanced** and add the following Environment Variables:
   - `DATABASE_URL`: *(Your Supabase Connection URI)*
   - `REDIS_URL`: *(Your Upstash Redis URL)*
   - `CORS_ORIGINS`: `["https://your-frontend-domain.vercel.app"]` (Replace with your actual Vercel domain once deployed)
7. Click **Create Web Service**.

---

## 🌐 4. Frontend Deployment (Vercel — Free Tier)

1. Sign up/log in at [vercel.com](https://vercel.com/).
2. Click **Add New** → **Project**.
3. Import your GitHub repository.
4. Configure the project:
   - **Root Directory**: `frontend`
   - **Build & Development Settings**: Keep defaults (Vite is detected automatically).
   - **Environment Variables**: Add:
     - Name: `VITE_API_URL`
     - Value: `https://may-i-go-to-toilet-backend.onrender.com` (Your Render backend URL)
5. Click **Deploy**.
6. Copy the assigned Vercel URL (e.g. `https://may-i-go-to-toilet.vercel.app`) and update the `CORS_ORIGINS` environment variable in your Render backend settings so your browser doesn't block API requests.
