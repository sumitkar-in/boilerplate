import hashlib
import hmac
import json
import os
import secrets
import time
import unittest
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient


class CompleteTests(unittest.TestCase):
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
        self.body = json.dumps({
            "tenant": {"id": str(uuid.uuid4()), "slug": "demo", "schemaName": "tenant_demo"},
            "system": "Answer in JSON",
            "prompt": "Sales by month",
            "format": {"type": "object"},
        }).encode()

    def signed(self):
        stamp = str(time.time_ns() // 1_000_000)
        nonce = str(uuid.uuid4())
        data = f"knowledge-v1\nPOST\n/v1/complete\n{stamp}\n{nonce}\n".encode() + self.body
        return {
            "content-type": "application/json",
            "x-ai-time": stamp,
            "x-ai-nonce": nonce,
            "x-ai-signature": hmac.new(self.key, data, hashlib.sha256).hexdigest(),
        }

    def test_unsigned_is_refused(self):
        response = self.client.post("/v1/complete", content=self.body)
        self.assertEqual(response.status_code, 401)

    def test_returns_the_model_answer(self):
        with patch("knowledge_ai.main.complete", return_value=('{"a":1}', "m")) as model:
            response = self.client.post("/v1/complete", content=self.body, headers=self.signed())
        self.assertEqual(response.json(), {"text": '{"a":1}', "model": "m"})
        self.assertEqual(model.call_args.args[3], {"type": "object"})

    def test_model_failure_is_not_leaked(self):
        with patch("knowledge_ai.main.complete", side_effect=RuntimeError("secret host")):
            response = self.client.post("/v1/complete", content=self.body, headers=self.signed())
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("secret host", response.text)
