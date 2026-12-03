# One container that builds the website and runs the API, which also serves the website.
FROM node:22-slim AS web
WORKDIR /srv/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /srv
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ backend/
COPY --from=web /srv/frontend/dist frontend/dist
ENV PORT=10000 CORS_ORIGINS=* ENVIRONMENT=production PYTHONUNBUFFERED=1
EXPOSE 10000
WORKDIR /srv/backend
CMD ["python", "run.py"]
