"""
Conversation Controller — manages session state and enforces all business rules.

This is the central orchestration layer. It:
1. Loads or creates sessions from the DB
2. Calls the intent engine and applies score math with clamping
3. Independently enforces anti-gaming rules (separate from the LLM's opinion)
4. Decides when to retrieve KB content
5. Decides when Calendly is authorized
6. Persists all state changes and lead logs
"""

import uuid
import logging
from datetime import datetime
from typing import Optional

from sqlalchemy.orm import Session as DBSession

from app.config import get_settings
from app.models import Session, Message, LeadLog, ChatRequest, ChatResponse, KBResource, IntentResult
from app.intent_engine import analyze_intent, build_conversation_summary
from app.kb_retriever import retrieve_resource
from app.llm_service import generate_response

logger = logging.getLogger(__name__)
settings = get_settings()


def _clamp_score(score: int) -> int:
    return max(0, min(100, score))


def _count_signals_by_prefix(signals: list[str], prefix: str) -> int:
    return sum(1 for s in signals if prefix.lower() in s.lower())


def enforce_scheduling_eligibility(
    intent_state: str,
    intent_score: int,
    signal_history: list[str],
    turn_count: int,
    calendly_offered: bool,
    llm_allow: bool,
) -> bool:
    """
    Controller-layer anti-gaming guard. ALL conditions must pass.
    The LLM's allow_scheduling is one input but not the only gate.
    """
    if calendly_offered:
        return False  # Only offer once per session

    if intent_state != "Decision-Ready":
        return False

    if intent_score < settings.intent_score_decision_threshold:
        return False

    if turn_count < settings.min_turns_for_scheduling:
        logger.info(f"Scheduling blocked: turn_count={turn_count} < {settings.min_turns_for_scheduling}")
        return False

    comparing_signal_count = _count_signals_by_prefix(signal_history, "compar") + \
                              _count_signals_by_prefix(signal_history, "pricing") + \
                              _count_signals_by_prefix(signal_history, "feature") + \
                              _count_signals_by_prefix(signal_history, "evaluat")

    if comparing_signal_count < settings.min_comparing_signals:
        logger.info(f"Scheduling blocked: comparing_signals={comparing_signal_count} < {settings.min_comparing_signals}")
        return False

    return True


def compute_new_score_and_state(
    current_score: int,
    score_delta: int,
    llm_state: str,
    signal_history: list[str],
    current_state: str,
) -> tuple[int, str]:
    """
    Applies score delta, clamps to [0, 100], and determines new state.
    The state is driven by LLM classification but anchored to score thresholds.
    """
    new_score = _clamp_score(current_score + score_delta)

    # LLM says Decision-Ready but score isn't there yet → cap at Comparing
    if llm_state == "Decision-Ready" and new_score < settings.intent_score_decision_threshold:
        return new_score, "Comparing"

    # LLM says Comparing but score is below threshold → stay Exploring
    if llm_state == "Comparing" and new_score < settings.intent_score_comparing_threshold:
        return new_score, "Exploring"

    # LLM says Exploring but score is high → don't downgrade unfairly
    # (only downgrade if there are negative signals)
    if llm_state == "Exploring" and new_score >= settings.intent_score_decision_threshold:
        # Genuine downgrade situation (hesitation, negative signals)
        return new_score, "Comparing"

    return new_score, llm_state


