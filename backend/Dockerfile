FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && pip install --no-cache-dir -r requirements.txt
COPY . .
# Don't run as root inside the container.
RUN useradd --create-home --uid 10001 studymate && chown -R studymate /app
USER studymate
EXPOSE 8000
# Migrations run on every start (they're no-ops when up to date). One worker: the rate
# limiter is in-process; move it to Redis before adding workers or replicas.
# --proxy-headers makes rate limits see the student's IP rather than nginx's; only the
# nginx container can reach this port, so trusting forwarded headers is safe here.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips='*'"]
