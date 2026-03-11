'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { ChatMessage, IntentState, SessionSummary } from '@/lib/types'
import { sendMessage, fetchLeads } from '@/lib/api'
import IntentPanel from './IntentPanel'
import MessageBubble from './MessageBubble'
import CalendlyEmbed from './CalendlyEmbed'
import LeadLogPanel from './LeadLogPanel'
import { v4 as uuidv4 } from 'uuid'
import {
  ChartNetworkIcon,
  ImageIcon,
  MapIcon,
  PenToolIcon,
  ScanTextIcon,
  SparklesIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export default function ChatInterface() {
    const [sessionId, setSessionId] = useState<string | null>(null)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    // Intent state
    const [intentState, setIntentState] = useState<IntentState>('Exploring')
    const [intentScore, setIntentScore] = useState(10)
    const [allSignals, setAllSignals] = useState<string[]>([])
    const [turnCount, setTurnCount] = useState(0)
    const [latestReasoning, setLatestReasoning] = useState('')

    // Calendly
    const [showCalendly, setShowCalendly] = useState(false)
    const [calendlyUrl, setCalendlyUrl] = useState('')

    // Lead log
    const [showLeadLog, setShowLeadLog] = useState(false)
    const [sessions, setSessions] = useState<SessionSummary[]>([])
    const [leadsLoading, setLeadsLoading] = useState(false)

    const messagesEndRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLTextAreaElement>(null)

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    const loadLeads = useCallback(async () => {
        setLeadsLoading(true)
        try {
            const data = await fetchLeads()
            setSessions(data)
        } catch (e) {
            console.error('Failed to load leads', e)
        } finally {
            setLeadsLoading(false)
        }
    }, [])

    const handleToggleLeadLog = () => {
        const next = !showLeadLog
        setShowLeadLog(next)
        if (next) loadLeads()
    }

    const handleSend = async () => {
        const trimmed = input.trim()
        if (!trimmed || isLoading) return

        setInput('')
        setError(null)

        const userMsg: ChatMessage = {
            id: uuidv4(),
            role: 'user',
            content: trimmed,
            timestamp: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, userMsg])
        setIsLoading(true)

        try {
            const response = await sendMessage({
                session_id: sessionId,
                message: trimmed,
            })

            setSessionId(response.session_id)
            setIntentState(response.intent_state)
            setIntentScore(response.intent_score)
            setTurnCount(response.turn_count)
            setLatestReasoning(response.llm_reasoning)
            setAllSignals((prev) => [...prev, ...response.detected_signals])

            if (response.calendly_link && !showCalendly) {
                setCalendlyUrl(response.calendly_link)
                setShowCalendly(true)
            }

            const agentMsg: ChatMessage = {
                id: uuidv4(),
                role: 'assistant',
                content: response.response,
                timestamp: new Date().toISOString(),
                intentState: response.intent_state,
                intentScore: response.intent_score,
                kbResource: response.kb_resource || undefined,
                scoreDelta: response.score_delta,
                detectedSignals: response.detected_signals,
                llmReasoning: response.llm_reasoning,
                calendlyLink: response.calendly_link,
            }
            setMessages((prev) => [...prev, agentMsg])
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
            setError(message)
            setMessages((prev) => prev.filter((m) => m.id !== userMsg.id))
            setInput(trimmed)
        } finally {
            setIsLoading(false)
            setTimeout(() => inputRef.current?.focus(), 50)
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSend()
        }
    }

    const handleNewSession = () => {
        setSessionId(null)
        setMessages([])
        setIntentState('Exploring')
        setIntentScore(10)
        setAllSignals([])
        setTurnCount(0)
        setLatestReasoning('')
        setShowCalendly(false)
        setCalendlyUrl('')
        setError(null)
    }

    return (
        <div className="flex w-full max-w-[1200px] h-full max-h-[900px] mx-auto bg-white sm:border border-slate-200 sm:rounded-2xl shadow-sm overflow-hidden flex-col md:flex-row">
            {/* Left: Intent Panel */}
            <aside className="w-full md:w-[320px] shrink-0 h-auto md:h-full flex flex-col bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 py-6 px-6 overflow-y-auto">
                <div className="flex items-center mb-8">
                    <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-xl text-white mr-3">R</div>
                    <div>
                        <div className="text-xl font-bold text-slate-900 leading-none mb-1">Runtime AI</div>
                        <div className="text-xs text-slate-500 font-medium tracking-wide">Product & Engineering Studio</div>
                    </div>
                </div>

                <IntentPanel
                    state={intentState}
                    score={intentScore}
                    signals={allSignals}
                    turnCount={turnCount}
                    reasoning={latestReasoning}
                />

                <div className="flex flex-col gap-3 mt-8">
                    <button
                        className="w-full text-left bg-white border border-slate-200 text-slate-700 py-2.5 px-4 rounded-lg font-medium hover:bg-slate-50 transition-colors"
                        onClick={handleNewSession}
                        aria-label="Start a new conversation"
                    >
                        + New Session
                    </button>
                    <button
                        className={`w-full text-left py-2.5 px-4 rounded-lg font-medium transition-colors border ${showLeadLog ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                        onClick={handleToggleLeadLog}
                        aria-label="Toggle lead log panel"
                    >
                        📊 Lead Log
                    </button>
                </div>
            </aside>

            {/* Center: Chat */}
            <main className="flex-1 min-w-0 flex flex-col relative bg-white">
                <header className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white">
                    <div>
                        <h1 className="text-base font-bold text-slate-900 m-0">Capabilities Guide</h1>
                        <span className="text-xs text-slate-500">
                            {sessionId ? `Session: ${sessionId.slice(0, 8)}...` : 'New Session'}
                        </span>
                    </div>
                    <div className="flex items-center">
                        <span
                            className="text-[11px] font-semibold px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-md mr-3 uppercase tracking-wide"
                            style={{
                                color: intentState === 'Exploring' ? '#2563eb' : intentState === 'Comparing' ? '#d97706' : '#059669',
                            }}
                        >
                            ● {intentState}
                        </span>
                        <span className="text-sm font-bold text-slate-700">{intentScore}/100</span>
                    </div>
                </header>

                {/* Messages */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex flex-col gap-6" id="messages-area">
                    {messages.length === 0 && (
                        <div className="flex flex-col items-center justify-center h-full text-center px-4 space-y-8 py-8 animate-in fade-in zoom-in duration-500">
                            <svg
                                fill="none"
                                height="64"
                                viewBox="0 0 48 48"
                                width="64"
                                xmlns="http://www.w3.org/2000/svg"
                                xmlnsXlink="http://www.w3.org/1999/xlink"
                            >
                                <filter
                                    id="card-a"
                                    colorInterpolationFilters="sRGB"
                                    filterUnits="userSpaceOnUse"
                                    height="54"
                                    width="48"
                                    x="0"
                                    y="-3"
                                >
                                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                                    <feBlend in="SourceGraphic" in2="BackgroundImageFix" mode="normal" result="shape" />
                                    <feColorMatrix in="SourceAlpha" result="hardAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" />
                                    <feOffset dy="-3" />
                                    <feGaussianBlur stdDeviation="1.5" />
                                    <feComposite in2="hardAlpha" k2="-1" k3="1" operator="arithmetic" />
                                    <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.1 0" />
                                    <feBlend in2="shape" mode="normal" result="effect1_innerShadow_3051_46851" />
                                    <feColorMatrix in="SourceAlpha" result="hardAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" />
                                    <feOffset dy="3" />
                                    <feGaussianBlur stdDeviation="1.5" />
                                    <feComposite in2="hardAlpha" k2="-1" k3="1" operator="arithmetic" />
                                    <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.1 0" />
                                    <feBlend in2="effect1_innerShadow_3051_46851" mode="normal" result="effect2_innerShadow_3051_46851" />
                                    <feColorMatrix in="SourceAlpha" result="hardAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" />
                                    <feMorphology in="SourceAlpha" operator="erode" radius="1" result="effect3_innerShadow_3051_46851" />
                                    <feOffset />
                                    <feComposite in2="hardAlpha" k2="-1" k3="1" operator="arithmetic" />
                                    <feColorMatrix type="matrix" values="0 0 0 0 0.0627451 0 0 0 0 0.0941176 0 0 0 0 0.156863 0 0 0 0.24 0" />
                                    <feBlend in2="effect2_innerShadow_3051_46851" mode="normal" result="effect3_innerShadow_3051_46851" />
                                </filter>
                                <filter
                                    id="card-b"
                                    colorInterpolationFilters="sRGB"
                                    filterUnits="userSpaceOnUse"
                                    height="42"
                                    width="42"
                                    x="3"
                                    y="5.25"
                                >
                                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                                    <feColorMatrix in="SourceAlpha" result="hardAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" />
                                    <feMorphology in="SourceAlpha" operator="erode" radius="1.5" result="effect1_dropShadow_3051_46851" />
                                    <feOffset dy="2.25" />
                                    <feGaussianBlur stdDeviation="2.25" />
                                    <feComposite in2="hardAlpha" operator="out" />
                                    <feColorMatrix type="matrix" values="0 0 0 0 0.141176 0 0 0 0 0.141176 0 0 0 0 0.141176 0 0 0 0.1 0" />
                                    <feBlend in2="BackgroundImageFix" mode="normal" result="effect1_dropShadow_3051_46851" />
                                    <feBlend in="SourceGraphic" in2="effect1_dropShadow_3051_46851" mode="normal" result="shape" />
                                </filter>
                                <linearGradient id="card-c" gradientUnits="userSpaceOnUse" x1="24" x2="26" y1=".000001" y2="48">
                                    <stop offset="0" stopColor="#fff" stopOpacity="0" />
                                    <stop offset="1" stopColor="#fff" stopOpacity=".12" />
                                </linearGradient>
                                <linearGradient id="card-d" gradientUnits="userSpaceOnUse" x1="24" x2="24" y1="6" y2="42">
                                    <stop offset="0" stopColor="#fff" stopOpacity=".8" />
                                    <stop offset="1" stopColor="#fff" stopOpacity=".5" />
                                </linearGradient>
                                <linearGradient id="card-e" gradientUnits="userSpaceOnUse" x1="24" x2="24" y1="0" y2="48">
                                    <stop offset="0" stopColor="#fff" stopOpacity=".12" />
                                    <stop offset="1" stopColor="#fff" stopOpacity="0" />
                                </linearGradient>
                                <clipPath id="card-f">
                                    <rect height="48" rx="12" width="48" />
                                </clipPath>
                                <g filter="url(#card-a)">
                                    <g clipPath="url(#card-f)">
                                        <rect fill="#0A0D12" height="48" rx="12" width="48" />
                                        <path d="m0 0h48v48h-48z" fill="url(#card-c)" />
                                        <g filter="url(#card-b)">
                                            <path
                                                clipRule="evenodd"
                                                d="m6 24c11.4411 0 18-6.5589 18-18 0 11.4411 6.5589 18 18 18-11.4411 0-18 6.5589-18 18 0-11.4411-6.5589-18-18-18z"
                                                fill="url(#card-d)"
                                                fillRule="evenodd"
                                            />
                                        </g>
                                    </g>
                                    <rect height="46" rx="11" stroke="url(#card-e)" strokeWidth="2" width="46" x="1" y="1" />
                                </g>
                            </svg>

                            <div className="flex flex-col space-y-2 text-center">
                                <div className="flex flex-col">
                                    <h2 className="text-xl font-medium tracking-tight text-slate-500">
                                        Hi there,
                                    </h2>
                                    <h3 className="text-xl font-semibold text-slate-900 tracking-tight">
                                        Welcome to Runtime AI Studio
                                    </h3>
                                </div>
                                <p className="text-sm text-slate-500 max-w-sm mt-2">
                                    I'm here to help you explore whether we're the right fit for your next project. Choose a prompt or ask me anything!
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center justify-center gap-2.5 max-w-[450px]">
                                {[
                                    { icon: <ImageIcon className="text-blue-500" />, label: 'Look at portfolio', prompt: 'What does Runtime AI Studio actually build? Do you have a portfolio?' },
                                    { icon: <ChartNetworkIcon className="text-orange-500" />, label: 'View rates', prompt: 'How much does a custom web app project cost with you?' },
                                    { icon: <MapIcon className="text-green-500" />, label: 'Make a plan', prompt: 'Can you help me plan out an AI-powered internal dashboard?' },
                                    { icon: <ScanTextIcon className="text-pink-500" />, label: 'Engineering process', prompt: 'What is your engineering process?' },
                                    { icon: <PenToolIcon className="text-yellow-500" />, label: 'Help me design', prompt: 'I want to build a new SaaS product, can you help me design it?' },
                                    { icon: <SparklesIcon className="text-purple-500" />, label: 'Capabilities', prompt: 'Can you build an AI-powered internal dashboard?' },
                                ].map(({ icon, label, prompt }) => (
                                    <Badge
                                        key={label}
                                        variant="secondary"
                                        className="h-8 cursor-pointer gap-2 [&_svg]:shrink-0 text-[13px] bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium px-3 rounded-md transition-colors shadow-sm"
                                        onClick={() => { setInput(prompt); setTimeout(() => inputRef.current?.focus(), 10); }}
                                    >
                                        <span aria-hidden="true" className="[&_svg]:size-3.5">{icon}</span>
                                        {label}
                                    </Badge>
                                ))}
                            </div>
                        </div>
                    )}

                    {messages.map((msg) => (
                        <MessageBubble key={msg.id} message={msg} />
                    ))}

                    {isLoading && (
                        <div className="flex gap-4 max-w-[85%] self-start">
                            <div className="w-8 h-8 rounded shrink-0 bg-slate-800 flex items-center justify-center font-bold text-[13px] text-white">R</div>
                            <div className="bg-slate-100 text-slate-800 rounded-2xl rounded-tl-sm px-5 py-3 flex items-center h-11 gap-1.5">
                                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-pulse" />
                                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-pulse [animation-delay:-0.15s]" />
                                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-pulse [animation-delay:-0.3s]" />
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg text-sm text-center">
                            ⚠️ {error}
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <div className="p-4 bg-white mt-auto">
                    <div className="relative flex flex-col rounded-md ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-indigo-500 transition-all shadow-sm">
                        <div className="relative">
                            <Textarea
                                ref={inputRef}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                disabled={isLoading}
                                placeholder="Ask me anything..."
                                className="peer bg-transparent min-h-[100px] resize-none rounded-b-none border-none py-3 ps-9 pe-12 shadow-none focus-visible:ring-0"
                                rows={1}
                            />

                            <div className="pointer-events-none absolute start-0 top-[14px] flex items-center justify-center ps-3 text-slate-400 peer-disabled:opacity-50">
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    width="1em"
                                    height="1em"
                                    viewBox="0 0 24 24"
                                    className="size-4"
                                >
                                    <g fill="none" stroke="currentColor" strokeWidth="1.5">
                                        <circle cx="11.5" cy="11.5" r="9.5" />
                                        <path strokeLinecap="round" d="M18.5 18.5L22 22" />
                                    </g>
                                </svg>
                            </div>

                            <button
                                className={`absolute end-0 top-0 bottom-0 m-auto h-[40px] w-10 flex items-center justify-center rounded-md transition-colors outline-none focus:z-10 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed ${isLoading || !input.trim() ? 'text-slate-300' : 'text-indigo-600 hover:text-indigo-700'}`}
                                aria-label="Submit message"
                                type="button"
                                onClick={handleSend}
                                disabled={isLoading || !input.trim()}
                            >
                                {isLoading ? (
                                    <span className="w-4 h-4 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                                ) : (
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        width="1em"
                                        height="1em"
                                        viewBox="0 0 24 24"
                                        className="size-4"
                                    >
                                        <path
                                            fill="none"
                                            stroke="currentColor"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth="2"
                                            d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"
                                        ></path>
                                    </svg>
                                )}
                            </button>
                        </div>

                        <div className="flex items-center justify-between rounded-b-md border-t border-slate-100 bg-slate-50/50 px-3 py-2">
                            <Select defaultValue="gpt-4o">
                                <SelectTrigger className="h-7 bg-white text-xs w-[110px] border-slate-200 relative px-3 py-1.5 focus:ring-indigo-500 ring-offset-0">
                                    <SelectValue placeholder="Select context" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem className="text-xs" value="gpt-4o">
                                        Agent Mode
                                    </SelectItem>
                                    <SelectItem className="text-xs" value="kb-search">
                                        Web Search
                                    </SelectItem>
                                </SelectContent>
                            </Select>

                            <div className="flex items-center gap-1">
                                <Button className="h-7 px-2 gap-2 text-xs text-slate-500 hover:text-slate-700" variant="ghost">
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        width="1em"
                                        height="1em"
                                        viewBox="0 0 24 24"
                                        className="size-3.5"
                                    >
                                        <path
                                            fill="currentColor"
                                            d="M6.17 6.309a5.317 5.317 0 0 1 7.522 0a5.326 5.326 0 0 1 0 7.529l-1.43 1.43a.75.75 0 0 0 1.06 1.061l1.43-1.431a6.826 6.826 0 0 0 0-9.65a6.817 6.817 0 0 0-9.644 0l-2.86 2.864A6.826 6.826 0 0 0 6.69 19.749a.75.75 0 1 0 .083-1.498a5.326 5.326 0 0 1-3.465-9.08z"
                                        />
                                        <path
                                            fill="currentColor"
                                            d="M17.31 4.251a.75.75 0 0 0-.083 1.498a5.326 5.326 0 0 1 3.465 9.08L17.83 17.69a5.317 5.317 0 0 1-7.523 0a5.326 5.326 0 0 1 0-7.528l1.43-1.432a.75.75 0 0 0-1.06-1.06l-1.43 1.431a6.826 6.826 0 0 0 0 9.65a6.817 6.817 0 0 0 9.644 0l2.86-2.864A6.826 6.826 0 0 0 17.31 4.251"
                                        />
                                    </svg>
                                    Attach
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Right: Calendly or Lead Log */}
            {(showCalendly || showLeadLog) && (
                <aside className="w-full md:w-[350px] shrink-0 h-auto md:h-full flex flex-col bg-slate-50 border-t md:border-t-0 md:border-l border-slate-200 overflow-hidden">
                    {showCalendly && !showLeadLog && (
                        <div className="flex-1 bg-white">
                            <CalendlyEmbed url={calendlyUrl} />
                        </div>
                    )}
                    {showLeadLog && (
                        <LeadLogPanel
                            sessions={sessions}
                            onRefresh={loadLeads}
                            isLoading={leadsLoading}
                        />
                    )}
                </aside>
            )}
        </div>
    )
}
