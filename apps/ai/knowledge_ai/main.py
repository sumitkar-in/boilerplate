import json
import logging
import os
import subprocess
from typing import Any, AsyncIterator

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse

from .graph import KnowledgeGraph, complete
from .mcp import ReadOnlyMcp
from .models import (
    ChatRequest,
    CompletionRequest,
    CompletionResponse,
    OcrRequest,
    OcrResponse,
    TenantIdentity,
    TenantSnapshot,
)
from .ocr import read_text
from .security import model_url, signing_key, verify_request
from .storage import TenantStore

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

async def authenticate(request: Request):
    if request.url.path != "/health" and not verify_request(
        request.method, request.url.path, request.headers, await request.body()
    ):
        raise HTTPException(status_code=401, detail="Service authentication required")


model_url()
signing_key()
app = FastAPI(title="Boilerplate Knowledge AI", version="0.2.0",
              dependencies=[Depends(authenticate)], docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": True}


@app.get("/v1/models")
async def list_models() -> dict[str, list[str]]:
    """Proxies Ollama's native model list so the frontend can offer a
    dropdown instead of a free-text model name field. Returns an empty
    list (not an error) when Ollama is unreachable — the chat model field
    just falls back to free text in that case."""
    base_url = model_url()
    try:
        async with httpx.AsyncClient(timeout=5.0, trust_env=False) as client:
            response = await client.get(f"{base_url}/api/tags")
            response.raise_for_status()
            payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("list_models: could not reach Ollama at %s: %s", base_url, exc)
        return {"models": []}
    names = [model["name"] for model in payload.get("models", [])]
    logger.info("list_models: found %d model(s) at %s", len(names), base_url)
    return {"models": names}


@app.post("/v1/chat")
def chat(payload: ChatRequest) -> dict[str, Any]:
    graph = KnowledgeGraph(TenantStore(payload.tenant, payload.snapshot))
    return graph.chat(payload.tenant, payload.message, payload.history, payload.model).model_dump()


@app.post("/v1/chat/stream")
async def chat_stream(payload: ChatRequest) -> StreamingResponse:
    graph = KnowledgeGraph(TenantStore(payload.tenant, payload.snapshot))
    async def event_source() -> AsyncIterator[str]:
        async for chunk in graph.chat_stream(payload.tenant, payload.message, payload.history, payload.model):
            yield f"data: {json.dumps(chunk.model_dump())}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/v1/complete")
def completion(payload: CompletionRequest) -> CompletionResponse:
    try:
        text, model = complete(
            payload.tenant, payload.system, payload.prompt, payload.format, payload.model
        )
    except Exception as exc:  # noqa: BLE001 - any model failure is the same answer to the caller
        logger.error("complete: tenant=%s failed: %s", payload.tenant.slug, exc)
        raise HTTPException(status_code=502, detail="The model service is unavailable") from None
    return CompletionResponse(text=text, model=model)


@app.post("/v1/ocr")
def ocr(payload: OcrRequest) -> OcrResponse:
    try:
        return OcrResponse(text=read_text(payload.image))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except (OSError, subprocess.SubprocessError) as exc:
        logger.error("ocr: tenant=%s failed: %s", payload.tenant.slug, type(exc).__name__)
        raise HTTPException(status_code=502, detail="The image could not be read") from None


@app.post("/mcp")
def mcp_endpoint(payload: dict[str, Any]) -> dict[str, Any]:
    try:
        tenant = TenantIdentity.model_validate(payload.get("tenant"))
        snapshot = TenantSnapshot.model_validate(payload.get("snapshot"))
    except ValueError:
        raise HTTPException(status_code=422, detail="Tenant and snapshot required") from None
    return ReadOnlyMcp(TenantStore(tenant, snapshot)).handle(payload)
