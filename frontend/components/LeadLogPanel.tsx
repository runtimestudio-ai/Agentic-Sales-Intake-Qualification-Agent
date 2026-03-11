'use client'

import { useState } from 'react'
import { SessionSummary } from '@/lib/types'

interface LeadLogPanelProps {
    sessions: SessionSummary[]
    onRefresh: () => void
    isLoading: boolean
}

function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

const STATE_COLORS = {
    'Exploring': '#4f9cff',
    'Comparing': '#f5a623',
    'Decision-Ready': '#2ecc71',
}

export default function LeadLogPanel({ sessions, onRefresh, isLoading }: LeadLogPanelProps) {
    const [expandedSession, setExpandedSession] = useState<string | null>(null)

    return (
        <div className="flex flex-col h-full bg-transparent w-full">
            <div className="p-5 border-b border-slate-200 flex justify-between items-center bg-white">
                <div>
                    <h2 className="text-base font-bold text-slate-900 m-0 tracking-tight">Lead Log</h2>
                    <span className="text-xs text-slate-500 font-medium">{sessions.length} sessions</span>
                </div>
                <button
                    onClick={onRefresh}
                    className="bg-white border border-slate-200 text-slate-700 w-8 h-8 flex items-center justify-center rounded-md text-sm hover:bg-slate-50 transition-colors shadow-sm"
                    disabled={isLoading}
                    aria-label="Refresh lead log"
                >
                    {isLoading ? (
                        <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-700 rounded-full animate-spin" />
                    ) : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                            <path d="M21 3v5h-5" />
                        </svg>
                    )}
                </button>
            </div>

            {sessions.length === 0 && (
                <div className="flex flex-col items-center justify-center p-8 text-center text-slate-500 h-full">
                    <span className="text-sm font-medium">No sessions yet.</span>
                    <span className="text-xs mt-1 text-slate-400">Start a conversation to see leads here.</span>
                </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
                {sessions.map((session) => {
                    const isExpanded = expandedSession === session.session_id
                    const stateColor = STATE_COLORS[session.intent_state] || '#2563eb'

                    return (
                        <div key={session.session_id} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm transition-all duration-200">
                            <button
                                className="w-full flex justify-between items-center p-4 hover:bg-slate-50 transition-colors text-left"
                                onClick={() => setExpandedSession(isExpanded ? null : session.session_id)}
                                aria-expanded={isExpanded}
                            >
                                <div className="flex items-center gap-3">
                                    <span
                                        className="w-2.5 h-2.5 rounded-full"
                                        style={{ background: stateColor }}
                                    />
                                    <div className="flex flex-col">
                                        <span className="font-mono text-xs font-bold text-slate-900">
                                            {session.session_id.slice(0, 8)}...
                                        </span>
                                        <span className="text-[10px] text-slate-500 font-medium mt-0.5">
                                            {formatDate(session.updated_at)}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span
                                        className="text-[10px] font-bold px-2 py-0.5 rounded-md border"
                                        style={{ color: stateColor, borderColor: `${stateColor}40`, background: `${stateColor}10` }}
                                    >
                                        {session.intent_state}
                                    </span>
                                    <span className="text-sm font-black" style={{ color: stateColor }}>
                                        {session.intent_score}
                                    </span>
                                    <span className="text-xs text-slate-400 ml-1">{isExpanded ? '▲' : '▼'}</span>
                                </div>
                            </button>

                            {isExpanded && (
                                <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col gap-5">
                                    {/* Score timeline mini chart */}
                                    <div className="flex flex-col gap-2">
                                        <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Score Progression</span>
                                        <div className="h-8 relative border-b border-slate-200 flex items-end">
                                            {session.score_timeline.map((t, i) => (
                                                <div
                                                    key={i}
                                                    className="absolute w-1.5 h-1.5 rounded-full -mb-[3px] -ml-[3px]"
                                                    style={{
                                                        left: `${(i / Math.max(session.score_timeline.length - 1, 1)) * 100}%`,
                                                        bottom: `${t.score}%`,
                                                        background: STATE_COLORS[t.state as keyof typeof STATE_COLORS] || '#2563eb',
                                                    }}
                                                    title={`Turn ${t.turn}: ${t.score} (${t.state})`}
                                                />
                                            ))}
                                        </div>
                                        <div className="flex justify-between text-[9px] font-bold text-slate-400 mt-1">
                                            <span>Turn 0</span>
                                            <span>Turn {session.turn_count}</span>
                                        </div>
                                    </div>

                                    {/* Summary stats */}
                                    <div className="flex justify-between bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                                        <div className="flex flex-col items-center flex-1">
                                            <span className="text-lg font-black text-slate-800">{session.turn_count}</span>
                                            <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider mt-0.5">Turns</span>
                                        </div>
                                        <div className="w-[1px] bg-slate-100" />
                                        <div className="flex flex-col items-center flex-1">
                                            <span className="text-lg font-black text-slate-800">{session.recommended_kb_ids.length}</span>
                                            <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider mt-0.5">Resources</span>
                                        </div>
                                        <div className="w-[1px] bg-slate-100" />
                                        <div className="flex flex-col items-center flex-1">
                                            <span className="text-lg font-black text-slate-800">{session.calendly_offered ? '✅' : '—'}</span>
                                            <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider mt-0.5">Calendly</span>
                                        </div>
                                    </div>

                                    {/* Turn-by-turn log */}
                                    <div className="flex flex-col gap-3">
                                        {session.lead_logs.map((log) => (
                                            <div key={log.id} className="bg-white border border-slate-200 p-3 rounded-xl shadow-sm">
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">Turn {log.turn}</span>
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className="text-[10px] font-bold uppercase"
                                                            style={{ color: STATE_COLORS[log.intent_state] || '#2563eb' }}
                                                        >
                                                            {log.intent_state} {log.intent_score}
                                                        </span>
                                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center justify-center ${log.score_delta >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                                                            {log.score_delta >= 0 ? '+' : ''}{log.score_delta}
                                                        </span>
                                                    </div>
                                                </div>
                                                <p className="text-xs text-slate-700 italic mb-2 leading-relaxed">"{log.user_message.slice(0, 100)}{log.user_message.length > 100 ? '...' : ''}"</p>
                                                
                                                {log.detected_signals.length > 0 && (
                                                    <div className="flex flex-wrap gap-1 mb-2">
                                                        {log.detected_signals.map((s, i) => (
                                                            <span key={i} className="text-[9px] uppercase font-bold bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.5 rounded-sm">{s.replace(/_/g, ' ')}</span>
                                                        ))}
                                                    </div>
                                                )}
                                                
                                                <div className="flex flex-col gap-1 mt-2">
                                                    {log.kb_resource_id && (
                                                        <span className="text-[11px] font-medium text-slate-600 flex items-center gap-1.5">
                                                            <span className="text-sm">📎</span> {log.kb_resource_title || log.kb_resource_id}
                                                        </span>
                                                    )}
                                                    {log.action_taken === 'calendly_offered' && (
                                                        <span className="text-[10px] text-amber-700 font-bold flex items-center gap-1.5 bg-amber-50 w-fit px-2 py-1 rounded-md mt-1 border border-amber-200">
                                                            <span className="text-sm">📅</span> Calendly link offered
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
