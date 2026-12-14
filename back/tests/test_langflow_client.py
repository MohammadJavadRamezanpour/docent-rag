"""The Langflow client builds the right requests and handles status codes.

The client's HTTP session is replaced with a stub, so no request leaves
the test.
"""

import json

import pytest
import requests

from back.clients.langflow import LangflowClient


def make_response(status_code: int = 200, body=None) -> requests.Response:
    response = requests.Response()
    response.status_code = status_code
    response._content = json.dumps({} if body is None else body).encode()
    response.url = "http://langflow.test"
    return response


class StubSession:
    """Records each request and answers with a prepared response."""

    def __init__(self, response: requests.Response):
        self.response = response
        self.requests: list[tuple[str, str, dict]] = []

    def _send(self, method, url, **kwargs):
        self.requests.append((method, url, kwargs))
        return self.response

    def get(self, url, **kwargs):
        return self._send("GET", url, **kwargs)

    def post(self, url, **kwargs):
        return self._send("POST", url, **kwargs)

    def delete(self, url, **kwargs):
        return self._send("DELETE", url, **kwargs)


def client_with(response: requests.Response) -> tuple[LangflowClient, StubSession]:
    client = LangflowClient("http://langflow.test/", "secret-key")
    stub = StubSession(response)
    client.session = stub
    return client, stub


def test_sends_the_api_key_and_strips_the_trailing_slash():
    client = LangflowClient("http://langflow.test/", "secret-key")

    assert client.base_url == "http://langflow.test"
    assert client.session.headers["x-api-key"] == "secret-key"


def test_list_files_returns_the_parsed_json():
    client, stub = client_with(make_response(body=[{"name": "handbook"}]))

    assert client.list_files() == [{"name": "handbook"}]
    assert stub.requests[0][:2] == ("GET", "http://langflow.test/api/v2/files")


def test_errors_raise_http_error():
    client, _ = client_with(make_response(status_code=500))

    with pytest.raises(requests.HTTPError):
        client.list_files()


def test_upload_file_sends_a_multipart_file():
    client, stub = client_with(make_response(status_code=201, body={"path": "user-1/notes.txt"}))

    result = client.upload_file("notes.txt", b"hello", "text/plain")

    method, url, kwargs = stub.requests[0]
    assert (method, url) == ("POST", "http://langflow.test/api/v2/files")
    assert kwargs["files"] == {"file": ("notes.txt", b"hello", "text/plain")}
    assert result["path"] == "user-1/notes.txt"


def test_run_flow_sends_the_session_id_when_given():
    client, stub = client_with(make_response())

    client.run_flow("flow-1", "hello", session_id="conversation-1")

    method, url, kwargs = stub.requests[0]
    assert (method, url) == ("POST", "http://langflow.test/api/v1/run/flow-1")
    assert kwargs["json"] == {
        "output_type": "chat",
        "input_type": "chat",
        "input_value": "hello",
        "tweaks": {},
        "session_id": "conversation-1",
    }


def test_run_flow_leaves_out_the_session_id_when_missing():
    client, stub = client_with(make_response())

    client.run_flow("flow-1", "hello")

    assert "session_id" not in stub.requests[0][2]["json"]


def test_deleting_a_missing_knowledge_base_is_not_an_error():
    client, _ = client_with(make_response(status_code=404, body={"detail": "Not found"}))

    client.delete_knowledge_base("My_Knowledge")  # must not raise


def test_deleting_a_knowledge_base_raises_on_server_errors():
    client, _ = client_with(make_response(status_code=500))

    with pytest.raises(requests.HTTPError):
        client.delete_knowledge_base("My_Knowledge")


def test_create_knowledge_base_sets_the_embedding_model():
    client, stub = client_with(make_response(status_code=201))

    client.create_knowledge_base("My_Knowledge")

    method, url, kwargs = stub.requests[0]
    assert (method, url) == ("POST", "http://langflow.test/api/v1/knowledge_bases")
    assert kwargs["json"] == {
        "name": "My_Knowledge",
        "embedding_provider": "OpenAI",
        "embedding_model": "text-embedding-3-small",
    }


def test_knowledge_base_exists_when_langflow_finds_it():
    client, stub = client_with(make_response(body={"dir_name": "My_Knowledge"}))

    assert client.knowledge_base_exists("My_Knowledge") is True
    assert stub.requests[0][:2] == ("GET", "http://langflow.test/api/v1/knowledge_bases/My_Knowledge")


def test_knowledge_base_does_not_exist_on_404():
    client, _ = client_with(make_response(status_code=404))

    assert client.knowledge_base_exists("My_Knowledge") is False


def test_knowledge_base_exists_raises_on_server_errors():
    client, _ = client_with(make_response(status_code=500))

    with pytest.raises(requests.HTTPError):
        client.knowledge_base_exists("My_Knowledge")
