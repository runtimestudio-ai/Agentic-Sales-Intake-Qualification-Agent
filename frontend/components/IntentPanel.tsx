'use client'

import { IntentState } from '@/lib/types'

interface IntentPanelProps {
    state: IntentState
    score: number
    signals: string[]
    turnCount: number
    reasoning?: string
}

const STATE_CONFIG = {
    'Exploring': {
        label: 'Exploring',
        color: '#2563eb',
        bg: '#eff6ff',
        border: '#bfdbfe',
        icon: '🔍',
        desc: 'Learning & Discovery',
    },
    'Comparing': {
        label: 'Comparing',
        color: '#d97706',
        bg: '#fef3c7',
        border: '#fde68a',
        icon: '⚖️',
        desc: 'Active Evaluation',
    },
    'Decision-Ready': {
        label: 'Decision Ready',
        color: '#059669',
        bg: '#d1fae5',
        border: '#a7f3d0',
        icon: '✅',
        desc: 'Ready to Commit',
    },
}

export default function IntentPanel({ state, score, signals, turnCount, reasoning }: IntentPanelProps) {
    const config = STATE_CONFIG[state]
    const recentSignals = signals.slice(-6).reverse()

    return (
        <div className="flex flex-col gap-6">
            {/* State Badge */}
            <div
                className="flex items-center p-4 rounded-xl border transition-colors duration-200"
                style={{
                    background: config.bg,
                    borderColor: config.border,
                }}
            >
                <span className="text-2xl mr-3">{config.icon}</span>
                <div className="flex flex-col">
                    <span className="block font-bold text-[15px] tracking-tight" style={{ color: config.color }}>{config.label}</span>
                    <span className="text-[11px] text-slate-500 font-medium mt-0.5">{config.desc}</span>
                </div>
            </div>

            {/* Score Bar */}
            <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[11px] font-bold uppercase tracking-wide">
                    <span className="text-slate-500">Intent Confidence</span>
                    <span style={{ color: config.color }}>{score}<span className="text-slate-400">/100</span></span>
                </div>
                <div className="h-2 bg-slate-200 rounded-full relative overflow-hidden">
                    <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                            width: `${score}%`,
                            backgroundColor: config.color,
                        }}
                    />
                    {/* Threshold markers */}
                    <div className="absolute top-0 bottom-0 w-[2px] bg-white opacity-80" style={{ left: '30%' }} title="Comparing threshold (30)" />
                    <div className="absolute top-0 bottom-0 w-[2px] bg-white opacity-80" style={{ left: '70%' }} title="Decision-Ready threshold (70)" />
                </div>
                <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                    <span>0</span>
                    <span className="absolute" style={{ left: '30%' }}>30</span>
                    <span className="absolute" style={{ left: '70%' }}>70</span>
                    <span>100</span>
                </div>
            </div>

            {/* Stats Row */}
            <div className="flex justify-between bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex flex-col items-center flex-1">
                    <span className="text-lg font-black text-slate-800">{turnCount}</span>
                    <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider mt-0.5">Turns</span>
                </div>
                <div className="w-[1px] bg-slate-100" />
                <div className="flex flex-col items-center flex-1">
                    <span className="text-lg font-black text-slate-800">{recentSignals.length}</span>
                    <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider mt-0.5">Signals</span>
                </div>
                <div className="w-[1px] bg-slate-100" />
                <div className="flex flex-col items-center flex-1">
                    <span className="text-lg font-black text-slate-800" style={{ color: config.color }}>{state.split('-')[0]}</span>
                    <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider mt-0.5">Stage</span>
                </div>
            </div>

            {/* Recent Signals */}
            {recentSignals.length > 0 && (
                <div className="flex flex-col gap-2">
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Detected Signals</span>
                    <div className="flex flex-wrap gap-1.5">
                        {recentSignals.map((signal, i) => (
                            <span key={i} className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full text-[11px] font-semibold text-slate-600">
                                {signal.replace(/_/g, ' ')}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* LLM Reasoning */}
            {reasoning && (
                <div className="flex flex-col gap-2">
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Agent Reasoning</span>
                    <p className="text-[12px] text-slate-700 italic p-3 bg-indigo-50/50 rounded-lg border-l-2 border-indigo-400 m-0 leading-relaxed shadow-sm">
                        {reasoning}
                    </p>
                </div>
            )}
        </div>
    )
}
