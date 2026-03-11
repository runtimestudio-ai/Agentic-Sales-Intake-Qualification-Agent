# Agentic Sales Intake & Qualification Agent
## Complete Implementation Guide for Runtime AI Studio

**Document Version:** 1.0  
**Created:** March 10, 2026  
**Author:** Runtime AI Studio Technical Team  
**Tech Stack:** FastAPI (Python) + React/Next.js + OpenAI API + PostgreSQL

---

## Executive Summary

This document provides a complete technical specification and implementation roadmap for building an Agentic Sales Consultant that serves as the first point of contact for inbound leads. The system interprets buyer intent across three states (Exploring, Comparing, Decision-Ready), maintains contextual memory, delays qualification until readiness is evident, and triggers scheduling only when intent confidence crosses a defined threshold.

**Core Value Proposition:** Unlike rigid chatbots, this agent knows when *not* to sell, nurturing leads with contextual content until genuine buying intent emerges.

---

## Table of Contents

\begin{itemize}
\item System Architecture Overview
\item Intent Model Design
\item Backend Implementation (FastAPI)
\item Frontend Implementation (React/Next.js)
\item Knowledge Base Structure
\item LLM Integration \& Prompt Engineering
\item Intent Scoring Algorithm
\item Calendly Integration
\item Lead Logging \& Analytics
\item Deployment \& Testing Strategy
\item Future Enhancements
\end{itemize}

---

## 1. System Architecture Overview

### 1.1 High-Level Architecture

The system consists of four primary components that work together to deliver adaptive sales conversations:

\begin{figure}
\centering
\textbf{Architecture Diagram (Conceptual)}
\end{figure}

**Components:**

\begin{enumerate}
\item \textbf{Frontend Chat Interface} - React/Next.js web application with real-time chat UI, intent state visualization, and embedded Calendly widget
\item \textbf{Backend API Server} - FastAPI Python application handling conversation state, intent analysis, LLM orchestration, and business logic
\item \textbf{LLM Service} - OpenAI API (GPT-4.1 or compatible) for natural language understanding and response generation
\item \textbf{Knowledge Base} - Structured repository of sales collateral (articles, spec sheets, case studies) with semantic tagging
\item \textbf{Database} - PostgreSQL for conversation logs, lead tracking, and intent history
\item \textbf{Calendly Integration} - Meeting scheduling service triggered only when intent threshold is met
\end{enumerate}

### 1.2 Technology Stack Justification

\begin{table}
\begin{tabular}{|l|l|l|}
\hline
Component & Technology & Rationale \\
\hline
Backend & FastAPI (Python) & Async support, type hints, fast development, AI library ecosystem \\
Frontend & Next.js + React & SSR, easy deployment, component reusability \\
LLM & OpenAI API & Strong reasoning, function calling, wide adoption \\
Database & PostgreSQL & Structured logs, JSON support, production-ready \\
Hosting & Vercel + Railway/Render & Easy deployment, free tiers available \\
\hline
\end{tabular}
\caption{Technology stack choices}
\end{table}

### 1.3 Data Flow

\begin{enumerate}
\item User sends message via chat interface
\item Frontend POST to \texttt{/api/chat} with message + session\_id
\item Backend retrieves conversation state from memory/database
\item Backend calls intent analyzer with current message + history
\item Intent analyzer updates intent\_score and intent\_state
\item Backend selects appropriate KB content based on state
\item Backend constructs LLM prompt with state context + KB chunks
\item LLM generates response (KB-only, no hallucinations)
\item Backend checks if scheduling conditions met
\item Response + updated state + recommended content sent to frontend
\item Frontend displays message, updates intent badge, shows Calendly if triggered
\item Backend logs complete interaction to database
\end{enumerate}

---

## 2. Intent Model Design

### 2.1 Three-State Intent Framework

The system classifies buyer intent into three distinct states, each requiring different engagement strategies:

\begin{table}
\begin{tabular}{|l|p{5cm}|p{5cm}|}
\hline
State & Characteristics & Agent Behavior \\
\hline
\textbf{Exploring} & Learning basics, vague needs, early discovery, "what is", "how does" questions & Provide educational content, overview articles, value propositions \\
\hline
\textbf{Comparing} & Evaluating options, asking about pricing, features, integrations, "vs competitor" & Share spec sheets, feature comparisons, ROI calculators, differentiation \\
\hline
\textbf{Decision-Ready} & Explicit request for demo/call, mentions timeline, stakeholders aligned & Trigger Calendly, offer direct scheduling, sales handoff \\
\hline
\end{tabular}
\caption{Intent state definitions}
\end{table}

### 2.2 Intent Scoring System

**Score Range:** 0–100 (integer)

**Thresholds:**
\begin{itemize}
\item 0–29: Exploring (early stage)
\item 30–69: Comparing (evaluation stage)
\item 70–100: Decision-Ready (sales-ready)
\end{itemize}

**Scoring Logic:**

\begin{table}
\begin{tabular}{|l|c|l|}
\hline
Signal Type & Score Delta & Examples \\
\hline
Strong Exploring & +5 to +10 & "What is your product?", "How does it work?", "Is this for small businesses?" \\
Comparing Signals & +15 to +20 & "What's the pricing?", "vs competitor X", "integration with Salesforce?" \\
Decision Signals & +25 to +35 & "I want a demo", "Can we schedule a call?", "We're ready to move forward" \\
Negative Signals & -10 to -15 & "Not interested", "Too expensive", "Not the right fit" \\
Generic Chit-Chat & 0 & "Thanks", "OK", "Hello" \\
\hline
\end{tabular}
\caption{Intent scoring deltas}
\end{table}

### 2.3 State Transition Rules

State transitions are governed by both score thresholds AND signal history to prevent premature qualification:

$$
\text{new\_state} = f(\text{current\_score}, \text{signal\_history}, \text{current\_state})
$$

**Transition Conditions:**

\begin{itemize}
\item \textbf{Exploring → Comparing:} Score $\geq$ 30 AND at least one Comparing signal detected
\item \textbf{Comparing → Decision-Ready:} Score $\geq$ 70 AND explicit scheduling request AND at least 2 prior Comparing signals
\item \textbf{Any → Exploring:} Score drops below 20 OR explicit disinterest expressed
\end{itemize}

**Anti-Gaming Rule:** Even if user says "I want a demo" (Decision signal) on first message, system will NOT schedule if:
\begin{itemize}
\item No prior Comparing signals logged
\item Total conversation turns $<$ 3
\item Score artificially jumped without natural progression
\end{itemize}

This prevents abuse and ensures lead quality.

---

## 3. Backend Implementation (FastAPI)

### 3.1 Project Structure

backend/
├── app/
│   ├── main.py                 # FastAPI app entry
│   ├── models.py               # Pydantic models
│   ├── database.py             # PostgreSQL connection
│   ├── intent_analyzer.py      # Intent scoring logic
│   ├── kb_retriever.py         # Knowledge base search
│   ├── llm_service.py          # OpenAI integration
│   ├── conversation_store.py   # State management
│   └── config.py               # Environment variables
├── knowledge_base/
│   ├── kb_index.json           # KB metadata
│   └── content/                # PDF/CSV resources
├── requirements.txt
└── .env

### 3.2 Core Data Models

**ConversationMessage Model:**

from pydantic import BaseModel
from datetime import datetime
from typing import Literal

class ConversationMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    timestamp: datetime
    intent_state: str | None = None
    intent_score: int | None = None

**ConversationState Model:**

class ConversationState(BaseModel):
    session_id: str
    messages: list[ConversationMessage]
    current_intent_state: str = "Exploring"
    current_intent_score: int = 10
    signal_history: list[str] = []
    recommended_content: list[str] = []
    calendly_offered: bool = False
    created_at: datetime
    updated_at: datetime

**IntentAnalysisResult Model:**

class IntentAnalysisResult(BaseModel):
    new_state: str
    new_score: int
    detected_signals: list[str]
    reasoning: str
    content_recommendation: str | None = None
    allow_scheduling: bool = False

### 3.3 Intent Analyzer Implementation

**File: `intent_analyzer.py`**

The intent analyzer is a rule-based system that examines user messages for specific signals and updates the intent state accordingly.

**Key Functions:**

def analyze_intent(
    message: str,
    prev_state: str,
    prev_score: int,
    signal_history: list[str]
) -> IntentAnalysisResult:
    """
    Analyzes user message and returns updated intent state.
    
    Args:
        message: User's latest message
        prev_state: Current intent state
        prev_score: Current intent score (0-100)
        signal_history: List of previously detected signals
    
    Returns:
        IntentAnalysisResult with new state, score, and recommendations
    """
    # Implementation details below

**Signal Detection Logic:**

EXPLORING_PATTERNS = [
    r"\bwhat is\b",
    r"\bhow does\b",
    r"\bexplain\b",
    r"\btell me about\b",
    r"\blearn more\b",
    r"\brelevant for\b"
]

COMPARING_PATTERNS = [
    r"\bpricing\b",
    r"\bcost\b",
    r"\bfeatures\b",
    r"\bvs\b",
    r"\bcompare\b",
    r"\bdifference\b",
    r"\bintegration\b",
    r"\bimplementation\b"
]

