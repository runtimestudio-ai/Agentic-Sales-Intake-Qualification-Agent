export type IntentState = 'Exploring' | 'Comparing' | 'Decision-Ready'

export interface KBResource {
    id: string
    title: string
    type: string
    url: string
    description: string
    similarity?: number
}

export interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    timestamp: string
    intentState?: IntentState
    intentScore?: number
    kbResource?: KBResource
    scoreDelta?: number
    detectedSignals?: string[]
    llmReasoning?: string
    calendlyLink?: string | null
}

export interface ChatResponse {
    session_id: string
    response: string
    intent_state: IntentState
    intent_score: number
    score_delta: number
    detected_signals: string[]
    llm_reasoning: string
    kb_resource: KBResource | null
    calendly_link: string | null
    turn_count: number
}

export interface ChatRequest {
    session_id?: string | null
    message: string
}

export interface LeadLogEntry {
    id: number
    session_id: string
    turn: number
    timestamp: string
    user_message: string
    intent_state: IntentState
    intent_score: number
    score_delta: number
    detected_signals: string[]
    llm_reasoning?: string
    kb_resource_id?: string
    kb_resource_title?: string
    action_taken: string
}

export interface SessionSummary {
    session_id: string
    created_at: string
    updated_at: string
    intent_state: IntentState
    intent_score: number
    turn_count: number
    calendly_offered: boolean
    score_timeline: { turn: number; score: number; state: string }[]
    signal_history: string[]
    recommended_kb_ids: string[]
    lead_logs: LeadLogEntry[]
}