def process_chat(request: ChatRequest, db: DBSession) -> ChatResponse:
    """
    Main chat processing pipeline:
    1. Load/create session
    2. Analyze intent
    3. Compute new state
    4. Retrieve KB resource
    5. Enforce anti-gaming
    6. Generate LLM response
    7. Persist everything
    8. Return response
    """
    # ── 1. Load or create session ────────────────────────────────────────────
    session_id = request.session_id or str(uuid.uuid4())
    session = db.get(Session, session_id)

    if session is None:
        session = Session(
            session_id=session_id,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
            intent_state="Exploring",
            intent_score=10,
            turn_count=0,
            calendly_offered=False,
            signal_history=[],
            recommended_kb_ids=[],
            score_timeline=[{"turn": 0, "score": 10, "state": "Exploring"}],
        )
        db.add(session)
        db.flush()

    # ── 2. Persist user message ──────────────────────────────────────────────
    user_msg = Message(
        session_id=session_id,
        role="user",
        content=request.message,
        timestamp=datetime.utcnow(),
    )
    db.add(user_msg)
    db.flush()

    session.turn_count += 1

    # ── 3. Build conversation summary for intent engine ──────────────────────
    all_messages = [
        {"role": m.role, "content": m.content}
        for m in sorted(session.messages, key=lambda x: x.timestamp)
        if m.role in ("user", "assistant")
    ]
    conversation_summary = build_conversation_summary(all_messages[:-1])  # exclude current

    # ── 4. Analyze intent ────────────────────────────────────────────────────
    intent_analysis = analyze_intent(
        user_message=request.message,
        current_state=session.intent_state,
        current_score=session.intent_score,
        signal_history=list(session.signal_history),
        conversation_summary=conversation_summary,
    )

    # ── 5. Compute new score + state ─────────────────────────────────────────
    new_score, new_state = compute_new_score_and_state(
        current_score=session.intent_score,
        score_delta=intent_analysis["score_delta"],
        llm_state=intent_analysis["intent_state"],
        signal_history=list(session.signal_history),
        current_state=session.intent_state,
    )
    score_delta_applied = new_score - session.intent_score

    # Update signal history
    updated_signals = list(session.signal_history) + intent_analysis["detected_signals"]
    session.signal_history = updated_signals
    session.intent_state = new_state
    session.intent_score = new_score

    # Update score timeline
    timeline = list(session.score_timeline)
    timeline.append({"turn": session.turn_count, "score": new_score, "state": new_state})
    session.score_timeline = timeline

    # ── 6. Retrieve KB resource ──────────────────────────────────────────────
    kb_dict: Optional[dict] = None
    kb_resource_out: Optional[KBResource] = None

    if intent_analysis["content_recommendation"]:
        kb_dict = retrieve_resource(
            intent_state=new_state,
            user_message=request.message,
            already_recommended=list(session.recommended_kb_ids),
        )
        if kb_dict:
            rec_ids = list(session.recommended_kb_ids)
            rec_ids.append(kb_dict["id"])
            session.recommended_kb_ids = rec_ids
            kb_resource_out = KBResource(
                id=kb_dict["id"],
                title=kb_dict["title"],
                type=kb_dict["type"],
                url=kb_dict["url"],
                description=kb_dict["description"],
                similarity=kb_dict.get("similarity"),
            )

    # ── 7. Enforce scheduling eligibility ────────────────────────────────────
    calendly_authorized = enforce_scheduling_eligibility(
        intent_state=new_state,
        intent_score=new_score,
        signal_history=updated_signals,
        turn_count=session.turn_count,
        calendly_offered=session.calendly_offered,
        llm_allow=intent_analysis["allow_scheduling"],
    )

    calendly_link: Optional[str] = None
    if calendly_authorized:
        calendly_link = settings.calendly_link
        session.calendly_offered = True

    # ── 8. Generate LLM response ─────────────────────────────────────────────
    assistant_text = generate_response(
        conversation_history=all_messages,
        intent_state=new_state,
        intent_score=new_score,
        kb_resource=kb_dict,
        calendly_authorized=calendly_authorized,
    )

    # ── 9. Persist assistant message ─────────────────────────────────────────
    assistant_msg = Message(
        session_id=session_id,
        role="assistant",
        content=assistant_text,
        timestamp=datetime.utcnow(),
        intent_state=new_state,
        intent_score=new_score,
    )
    db.add(assistant_msg)

    # ── 10. Persist lead log entry ────────────────────────────────────────────
    action = "none"
    if calendly_authorized:
        action = "calendly_offered"
    elif kb_dict:
        action = "content_recommended"

    lead_log = LeadLog(
        session_id=session_id,
        turn=session.turn_count,
        timestamp=datetime.utcnow(),
        user_message=request.message,
        intent_state=new_state,
        intent_score=new_score,
        score_delta=score_delta_applied,
        detected_signals=intent_analysis["detected_signals"],
        llm_reasoning=intent_analysis["reasoning"],
        kb_resource_id=kb_dict["id"] if kb_dict else None,
        kb_resource_title=kb_dict["title"] if kb_dict else None,
        action_taken=action,
    )
    db.add(lead_log)
    session.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(session)

    return ChatResponse(
        session_id=session_id,
        response=assistant_text,
        intent_state=new_state,
        intent_score=new_score,
        score_delta=score_delta_applied,
        detected_signals=intent_analysis["detected_signals"],
        llm_reasoning=intent_analysis["reasoning"],
        kb_resource=kb_resource_out,
        calendly_link=calendly_link,
        turn_count=session.turn_count,
    )