DECISION_PATTERNS = [
    r"\bdemo\b",
    r"\bcall\b",
    r"\bmeeting\b",
    r"\bschedule\b",
    r"\bready to\b",
    r"\bwant to proceed\b",
    r"\bnext steps\b"
]

NEGATIVE_PATTERNS = [
    r"\bnot interested\b",
    r"\btoo expensive\b",
    r"\bnot right fit\b",
    r"\bmaybe later\b"
]

**Scoring Algorithm:**

def calculate_score_delta(message: str, prev_state: str) -> tuple[int, list[str]]:
    """Returns (score_delta, detected_signals)"""
    message_lower = message.lower()
    signals = []
    delta = 0
    
    # Check for negative signals first (highest priority)
    for pattern in NEGATIVE_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"negative:{pattern}")
            delta -= 15
            return (delta, signals)
    
    # Check for decision signals
    for pattern in DECISION_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"decision:{pattern}")
            delta += 30
    
    # Check for comparing signals
    for pattern in COMPARING_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"comparing:{pattern}")
            delta += 18
    
    # Check for exploring signals
    for pattern in EXPLORING_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"exploring:{pattern}")
            delta += 8
    
    # If no signals detected, assume generic message
    if not signals:
        delta = 0
    
    return (delta, signals)

**State Transition Logic:**

def determine_new_state(
    score: int,
    signal_history: list[str],
    current_state: str
) -> str:
    """Determines new intent state based on score and history"""
    
    # Count signal types in history
    comparing_count = sum(1 for s in signal_history if s.startswith("comparing:"))
    decision_count = sum(1 for s in signal_history if s.startswith("decision:"))
    
    # Decision-Ready requires high score + history
    if score >= 70 and decision_count >= 1 and comparing_count >= 2:
        return "Decision-Ready"
    
    # Comparing requires moderate score + at least one comparing signal
    if score >= 30 and comparing_count >= 1:
        return "Comparing"
    
    # Default to Exploring
    return "Exploring"

**Scheduling Authorization:**

def check_scheduling_eligibility(
    state: str,
    score: int,
    signal_history: list[str],
    turn_count: int
) -> bool:
    """Returns True if agent can offer Calendly link"""
    
    if state != "Decision-Ready":
        return False
    
    if score < 70:
        return False
    
    if turn_count < 3:
        return False
    
    comparing_signals = [s for s in signal_history if s.startswith("comparing:")]
    if len(comparing_signals) < 2:
        return False
    
    return True

### 3.4 Knowledge Base Retriever

**File: `kb_retriever.py`**

The KB retriever selects appropriate content based on intent state. Start with simple tag-based matching; upgrade to semantic search later.

**KB Index Structure (JSON):**

{
  "resources": [
    {
      "id": "KB-001",
      "title": "What is Sales Automation? Complete Guide",
      "type": "article",
      "url": "https://example.com/intro-guide.pdf",
      "target_stages": ["Exploring"],
      "keywords": ["introduction", "overview", "basics", "what is"]
    },
    {
      "id": "KB-002",
      "title": "Feature Comparison: Our Platform vs Competitors",
      "type": "spec_sheet",
      "url": "https://example.com/comparison.pdf",
      "target_stages": ["Comparing"],
      "keywords": ["features", "comparison", "vs", "pricing"]
    },
    {
      "id": "KB-003",
      "title": "ROI Case Study: Fortune 500 Implementation",
      "type": "case_study",
      "url": "https://example.com/case-study.pdf",
      "target_stages": ["Comparing", "Decision-Ready"],
      "keywords": ["roi", "results", "case study", "success"]
    }
  ]
}

**Retrieval Function:**

import json
from typing import Optional

def load_kb_index() -> dict:
    with open("knowledge_base/kb_index.json", "r") as f:
        return json.load(f)

def retrieve_content(
    intent_state: str,
    user_message: str,
    already_recommended: list[str]
) -> Optional[dict]:
    """
    Returns single best KB resource for current state.
    
    Args:
        intent_state: Current intent state
        user_message: User's message (for keyword matching)
        already_recommended: List of KB IDs already shared
    
    Returns:
        KB resource dict or None
    """
    kb = load_kb_index()
    message_lower = user_message.lower()
    
    # Filter by target stage
    candidates = [
        r for r in kb["resources"]
        if intent_state in r["target_stages"]
        and r["id"] not in already_recommended
    ]
    
    if not candidates:
        return None
    
    # Score by keyword match
    for resource in candidates:
        resource["match_score"] = sum(
            1 for kw in resource["keywords"]
            if kw in message_lower
        )
    
    # Return highest scoring
    candidates.sort(key=lambda r: r["match_score"], reverse=True)
    return candidates[0]

### 3.5 LLM Service Integration

**File: `llm_service.py`**

**System Prompt Design:**

The system prompt is critical for controlling agent behavior and preventing hallucinations.

SYSTEM_PROMPT = """You are an intelligent sales consultant for a B2B SaaS company.

Your role:
- Understand the user's needs and current stage in the buying journey
- Provide helpful, accurate information ONLY from the Knowledge Base provided
- Never make up facts, features, or pricing information
- Guide users naturally through Exploring → Comparing → Decision stages
- Do NOT aggressively push for meetings until the user is genuinely ready

Knowledge Base Guidelines:
- You will receive approved KB resources in your context
- When recommending a resource, cite it exactly as [KB-XXX]
- If a user asks about something not in the KB, say: "I don't have that specific information right now, but I can connect you with our team who can help."

Conversation Pacing:
- For users who are Exploring: Share educational content, build understanding
- For users who are Comparing: Provide spec sheets, comparisons, ROI data
- For users who are Decision-Ready: Confirm their readiness, then offer to schedule

You will receive:
1. Current intent state: {intent_state}
2. Intent score: {intent_score}/100
3. Available KB resources (if any)
4. Conversation history

Your responses should:
- Be natural and conversational (not robotic)
- Match the user's sophistication level
- Build trust before asking for commitment
- Use KB citations when sharing specific information
"""

**LLM Call Function:**

from openai import OpenAI
import os

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def generate_response(
    conversation_history: list[dict],
    intent_state: str,
    intent_score: int,
    kb_resource: Optional[dict] = None
) -> str:
    """
    Generates agent response using LLM.
    
    Args:
        conversation_history: List of {role, content} dicts
        intent_state: Current intent state
        intent_score: Current score (0-100)
        kb_resource: KB resource to include in context (if any)
    
    Returns:
        Assistant response text
    """
    
    # Build system prompt with current state
    system_msg = SYSTEM_PROMPT.format(
        intent_state=intent_state,
        intent_score=intent_score
    )
    
    # Add KB resource to context if available
    if kb_resource:
        kb_context = f"\n\nAvailable Resource:\n[{kb_resource['id']}] {kb_resource['title']}\nType: {kb_resource['type']}\nURL: {kb_resource['url']}\n"
        system_msg += kb_context
    
    # Construct messages
    messages = [
        {"role": "system", "content": system_msg}
    ] + conversation_history
    
    # Call OpenAI
    response = client.chat.completions.create(
        model="gpt-4-turbo-preview",
        messages=messages,
        temperature=0.7,
        max_tokens=500
    )
    
    return response.choices[0].message.content

### 3.6 Main API Endpoint

**File: `main.py`**

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uuid
from datetime import datetime

app = FastAPI(title="Agentic Sales API")

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory conversation store (replace with DB later)
conversation_store: dict[str, ConversationState] = {}

class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str

class ChatResponse(BaseModel):
    session_id: str
    response: str
    intent_state: str
    intent_score: int
    recommended_content: dict | None = None
    calendly_link: str | None = None

