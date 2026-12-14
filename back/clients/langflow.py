import requests

from ..config import LANGFLOW_API_KEY, LANGFLOW_BASE_URL


class LangflowClient:
    def __init__(self, base_url, api_key):
        self.base_url = base_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers["x-api-key"] = api_key

    def list_files(self):
        response = self.session.get(f"{self.base_url}/api/v2/files", timeout=60)
        response.raise_for_status()
        return response.json()

    def delete_file(self, file_id):
        response = self.session.delete(
            f"{self.base_url}/api/v2/files/{file_id}", timeout=30
        )
        response.raise_for_status()
        return response.json()

    def upload_file(self, filename, file, content_type):
        response = self.session.post(
            f"{self.base_url}/api/v2/files",
            files={"file": (filename, file, content_type)},
            timeout=60,
        )
        response.raise_for_status()
        return response.json()

    def run_flow(self, flow_id, input_value, tweaks=None, input_type="chat", output_type="chat", session_id=None):
        payload = {
            "output_type": output_type,
            "input_type": input_type,
            "input_value": input_value,
            "tweaks": tweaks or {},
        }
        
        if session_id:
            payload["session_id"] = session_id

        response = self.session.post(
            f"{self.base_url}/api/v1/run/{flow_id}",
            json=payload,
            timeout=120,
        )
        response.raise_for_status()
        return response.json()

    def knowledge_base_exists(self, name):
        response = self.session.get(
            f"{self.base_url}/api/v1/knowledge_bases/{name}", timeout=30
        )

        if response.status_code == 404:
            return False

        response.raise_for_status()
        return True

    def delete_knowledge_base(self, name):
        response = self.session.delete(
            f"{self.base_url}/api/v1/knowledge_bases/{name}", timeout=30
        )

        if response.status_code != 404:
            response.raise_for_status()

        return response.json()

    def create_knowledge_base(self, name):
        response = self.session.post(
            f"{self.base_url}/api/v1/knowledge_bases",
            json={"name": name, "embedding_provider": "OpenAI", "embedding_model": "text-embedding-3-small"},
            timeout=30,
        )
        response.raise_for_status()
        return response.json()

langflow_client = LangflowClient(LANGFLOW_BASE_URL, LANGFLOW_API_KEY or "")