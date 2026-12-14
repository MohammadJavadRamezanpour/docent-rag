import uuid
import requests

from fastapi import APIRouter, HTTPException, UploadFile, File
from ..services.sources import add_source, delete_source, RebuildFailed
from ..clients.langflow import langflow_client
from ..config import LANGFLOW_API_KEY
from ..schemas import MessageResponse, Source, DeleteSourceResponse

router = APIRouter()

@router.post("/upload_source", response_model=MessageResponse)
def upload_source(file: UploadFile = File(...)):
    if not LANGFLOW_API_KEY:
        raise HTTPException(status_code=503, detail="LANGFLOW_API_KEY is missing")

    try:
        add_source(file.filename, file.file, file.content_type or "text/plain")
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Could not upload file to Langflow: {str(error)}") from error
    
    return MessageResponse(status="success", message=f"File '{file.filename}' ingested successfully.")

@router.get("/sources", response_model=list[Source])
def load_sources():
    try:
        response = langflow_client.list_files()
        return response
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"{str(error)}") from error

@router.delete("/sources/{file_id}", response_model=DeleteSourceResponse)
def remove_source(file_id: uuid.UUID):
    try:
        delete_source(file_id)
    except RebuildFailed as error:
        raise HTTPException(502, "File deleted, but the knowledge base rebuild failed") from error
    except requests.HTTPError as error:
        if error.response is not None and error.response.status_code == 404:
            raise HTTPException(404, "Source file not found") from error
        raise HTTPException(502, "Langflow could not delete the file") from error
    except requests.RequestException as error:
        raise HTTPException(502, "Could not connect to Langflow") from error

    return {"status": "success", "file_id": file_id, "message": "File deleted and knowledge base rebuilt"}