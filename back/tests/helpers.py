"""Test doubles and builders shared by the tests.

Nothing here talks to a real Langflow. `FakeLangflow` stands in for the
client: it records every call and can be told to fail, so tests can check
what the services ask Langflow to do and how the routers report errors.
"""

import requests

from back.config import KNOWLEDGE_BASE_NAME


def http_error(status_code: int) -> requests.HTTPError:
    """An HTTPError like the one `raise_for_status()` raises."""
    response = requests.Response()
    response.status_code = status_code
    return requests.HTTPError(f"{status_code} error", response=response)


def chat_result(text: str) -> dict:
    """The nested JSON the chat flow returns, holding one answer."""
    return {"outputs": [{"outputs": [{"results": {"message": {"data": {"text": text}}}}]}]}


class FakeLangflow:
    def __init__(self):
        self.files: list[dict] = []
        self.calls: list[tuple] = []
        self.failures: dict[str, Exception] = {}
        self.run_flow_result: dict = {}
        # Like a set-up installation; clear it to act like a fresh one.
        self.knowledge_bases: set[str] = {KNOWLEDGE_BASE_NAME}

    def fail(self, method: str, error: Exception) -> None:
        """Make the next calls to `method` raise `error`."""
        self.failures[method] = error

    def call_names(self) -> list[str]:
        return [call[0] for call in self.calls]

    def calls_to(self, method: str) -> list[tuple]:
        """The (args, kwargs) of every call to `method`, in order."""
        return [(args, kwargs) for name, args, kwargs in self.calls if name == method]

    def _record(self, method: str, *args, **kwargs) -> None:
        self.calls.append((method, args, kwargs))
        if method in self.failures:
            raise self.failures[method]

    def list_files(self):
        self._record("list_files")
        return list(self.files)

    def delete_file(self, file_id):
        self._record("delete_file", file_id)
        return {"message": "File deleted successfully"}

    def upload_file(self, filename, file, content_type):
        self._record("upload_file", filename, file, content_type)
        return {"id": "upload-id", "name": filename, "path": f"user-1/{filename}"}

    def run_flow(self, flow_id, input_value, **kwargs):
        self._record("run_flow", flow_id, input_value, **kwargs)
        return self.run_flow_result

    def knowledge_base_exists(self, name):
        self._record("knowledge_base_exists", name)
        return name in self.knowledge_bases

    def delete_knowledge_base(self, name):
        self._record("delete_knowledge_base", name)
        self.knowledge_bases.discard(name)
        return {}

    def create_knowledge_base(self, name):
        self._record("create_knowledge_base", name)
        self.knowledge_bases.add(name)
        return {"dir_name": name}