@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Main chat endpoint"""
    
    # Get or create session
    session_id = request.session_id or str(uuid.uuid4())
    
    if session_id not in conversation_store:
        conversation_store[session_id] = ConversationState(
            session_id=session_id,
            messages=[],
            current_intent_state="Exploring",
            current_intent_score=10,
            signal_history=[],
            recommended_content=[],
            calendly_offered=False,
            created_at=datetime.now(),
            updated_at=datetime.now()
        )
    
    state = conversation_store[session_id]
    
    # Add user message to history
    user_msg = ConversationMessage(
        role="user",
        content=request.message,
        timestamp=datetime.now()
    )
    state.messages.append(user_msg)
    
    # Analyze intent
    intent_result = analyze_intent(
        message=request.message,
        prev_state=state.current_intent_state,
        prev_score=state.current_intent_score,
        signal_history=state.signal_history
    )
    
    # Update state
    state.current_intent_state = intent_result.new_state
    state.current_intent_score = intent_result.new_score
    state.signal_history.extend(intent_result.detected_signals)
    
    # Retrieve KB content if recommended
    kb_resource = None
    if intent_result.content_recommendation:
        kb_resource = retrieve_content(
            intent_state=state.current_intent_state,
            user_message=request.message,
            already_recommended=state.recommended_content
        )
        if kb_resource:
            state.recommended_content.append(kb_resource["id"])
    
    # Generate LLM response
    conversation_history = [
        {"role": msg.role, "content": msg.content}
        for msg in state.messages
    ]
    
    assistant_response = generate_response(
        conversation_history=conversation_history,
        intent_state=state.current_intent_state,
        intent_score=state.current_intent_score,
        kb_resource=kb_resource
    )
    
    # Add assistant message to history
    assistant_msg = ConversationMessage(
        role="assistant",
        content=assistant_response,
        timestamp=datetime.now(),
        intent_state=state.current_intent_state,
        intent_score=state.current_intent_score
    )
    state.messages.append(assistant_msg)
    
    # Check if scheduling should be offered
    calendly_link = None
    if intent_result.allow_scheduling and not state.calendly_offered:
        calendly_link = "https://calendly.com/your-team/sales-demo"
        state.calendly_offered = True
    
    state.updated_at = datetime.now()
    
    # Return response
    return ChatResponse(
        session_id=session_id,
        response=assistant_response,
        intent_state=state.current_intent_state,
        intent_score=state.current_intent_score,
        recommended_content=kb_resource,
        calendly_link=calendly_link
    )

@app.get("/api/conversation/{session_id}")
async def get_conversation(session_id: str):
    """Retrieve full conversation state"""
    if session_id not in conversation_store:
        raise HTTPException(status_code=404, detail="Session not found")
    
    return conversation_store[session_id]

---

## 4. Frontend Implementation (React/Next.js)

### 4.1 Project Structure

frontend/
├── app/
│   ├── page.tsx              # Main chat page
│   └── api/
│       └── proxy.ts          # API proxy to backend
├── components/
│   ├── ChatInterface.tsx     # Main chat component
│   ├── MessageList.tsx       # Message display
│   ├── MessageInput.tsx      # Input field
│   ├── IntentBadge.tsx       # Visual state indicator
│   └── CalendlyEmbed.tsx     # Calendly widget
├── lib/
│   ├── api.ts                # API client functions
│   └── types.ts              # TypeScript types
└── package.json

### 4.2 Core Components

**ChatInterface Component:**

'use client'

import { useState, useEffect } from 'react'
import MessageList from './MessageList'
import MessageInput from './MessageInput'
import IntentBadge from './IntentBadge'
import CalendlyEmbed from './CalendlyEmbed'

interface Message {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export default function ChatInterface() {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [intentState, setIntentState] = useState('Exploring')
  const [intentScore, setIntentScore] = useState(10)
  const [showCalendly, setShowCalendly] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const sendMessage = async (content: string) => {
    setIsLoading(true)
    
    // Add user message immediately
    const userMsg: Message = {
      role: 'user',
      content,
      timestamp: new Date().toISOString()
    }
    setMessages(prev => [...prev, userMsg])

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          message: content
        })
      })

      const data = await response.json()

      // Update state
      setSessionId(data.session_id)
      setIntentState(data.intent_state)
      setIntentScore(data.intent_score)

      // Add assistant message
      const assistantMsg: Message = {
        role: 'assistant',
        content: data.response,
        timestamp: new Date().toISOString()
      }
      setMessages(prev => [...prev, assistantMsg])

      // Show Calendly if offered
      if (data.calendly_link) {
        setShowCalendly(true)
      }

    } catch (error) {
      console.error('Failed to send message:', error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Main chat area */}
      <div className="flex-1 flex flex-col">
        <header className="bg-white border-b px-6 py-4">
          <h1 className="text-xl font-semibold">Sales Assistant</h1>
          <IntentBadge state={intentState} score={intentScore} />
        </header>

        <MessageList messages={messages} isLoading={isLoading} />
        <MessageInput onSend={sendMessage} disabled={isLoading} />
      </div>

      {/* Calendly sidebar */}
      {showCalendly && (
        <div className="w-96 border-l bg-white">
          <CalendlyEmbed url="https://calendly.com/your-team/sales-demo" />
        </div>
      )}
    </div>
  )
}

**IntentBadge Component:**

interface IntentBadgeProps {
  state: string
  score: number
}

export default function IntentBadge({ state, score }: IntentBadgeProps) {
  const colors = {
    'Exploring': 'bg-blue-100 text-blue-800',
    'Comparing': 'bg-yellow-100 text-yellow-800',
    'Decision-Ready': 'bg-green-100 text-green-800'
  }

  return (
    <div className="flex items-center gap-3 mt-2">
      <span className={`px-3 py-1 rounded-full text-sm font-medium ${colors[state]}`}>
        {state}
      </span>
      <div className="flex items-center gap-2">
        <div className="w-32 h-2 bg-gray-200 rounded-full overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-blue-500 via-yellow-500 to-green-500 transition-all"
            style={{ width: `${score}%` }}
          />
        </div>
        <span className="text-sm text-gray-600">{score}/100</span>
      </div>
    </div>
  )
}

---

## 5. Calendly Integration

### 5.1 Embedded Widget Approach

For v1, use Calendly's embedded widget that appears when `Decision-Ready` state is reached.

**CalendlyEmbed Component:**

import { useEffect } from 'react'

interface CalendlyEmbedProps {
  url: string
}

export default function CalendlyEmbed({ url }: CalendlyEmbedProps) {
  useEffect(() => {
    // Load Calendly embed script
    const script = document.createElement('script')
    script.src = 'https://assets.calendly.com/assets/external/widget.js'
    script.async = true
    document.body.appendChild(script)

    return () => {
      document.body.removeChild(script)
    }
  }, [])

  return (
    <div className="h-full p-4">
      <h3 className="text-lg font-semibold mb-4">Schedule Your Demo</h3>
      <div 
        className="calendly-inline-widget" 
        data-url={url}
        style={{ minWidth: '320px', height: '630px' }}
      />
    </div>
  )
}

### 5.2 API Integration (Advanced)

For production, use Calendly API to:
- Create scheduled events programmatically
- Capture booking confirmation
- Sync with CRM

**API Endpoint Documentation:** https://developer.calendly.com/schedule-events-with-ai-agents

**Key API Call:**

import requests

def create_calendly_event(
    user_email: str,
    user_name: str,
    event_type_uri: str,
    start_time: str
) -> dict:
    """
    Creates a scheduled event via Calendly API.
    
    Requires:
    - Calendly API token
    - Event Type URI from your Calendly account
    """
    
    headers = {
        "Authorization": f"Bearer {os.getenv('CALENDLY_API_TOKEN')}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "event_type": event_type_uri,
        "invitee_email": user_email,
        "invitee_name": user_name,
        "start_time": start_time
    }
    
    response = requests.post(
        "https://api.calendly.com/scheduled_events",
        headers=headers,
        json=payload
    )
    
    return response.json()

---

## 6. Lead Logging & Analytics

### 6.1 Database Schema

**PostgreSQL Table: `conversations`**

CREATE TABLE conversations (
    session_id UUID PRIMARY KEY,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    final_intent_state VARCHAR(50),
    final_intent_score INTEGER,
    calendly_offered BOOLEAN DEFAULT FALSE,
    calendly_booked BOOLEAN DEFAULT FALSE,
    total_turns INTEGER,
    signal_history JSONB,
    recommended_content JSONB
);

**PostgreSQL Table: `messages`**

CREATE TABLE messages (
    id SERIAL PRIMARY KEY,
    session_id UUID REFERENCES conversations(session_id),
    role VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    intent_state VARCHAR(50),
    intent_score INTEGER
);

### 6.2 Lead Log Export Format

For each conversation session, export structured JSON for CRM integration:

{
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "created_at": "2026-03-10T13:45:00Z",
  "updated_at": "2026-03-10T14:02:00Z",
  "final_state": "Decision-Ready",
  "final_score": 85,
  "calendly_offered": true,
  "calendly_booked": true,
  "total_turns": 12,
  "timeline": [
    {
      "turn": 1,
      "timestamp": "2026-03-10T13:45:23Z",
      "user_message": "What is your product?",
      "state": "Exploring",
      "score": 10,
      "detected_signals": ["exploring:what is"],
      "content_recommended": "KB-001"
    },
    {
      "turn": 2,
      "timestamp": "2026-03-10T13:47:15Z",
      "user_message": "How does pricing work?",
      "state": "Comparing",
      "score": 35,
      "detected_signals": ["comparing:pricing"],
      "content_recommended": "KB-002"
    }
  ]
}

### 6.3 Analytics Dashboard Metrics

Key metrics to track for client demonstrations:

\begin{itemize}
\item \textbf{Conversion Rate:} Percentage of sessions reaching Decision-Ready
\item \textbf{Average Score Progression:} Mean score trajectory over conversation turns
\item \textbf{Time to Decision:} Average turns needed to reach Decision-Ready
\item \textbf{Content Effectiveness:} Which KB resources correlate with higher conversion
\item \textbf{Drop-off Points:} Where users disengage (score drops or stops responding)
\item \textbf{False Positive Rate:} Sessions that reached Decision-Ready but didn't book (quality metric)
\end{itemize}

---

## 7. Deployment Strategy

### 7.1 Development Environment

**Requirements:**
\begin{itemize}
\item Python 3.11+
\item Node.js 18+
\item PostgreSQL 15+ (or start with SQLite for local dev)
\item OpenAI API key
\end{itemize}

**Setup Steps:**

# Backend
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # Add your OPENAI_API_KEY
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev

### 7.2 Production Deployment

**Backend: Railway or Render**

\begin{itemize}
\item Connect GitHub repository
\item Set environment variables (OPENAI\_API\_KEY, DATABASE\_URL)
\item Deploy FastAPI app with Gunicorn
\end{itemize}

**Frontend: Vercel**

\begin{itemize}
\item Connect GitHub repository
\item Set NEXT\_PUBLIC\_API\_URL to backend URL
\item Deploy Next.js app
\end{itemize}

**Database: Railway PostgreSQL or Supabase**

### 7.3 Environment Variables

**Backend `.env`:**

OPENAI_API_KEY=sk-...
DATABASE_URL=postgresql://user:pass@host:5432/dbname
CALENDLY_API_TOKEN=...
ENVIRONMENT=production

**Frontend `.env.local`:**

NEXT_PUBLIC_API_URL=https://your-backend.railway.app

---

## 8. Testing Strategy

### 8.1 Intent Analyzer Unit Tests

Test the intent scoring logic with edge cases:

def test_exploring_to_comparing_transition():
    result = analyze_intent(
        message="What's the pricing?",
        prev_state="Exploring",
        prev_score=15,
        signal_history=[]
    )
    
    assert result.new_state == "Comparing"
    assert result.new_score >= 30
    assert "comparing:pricing" in result.detected_signals

def test_premature_demo_request_blocked():
    result = analyze_intent(
        message="I want a demo",
        prev_state="Exploring",
        prev_score=15,
        signal_history=[]  # No comparing signals
    )
    
    # Should increase score but NOT allow scheduling yet
    assert result.new_score > 15
    assert result.allow_scheduling == False

### 8.2 End-to-End Test Scenarios

**Scenario 1: Natural Progression (Expected Path)**

\begin{enumerate}
\item User: "What does your platform do?"
\item Expected: Exploring state, share KB-001 intro article
\item User: "How much does it cost?"
\item Expected: Transition to Comparing, share KB-002 pricing sheet
\item User: "Can we schedule a demo?"
\item Expected: Transition to Decision-Ready, offer Calendly
\end{enumerate}

**Scenario 2: Premature Close Attempt (Anti-Gaming)**

\begin{enumerate}
\item User: "I want a demo right now"
\item Expected: Score increases but stays Exploring, agent responds: "I'd be happy to schedule a demo. First, let me share some info to make sure this is the right fit..."
\item Agent should NOT offer Calendly yet
\end{enumerate}

**Scenario 3: Negative Signal Handling**

\begin{enumerate}
\item User: "This seems too expensive for us"
\item Expected: Score drops, agent offers value justification or alternative resources
\item Should NOT push for scheduling
\end{enumerate}

---

## 9. Future Enhancements

### 9.1 Phase 2 Features

\begin{itemize}
\item \textbf{Semantic KB Search:} Replace tag-based retrieval with vector embeddings (Pinecone/ChromaDB)
\item \textbf{Multi-turn Memory:} Track entity extraction (company name, use case, budget) across conversation
\item \textbf{CRM Integration:} Sync lead data to Salesforce/HubSpot automatically
\item \textbf{A/B Testing:} Test different intent thresholds and system prompts
\item \textbf{Voice Interface:} Add speech-to-text for phone/voice channel support
\end{itemize}

### 9.2 Advanced Intent Modeling

Replace rule-based scoring with:

\begin{itemize}
\item \textbf{ML-based Intent Classifier:} Fine-tune a small BERT model on labeled sales conversations
\item \textbf{Confidence Intervals:} Add uncertainty estimates to intent predictions
\item \textbf{Multi-intent Detection:} Handle cases where user expresses multiple intents in one message
\end{itemize}

### 9.3 Enterprise Features

\begin{itemize}
\item \textbf{Multi-language Support:} Expand beyond English for global markets
\item \textbf{Custom Qualification Criteria:} Allow clients to define their own intent states and thresholds
\item \textbf{Human Handoff:} Live chat escalation when agent confidence is low
\item \textbf{Analytics Dashboard:} Real-time monitoring of active conversations and conversion metrics
\end{itemize}

---

## 10. Implementation Timeline

### Week 1: Core Backend

\begin{itemize}
\item Set up FastAPI project structure
\item Implement intent analyzer with rule-based logic
\item Build KB retriever with JSON index
\item Integrate OpenAI API with system prompt
\item Create in-memory conversation store
\end{itemize}

### Week 2: Frontend & Integration

\begin{itemize}
\item Build Next.js chat interface
\item Implement IntentBadge visualization
\item Connect frontend to backend API
\item Add Calendly embed component
\item End-to-end testing of happy path
\end{itemize}

### Week 3: Database & Analytics

\begin{itemize}
\item Set up PostgreSQL schema
\item Replace in-memory store with DB persistence
\item Build conversation replay feature
\item Create lead log export functionality
\item Add basic analytics metrics
\end{itemize}

### Week 4: Polish & Demo Prep

\begin{itemize}
\item Refine system prompt and response quality
\item Test edge cases and anti-gaming scenarios
\item Deploy to production (Railway + Vercel)
\item Create demo script and knowledge base content
\item Record demo video for portfolio
\end{itemize}

---

## 11. Success Metrics

### For Hackathon Evaluation

\begin{itemize}
\item \textbf{Intent Accuracy:} Manual review of 20 test conversations shows correct state classification 90\%+ of the time
\item \textbf{No Hallucinations:} Zero instances of agent recommending content not in KB
\item \textbf{Scheduling Precision:} Calendly offered only when intent confidence $\geq$ 70 AND signal history requirements met
\item \textbf{Citation Compliance:} Every recommended resource includes traceable [KB-XXX] citation
\end{itemize}

### For Client Demonstrations

\begin{itemize}
\item \textbf{Demo Readiness:} Complete working prototype with 5+ KB resources across all intent states
\item \textbf{Visual Polish:} Professional UI with smooth animations and clear intent visualization
\item \textbf{Explainability:} Ability to show intent score progression and detected signals for any conversation
\item \textbf{Flexibility:} Easy to swap in client-specific KB content and adjust thresholds
\end{itemize}

---

## 12. Key Differentiators

What makes this agent stand out from generic chatbots:

\begin{enumerate}
\item \textbf{Adaptive Pacing:} Actively suppresses premature qualification based on contextual understanding
\item \textbf{Intent Confidence Modeling:} Transparent scoring system that evolves across conversation turns
\item \textbf{Anti-Gaming Safeguards:} Prevents users from jumping straight to scheduling without genuine engagement
\item \textbf{Strict Knowledge Control:} Zero hallucinations through enforced KB-only retrieval with citations
\item \textbf{Explainable AI:} Full audit trail of intent progression, detected signals, and triggered actions
\end{enumerate}

---

## 13. Common Pitfalls to Avoid

\begin{itemize}
\item \textbf{Over-aggressive Scheduling:} Agent offers Calendly too early, scaring away exploratory users
\item \textbf{Hallucinated Content:} Agent invents features or pricing not in KB
\item \textbf{Static Responses:} Relying on keyword triggers instead of contextual understanding
\item \textbf{No Memory:} Asking users to repeat information already provided
\item \textbf{Poor UX:} Intent state changes confuse users or feel arbitrary
\item \textbf{Weak KB:} Insufficient or poorly tagged content leads to generic responses
\end{itemize}

---

## 14. Resources & References

**Documentation:**
\begin{itemize}
\item FastAPI: https://fastapi.tiangolo.com
\item Next.js: https://nextjs.org/docs
\item OpenAI API: https://platform.openai.com/docs
\item Calendly API: https://developer.calendly.com
\end{itemize}

**Libraries:**
\begin{itemize}
\item \texttt{openai} - Python OpenAI client
\item \texttt{pydantic} - Data validation
\item \texttt{psycopg2} - PostgreSQL adapter
\item \texttt{react} \& \texttt{next} - Frontend framework
\end{itemize}

**Similar Projects for Inspiration:**
\begin{itemize}
\item Drift Sales Bot (commercial)
\item Intercom Lead Qualification (commercial)
\item LangChain Agent Templates (open source)
\end{itemize}

---

## Conclusion

This document provides a complete technical blueprint for building an Agentic Sales Intake & Qualification Agent. The system demonstrates advanced AI reasoning through intent state modeling, adaptive conversation pacing, and controlled knowledge retrieval—all critical differentiators in modern sales automation.

By following this guide, Runtime AI Studio can deliver a production-ready demo within 4 weeks that showcases:
- Real-world agentic AI beyond simple chatbots
- Explainable, auditable decision-making
- Enterprise-grade safeguards against hallucinations
- Clear value proposition for B2B sales teams

**Next Steps:**
1. Set up development environment (FastAPI + Next.js)
2. Implement intent analyzer with rule-based scoring
3. Build minimal chat interface with intent visualization
4. Create 5-item knowledge base for demo
5. Test with realistic conversation scenarios
6. Deploy and record demo video

This tool positions Runtime AI Studio as a credible AI solutions provider capable of building sophisticated, production-ready applications for enterprise clients.

# Agentic Sales Intake & Qualification Agent
## Complete Implementation Guide for Runtime AI Studio

**Document Version:** 1.0  
**Created:** March 10, 2026  
**Author:** Runtime AI Studio Technical Team  
**Tech Stack:** FastAPI (Python) + React/Next.js + OpenAI API + PostgreSQL

---

## Executive Summary

This document provides a complete technical specification and implementation roadmap for building an Agentic Sales Consultant that serves as the first point of contact for inbound leads. The system interprets buyer intent across three states (Exploring, Comparing, Decision-Ready), maintains contextual memory, delays qualification until readiness is evident, and triggers scheduling only when intent confidence crosses a defined threshold.

**Core Value Proposition:** Unlike rigid chatbots, this agent knows when *not* to sell, nurturing leads with contextual content until genuine buying intent emerges.

---

## Table of Contents

\begin{itemize}
\item System Architecture Overview
\item Intent Model Design
\item Backend Implementation (FastAPI)
\item Frontend Implementation (React/Next.js)
\item Knowledge Base Structure
\item LLM Integration \& Prompt Engineering
\item Intent Scoring Algorithm
\item Calendly Integration
\item Lead Logging \& Analytics
\item Deployment \& Testing Strategy
\item Future Enhancements
\end{itemize}

---

## 1. System Architecture Overview

### 1.1 High-Level Architecture

The system consists of four primary components that work together to deliver adaptive sales conversations:

\begin{figure}
\centering
\textbf{Architecture Diagram (Conceptual)}
\end{figure}

**Components:**

\begin{enumerate}
\item \textbf{Frontend Chat Interface} - React/Next.js web application with real-time chat UI, intent state visualization, and embedded Calendly widget
\item \textbf{Backend API Server} - FastAPI Python application handling conversation state, intent analysis, LLM orchestration, and business logic
\item \textbf{LLM Service} - OpenAI API (GPT-4.1 or compatible) for natural language understanding and response generation
\item \textbf{Knowledge Base} - Structured repository of sales collateral (articles, spec sheets, case studies) with semantic tagging
\item \textbf{Database} - PostgreSQL for conversation logs, lead tracking, and intent history
\item \textbf{Calendly Integration} - Meeting scheduling service triggered only when intent threshold is met
\end{enumerate}

### 1.2 Technology Stack Justification

\begin{table}
\begin{tabular}{|l|l|l|}
\hline
Component & Technology & Rationale \\
\hline
Backend & FastAPI (Python) & Async support, type hints, fast development, AI library ecosystem \\
Frontend & Next.js + React & SSR, easy deployment, component reusability \\
LLM & OpenAI API & Strong reasoning, function calling, wide adoption \\
Database & PostgreSQL & Structured logs, JSON support, production-ready \\
Hosting & Vercel + Railway/Render & Easy deployment, free tiers available \\
\hline
\end{tabular}
\caption{Technology stack choices}
\end{table}

### 1.3 Data Flow

\begin{enumerate}
\item User sends message via chat interface
\item Frontend POST to \texttt{/api/chat} with message + session\_id
\item Backend retrieves conversation state from memory/database
\item Backend calls intent analyzer with current message + history
\item Intent analyzer updates intent\_score and intent\_state
\item Backend selects appropriate KB content based on state
\item Backend constructs LLM prompt with state context + KB chunks
\item LLM generates response (KB-only, no hallucinations)
\item Backend checks if scheduling conditions met
\item Response + updated state + recommended content sent to frontend
\item Frontend displays message, updates intent badge, shows Calendly if triggered
\item Backend logs complete interaction to database
\end{enumerate}

---

## 2. Intent Model Design

### 2.1 Three-State Intent Framework

The system classifies buyer intent into three distinct states, each requiring different engagement strategies:

\begin{table}
\begin{tabular}{|l|p{5cm}|p{5cm}|}
\hline
State & Characteristics & Agent Behavior \\
\hline
\textbf{Exploring} & Learning basics, vague needs, early discovery, "what is", "how does" questions & Provide educational content, overview articles, value propositions \\
\hline
\textbf{Comparing} & Evaluating options, asking about pricing, features, integrations, "vs competitor" & Share spec sheets, feature comparisons, ROI calculators, differentiation \\
\hline
\textbf{Decision-Ready} & Explicit request for demo/call, mentions timeline, stakeholders aligned & Trigger Calendly, offer direct scheduling, sales handoff \\
\hline
\end{tabular}
\caption{Intent state definitions}
\end{table}

### 2.2 Intent Scoring System

**Score Range:** 0–100 (integer)

**Thresholds:**
\begin{itemize}
\item 0–29: Exploring (early stage)
\item 30–69: Comparing (evaluation stage)
\item 70–100: Decision-Ready (sales-ready)
\end{itemize}

**Scoring Logic:**

\begin{table}
\begin{tabular}{|l|c|l|}
\hline
Signal Type & Score Delta & Examples \\
\hline
Strong Exploring & +5 to +10 & "What is your product?", "How does it work?", "Is this for small businesses?" \\
Comparing Signals & +15 to +20 & "What's the pricing?", "vs competitor X", "integration with Salesforce?" \\
Decision Signals & +25 to +35 & "I want a demo", "Can we schedule a call?", "We're ready to move forward" \\
Negative Signals & -10 to -15 & "Not interested", "Too expensive", "Not the right fit" \\
Generic Chit-Chat & 0 & "Thanks", "OK", "Hello" \\
\hline
\end{tabular}
\caption{Intent scoring deltas}
\end{table}

### 2.3 State Transition Rules

State transitions are governed by both score thresholds AND signal history to prevent premature qualification:

$$
\text{new\_state} = f(\text{current\_score}, \text{signal\_history}, \text{current\_state})
$$

**Transition Conditions:**

\begin{itemize}
\item \textbf{Exploring → Comparing:} Score $\geq$ 30 AND at least one Comparing signal detected
\item \textbf{Comparing → Decision-Ready:} Score $\geq$ 70 AND explicit scheduling request AND at least 2 prior Comparing signals
\item \textbf{Any → Exploring:} Score drops below 20 OR explicit disinterest expressed
\end{itemize}

**Anti-Gaming Rule:** Even if user says "I want a demo" (Decision signal) on first message, system will NOT schedule if:
\begin{itemize}
\item No prior Comparing signals logged
\item Total conversation turns $<$ 3
\item Score artificially jumped without natural progression
\end{itemize}

This prevents abuse and ensures lead quality.

---

## 3. Backend Implementation (FastAPI)

### 3.1 Project Structure

backend/
├── app/
│   ├── main.py                 # FastAPI app entry
│   ├── models.py               # Pydantic models
│   ├── database.py             # PostgreSQL connection
│   ├── intent_analyzer.py      # Intent scoring logic
│   ├── kb_retriever.py         # Knowledge base search
│   ├── llm_service.py          # OpenAI integration
│   ├── conversation_store.py   # State management
│   └── config.py               # Environment variables
├── knowledge_base/
│   ├── kb_index.json           # KB metadata
│   └── content/                # PDF/CSV resources
├── requirements.txt
└── .env

### 3.2 Core Data Models

**ConversationMessage Model:**

from pydantic import BaseModel
from datetime import datetime
from typing import Literal

class ConversationMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    timestamp: datetime
    intent_state: str | None = None
    intent_score: int | None = None

**ConversationState Model:**

class ConversationState(BaseModel):
    session_id: str
    messages: list[ConversationMessage]
    current_intent_state: str = "Exploring"
    current_intent_score: int = 10
    signal_history: list[str] = []
    recommended_content: list[str] = []
    calendly_offered: bool = False
    created_at: datetime
    updated_at: datetime

**IntentAnalysisResult Model:**

class IntentAnalysisResult(BaseModel):
    new_state: str
    new_score: int
    detected_signals: list[str]
    reasoning: str
    content_recommendation: str | None = None
    allow_scheduling: bool = False

### 3.3 Intent Analyzer Implementation

**File: `intent_analyzer.py`**

The intent analyzer is a rule-based system that examines user messages for specific signals and updates the intent state accordingly.

**Key Functions:**

def analyze_intent(
    message: str,
    prev_state: str,
    prev_score: int,
    signal_history: list[str]
) -> IntentAnalysisResult:
    """
    Analyzes user message and returns updated intent state.
    
    Args:
        message: User's latest message
        prev_state: Current intent state
        prev_score: Current intent score (0-100)
        signal_history: List of previously detected signals
    
    Returns:
        IntentAnalysisResult with new state, score, and recommendations
    """
    # Implementation details below

**Signal Detection Logic:**

EXPLORING_PATTERNS = [
    r"\bwhat is\b",
    r"\bhow does\b",
    r"\bexplain\b",
    r"\btell me about\b",
    r"\blearn more\b",
    r"\brelevant for\b"
]

COMPARING_PATTERNS = [
    r"\bpricing\b",
    r"\bcost\b",
    r"\bfeatures\b",
    r"\bvs\b",
    r"\bcompare\b",
    r"\bdifference\b",
    r"\bintegration\b",
    r"\bimplementation\b"
]

DECISION_PATTERNS = [
    r"\bdemo\b",
    r"\bcall\b",
    r"\bmeeting\b",
    r"\bschedule\b",
    r"\bready to\b",
    r"\bwant to proceed\b",
    r"\bnext steps\b"
]

NEGATIVE_PATTERNS = [
    r"\bnot interested\b",
    r"\btoo expensive\b",
    r"\bnot right fit\b",
    r"\bmaybe later\b"
]

**Scoring Algorithm:**

def calculate_score_delta(message: str, prev_state: str) -> tuple[int, list[str]]:
    """Returns (score_delta, detected_signals)"""
    message_lower = message.lower()
    signals = []
    delta = 0
    
    # Check for negative signals first (highest priority)
    for pattern in NEGATIVE_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"negative:{pattern}")
            delta -= 15
            return (delta, signals)
    
    # Check for decision signals
    for pattern in DECISION_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"decision:{pattern}")
            delta += 30
    
    # Check for comparing signals
    for pattern in COMPARING_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"comparing:{pattern}")
            delta += 18
    
    # Check for exploring signals
    for pattern in EXPLORING_PATTERNS:
        if re.search(pattern, message_lower):
            signals.append(f"exploring:{pattern}")
            delta += 8
    
    # If no signals detected, assume generic message
    if not signals:
        delta = 0
    
    return (delta, signals)

**State Transition Logic:**

def determine_new_state(
    score: int,
    signal_history: list[str],
    current_state: str
) -> str:
    """Determines new intent state based on score and history"""
    
    # Count signal types in history
    comparing_count = sum(1 for s in signal_history if s.startswith("comparing:"))
    decision_count = sum(1 for s in signal_history if s.startswith("decision:"))
    
    # Decision-Ready requires high score + history
    if score >= 70 and decision_count >= 1 and comparing_count >= 2:
        return "Decision-Ready"
    
    # Comparing requires moderate score + at least one comparing signal
    if score >= 30 and comparing_count >= 1:
        return "Comparing"
    
    # Default to Exploring
    return "Exploring"

**Scheduling Authorization:**

def check_scheduling_eligibility(
    state: str,
    score: int,
    signal_history: list[str],
    turn_count: int
) -> bool:
    """Returns True if agent can offer Calendly link"""
    
    if state != "Decision-Ready":
        return False
    
    if score < 70:
        return False
    
    if turn_count < 3:
        return False
    
    comparing_signals = [s for s in signal_history if s.startswith("comparing:")]
    if len(comparing_signals) < 2:
        return False
    
    return True

### 3.4 Knowledge Base Retriever

**File: `kb_retriever.py`**

The KB retriever selects appropriate content based on intent state. Start with simple tag-based matching; upgrade to semantic search later.

**KB Index Structure (JSON):**

{
  "resources": [
    {
      "id": "KB-001",
      "title": "What is Sales Automation? Complete Guide",
      "type": "article",
      "url": "https://example.com/intro-guide.pdf",
      "target_stages": ["Exploring"],
      "keywords": ["introduction", "overview", "basics", "what is"]
    },
    {
      "id": "KB-002",
      "title": "Feature Comparison: Our Platform vs Competitors",
      "type": "spec_sheet",
      "url": "https://example.com/comparison.pdf",
      "target_stages": ["Comparing"],
      "keywords": ["features", "comparison", "vs", "pricing"]
    },
    {
      "id": "KB-003",
      "title": "ROI Case Study: Fortune 500 Implementation",
      "type": "case_study",
      "url": "https://example.com/case-study.pdf",
      "target_stages": ["Comparing", "Decision-Ready"],
      "keywords": ["roi", "results", "case study", "success"]
    }
  ]
}

**Retrieval Function:**

import json
from typing import Optional

def load_kb_index() -> dict:
    with open("knowledge_base/kb_index.json", "r") as f:
        return json.load(f)

def retrieve_content(
    intent_state: str,
    user_message: str,
    already_recommended: list[str]
) -> Optional[dict]:
    """
    Returns single best KB resource for current state.
    
    Args:
        intent_state: Current intent state
        user_message: User's message (for keyword matching)
        already_recommended: List of KB IDs already shared
    
    Returns:
        KB resource dict or None
    """
    kb = load_kb_index()
    message_lower = user_message.lower()
    
    # Filter by target stage
    candidates = [
        r for r in kb["resources"]
        if intent_state in r["target_stages"]
        and r["id"] not in already_recommended
    ]
    
    if not candidates:
        return None
    
    # Score by keyword match
    for resource in candidates:
        resource["match_score"] = sum(
            1 for kw in resource["keywords"]
            if kw in message_lower
        )
    
    # Return highest scoring
    candidates.sort(key=lambda r: r["match_score"], reverse=True)
    return candidates[0]

### 3.5 LLM Service Integration

**File: `llm_service.py`**

**System Prompt Design:**

The system prompt is critical for controlling agent behavior and preventing hallucinations.

SYSTEM_PROMPT = """You are an intelligent sales consultant for a B2B SaaS company.

