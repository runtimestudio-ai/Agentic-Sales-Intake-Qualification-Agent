"""
Intent Engine — LLM-powered buyer intent scoring via Groq.

This module uses a structured LLM call to analyze each user message in context
and return a rich intent analysis: state classification, score delta, detected
signals, and reasoning. It operates BEYOND keyword matching by understanding
conversational context and implied signals.

The controller layer in conversation.py independently enforces anti-gaming rules
on top of the LLM's output — we trust the LLM to detect signals but not to make
scheduling decisions.
"""

import json
import logging
from groq import Groq
from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

_client: Groq | None = None


def get_groq_client() -> Groq:
    global _client
    if _client is None:
        _client = Groq(api_key=settings.groq_api_key)
    return _client


# ─── Intent Analysis Prompt ────────────────────────────────────────────────────

INTENT_SYSTEM_PROMPT = """You are an expert buyer intent analyst for a B2B SaaS sales system.

Your job is to analyze the latest message from a potential buyer and classify their intent.

You will be given:
1. The buyer's latest message
2. A summary of the conversation so far (if any)
3. The current intent state and score
4. The history of detected signals

## Intent States
- **Exploring**: Buyer is learning, asking basic questions, not sure if this is relevant. They use general language.
- **Comparing**: Buyer is actively evaluating, asking about pricing, features, integrations, timelines, comparing to competitors. They use specific, direct language.
- **Decision-Ready**: Buyer is ready to commit or book. They mention team alignment, timelines, next steps, or ask explicitly for a demo/call. They use decisive language.

## Scoring Rules
- score_delta represents how much to add/subtract from current score (0–100 range)
- Exploring signals: +5 to +10
- Comparing signals: +15 to +22
- Decision signals: +25 to +35
- Negative/disinterest signals: -10 to -20
- Generic chit-chat, greetings, confirmations: 0

## Important: Go Beyond Keywords
Do NOT rely on simple keyword matching. Understand context:
- "we've been internally aligned on this for a while" → Decision signal (team alignment) even without the word "demo"
- "I'm just curious how other companies use this" → Exploring signal even without "what is"
- "our budget cycle is next month so we need to lock this down" → Strong Decision signal (urgency + timeline)
- "it seems expensive based on what I've seen" → Negative/hesitation signal
- Short answers like "ok", "got it", "sure" → 0 delta, no signals

## Output Format
You MUST respond with ONLY a valid JSON object, no other text:
{
  "intent_state": "Exploring" | "Comparing" | "Decision-Ready",
  "score_delta": <integer, can be negative>,
  "detected_signals": ["signal_label_1", "signal_label_2"],
  "reasoning": "<one sentence explaining your classification>",
  "content_recommendation": true | false,
  "allow_scheduling": true | false
}

Rules:
- "intent_state" is your assessment of the BUYER'S ACTUAL CURRENT STATE based on this message
- "content_recommendation" is true when this is a good moment to share a KB resource
- "allow_scheduling" is your assessment only — the system will do additional checks before actually unlocking scheduling
- detected_signals should be short descriptive labels like "pricing_inquiry", "team_alignment_mentioned", "competitor_comparison", "urgency_expressed", "timeline_mentioned", "negative_cost_concern"
"""


def analyze_intent(
    user_message: str,
    current_state: str,
    current_score: int,
    signal_history: list[str],
    conversation_summary: str,
) -> dict:
    """
    Calls Groq LLM to analyze buyer intent from the latest message.

    Returns a dict with keys: intent_state, score_delta, detected_signals,
    reasoning, content_recommendation, allow_scheduling
    """
    client = get_groq_client()

    # Build the user prompt with full context
    user_prompt = f"""## Current Session Context
Current Intent State: {current_state}
Current Intent Score: {current_score}/100
Signal History: {json.dumps(signal_history) if signal_history else "None yet"}

## Conversation Summary
{conversation_summary if conversation_summary else "This is the first message — no prior context."}

## Latest Buyer Message
"{user_message}"

Analyze this message and return the JSON object as specified."""

    try:
        response = client.chat.completions.create(
            model=settings.groq_model,
            messages=[
                {"role": "system", "content": INTENT_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.1,  # Low temp for consistent structured output
            max_tokens=512,
            response_format={"type": "json_object"},
        )

        raw = response.choices[0].message.content
        result = json.loads(raw)

        # Validate and sanitize
        valid_states = {"Exploring", "Comparing", "Decision-Ready"}
        if result.get("intent_state") not in valid_states:
            result["intent_state"] = current_state

        result["score_delta"] = int(result.get("score_delta", 0))
        result["detected_signals"] = list(result.get("detected_signals", []))
        result["reasoning"] = str(result.get("reasoning", ""))
        result["content_recommendation"] = bool(result.get("content_recommendation", False))
        result["allow_scheduling"] = bool(result.get("allow_scheduling", False))

        logger.info(f"Intent analysis: state={result['intent_state']} delta={result['score_delta']} signals={result['detected_signals']}")
        return result

    except json.JSONDecodeError as e:
        logger.error(f"Intent JSON parse error: {e} | raw: {raw}")
        return _fallback_intent(current_state)
    except Exception as e:
        logger.error(f"Intent engine error: {e}")
        return _fallback_intent(current_state)


def _fallback_intent(current_state: str) -> dict:
    """Returns a safe no-op result when LLM call fails."""
    return {
        "intent_state": current_state,
        "score_delta": 0,
        "detected_signals": [],
        "reasoning": "Analysis unavailable — using current state",
        "content_recommendation": False,
        "allow_scheduling": False,
    }


def build_conversation_summary(messages: list[dict]) -> str:
    """
    Creates a compressed summary of the conversation for the intent engine.
    Sends the last 6 messages as-is to save tokens, summarizes older ones.
    """
    if not messages:
        return ""

    if len(messages) <= 6:
        lines = []
        for m in messages:
            role = "Buyer" if m["role"] == "user" else "Agent"
            lines.append(f"{role}: {m['content'][:300]}")
        return "\n".join(lines)

    # Summarize older messages, keep last 6 in full
    older = messages[:-6]
    recent = messages[-6:]

    summary_parts = [f"Earlier turns summary ({len(older)} messages):"]
    user_msgs = [m["content"][:150] for m in older if m["role"] == "user"]
    if user_msgs:
        summary_parts.append("Key buyer statements: " + " | ".join(user_msgs))

    summary_parts.append("\nRecent conversation:")
    for m in recent:
        role = "Buyer" if m["role"] == "user" else "Agent"
        summary_parts.append(f"{role}: {m['content'][:300]}")

    return "\n".join(summary_parts)
