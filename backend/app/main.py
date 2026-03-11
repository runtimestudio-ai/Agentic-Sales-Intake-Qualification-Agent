"""
FastAPI Application — main entry point.

Routes:
  POST /api/chat          — Main chat endpoint
  GET  /api/conversation  — Get full session state by session_id
  GET  /api/leads         — List all sessions with lead log timelines
  GET  /health            — Health check
"""

import logging
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session as DBSession, selectinload
from sqlalchemy import select

from app.config import get_settings
from app.database import get_db, init_db
from app.kb_retriever import load_kb
from app.models import ChatRequest, ChatResponse, SessionSummary, LeadLogOut, Session, LeadLog
from app.conversation import process_chat

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup/shutdown lifecycle."""
    logger.info("Starting Agentic Sales API...")
    init_db()
    logger.info("Database initialized.")
    load_kb()
    logger.info("Knowledge Base loaded and embedded.")
    yield
    logger.info("Shutting down.")


app = FastAPI(
    title="Agentic Sales Intake & Qualification API",
    version="1.0.0",
    description="LLM-powered buyer intent scoring and intelligent sales qualification agent.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Routes ───────────────────────────────────────────────────────────────────

@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "model": settings.groq_model,
        "environment": settings.environment,
    }


@app.post("/api/chat", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    db: DBSession = Depends(get_db),
):
    """
    Main chat endpoint. Accepts a message and optional session_id.
    Returns agent response with full intent state, score, KB citation, and Calendly link if authorized.
    """
    try:
        return process_chat(request, db)
    except Exception as e:
        logger.exception("Unhandled error in /api/chat")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/conversation/{session_id}", response_model=SessionSummary)
async def get_conversation(
    session_id: str,
    db: DBSession = Depends(get_db),
):
    """Returns the full session state including all lead log entries."""
    session = db.query(Session).options(
        selectinload(Session.lead_logs)
    ).filter(Session.session_id == session_id).first()

    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    return session


@app.get("/api/leads", response_model=list[SessionSummary])
async def list_leads(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: DBSession = Depends(get_db),
):
    """
    Returns all sessions ordered by most recent activity.
    Includes full lead log timelines for each session.
    """
    sessions = (
        db.query(Session)
        .options(selectinload(Session.lead_logs))
        .order_by(Session.updated_at.desc())
        .limit(limit)
        .offset(offset)
        .all()
    )
    return sessions


@app.delete("/api/conversation/{session_id}", status_code=204)
async def delete_session(
    session_id: str,
    db: DBSession = Depends(get_db),
):
    """Deletes a session and all associated data."""
    session = db.get(Session, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    db.delete(session)
    db.commit()
