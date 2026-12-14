import uuid

from ..clients.langflow import langflow_client
from ..config import LANGFLOW_CHAT_FLOW_ID
from .knowledge_base import ensure_knowledge_base


def ask(question: str, session_id: str | None = None) -> str:
    ensure_knowledge_base()
    result = langflow_client.run_flow(
        LANGFLOW_CHAT_FLOW_ID, question, session_id=session_id or str(uuid.uuid4())
    )
    return result["outputs"][0]["outputs"][0]["results"]["message"]["data"]["text"]