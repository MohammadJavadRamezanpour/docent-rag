import uuid

from ..clients.langflow import langflow_client
from ..config import LANGFLOW_CHAT_FLOW_ID


def ask(question: str) -> str:
    result = langflow_client.run_flow(
        LANGFLOW_CHAT_FLOW_ID, question, session_id=str(uuid.uuid4())
    )
    return result["outputs"][0]["outputs"][0]["results"]["message"]["data"]["text"]