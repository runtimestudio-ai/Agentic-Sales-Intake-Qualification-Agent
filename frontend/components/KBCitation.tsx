'use client'

import { KBResource } from '@/lib/types'

const TYPE_ICONS: Record<string, string> = {
    article: '📄',
    video: '🎬',
    guide: '📋',
    spec_sheet: '📊',
    pdf: '📎',
    case_study: '🏆',
}

const TYPE_LABELS: Record<string, string> = {
    article: 'Article',
    video: 'Video',
    guide: 'Guide',
    spec_sheet: 'Spec Sheet',
    pdf: 'PDF Document',
    case_study: 'Case Study',
}

interface KBCitationProps {
    resource: KBResource
}

export default function KBCitation({ resource }: KBCitationProps) {
    const icon = TYPE_ICONS[resource.type] || '📄'
    const label = TYPE_LABELS[resource.type] || resource.type

    return (
        <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block mt-4 p-4 bg-white border border-slate-200 rounded-xl text-slate-900 no-underline hover:bg-slate-50 hover:border-indigo-300 transition-all duration-200 shadow-sm group"
            aria-label={`Resource: ${resource.title}`}
        >
            <div className="flex items-center gap-2 mb-2">
                <span className="text-base">{icon}</span>
                <div className="flex flex-col flex-1 leading-tight">
                    <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">{label}</span>
                    <span className="text-xs font-mono text-slate-400 hidden">{resource.id}</span>
                </div>
                {resource.similarity && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200" title="Semantic relevance score">
                        {Math.round(resource.similarity * 100)}% match
                    </span>
                )}
            </div>
            <p className="text-sm font-semibold m-0 mb-1">{resource.title}</p>
            <span className="text-[11px] font-semibold text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity">
                View Resource →
            </span>
        </a>
    )
}
