# Source-Grounded AI Chat

This app lets users add documents or web pages in a panel on the left and ask questions about them in a chat in the center. It uses LangFlow to find relevant passages and generate answers grounded in those sources, while showing citations so users can check where each answer came from. A FastAPI backend connects the interface to the AI workflow, and the app can be packaged with Docker for deployment.

## Suggested Technologies

- **Frontend:** React and TypeScript
- **Backend API:** Python and FastAPI
- **AI workflow:** LangFlow
- **Database and vector search:** PostgreSQL with pgvector
- **Document reading:** pypdf for PDFs and Beautiful Soup for web pages
- **Models:** an LLM API and an embedding model API
- **Evaluation:** a small Python script with sample questions and expected source passages
- **Deployment:** Docker Compose on a cloud server, with HTTPS
