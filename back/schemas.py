from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class ChatRequest(BaseModel):
    session_id: str | None = None
    query: str


class ChatResponse(BaseModel):
    status: str
    response: str


class MessageResponse(BaseModel):
    status: str
    message: str


class Source(BaseModel):
    id: UUID
    name: str
    path: str
    size: int
    created_at: datetime


class DeleteSourceResponse(BaseModel):
    status: str
    file_id: UUID
    message: str


class HealthResponse(BaseModel):
    status: str

class SearchRequest(BaseModel):
    query: str