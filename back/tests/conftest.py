"""Pytest fixtures: the fake Langflow client and a test API client."""

import pytest
from fastapi.testclient import TestClient

from back.main import app
from back.tests.helpers import FakeLangflow


@pytest.fixture
def fake_langflow(monkeypatch) -> FakeLangflow:
    """Swap the real client for a fake everywhere it is used."""
    fake = FakeLangflow()
    monkeypatch.setattr("back.services.sources.langflow_client", fake)
    monkeypatch.setattr("back.services.chat.langflow_client", fake)
    monkeypatch.setattr("back.services.knowledge_base.langflow_client", fake)
    monkeypatch.setattr("back.routers.sources.langflow_client", fake)
    return fake


@pytest.fixture
def api(monkeypatch, fake_langflow) -> TestClient:
    """The real FastAPI app, with only Langflow faked."""
    monkeypatch.setattr("back.routers.sources.LANGFLOW_API_KEY", "test-key")
    return TestClient(app)
