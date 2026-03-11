from datetime import datetime
from typing import Optional
from sqlalchemy import String, Integer, Float, Boolean, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from pydantic import BaseModel, Field

from app.database import Base


# ─── SQLAlchemy DB Models ──────────────────────────────────────────────────────

class Session(Base):
    __tablename__ = "sessions"

    session_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Current state snapshot
    intent_state: Mapped[str] = mapped_column(String(30), default="Exploring")
    intent_score: Mapped[int] = mapped_column(Integer, default=10)
    turn_count: Mapped[int] = mapped_column(Integer, default=0)
    calendly_offered: Mapped[bool] = mapped_column(Boolean, default=False)

    # JSON blobs for history
    signal_history: Mapped[list] = mapped_column(JSON, default=list)
    recommended_kb_ids: Mapped[list] = mapped_column(JSON, default=list)
    score_timeline: Mapped[list] = mapped_column(JSON, default=list)

    messages: Mapped[list["Message"]] = relationship("Message", back_populates="session", cascade="all, delete-orphan")
    lead_logs: Mapped[list["LeadLog"]] = relationship("LeadLog", back_populates="session", cascade="all, delete-orphan")


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(36), ForeignKey("sessions.session_id"))
    role: Mapped[str] = mapped_column(String(20))  # "user" | "assistant"
    content: Mapped[str] = mapped_column(Text)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    intent_state: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    intent_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    session: Mapped["Session"] = relationship("Session", back_populates="messages")


class LeadLog(Base):
    __tablename__ = "lead_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(36), ForeignKey("sessions.session_id"))
    turn: Mapped[int] = mapped_column(Integer)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user_message: Mapped[str] = mapped_column(Text)
    intent_state: Mapped[str] = mapped_column(String(30))
    intent_score: Mapped[int] = mapped_column(Integer)
    score_delta: Mapped[int] = mapped_column(Integer)

    detected_signals: Mapped[list] = mapped_column(JSON, default=list)
    llm_reasoning: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    kb_resource_id: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    kb_resource_title: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)

    action_taken: Mapped[str] = mapped_column(String(50), default="none")  # none | content_recommended | calendly_offered

    session: Mapped["Session"] = relationship("Session", back_populates="lead_logs")


# ─── Pydantic Request / Response Schemas ──────────────────────────────────────

class ChatRequest(BaseModel):
    session_id: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=2000)


class KBResource(BaseModel):
    id: str
    title: str
    type: str
    url: str
    description: str
    similarity: Optional[float] = None


class IntentResult(BaseModel):
    intent_state: str
    score_delta: int
    new_score: int
    detected_signals: list[str]
    reasoning: str
    content_recommendation: bool
    allow_scheduling: bool


class MessageOut(BaseModel):
    role: str
    content: str
    timestamp: datetime
    intent_state: Optional[str] = None
    intent_score: Optional[int] = None

    class Config:
        from_attributes = True


class ChatResponse(BaseModel):
    session_id: str
    response: str
    intent_state: str
    intent_score: int
    score_delta: int
    detected_signals: list[str]
    llm_reasoning: str
    kb_resource: Optional[KBResource] = None
    calendly_link: Optional[str] = None
    turn_count: int


class LeadLogOut(BaseModel):
    id: int
    session_id: str
    turn: int
    timestamp: datetime
    user_message: str
    intent_state: str
    intent_score: int
    score_delta: int
    detected_signals: list[str]
    llm_reasoning: Optional[str]
    kb_resource_id: Optional[str]
    kb_resource_title: Optional[str]
    action_taken: str

    class Config:
        from_attributes = True


class SessionSummary(BaseModel):
    session_id: str
    created_at: datetime
    updated_at: datetime
    intent_state: str
    intent_score: int
    turn_count: int
    calendly_offered: bool
    score_timeline: list
    signal_history: list
    recommended_kb_ids: list
    lead_logs: list[LeadLogOut]

    class Config:
        from_attributes = True