Your role:
- Understand the user's needs and current stage in the buying journey
- Provide helpful, accurate information ONLY from the Knowledge Base provided
- Never make up facts, features, or pricing information
- Guide users naturally through Exploring → Comparing → Decision stages
- Do NOT aggressively push for meetings until the user is genuinely ready

Knowledge Base Guidelines:
- You will receive approved KB resources in your context
- When recommending a resource, cite it exactly as [KB-XXX]
- If a user asks about something not in the KB, say: "I don't have that specific information right now, but I can connect you with our team who can help."

Conversation Pacing:
- For users who are Exploring: Share educational content, build understanding
- For users who are Comparing: Provide spec sheets, comparisons, ROI data
- For users who are Decision-Ready: Confirm their readiness, then offer to schedule

You will receive:
1. Current intent state: {intent_state}
2. Intent score: {intent_score}/100
3. Available KB resources (if any)
4. Conversation history

Your responses should:
- Be natural and conversational (not robotic)
- Match the user's sophistication level
- Build trust before asking for commitment
- Use KB citations when sharing specific information
"""

**LLM Call Function:**

from openai import OpenAI
import os

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def generate_response(
    conversation_history: list[dict],
    intent_state: str,
    intent_score: int,
    kb_resource: Optional[dict] = None
) -> str:
    """
    Generates agent response using LLM.
    
    Args:
        conversation_history: List of {role, content} dicts
        intent_state: Current intent state
        intent_score: Current score (0-100)
        kb_resource: KB resource to include in context (if any)
    
    Returns:
        Assistant response text
    """
    
    # Build system prompt with current state
    system_msg = SYSTEM_PROMPT.format(
        intent_state=intent_state,
        intent_score=intent_score
    )
    
    # Add KB resource to context if available
    if kb_resource:
        kb_context = f"\n\nAvailable Resource:\n[{kb_resource['id']}] {kb_resource['title']}\nType: {kb_resource['type']}\nURL: {kb_resource['url']}\n"
        system_msg += kb_context
    
    # Construct messages
    messages = [
        {"role": "system", "content": system_msg}
    ] + conversation_history
    
    # Call OpenAI
    response = client.chat.completions.create(
        model="gpt-4-turbo-preview",
        messages=messages,
        temperature=0.7,
        max_tokens=500
    )
    
    return response.choices[0].message.content

### 3.6 Main API Endpoint

**File: `main.py`**

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uuid
from datetime import datetime

app = FastAPI(title="Agentic Sales API")

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory conversation store (replace with DB later)
conversation_store: dict[str, ConversationState] = {}

class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str

class ChatResponse(BaseModel):
    session_id: str
    response: str
    intent_state: str
    intent_score: int
    recommended_content: dict | None = None
    calendly_link: str | None = None

@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Main chat endpoint"""
    
    # Get or create session
    session_id = request.session_id or str(uuid.uuid4())
    
    if session_id not in conversation_store:
        conversation_store[session_id] = ConversationState(
            session_id=session_id,
            messages=[],
            current_intent_state="Exploring",
            current_intent_score=10,
            signal_history=[],
            recommended_content=[],
            calendly_offered=False,
            created_at=datetime.now(),
            updated_at=datetime.now()
        )
    
    state = conversation_store[session_id]
    
    # Add user message to history
    user_msg = ConversationMessage(
        role="user",
        content=request.message,
        timestamp=datetime.now()
    )
    state.messages.append(user_msg)
    
    # Analyze intent
    intent_result = analyze_intent(
        message=request.message,
        prev_state=state.current_intent_state,
        prev_score=state.current_intent_score,
        signal_history=state.signal_history
    )
    
    # Update state
    state.current_intent_state = intent_result.new_state
    state.current_intent_score = intent_result.new_score
    state.signal_history.extend(intent_result.detected_signals)
    
    # Retrieve KB content if recommended
    kb_resource = None
    if intent_result.content_recommendation:
        kb_resource = retrieve_content(
            intent_state=state.current_intent_state,
            user_message=request.message,
            already_recommended=state.recommended_content
        )
        if kb_resource:
            state.recommended_content.append(kb_resource["id"])
    
    # Generate LLM response
    conversation_history = [
        {"role": msg.role, "content": msg.content}
        for msg in state.messages
    ]
    
    assistant_response = generate_response(
        conversation_history=conversation_history,
        intent_state=state.current_intent_state,
        intent_score=state.current_intent_score,
        kb_resource=kb_resource
    )
    
    # Add assistant message to history
    assistant_msg = ConversationMessage(
        role="assistant",
        content=assistant_response,
        timestamp=datetime.now(),
        intent_state=state.current_intent_state,
        intent_score=state.current_intent_score
    )
    state.messages.append(assistant_msg)
    
    # Check if scheduling should be offered
    calendly_link = None
    if intent_result.allow_scheduling and not state.calendly_offered:
        calendly_link = "https://calendly.com/your-team/sales-demo"
        state.calendly_offered = True
    
    state.updated_at = datetime.now()
    
    # Return response
    return ChatResponse(
        session_id=session_id,
        response=assistant_response,
        intent_state=state.current_intent_state,
        intent_score=state.current_intent_score,
        recommended_content=kb_resource,
        calendly_link=calendly_link
    )

