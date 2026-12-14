import requests

from ..clients.langflow import langflow_client
from ..config import KNOWLEDGE_BASE_NAME


def ensure_knowledge_base(name=KNOWLEDGE_BASE_NAME):
    if langflow_client.knowledge_base_exists(name):
        return
    try:
        langflow_client.create_knowledge_base(name)
    except requests.HTTPError as error:
        if error.response is None or error.response.status_code != 409:
            raise
