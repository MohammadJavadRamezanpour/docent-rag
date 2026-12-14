# Docent

*A docent is a guide who answers questions about a collection. Docent does the same for your documents.*

**Ask questions about your own documents and get answers grounded only in them.**

Upload a TXT, Markdown or PDF file, ask a question, and the assistant answers from what the file says. If the answer isn't in your sources, it says *"I don't know"* instead of guessing. Delete a file and the assistant forgets it.

Docent is a full-stack retrieval-augmented generation (RAG) app: a React and TypeScript frontend, a FastAPI backend, and Langflow running the retrieval and chat pipelines, all packaged with Docker Compose for development and production.

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Langflow](https://img.shields.io/badge/Langflow-1.14-7528FC)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/tests-45_passing-2EA043)

![Docent demo: a file is uploaded, a question and a follow-up about it are answered, the file is deleted, and the same question now gets "I don't know"](docs/demo.gif)

<sub>Upload a file, ask about it and follow up ("Does it print in colour?"), delete it, and ask again: the assistant no longer knows.</sub>

## Features

- **Grounded answers.** The assistant answers only from retrieved passages and says "I don't know" when they don't contain the answer.
- **Sources you control.** Upload by drag and drop or file picker; delete a file and its content leaves the knowledge base.
- **Follow-up questions.** Each conversation keeps its own memory, so "what about the second one?" works. "New chat" starts fresh.
- **Readable answers.** Lists, bold text and code in answers are rendered, with a copy button on each answer.
- **Clear feedback.** Live API status, upload and delete progress, distinct success and error messages, and a one-click retry for failed answers.
- **Works on phones.** On small screens the sources fold into a toggle and the chat keeps the full height.

## Screenshots

![A conversation with follow-up questions: a list of milestones, then "When is the second one?" and "Who leads it?" answered from memory](docs/screenshots/chat.png)

<p align="center"><sub>Follow-up questions like "When is the second one?" work because each conversation keeps its own memory.</sub></p>

<table>
  <tr>
    <td width="77%"><img src="docs/screenshots/empty-state.png" alt="The welcome screen with suggested questions"></td>
    <td width="23%"><img src="docs/screenshots/mobile.png" alt="The same conversation on a phone"></td>
  </tr>
  <tr>
    <td align="center"><sub>Welcome screen with starter questions</sub></td>
    <td align="center"><sub>Phone layout</sub></td>
  </tr>
</table>

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>React + TypeScript"] -->|"/api/*"| N["nginx<br/>static files + proxy"]
    N --> A["FastAPI<br/>routers → services → client"]
    A -->|"REST + API key"| L["Langflow 1.14<br/>chat and ingest flows"]
    L --> K[("Knowledge base<br/>My_Knowledge")]
    L -->|"embeddings + chat"| O["OpenAI<br/>text-embedding-3-small<br/>gpt-4o-mini"]
    L -.->|"production"| P[("PostgreSQL<br/>Langflow data")]
```

**Adding a source.** The browser posts the file to `POST /api/upload_source`. FastAPI stores it in Langflow's file storage, then runs the *Knowledge* flow, which reads the file, splits it into chunks, embeds them with `text-embedding-3-small` and writes them to the `My_Knowledge` knowledge base.

**Asking a question.** The browser posts the question and its conversation ID to `POST /api/chat`. FastAPI runs the *Chat* flow with that ID as the session. The flow retrieves the five most relevant chunks, and a `gpt-4o-mini` agent answers using only those chunks and the conversation so far.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, plain CSS, oxlint |
| Backend | Python 3.13, FastAPI, Pydantic, requests |
| AI pipelines | Langflow 1.14 flows, kept as JSON in [`langflow/flows/`](langflow/flows) |
| Models | OpenAI `text-embedding-3-small` (embeddings), `gpt-4o-mini` (answers) |
| Serving | nginx (static frontend and `/api` proxy), Uvicorn |
| Infrastructure | Docker Compose (development and production), PostgreSQL for Langflow in production |
| Testing | pytest, FastAPI TestClient |

## Quick start

You need Docker with Compose v2 and an OpenAI API key.

1. Clone the repository and create your environment file:

   ```bash
   git clone https://github.com/MohammadJavadRamezanpour/docent-rag.git
   ```
   ```bash
   cd docent-rag && cp .env.example .env
   ```

2. Open `.env` and set two values: `OPENAI_API_KEY`, and `LANGFLOW_API_KEY`, which can be any long random string, for example from `openssl rand -hex 32`.

3. Start the stack:

   ```bash
   docker compose up -d --build
   ```

4. Open **http://localhost:8080**, add a document and ask about it. On the first run Langflow needs about a minute to start, and the knowledge base is created automatically on the first upload or question.

The Langflow editor runs at **http://localhost:7860** if you want to look at or change the flows. Both ports are bound to `127.0.0.1` only.

## Running in production

[`compose.production.yaml`](compose.production.yaml) runs the same app with production settings:

- Langflow runs **headless**: backend only, no auto-login, a superuser password and secret key, and no published port, so only the API can reach it.
- The flows are **baked into the Langflow image** and imported on start, so a new server needs no manual setup in the Langflow UI.
- Langflow's own database (users, flows, file records) lives in **PostgreSQL** instead of SQLite.
- Every secret is **required**: Compose refuses to start and names the missing variable instead of running with an empty key.

```bash
cp .env.production.example .env.production
```
```bash
docker compose -p docent-prod -f compose.production.yaml --env-file .env.production up -d --build
```

`LANGFLOW_DATABASE_URL` must point to a host the container can reach. On Docker Desktop that means `host.docker.internal`, not `localhost`. The `-p` project name keeps production containers and volumes separate from the development stack.

## API

| Method | Path | What it does |
|---|---|---|
| `GET` | `/health` | Liveness check, used by the Docker health check |
| `GET` | `/sources` | Lists uploaded files: id, name, path, size and upload date |
| `POST` | `/upload_source` | Uploads a file (multipart) and ingests it into the knowledge base |
| `DELETE` | `/sources/{file_id}` | Deletes a file and rebuilds the knowledge base without it |
| `POST` | `/chat` | `{"query": "...", "session_id": "..."}` → `{"status": "success", "response": "..."}` |

Through nginx every path is prefixed with `/api`. Errors use standard status codes: `404` for a missing file, `422` for invalid input, `502` when Langflow fails, and `503` when the API key is not configured.

## Local development

Run Langflow in Docker, then the backend and frontend on your machine with hot reload:

```bash
docker compose up -d langflow
```
```bash
python3 -m venv .venv && .venv/bin/pip install -r back/requirements-dev.txt
```
```bash
set -a && source .env && set +a && .venv/bin/uvicorn back.main:app --reload
```
```bash
cd front && npm install && npm run dev
```

Vite serves the app on http://localhost:5173 and proxies `/api` to the backend on port 8000. Interactive API docs are at **http://localhost:8000/docs**.

## Project structure

```
.
├── back/                     FastAPI backend
│   ├── main.py               creates the app and includes the routers
│   ├── config.py             settings from environment variables
│   ├── schemas.py            Pydantic request and response models
│   ├── routers/              HTTP layer: chat, sources, health
│   ├── services/             rules: upload + ingest, delete + rebuild, ask
│   ├── clients/langflow.py   every HTTP call to Langflow
│   └── tests/                pytest suite with a fake Langflow client
├── front/                    React + TypeScript frontend, served by nginx
│   └── src/
│       ├── api.ts            typed calls to the backend
│       └── components/       sources panel, chat panel, answer formatting
├── langflow/
│   ├── flows/                chat.json and knowledge.json, exported flows
│   └── Dockerfile            production image with the flows built in
├── compose.yaml              development stack
└── compose.production.yaml   production stack
```

## Engineering decisions

### Making the assistant forget deleted files

Deleting a file from Langflow removed the file, but its chunks stayed in the knowledge base, so the assistant kept answering from it. Langflow 1.14 has no API to delete one file's chunks, and the chunks carry no file name to filter on. Deleting a source therefore **rebuilds the knowledge base**: it deletes and recreates `My_Knowledge`, then re-ingests every remaining file.

*Trade-off:* each delete re-embeds every remaining file, which is fine for a personal library but slow and costly for a large one. The UI blocks uploads during a rebuild so files can't be lost mid-way, and nginx allows up to 300 seconds for the request. The next step would be a vector store with per-file metadata, such as pgvector, so one file's chunks can be deleted directly.

### Three layers in the backend

The backend separates **routers** (HTTP: parse the request, map errors to status codes), **services** (the rules, as plain Python with no FastAPI imports) and a **client** (every request to Langflow). Services receive plain values instead of FastAPI's `UploadFile`, so they can be tested, or reused from a script, without a web request. Replacing Langflow would only touch the client.

Routes that call Langflow are plain `def`, not `async def`. `requests` blocks while it waits, so inside `async def` one slow answer would stall every other request, health checks included. A plain `def` runs in FastAPI's thread pool instead.

### Conversation memory without mixing users

Each question used to get a fresh session ID, so the assistant forgot the previous turn. A single shared ID would have mixed every user's history together. The browser now creates one ID per conversation, keeps it with the saved messages so a page reload doesn't lose context, and sends it with every question. "New chat" creates a new ID.

### Flows as code

The Langflow flows are exported to JSON in the repository and imported on every start through `LANGFLOW_LOAD_FLOWS_PATH`. Development mounts them, and production bakes them into the image. Langflow validates API keys against an environment variable (`LANGFLOW_API_KEY_SOURCE=env`), so the API and Langflow share one secret and nobody has to create keys in the Langflow UI. The API also creates the `My_Knowledge` knowledge base the first time an upload or question needs it. If two requests race to create it, Langflow's `409 Conflict` is treated as success. A new installation needs no manual steps.

### Safe defaults

- Response models filter what the API returns. `/sources` drops Langflow's internal `user_id` before it reaches the browser.
- Upload checks run in the browser before sending: TXT, MD or PDF only, not empty, at most 50 MB, matching nginx's `client_max_body_size`.
- In production Langflow publishes no port, and the web container waits for the API health check before starting.

## Testing

```bash
.venv/bin/python -m pytest -v
```

45 tests cover all three backend layers and run in well under a second, with no Langflow, network or API keys needed:

- **Client:** the URL, headers and body of each request; a missing knowledge base is detected on lookup and ignored on delete; server errors raise.
- **Services:** upload ingests the path Langflow returned; a rebuild deletes, recreates and re-ingests every file; failures become `RebuildFailed`; a missing file never triggers a rebuild; a fresh install creates the knowledge base before the first upload or question; chat keeps or creates a session ID.
- **API:** response shapes and status codes for every endpoint, including `404`, `422`, `502` and `503`.

A `FakeLangflow` test double ([`back/tests/helpers.py`](back/tests/helpers.py)) replaces the real client. It records every call and can be told to fail, so the router tests run the real routers and services end to end.

## Limitations and next steps

- **Citations:** show which passage each answer came from, so users can check it.
- **Web pages as sources**, alongside files.
- **Per-file deletion** with pgvector, so a delete doesn't re-embed every file.
- **Evaluation:** a script with sample questions and expected passages to measure answer quality.
- **CI:** run the tests and the frontend build on every push.
- **Accounts:** the app currently has a single shared library of sources, with no user accounts.
- **Deleting doesn't reach open conversations:** a deleted file leaves the knowledge base, but a conversation that already discussed it still remembers those answers. Start a new chat after deleting a file.