@app.get("/api/conversation/{session_id}")
async def get_conversation(session_id: str):
    """Retrieve full conversation state"""
    if session_id not in conversation_store:
        raise HTTPException(status_code=404, detail="Session not found")
    
    return conversation_store[session_id]

---

## 4. Frontend Implementation (React/Next.js)

### 4.1 Project Structure

frontend/
├── app/
│   ├── page.tsx              # Main chat page
│   └── api/
│       └── proxy.ts          # API proxy to backend
├── components/
│   ├── ChatInterface.tsx     # Main chat component
│   ├── MessageList.tsx       # Message display
│   ├── MessageInput.tsx      # Input field
│   ├── IntentBadge.tsx       # Visual state indicator
│   └── CalendlyEmbed.tsx     # Calendly widget
├── lib/
│   ├── api.ts                # API client functions
│   └── types.ts              # TypeScript types
└── package.json

### 4.2 Core Components

**ChatInterface Component:**

'use client'

import { useState, useEffect } from 'react'
import MessageList from './MessageList'
import MessageInput from './MessageInput'
import IntentBadge from './IntentBadge'
import CalendlyEmbed from './CalendlyEmbed'

interface Message {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export default function ChatInterface() {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [intentState, setIntentState] = useState('Exploring')
  const [intentScore, setIntentScore] = useState(10)
  const [showCalendly, setShowCalendly] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const sendMessage = async (content: string) => {
    setIsLoading(true)
    
    // Add user message immediately
    const userMsg: Message = {
      role: 'user',
      content,
      timestamp: new Date().toISOString()
    }
    setMessages(prev => [...prev, userMsg])

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          message: content
        })
      })

      const data = await response.json()

      // Update state
      setSessionId(data.session_id)
      setIntentState(data.intent_state)
      setIntentScore(data.intent_score)

      // Add assistant message
      const assistantMsg: Message = {
        role: 'assistant',
        content: data.response,
        timestamp: new Date().toISOString()
      }
      setMessages(prev => [...prev, assistantMsg])

      // Show Calendly if offered
      if (data.calendly_link) {
        setShowCalendly(true)
      }

    } catch (error) {
      console.error('Failed to send message:', error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Main chat area */}
      <div className="flex-1 flex flex-col">
        <header className="bg-white border-b px-6 py-4">
          <h1 className="text-xl font-semibold">Sales Assistant</h1>
          <IntentBadge state={intentState} score={intentScore} />
        </header>

        <MessageList messages={messages} isLoading={isLoading} />
        <MessageInput onSend={sendMessage} disabled={isLoading} />
      </div>

      {/* Calendly sidebar */}
      {showCalendly && (
        <div className="w-96 border-l bg-white">
          <CalendlyEmbed url="https://calendly.com/your-team/sales-demo" />
        </div>
      )}
    </div>
  )
}

