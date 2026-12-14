import hmac
import json
import os
import secrets
import time
import unittest
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient

from knowledge_ai.security import model_url
from knowledge_ai.models import TenantIdentity, TenantSnapshot
from knowledge_ai.storage import TenantStore


class SecurityTests(unittest.TestCase):
    def setUp(self):
        self.key = secrets.token_bytes(32)
        env = patch.dict(os.environ, {
            "AI_SIGNING_KEY": self.key.hex(),
            "OLLAMA_BASE_URL": "https://model.example",
            "OLLAMA_ALLOWED_ORIGIN": "https://model.example",
            "AI_ENV": "production",
        })
        env.start()
        self.addCleanup(env.stop)
        from knowledge_ai.main import app
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.tenant = {"id": str(uuid.uuid4()), "slug": "demo", "schemaName": "tenant_demo"}
        self.payload = {"tenant": self.tenant, "snapshot": {"sources": [], "skills": []},
                        "method": "tools/call", "params": {"name": "tenant_knowledge_sources",
                        "arguments": {"tenant": self.tenant}}}

    def signed(self, body, path="/mcp", age=0):
        stamp = str(time.time_ns() // 1_000_000 - age)
        nonce = str(uuid.uuid4())
        data = f"knowledge-v1\nPOST\n{path}\n{stamp}\n{nonce}\n".encode() + body
        return {"content-type": "application/json", "x-ai-time": stamp, "x-ai-nonce": nonce,
                "x-ai-signature": hmac.digest(self.key, data, "sha256").hex()}

    def test_authentication_and_replay(self):
        body = json.dumps(self.payload).encode()
        headers = self.signed(body)
        self.assertEqual(self.client.get("/health").status_code, 200)
        self.assertEqual(self.client.get("/v1/models").status_code, 401)
        self.assertEqual(self.client.post("/mcp", json=self.payload).status_code, 401)
        self.assertEqual(self.client.post("/mcp", content=body, headers=self.signed(body, age=120000)).status_code, 401)
        response = self.client.post("/mcp", content=body, headers=headers)
        self.assertIn("result", response.json())
        self.assertEqual(self.client.post("/mcp", content=body, headers=headers).status_code, 401)

    def test_tenant_and_route_are_bound_to_signature(self):
        body = json.dumps(self.payload).encode()
        headers = self.signed(body)
        self.tenant["id"] = str(uuid.uuid4())
        self.assertEqual(self.client.post("/mcp", content=json.dumps(self.payload), headers=headers).status_code, 401)
        self.assertEqual(self.client.post("/mcp", content=body, headers=self.signed(body, "/v1/chat")).status_code, 401)

    def test_same_slug_has_no_shared_state(self):
        original = TenantIdentity.model_validate(self.tenant)
        replacement = TenantIdentity.model_validate({**self.tenant, "id": str(uuid.uuid4())})
        snapshot = TenantSnapshot.model_validate({"sources": [{"id": "s", "name": "old", "kind": "text"}], "skills": []})
        old = TenantStore(original, snapshot)
        with self.assertRaises(ValueError):
            old.snapshot(replacement)
        clean = TenantStore(replacement, TenantSnapshot(sources=[], skills=[]))
        self.assertEqual(clean.search(replacement, "old"), [])

    def test_model_destination(self):
        self.assertEqual(model_url(), "https://model.example")
        for url in ["", "http://model.example", "https://user@model.example", "https://model.example/path"]:
            with patch.dict(os.environ, {"OLLAMA_BASE_URL": url, "OLLAMA_ALLOWED_ORIGIN": url}):
                with self.assertRaises(ValueError):
                    model_url()
        with patch.dict(os.environ, {"OLLAMA_BASE_URL": "https://other.example"}):
            with self.assertRaises(ValueError):
                model_url()

    def test_signed_chat_uses_current_snapshot_only(self):
        from knowledge_ai.models import ChatResponse
        body = json.dumps({**self.payload, "message": "hello"}).encode()
        with patch("knowledge_ai.main.KnowledgeGraph.chat", return_value=ChatResponse(answer="OK", model="test")):
            response = self.client.post("/v1/chat", content=body, headers=self.signed(body, "/v1/chat"))
            self.assertEqual(response.json()["answer"], "OK")
