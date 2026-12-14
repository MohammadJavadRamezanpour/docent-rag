"""The HTTP API: status codes, response shapes and error messages.

These go through the real routers and services; only Langflow is faked.
"""

import uuid

import requests

from back.tests.helpers import chat_result, http_error


# ---------- health ----------


def test_health_returns_ok(api):
    response = api.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


# ---------- chat ----------


def test_chat_returns_the_answer(api, fake_langflow):
    fake_langflow.run_flow_result = chat_result("I don't know.")

    response = api.post("/chat", json={"query": "What is the code word?"})

    assert response.status_code == 200
    assert response.json() == {"status": "success", "response": "I don't know."}


def test_chat_passes_the_session_id_to_langflow(api, fake_langflow):
    fake_langflow.run_flow_result = chat_result("ok")

    api.post("/chat", json={"query": "Hello", "session_id": "conversation-1"})

    [(_, kwargs)] = fake_langflow.calls_to("run_flow")
    assert kwargs["session_id"] == "conversation-1"


def test_chat_works_on_a_fresh_install(api, fake_langflow):
    fake_langflow.knowledge_bases.clear()
    fake_langflow.run_flow_result = chat_result("I don't know.")

    response = api.post("/chat", json={"query": "Hello"})

    assert response.status_code == 200
    assert "create_knowledge_base" in fake_langflow.call_names()


def test_chat_returns_502_when_langflow_fails(api, fake_langflow):
    fake_langflow.fail("run_flow", requests.ConnectionError("Langflow is down"))

    response = api.post("/chat", json={"query": "Hello"})

    assert response.status_code == 502
    assert "Langflow is down" in response.json()["detail"]


def test_chat_rejects_a_request_without_a_question(api):
    response = api.post("/chat", json={})

    assert response.status_code == 422


# ---------- list sources ----------


def test_list_sources_returns_only_public_fields(api, fake_langflow):
    fake_langflow.files = [
        {
            "id": "11bffe4d-1b85-4e30-8309-2d4e8a17d297",
            "name": "handbook",
            "path": "user-1/handbook.txt",
            "size": 1142,
            "created_at": "2026-12-13T12:38:16.777640Z",
            "user_id": "d4a67cd5-fd84-4d96-a47a-1861b26f8128",
            "provider": None,
        }
    ]

    response = api.get("/sources")

    assert response.status_code == 200
    [source] = response.json()
    assert set(source) == {"id", "name", "path", "size", "created_at"}
    assert source["name"] == "handbook"


def test_list_sources_returns_502_when_langflow_fails(api, fake_langflow):
    fake_langflow.fail("list_files", http_error(500))

    response = api.get("/sources")

    assert response.status_code == 502


# ---------- upload ----------


def test_upload_ingests_the_file(api, fake_langflow):
    response = api.post(
        "/upload_source",
        files={"file": ("notes.txt", b"The code word is marmalade-42.", "text/plain")},
    )

    assert response.status_code == 200
    assert response.json() == {
        "status": "success",
        "message": "File 'notes.txt' ingested successfully.",
    }
    assert fake_langflow.call_names() == ["knowledge_base_exists", "upload_file", "run_flow"]


def test_upload_returns_502_when_ingest_fails(api, fake_langflow):
    fake_langflow.fail("run_flow", http_error(500))

    response = api.post("/upload_source", files={"file": ("notes.txt", b"hi", "text/plain")})

    assert response.status_code == 502


def test_upload_returns_503_without_an_api_key(api, monkeypatch):
    monkeypatch.setattr("back.routers.sources.LANGFLOW_API_KEY", None)

    response = api.post("/upload_source", files={"file": ("notes.txt", b"hi", "text/plain")})

    assert response.status_code == 503


# ---------- delete ----------


def test_delete_removes_the_file_and_rebuilds(api, fake_langflow):
    file_id = uuid.uuid4()

    response = api.delete(f"/sources/{file_id}")

    assert response.status_code == 200
    assert response.json() == {
        "status": "success",
        "file_id": str(file_id),
        "message": "File deleted and knowledge base rebuilt",
    }
    assert "create_knowledge_base" in fake_langflow.call_names()


def test_delete_returns_404_for_a_missing_file(api, fake_langflow):
    fake_langflow.fail("delete_file", http_error(404))

    response = api.delete(f"/sources/{uuid.uuid4()}")

    assert response.status_code == 404
    assert response.json()["detail"] == "Source file not found"


def test_delete_returns_502_when_the_rebuild_fails(api, fake_langflow):
    fake_langflow.fail("create_knowledge_base", http_error(500))

    response = api.delete(f"/sources/{uuid.uuid4()}")

    assert response.status_code == 502
    assert response.json()["detail"] == "File deleted, but the knowledge base rebuild failed"


def test_delete_returns_502_when_langflow_is_unreachable(api, fake_langflow):
    fake_langflow.fail("delete_file", requests.ConnectionError())

    response = api.delete(f"/sources/{uuid.uuid4()}")

    assert response.status_code == 502
    assert response.json()["detail"] == "Could not connect to Langflow"


def test_delete_rejects_an_id_that_is_not_a_uuid(api):
    response = api.delete("/sources/not-a-uuid")

    assert response.status_code == 422