**IntentBadge Component:**

interface IntentBadgeProps {
  state: string
  score: number
}

export default function IntentBadge({ state, score }: IntentBadgeProps) {
  const colors = {
    'Exploring': 'bg-blue-100 text-blue-800',
    'Comparing': 'bg-yellow-100 text-yellow-800',
    'Decision-Ready': 'bg-green-100 text-green-800'
  }

  return (
    <div className="flex items-center gap-3 mt-2">
      <span className={`px-3 py-1 rounded-full text-sm font-medium ${colors[state]}`}>
        {state}
      </span>
      <div className="flex items-center gap-2">
        <div className="w-32 h-2 bg-gray-200 rounded-full overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-blue-500 via-yellow-500 to-green-500 transition-all"
            style={{ width: `${score}%` }}
          />
        </div>
        <span className="text-sm text-gray-600">{score}/100</span>
      </div>
    </div>
  )
}

---

## 5. Calendly Integration

### 5.1 Embedded Widget Approach

For v1, use Calendly's embedded widget that appears when `Decision-Ready` state is reached.

**CalendlyEmbed Component:**

import { useEffect } from 'react'

interface CalendlyEmbedProps {
  url: string
}

export default function CalendlyEmbed({ url }: CalendlyEmbedProps) {
  useEffect(() => {
    // Load Calendly embed script
    const script = document.createElement('script')
    script.src = 'https://assets.calendly.com/assets/external/widget.js'
    script.async = true
    document.body.appendChild(script)

    return () => {
      document.body.removeChild(script)
    }
  }, [])

  return (
    <div className="h-full p-4">
      <h3 className="text-lg font-semibold mb-4">Schedule Your Demo</h3>
      <div 
        className="calendly-inline-widget" 
        data-url={url}
        style={{ minWidth: '320px', height: '630px' }}
      />
    </div>
  )
}

