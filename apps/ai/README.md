# Knowledge AI

Tenant-scoped Python service for the knowledge bot. It uses LangGraph for a small retrieve-and-answer graph and Ollama for local models such as `gemma4`, `qwen3`, or any model installed in the local Ollama runtime.

## Endpoints

- `POST /v1/chat` — buffered: one JSON response with the full answer.
- `POST /v1/chat/stream` — Server-Sent Events: the answer streams token-by-token as `data: {"delta": "...", "done": false}` frames, ending with a `done: true` frame carrying `model`/`citations`, then `data: [DONE]`. The Nest API (`apps/api/src/modules/knowledge-bot`) proxies this at `POST /knowledge-bot/chat/stream`, and the web chat UI consumes it via `askKnowledgeBotStream` (`apps/web/src/modules/knowledge-bot/api`).
- `POST /v1/complete` — one completion with no knowledge sources, optionally held to a JSON schema. Retail uses it to turn a question into a report query and to word a sales summary (`apps/api/src/core/ai`). `qwen3:0.6b` often misreads such questions; a larger model such as `gemma2` did markedly better.
- `POST /v1/ocr` — the text of a base64 PNG or JPEG, read with `tesseract` (installed in the image; install it yourself when running outside Docker).
- `GET /v1/models` — proxies Ollama's own `GET /api/tags` and returns `{"models": [...]}`, the list of models pulled into the local Ollama runtime. Used to populate the chat model dropdown (`KnowledgeChatPanel`) and the tenant-admin default-model picker (Tenant settings → Integrations → **Default AI chat model**). Returns an empty list — not an error — if Ollama is unreachable, so the UI falls back to a free-text model field.

## Setting up Ollama locally

The knowledge bot needs a running [Ollama](https://ollama.com) instance to actually generate answers — without it, chat falls back to a canned "AI is disabled" message (or, if `AI_ENABLED=true` but Ollama is unreachable, a fast error frame instead of a real answer).

1. **Install Ollama** on the machine that will run it (usually your host machine, not inside Docker):
   ```bash
   # macOS
   brew install ollama
   # or download from https://ollama.com/download
   ```
   Start it (`ollama serve`, or just open the desktop app — it listens on `:11434` by default).

2. **Pull the default small model.** This boilerplate defaults to `qwen3:0.6b` — a ~0.6B-parameter model that runs comfortably on CPU with no GPU required, chosen specifically so the knowledge bot works out of the box on a laptop. Pull it once:
   ```bash
   ollama pull qwen3:0.6b
   ```
   Verify it's available: `curl http://localhost:11434/api/tags`.

3. **Approve the model destination.** Use a dedicated random 32-byte hex `AI_SIGNING_KEY` shared only by the API and Python service. Setup generates it for local development. Approve the exact HTTPS origin via `OLLAMA_ALLOWED_ORIGIN` and set `OLLAMA_BASE_URL` to the same origin. URLs with credentials, paths or query strings are rejected. For development on a single workstation only, the following configuration permits local HTTP.

   ```bash
   AI_ENV=development
   OLLAMA_BASE_URL=http://host.docker.internal:11434
   OLLAMA_ALLOWED_ORIGIN=http://host.docker.internal:11434
   OLLAMA_MODEL=qwen3:0.6b
   ```

   When both services run directly on the host, use `http://localhost:11434` for both origins. Export the configuration to the Python process when running outside Compose. The default environment requires HTTPS.

4. **Rebuild/restart the `ai` container** after changing `.env` (env vars are baked in at container start, not live-reloaded):
   ```bash
   docker compose -f infra/docker/docker-compose.yml --env-file .env up -d --build ai
   ```

### Using a larger model

The default `qwen3:0.6b` prioritizes speed and low resource usage over answer quality — expect it to occasionally misfollow instructions or give generic answers, especially with little tenant context. If you want better answers and have the hardware for it:

1. Pull the model you want, e.g. `ollama pull qwen3:8b` or `ollama pull llama3.1:8b`.
2. Check compatibility before switching:
   - **RAM**: roughly 1GB of RAM per billion parameters at 4-bit quantization (a 8B model needs ~6-8GB free) — check with `ollama ps` after a test run, or the model's page on [ollama.com/library](https://ollama.com/library) for the recommended minimum.
   - **Context length**: longer tenant context (many sources) needs a model with enough context window; check the model's `context_length` via `ollama show <model>`.
   - **Speed**: bigger models are meaningfully slower on CPU — test with a real chat before rolling it out broadly.
3. Set the new default either via `OLLAMA_MODEL` in `.env` (requires an `ai` container restart), or — without touching `.env` — as a **tenant setting**: Tenant settings → Integrations → **Default AI chat model**, which lists every model currently pulled into Ollama (via `GET /v1/models`) and lets each tenant admin pick their own default. Users can also override the model for a single conversation directly in the chat panel's model dropdown.

## Run locally

```bash
cd apps/ai
python -m venv .venv
. .venv/bin/activate
pip install -e .
uvicorn knowledge_ai.main:app --host 127.0.0.1 --port 8000
```

Set `AI_ENABLED=true` and `AI_SERVICE_URL=http://localhost:8000` for the Nest API.

## Service authentication and tenant data

Only the health check is public. The API signs the audience `knowledge-v1`, HTTP method, path, Unix millisecond timestamp, nonce UUID and exact body bytes joined with line feeds, using HMAC-SHA256. The API sends the hex signature and freshness fields in `X-AI-Signature`, `X-AI-Time` and `X-AI-Nonce`. Keep clocks synchronized. Nonces are retained for the acceptance window in a single process. Use shared replay protection before scaling beyond one worker. The Compose service has a dedicated network. Use HTTPS for external API-to-AI transport.

PostgreSQL is authoritative. Each chat request includes the verified tenant identity and its current snapshot of sources and enabled skills. No history or source metadata is included. Python holds that snapshot for the request only. The old source and skill mutation endpoints are retired. Read-only MCP now expects the signed tenant and snapshot at the top level, and verifies the tool tenant against the signed identity. Only trusted backend callers should receive the signing key.

Legacy JSON data is never mounted or read. Reconcile existing PostgreSQL data and any old AI volume by tenant ID before retiring the volume under the applicable retention policy. Do not reimport files by slug. In-flight requests, previously saved messages and external model logs have separate lifetimes.

Run `python -m unittest discover -s tests` from this directory after installing the dependencies. The tests use synthetic data and a mocked model.

## Update the lock

`requirements.lock` pins every dependency, with hashes, for the Python version the image uses. The image installs it with
`--require-hashes`. After changing `pyproject.toml`, regenerate it with the same Python version:

```bash
docker run --rm -v "$PWD:/work" -w /work python:3.14-slim sh -c \
  "pip install -q pip-tools && pip-compile --quiet --generate-hashes --strip-extras --allow-unsafe -o requirements.lock pyproject.toml"
```

Review the diff, run `python -m unittest discover -s tests`, and rebuild the image.

## Logging

The service logs to stdout at `INFO` level by default (chat/chat_stream start and completion, model resolution, `/v1/models` lookups). Set `LOG_LEVEL=DEBUG` (or `WARNING`/`ERROR`) in `.env` to change verbosity; view logs with `docker logs docker-ai-1 -f`. The Nest API side logs the same lifecycle events via its own `Logger` (`docker logs docker-api-1 -f`), which is usually the more useful place to look first since it also logs the local-fallback path and per-tenant timing.
