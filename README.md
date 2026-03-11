# Runtime AI Studio — Agency Lead Intake Agent

A complete, production-ready AI sales qualification and intake agent built for **Runtime AI Studio**. This full-stack application uses Llama 3.3 70b (via Groq) to intelligently score buyer intent, serve relevant portfolio case studies from a retrieval knowledge base, and automatically schedule sales discovery calls once readiness conditions form.

## Watch The Demo!
*(Insert Demo GIF Here)*

## Architecture

- **Frontend**: Next.js 16 (App Router), React 19, Tailwind CSS v4, custom glassmorphism UI.
- **Backend**: FastAPI (Python 3.12), SQLite, SQLAlchemy.
- **LLM/Intent Engine**: Groq API (`llama-3.3-70b-versatile`) with structured JSON parsing.
- **RAG / KB**: Local `sentence-transformers/all-MiniLM-L6-v2` semantic search indexing.
- **Frontend:** Next.js 14 (App Router), TypeScript, Vanilla CSS (Premium Glassmorphism)

---

## 1. Backend Setup

The backend handles the SQLite database, semantic KB embedding, state tracking, and LLM calls.

```bash
cd backend

# Create virtual environment
python -m venv venv
venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Add your API key to .env
# GROQ_API_KEY=gsk_...
```

Run the API:
```bash
uvicorn app.main:app --reload --port 8000
```
On first startup, the database `sales_agent.db` will be created natively, and the Knowledge Base resources will be embedded and cached to `embeddings_cache.json`.

---

## 2. Frontend Setup

The frontend connects directly to the FastAPI backend.

```bash
cd frontend

# Install dependencies
npm install

# Run the dev server
npm run dev
```
Open [http://localhost:3000](http://localhost:3000)

---

## Anti-Gaming & Qualification Logic

Unlike simple chatbots, this agent protects your Calendly link using a two-layer controller check:
1. **LLM Signal Detection:** Groq analyzes the user's message contextually based on implied meaning, not keywords.
2. **Controller Enforcement:** The system enforces strict rules *regardless* of what the LLM thinks:
    - Must reach `Decision-Ready` state (Score $\ge$ 70)
    - Must have at least 3 conversation turns
    - Must have actively triggered at least 2 `Comparing` signals (pricing, features, alternatives)

If a user demands "Give me a demo link" on the first message, the system politely stays in the Exploring/Comparing state.
