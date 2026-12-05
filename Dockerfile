# Combined production image: build the React SPA, then serve it from FastAPI.
# One image, one Azure Container App, same-origin API (no CORS, no URL wiring).

# ---- Stage 1: build the React frontend ----
FROM node:24-alpine AS frontend
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci
COPY frontend/ ./
# Same-origin API: the client falls back to "/api", so no VITE_API_BASE_URL is needed.
RUN npm run build

# ---- Stage 2: Python backend that also serves the built SPA ----
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    OTEL_PYTHON_FASTAPI_EXCLUDED_URLS="/(api/)?(showcase|share)/,/api/auth/callback"
WORKDIR /app

COPY backend/requirements.txt ./
RUN python -m pip install --no-cache-dir --upgrade pip==26.2.1 \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
# Bake the built SPA where FastAPI serves it (main.py looks in /app/static).
COPY --from=frontend /web/dist ./static

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
