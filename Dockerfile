FROM node:22-slim AS frontend
WORKDIR /frontend
COPY app/frontend/package.json app/frontend/package-lock.json ./
RUN npm ci
COPY app/frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

RUN pip install --no-cache-dir torch==2.15.0 torchvision==0.29.2 \
        --index-url https://download.pytorch.org/whl/cpu
COPY app/backend/requirements.txt app/backend/requirements.txt
RUN pip install --no-cache-dir -r app/backend/requirements.txt

COPY src/preprocess.py src/models.py src/
COPY app/backend/main.py app/backend/
COPY models/final_mobilenet_v3_small.pt models/
COPY --from=frontend /frontend/dist app/frontend/dist

ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.backend.main:app --host 0.0.0.0 --port ${PORT}"]
