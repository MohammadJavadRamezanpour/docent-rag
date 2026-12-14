from fastapi import FastAPI
from .routers import sources, chat, health

app = FastAPI(
    title="Source Chat API",
    description="Ask questions about your own documents.",
    version="0.1.0",
)

app.include_router(health.router, tags=["Health"])
app.include_router(sources.router, tags=["Sources"])
app.include_router(chat.router, tags=["Chat"])