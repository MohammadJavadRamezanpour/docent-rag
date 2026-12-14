from ..config import KNOWLEDGE_BASE_NAME, LANGFLOW_INGEST_FLOW_ID
from ..clients.langflow import langflow_client
from .knowledge_base import ensure_knowledge_base


class RebuildFailed(Exception):
    def __init__(self, message="Rebuild failed"):
        self.message = message
        super().__init__(self.message)

def ingest(path, filename):
    return langflow_client.run_flow(
        LANGFLOW_INGEST_FLOW_ID,
        f"Ingest {filename}",
        tweaks={"File-YQJBf": {"path": [path]}},
        input_type="text",
        output_type="text",
    )

def add_source(filename, file, content_type):
    ensure_knowledge_base()
    result = langflow_client.upload_file(filename, file, content_type)
    ingest_response = ingest(result["path"], filename)
    return ingest_response

def rebuild_knowledge_base(knowledge_name):
    try:
        langflow_client.delete_knowledge_base(knowledge_name)
        langflow_client.create_knowledge_base(knowledge_name)

        for source in langflow_client.list_files():
            ingest(source['path'], source['name'])

    except Exception as e:
        raise RebuildFailed(f"Failed to rebuild knowledge base: {str(e)}") from e

def delete_source(file_id):
    delete_response = langflow_client.delete_file(file_id)
    rebuild_knowledge_base(KNOWLEDGE_BASE_NAME)

    return delete_response