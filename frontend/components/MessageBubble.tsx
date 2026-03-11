'use client'

import { ChatMessage } from '@/lib/types'
import KBCitation from './KBCitation'

interface MessageBubbleProps {
    message: ChatMessage
}

function formatTime(timestamp: string) {
    return new Date(timestamp).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    })
}

function formatContent(content: string) {
    // Parse [KB-XXX] citations and make them visually distinct
    return content.replace(/\[KB-\d+\]/g, (match) => `<cite class="inline-cite">${match}</cite>`)
}

export default function MessageBubble({ message }: MessageBubbleProps) {
    const isUser = message.role === 'user'

    return (
        <div className={`flex gap-4 max-w-[85%] ${isUser ? 'self-end flex-row-reverse' : 'self-start'}`}>
            {!isUser && (
                <div className="w-8 h-8 shrink-0 rounded bg-slate-800 flex items-center justify-center font-bold text-[13px] text-white" aria-label="Agent">
                    <span>R</span>
                </div>
            )}

            <div className="relative group">
                <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed relative ${
                    isUser 
                    ? 'bg-indigo-600 text-white rounded-br-sm shadow-sm' 
                    : 'bg-slate-100 text-slate-800 rounded-bl-sm border border-slate-200'
                }`}>
                    {/* Score delta badge (for agent messages) */}
                    {!isUser && message.scoreDelta !== undefined && message.scoreDelta !== 0 && (
                        <div className={`absolute -top-2.5 -left-2.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md z-10 shadow-sm ${
                            message.scoreDelta > 0 
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' 
                            : 'bg-rose-100 text-rose-700 border border-rose-200'
                        }`}>
                            {message.scoreDelta > 0 ? '+' : ''}{message.scoreDelta}
                        </div>
                    )}

                    <div
                        className={`prose max-w-none prose-p:my-1 prose-sm ${isUser ? 'prose-invert prose-p:text-white prose-strong:text-white' : 'prose-slate'}`}
                        dangerouslySetInnerHTML={{ __html: formatContent(message.content) }}
                    />

                    {/* KB Citation Card */}
                    {!isUser && message.kbResource && (
                        <KBCitation resource={message.kbResource} />
                    )}

                    <span className={`absolute -bottom-5 text-[11px] font-medium text-slate-500 ${isUser ? 'right-1' : 'left-1'}`}>
                        {formatTime(message.timestamp)}
                    </span>
                </div>
            </div>

            {isUser && (
                <div className="w-8 h-8 shrink-0 rounded bg-indigo-100 flex items-center justify-center font-bold text-[13px] text-indigo-700" aria-label="You">
                    <span>Y</span>
                </div>
            )}
        </div>
    )
}
