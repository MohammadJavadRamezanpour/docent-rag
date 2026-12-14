"""The services' rules, checked against a fake Langflow."""

import uuid

import pytest

from back.config import KNOWLEDGE_BASE_NAME, LANGFLOW_CHAT_FLOW_ID, LANGFLOW_INGEST_FLOW_ID
from back.services import chat, sources
from back.tests.helpers import chat_result, http_error


# ---------- sources ----------


def test_ingest_runs_the_ingest_flow_on_the_file(fake_langflow):
    sources.ingest("user-1/notes.txt", "notes.txt")

    assert fake_langflow.calls == [
        (
            "run_flow",
            (LANGFLOW_INGEST_FLOW_ID, "Ingest notes.txt"),
            {
                "tweaks": {"File-YQJBf": {"path": ["user-1/notes.txt"]}},
                "input_type": "text",
                "output_type": "text",
            },
        )
    ]


def test_add_source_ingests_the_path_langflow_returned(fake_langflow):
    sources.add_source("notes.txt", b"hello", "text/plain")

    assert fake_langflow.call_names() == ["upload_file", "run_flow"]
    tweaks = fake_langflow.calls[1][2]["tweaks"]
    assert tweaks == {"File-YQJBf": {"path": ["user-1/notes.txt"]}}


def test_rebuild_recreates_the_knowledge_base_and_reingests_every_file(fake_langflow):
    fake_langflow.files = [
        {"name": "handbook", "path": "user-1/handbook.txt"},
        {"name": "notes", "path": "user-1/notes.md"},
    ]

    sources.rebuild_knowledge_base(KNOWLEDGE_BASE_NAME)

    assert fake_langflow.call_names() == [
        "delete_knowledge_base",
        "create_knowledge_base",
        "list_files",
        "run_flow",
        "run_flow",
    ]
    ingested = [call[2]["tweaks"]["File-YQJBf"]["path"] for call in fake_langflow.calls[3:]]
    assert ingested == [["user-1/handbook.txt"], ["user-1/notes.md"]]


def test_rebuild_with_no_files_leaves_an_empty_knowledge_base(fake_langflow):
    sources.rebuild_knowledge_base(KNOWLEDGE_BASE_NAME)

    assert "run_flow" not in fake_langflow.call_names()
    assert "create_knowledge_base" in fake_langflow.call_names()


def test_rebuild_failures_become_rebuild_failed(fake_langflow):
    error = http_error(500)
    fake_langflow.fail("create_knowledge_base", error)

    with pytest.raises(sources.RebuildFailed) as raised:
        sources.rebuild_knowledge_base(KNOWLEDGE_BASE_NAME)

    assert raised.value.__cause__ is error


def test_delete_source_deletes_the_file_then_rebuilds(fake_langflow):
    file_id = uuid.uuid4()

    sources.delete_source(file_id)

    assert fake_langflow.calls[0] == ("delete_file", (file_id,), {})
    assert fake_langflow.call_names()[1:3] == ["delete_knowledge_base", "create_knowledge_base"]


def test_delete_source_does_not_rebuild_when_the_file_is_missing(fake_langflow):
    fake_langflow.fail("delete_file", http_error(404))

    with pytest.raises(Exception):
        sources.delete_source(uuid.uuid4())

    assert fake_langflow.call_names() == ["delete_file"]


# ---------- chat ----------


def test_ask_returns_the_answer_text(fake_langflow):
    fake_langflow.run_flow_result = chat_result("The code word is marmalade-42.")

    assert chat.ask("What is the code word?") == "The code word is marmalade-42."


def test_ask_uses_the_given_session_id(fake_langflow):
    fake_langflow.run_flow_result = chat_result("ok")

    chat.ask("Hello", session_id="conversation-1")

    flow_id, question = fake_langflow.calls[0][1]
    assert (flow_id, question) == (LANGFLOW_CHAT_FLOW_ID, "Hello")
    assert fake_langflow.calls[0][2]["session_id"] == "conversation-1"


def test_ask_without_a_session_id_starts_a_new_conversation_each_time(fake_langflow):
    fake_langflow.run_flow_result = chat_result("ok")

    chat.ask("Hello")
    chat.ask("Hello")

    first, second = (call[2]["session_id"] for call in fake_langflow.calls)
    assert first != second
    uuid.UUID(first)  # a real UUID, not an empty string