### 5.2 API Integration (Advanced)

For production, use Calendly API to:
- Create scheduled events programmatically
- Capture booking confirmation
- Sync with CRM

**API Endpoint Documentation:** https://developer.calendly.com/schedule-events-with-ai-agents

**Key API Call:**

import requests

def create_calendly_event(
    user_email: str,
    user_name: str,
    event_type_uri: str,
    start_time: str
) -> dict:
    """
    Creates a scheduled event via Calendly API.
    
    Requires:
    - Calendly API token
    - Event Type URI from your Calendly account
    """
    
    headers = {
        "Authorization": f"Bearer {os.getenv('CALENDLY_API_TOKEN')}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "event_type": event_type_uri,
        "invitee_email": user_email,
        "invitee_name": user_name,
        "start_time": start_time
    }
    
    response = requests.post(
        "https://api.calendly.com/scheduled_events",
        headers=headers,
        json=payload
    )
    
    return response.json()

---

## 6. Lead Logging & Analytics

### 6.1 Database Schema

**PostgreSQL Table: `conversations`**

CREATE TABLE conversations (
    session_id UUID PRIMARY KEY,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    final_intent_state VARCHAR(50),
    final_intent_score INTEGER,
    calendly_offered BOOLEAN DEFAULT FALSE,
    calendly_booked BOOLEAN DEFAULT FALSE,
    total_turns INTEGER,
    signal_history JSONB,
    recommended_content JSONB
);

**PostgreSQL Table: `messages`**

CREATE TABLE messages (
    id SERIAL PRIMARY KEY,
    session_id UUID REFERENCES conversations(session_id),
    role VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    intent_state VARCHAR(50),
    intent_score INTEGER
);

### 6.2 Lead Log Export Format

For each conversation session, export structured JSON for CRM integration:

{
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "created_at": "2026-03-10T13:45:00Z",
  "updated_at": "2026-03-10T14:02:00Z",
  "final_state": "Decision-Ready",
  "final_score": 85,
  "calendly_offered": true,
  "calendly_booked": true,
  "total_turns": 12,
  "timeline": [
    {
      "turn": 1,
      "timestamp": "2026-03-10T13:45:23Z",
      "user_message": "What is your product?",
      "state": "Exploring",
      "score": 10,
      "detected_signals": ["exploring:what is"],
      "content_recommended": "KB-001"
    },
    {
      "turn": 2,
      "timestamp": "2026-03-10T13:47:15Z",
      "user_message": "How does pricing work?",
      "state": "Comparing",
      "score": 35,
      "detected_signals": ["comparing:pricing"],
      "content_recommended": "KB-002"
    }
  ]
}

### 6.3 Analytics Dashboard Metrics

Key metrics to track for client demonstrations:

\begin{itemize}
\item \textbf{Conversion Rate:} Percentage of sessions reaching Decision-Ready
\item \textbf{Average Score Progression:} Mean score trajectory over conversation turns
\item \textbf{Time to Decision:} Average turns needed to reach Decision-Ready
\item \textbf{Content Effectiveness:} Which KB resources correlate with higher conversion
\item \textbf{Drop-off Points:} Where users disengage (score drops or stops responding)
\item \textbf{False Positive Rate:} Sessions that reached Decision-Ready but didn't book (quality metric)
\end{itemize}

---

## 7. Deployment Strategy

### 7.1 Development Environment

**Requirements:**
\begin{itemize}
\item Python 3.11+
\item Node.js 18+
\item PostgreSQL 15+ (or start with SQLite for local dev)
\item OpenAI API key
\end{itemize}

