FROM python:3.14-slim

RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependencies come from the hash-locked file, so two builds of the same commit install the same packages.
# Regenerate it with apps/ai/README.md's "Update the lock" steps.
COPY apps/ai/requirements.lock /app/requirements.lock
RUN pip install --no-cache-dir --require-hashes -r requirements.lock

COPY apps/ai /app
# Build leftovers (build/ and *.egg-info) and pip itself are removed once everything is installed. A scanner reads
# metadata in them as an installed setuptools 70.3.0 (CVE-2025-47273, in a code path this service never has).
RUN pip install --no-cache-dir --no-deps . \
    && pip uninstall -y pip \
    && rm -rf /app/build /app/*.egg-info /usr/local/lib/python3.14/ensurepip/_bundled \
    && groupadd --system appuser \
    && useradd --system --gid appuser --home-dir /app --no-create-home appuser \
    && chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

CMD ["uvicorn", "knowledge_ai.main:app", "--host", "0.0.0.0", "--port", "8000"]
