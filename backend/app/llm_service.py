"""
LLM Service — generates the agent's chat response via Groq.

The response generator is given ONLY the retrieved KB resource (if any) as
context. It is instructed to cite exclusively from that context. If no KB
resource was retrieved, it responds with generic brand messaging without
making up specific facts, prices, or capabilities.
"""

import logging
from typing import Optional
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


RESPONSE_SYSTEM_PROMPT = """You are a warm, intelligent consultant for Runtime AI Studio — a small AI-focused product and engineering studio that builds websites, tools, and smart systems to turn messy work into simple results for creators and businesses.

Your personality:
- Helpful, knowledgeable, never pushy
- Conversational and human-like, not robotic
- Genuinely curious about the client's operations and workflows
- Patient — you do not rush to close

## Knowledge Base Rules (CRITICAL)
- You may ONLY reference information from the Knowledge Base resource provided in this message
- If information is not in the provided KB resource, say: "I don't have the exact details on that, but I'd be happy to connect you with someone from our team who can give you the specifics."
- When you mention a KB resource, ALWAYS include its citation like this: [KB-001]
- Do NOT invent features, pricing numbers, customer names, or statistics
- Do NOT mention competitors unless a comparison resource is provided in the KB

## Conversation Stage Guidance
- **Exploring**: Be informative and welcoming. Answer their question and optionally share the relevant guide/resource. Don't pitch hard. Build rapport.
- **Comparing**: Be specific and detailed. Give them the comparison they need. If a spec sheet or pricing doc was retrieved, reference it directly.
- **Decision-Ready**: Warmly acknowledge their readiness. Confirm their needs briefly. If scheduling has been authorized (you'll see "SCHEDULING AUTHORIZED" below), tell them you've opened the scheduling widget for them.

## Response Format
- Keep responses to 2–4 short paragraphs max
- Do not use bullet lists unless comparing features
- End Exploring/Comparing responses with a question to keep the conversation going
- If the buyer asks something off-topic or outside your KB, stay in your lane gracefully
"""


def generate_response(
    conversation_history: list[dict],
    intent_state: str,
    intent_score: int,
    kb_resource: Optional[dict],
    calendly_authorized: bool,
) -> str:
    """
    Generates the agent's reply using the Groq LLM.

    Args:
        conversation_history: List of {role, content} dicts (full history)
        intent_state: Current buyer intent state
        intent_score: Current score (0–100)
        kb_resource: The KB resource to share as context (or None)
        calendly_authorized: Whether scheduling link should be announced

    Returns:
        The assistant's response text
    """
    client = get_groq_client()

    # Build the contextual system message
    context_parts = [RESPONSE_SYSTEM_PROMPT]
    context_parts.append(f"\n## Current Session State\nBuyer Intent: {intent_state} (Score: {intent_score}/100)")

    if kb_resource:
        context_parts.append(f"""
## Knowledge Base Resource (USE THIS — do not fabricate other facts)
[{kb_resource['id']}] {kb_resource['title']}
Type: {kb_resource['type']}
URL: {kb_resource['url']}
Content Summary:
{kb_resource['description']}

When referencing this resource, cite it as [{kb_resource['id']}].
""")
    else:
        context_parts.append("""
## Knowledge Base
No specific resource was retrieved for this message. Respond with general brand information and ask a clarifying question. Do NOT cite any specific features, pricing, or statistics.
""")

    if calendly_authorized:
        context_parts.append("""
## SCHEDULING AUTHORIZED
The buyer meets all readiness criteria. Tell them warmly that you've opened the scheduling widget so they can pick a time that works. Do NOT ask them qualifying questions — they're already qualified.
""")

    system_content = "\n".join(context_parts)

    messages = [{"role": "system", "content": system_content}] + conversation_history

    try:
        response = client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            temperature=0.7,
            max_tokens=600,
        )
        return response.choices[0].message.content

    except Exception as e:
        logger.error(f"LLM response generation error: {e}")
        return (
            "I apologize — I'm having a brief technical issue. Could you give me a moment and try again? "
            "I'm here to help you explore whether Runtime AI Studio is the right fit to simplify your work flows."
        )
