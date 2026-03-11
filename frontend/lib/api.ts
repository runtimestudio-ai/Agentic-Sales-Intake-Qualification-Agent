import { ChatRequest, ChatResponse, SessionSummary } from './types'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export async function sendMessage(request: ChatRequest): Promise<ChatResponse> {
    const response = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
    })

    if (!response.ok) {
        const error = await response.json().catch(() => ({ detail: 'Unknown error' }))
        throw new Error(error.detail || `HTTP ${response.status}`)
    }

    return response.json()
}

export async function fetchLeads(): Promise<SessionSummary[]> {
    const response = await fetch(`${API_BASE}/api/leads`, {
        cache: 'no-store',
    })

    if (!response.ok) {
        throw new Error(`Failed to fetch leads: ${response.status}`)
    }

    return response.json()
}

export async function fetchConversation(sessionId: string): Promise<SessionSummary> {
    const response = await fetch(`${API_BASE}/api/conversation/${sessionId}`, {
        cache: 'no-store',
    })

    if (!response.ok) {
        throw new Error(`Session not found: ${response.status}`)
    }

    return response.json()
}
