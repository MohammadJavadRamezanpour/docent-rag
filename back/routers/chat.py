from fastapi import APIRouter, HTTPException
from ..schemas import ChatRequest, ChatResponse
from ..services.chat import ask

router = APIRouter()

@router.post("/chat", response_model=ChatResponse)
def chat_with_ai(request: ChatRequest):
    try:
        return {"status": "success", "response": ask(request.query, request.session_id)}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e