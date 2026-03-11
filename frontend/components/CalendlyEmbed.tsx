'use client'

import { useEffect } from 'react'

interface CalendlyEmbedProps {
    url: string
}

declare global {
    interface Window {
        Calendly?: {
            initInlineWidget: (options: object) => void
        }
    }
}

export default function CalendlyEmbed({ url }: CalendlyEmbedProps) {
    useEffect(() => {
        const existingScript = document.getElementById('calendly-script')
        if (existingScript) {
            // Script already loaded; init the widget
            if (window.Calendly) {
                window.Calendly.initInlineWidget({
                    url,
                    parentElement: document.getElementById('calendly-embed'),
                    prefill: {},
                    utm: {},
                })
            }
            return
        }

        const script = document.createElement('script')
        script.id = 'calendly-script'
        script.src = 'https://assets.calendly.com/assets/external/widget.js'
        script.async = true
        document.body.appendChild(script)

        return () => {
            // Don't remove — needed across renders
        }
    }, [url])

    return (
        <div className="flex flex-col h-full w-full bg-white">
            <div className="p-5 border-b border-slate-200 flex items-center gap-3 bg-white">
                <span className="text-2xl">📅</span>
                <div>
                    <h3 className="text-base font-bold text-slate-900 mb-0">Schedule Your Demo</h3>
                    <p className="text-xs text-slate-500 mb-0">Pick a time that works for your team</p>
                </div>
            </div>
            <div
                id="calendly-embed"
                className="flex-1 w-full min-w-[320px] bg-white"
                data-url={url}
            />
        </div>
    )
}