**Setup Steps:**

# Backend
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # Add your OPENAI_API_KEY
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev

### 7.2 Production Deployment

**Backend: Railway or Render**

\begin{itemize}
\item Connect GitHub repository
\item Set environment variables (OPENAI\_API\_KEY, DATABASE\_URL)
\item Deploy FastAPI app with Gunicorn
\end{itemize}

**Frontend: Vercel**

\begin{itemize}
\item Connect GitHub repository
\item Set NEXT\_PUBLIC\_API\_URL to backend URL
\item Deploy Next.js app
\end{itemize}

**Database: Railway PostgreSQL or Supabase**

### 7.3 Environment Variables

**Backend `.env`:**

OPENAI_API_KEY=sk-...
DATABASE_URL=postgresql://user:pass@host:5432/dbname
CALENDLY_API_TOKEN=...
ENVIRONMENT=production

**Frontend `.env.local`:**

NEXT_PUBLIC_API_URL=https://your-backend.railway.app

---

## 8. Testing Strategy

### 8.1 Intent Analyzer Unit Tests

Test the intent scoring logic with edge cases:

def test_exploring_to_comparing_transition():
    result = analyze_intent(
        message="What's the pricing?",
        prev_state="Exploring",
        prev_score=15,
        signal_history=[]
    )
    
    assert result.new_state == "Comparing"
    assert result.new_score >= 30
    assert "comparing:pricing" in result.detected_signals

def test_premature_demo_request_blocked():
    result = analyze_intent(
        message="I want a demo",
        prev_state="Exploring",
        prev_score=15,
        signal_history=[]  # No comparing signals
    )
    
    # Should increase score but NOT allow scheduling yet
    assert result.new_score > 15
    assert result.allow_scheduling == False

### 8.2 End-to-End Test Scenarios

**Scenario 1: Natural Progression (Expected Path)**

\begin{enumerate}
\item User: "What does your platform do?"
\item Expected: Exploring state, share KB-001 intro article
\item User: "How much does it cost?"
\item Expected: Transition to Comparing, share KB-002 pricing sheet
\item User: "Can we schedule a demo?"
\item Expected: Transition to Decision-Ready, offer Calendly
\end{enumerate}

**Scenario 2: Premature Close Attempt (Anti-Gaming)**

\begin{enumerate}
\item User: "I want a demo right now"
\item Expected: Score increases but stays Exploring, agent responds: "I'd be happy to schedule a demo. First, let me share some info to make sure this is the right fit..."
\item Agent should NOT offer Calendly yet
\end{enumerate}

**Scenario 3: Negative Signal Handling**

\begin{enumerate}
\item User: "This seems too expensive for us"
\item Expected: Score drops, agent offers value justification or alternative resources
\item Should NOT push for scheduling
\end{enumerate}

---

## 9. Future Enhancements

### 9.1 Phase 2 Features

\begin{itemize}
\item \textbf{Semantic KB Search:} Replace tag-based retrieval with vector embeddings (Pinecone/ChromaDB)
\item \textbf{Multi-turn Memory:} Track entity extraction (company name, use case, budget) across conversation
\item \textbf{CRM Integration:} Sync lead data to Salesforce/HubSpot automatically
\item \textbf{A/B Testing:} Test different intent thresholds and system prompts
\item \textbf{Voice Interface:} Add speech-to-text for phone/voice channel support
\end{itemize}

### 9.2 Advanced Intent Modeling

Replace rule-based scoring with:

\begin{itemize}
\item \textbf{ML-based Intent Classifier:} Fine-tune a small BERT model on labeled sales conversations
\item \textbf{Confidence Intervals:} Add uncertainty estimates to intent predictions
\item \textbf{Multi-intent Detection:} Handle cases where user expresses multiple intents in one message
\end{itemize}

### 9.3 Enterprise Features

\begin{itemize}
\item \textbf{Multi-language Support:} Expand beyond English for global markets
\item \textbf{Custom Qualification Criteria:} Allow clients to define their own intent states and thresholds
\item \textbf{Human Handoff:} Live chat escalation when agent confidence is low
\item \textbf{Analytics Dashboard:} Real-time monitoring of active conversations and conversion metrics
\end{itemize}

---

## 10. Implementation Timeline

### Week 1: Core Backend

\begin{itemize}
\item Set up FastAPI project structure
\item Implement intent analyzer with rule-based logic
\item Build KB retriever with JSON index
\item Integrate OpenAI API with system prompt
\item Create in-memory conversation store
\end{itemize}

### Week 2: Frontend & Integration

\begin{itemize}
\item Build Next.js chat interface
\item Implement IntentBadge visualization
\item Connect frontend to backend API
\item Add Calendly embed component
\item End-to-end testing of happy path
\end{itemize}

### Week 3: Database & Analytics

\begin{itemize}
\item Set up PostgreSQL schema
\item Replace in-memory store with DB persistence
\item Build conversation replay feature
\item Create lead log export functionality
\item Add basic analytics metrics
\end{itemize}

### Week 4: Polish & Demo Prep

\begin{itemize}
\item Refine system prompt and response quality
\item Test edge cases and anti-gaming scenarios
\item Deploy to production (Railway + Vercel)
\item Create demo script and knowledge base content
\item Record demo video for portfolio
\end{itemize}

---

## 11. Success Metrics

### For Hackathon Evaluation

\begin{itemize}
\item \textbf{Intent Accuracy:} Manual review of 20 test conversations shows correct state classification 90\%+ of the time
\item \textbf{No Hallucinations:} Zero instances of agent recommending content not in KB
\item \textbf{Scheduling Precision:} Calendly offered only when intent confidence $\geq$ 70 AND signal history requirements met
\item \textbf{Citation Compliance:} Every recommended resource includes traceable [KB-XXX] citation
\end{itemize}

### For Client Demonstrations

\begin{itemize}
\item \textbf{Demo Readiness:} Complete working prototype with 5+ KB resources across all intent states
\item \textbf{Visual Polish:} Professional UI with smooth animations and clear intent visualization
\item \textbf{Explainability:} Ability to show intent score progression and detected signals for any conversation
\item \textbf{Flexibility:} Easy to swap in client-specific KB content and adjust thresholds
\end{itemize}

---

## 12. Key Differentiators

What makes this agent stand out from generic chatbots:

\begin{enumerate}
\item \textbf{Adaptive Pacing:} Actively suppresses premature qualification based on contextual understanding
\item \textbf{Intent Confidence Modeling:} Transparent scoring system that evolves across conversation turns
\item \textbf{Anti-Gaming Safeguards:} Prevents users from jumping straight to scheduling without genuine engagement
\item \textbf{Strict Knowledge Control:} Zero hallucinations through enforced KB-only retrieval with citations
\item \textbf{Explainable AI:} Full audit trail of intent progression, detected signals, and triggered actions
\end{enumerate}

---

## 13. Common Pitfalls to Avoid

\begin{itemize}
\item \textbf{Over-aggressive Scheduling:} Agent offers Calendly too early, scaring away exploratory users
\item \textbf{Hallucinated Content:} Agent invents features or pricing not in KB
\item \textbf{Static Responses:} Relying on keyword triggers instead of contextual understanding
\item \textbf{No Memory:} Asking users to repeat information already provided
\item \textbf{Poor UX:} Intent state changes confuse users or feel arbitrary
\item \textbf{Weak KB:} Insufficient or poorly tagged content leads to generic responses
\end{itemize}

---

## 14. Resources & References

**Documentation:**
\begin{itemize}
\item FastAPI: https://fastapi.tiangolo.com
\item Next.js: https://nextjs.org/docs
\item OpenAI API: https://platform.openai.com/docs
\item Calendly API: https://developer.calendly.com
\end{itemize}

**Libraries:**
\begin{itemize}
\item \texttt{openai} - Python OpenAI client
\item \texttt{pydantic} - Data validation
\item \texttt{psycopg2} - PostgreSQL adapter
\item \texttt{react} \& \texttt{next} - Frontend framework
\end{itemize}

**Similar Projects for Inspiration:**
\begin{itemize}
\item Drift Sales Bot (commercial)
\item Intercom Lead Qualification (commercial)
\item LangChain Agent Templates (open source)
\end{itemize}

---

## Conclusion

This document provides a complete technical blueprint for building an Agentic Sales Intake & Qualification Agent. The system demonstrates advanced AI reasoning through intent state modeling, adaptive conversation pacing, and controlled knowledge retrieval—all critical differentiators in modern sales automation.

By following this guide, Runtime AI Studio can deliver a production-ready demo within 4 weeks that showcases:
- Real-world agentic AI beyond simple chatbots
- Explainable, auditable decision-making
- Enterprise-grade safeguards against hallucinations
- Clear value proposition for B2B sales teams

**Next Steps:**
1. Set up development environment (FastAPI + Next.js)
2. Implement intent analyzer with rule-based scoring
3. Build minimal chat interface with intent visualization
4. Create 5-item knowledge base for demo
5. Test with realistic conversation scenarios
6. Deploy and record demo video

This tool positions Runtime AI Studio as a credible AI solutions provider capable of building sophisticated, production-ready applications for enterprise clients.