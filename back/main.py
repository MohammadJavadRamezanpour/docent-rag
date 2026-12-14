from fastapi import FastAPI, File, UploadFile, HTTPException
from pydantic import BaseModel
import requests
import os
import uuid
from pathlib import Path

LANGFLOW_API_KEY = os.getenv("LANGFLOW_API_KEY")
LANGFLOW_BASE_URL = os.getenv("LANGFLOW_BASE_URL", "http://localhost:7860").rstrip("/")
LANGFLOW_CHAT_FLOW_ID = os.getenv(
    "LANGFLOW_CHAT_FLOW_ID", "37a7cf83-3b99-4db4-9745-e87cf8fb7af7"
)
LANGFLOW_INGEST_FLOW_ID = os.getenv(
    "LANGFLOW_INGEST_FLOW_ID", "e7e18344-f391-4471-98c6-821716751d01"
)

app = FastAPI(
    title="My FastAPI Application",
    description="A simple FastAPI application",
    version="0.1.0"
)

class SearchRequest(BaseModel):
    query: str

def _reset_knowledge_base(knowledge_name):
    delete_response = requests.delete(
            f"{LANGFLOW_BASE_URL}/api/v1/knowledge_bases/{knowledge_name}",
            headers={"x-api-key": LANGFLOW_API_KEY},
            timeout=60,
        )

    print(f"Delete response json: {delete_response.json()}")
    print(f"Delete response status code: {delete_response.status_code}")

    if delete_response.status_code != 404:
        delete_response.raise_for_status()

    create_response = requests.post(
        f"{LANGFLOW_BASE_URL}/api/v1/knowledge_bases",
        headers={"x-api-key": LANGFLOW_API_KEY},
        json={"name": knowledge_name, "embedding_provider": "OpenAI", "embedding_model": "text-embedding-3-small"},
        timeout=60,
    )
    
    print(f"Create response json: {create_response.json()}")
    print(f"Create response status code: {create_response.status_code}")

    create_response.raise_for_status()

    return create_response.json()

def _reingest_all_sources():
    sources = load_sources()

    for source in sources:
        _ingest_source(source["path"], source["name"])

    return {"status": "success", "message": "All sources re-ingested successfully."}

def _upload_source(file):
    upload_response = requests.post(
            f"{LANGFLOW_BASE_URL}/api/v2/files",
            headers={"x-api-key": LANGFLOW_API_KEY},
            files={
                "file": (
                    file.filename,
                    file.file,
                    file.content_type or "text/plain",
                )
            },
            timeout=60,
        )

    print(f"Upload response json: {upload_response.json()}")
    print(f"Upload response status code: {upload_response.status_code}")

    upload_response.raise_for_status()

    return upload_response.json()["path"]

def _ingest_source(uploaded_path, filename):
    ingest_response = requests.post(
        f"{LANGFLOW_BASE_URL}/api/v1/run/{LANGFLOW_INGEST_FLOW_ID}",
        headers={
            "x-api-key": LANGFLOW_API_KEY,
            "Content-Type": "application/json",
        },
        json={
            "output_type": "text",
            "input_type": "text",
            "input_value": f"Ingest {filename}",
            "tweaks": {
                "File-YQJBf": {"path": [uploaded_path]}
            },
        },
        timeout=120,
    )

    print(f"Ingest response json: {ingest_response.json()}")
    print(f"Ingest response status code: {ingest_response.status_code}")
    ingest_response.raise_for_status()

    return {"status": "success", "message": f"File '{filename}' ingested successfully."}

@app.get("/health")
async def health_check():
    return {"status": "ok"}

@app.post("/chat")
async def chat_with_ai(request: SearchRequest):
    url = f"{LANGFLOW_BASE_URL}/api/v1/run/{LANGFLOW_CHAT_FLOW_ID}"

    # Request payload configuration
    payload = {
        "output_type": "chat",
        "input_type": "chat",
        "input_value": request.query
    }

    payload["session_id"] = str(uuid.uuid4())

    headers = {"x-api-key": LANGFLOW_API_KEY}

    try:
        # Send API request
        response = requests.request("POST", url, json=payload, headers=headers)
        response.raise_for_status()

        return {"status": "success", "response": response.json()["outputs"][0]["outputs"][0]["results"]["message"]["data"]["text"]}

    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/upload_source")
def upload_source(file: UploadFile = File(...)):
    if not LANGFLOW_API_KEY:
        raise HTTPException(status_code=503, detail="LANGFLOW_API_KEY is missing")

    uploaded_path = _upload_source(file)
    ingest_response = _ingest_source(uploaded_path, file.filename)

    return ingest_response

@app.get("/sources")
def load_sources():
    load_response = requests.get(
            f"{LANGFLOW_BASE_URL}/api/v2/files",
            headers={"x-api-key": LANGFLOW_API_KEY},
            timeout=60,
        )

    load_response.raise_for_status()

    return load_response.json()

@app.delete("/sources/{file_id}")
def delete_source(file_id: uuid.UUID):
    if not LANGFLOW_API_KEY:
        raise HTTPException(status_code=503, detail="LANGFLOW_API_KEY is missing")

    try:
        response = requests.delete(
            f"{LANGFLOW_BASE_URL}/api/v2/files/{file_id}",
            headers={"x-api-key": LANGFLOW_API_KEY},
            timeout=30,
        )
    except requests.RequestException as error:
        raise HTTPException(
            status_code=502,
            detail="Could not connect to Langflow",
        ) from error

    if response.status_code == 404:
        raise HTTPException(status_code=404, detail="Source file not found")

    if response.status_code in (401, 403):
        raise HTTPException(
            status_code=response.status_code,
            detail="Langflow rejected the API key",
        )

    if not response.ok:
        raise HTTPException(
            status_code=502,
            detail=f"Langflow could not delete the file ({response.status_code})",
        )

    try:
        _reset_knowledge_base("My_Knowledge")
        _reingest_all_sources()
    except Exception as error:
        raise HTTPException(status_code=502, detail="File deleted, but the knowledge base rebuild failed") from error

    return {
        "status": "success",
        "file_id": str(file_id),
        "message": "File deleted and knowledge base rebuilt",
    }
