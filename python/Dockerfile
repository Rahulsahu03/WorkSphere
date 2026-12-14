# Multi-stage Dockerfile for WorkSphere FastAPI Analytics & AI Service (Assessment 09)
FROM python:3.12-slim AS builder
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

FROM python:3.12-slim AS runner
WORKDIR /app
ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app
RUN groupadd -r worksphere && useradd -r -g worksphere pyuser
COPY --from=builder /install /usr/local
COPY --chown=pyuser:worksphere . .
USER pyuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://localhost:{os.getenv(\"PORT\", \"8000\")}/health')" || exit 1
CMD ["sh", "-c", "uvicorn analytics_service.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
