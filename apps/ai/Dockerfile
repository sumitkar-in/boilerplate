FROM python:3.14-slim

WORKDIR /app

# Dependencies come from the hash-locked file, so two builds of the same commit install the same packages.
# Regenerate it with apps/ai/README.md's "Update the lock" steps.
COPY apps/ai/requirements.lock /app/requirements.lock
RUN pip install --no-cache-dir --require-hashes -r requirements.lock

COPY apps/ai /app
# pip is removed once everything is installed. Its vendored copy of pkg_resources (setuptools 70.3.0) is what
# Trivy reports as CVE-2025-47273; the vulnerable PackageIndex code is not in it, and nothing needs pip at run time.
RUN pip install --no-cache-dir --no-deps . \
    && pip uninstall -y pip \
    && groupadd --system appuser \
    && useradd --system --gid appuser --home-dir /app --no-create-home appuser \
    && chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

CMD ["uvicorn", "knowledge_ai.main:app", "--host", "0.0.0.0", "--port", "8000"]
