import React from 'react'
import { Check } from 'lucide-react'

// PipelineStep.jsx
// Props: { number, label, status: 'pending' | 'active' | 'done', icon: React.ReactNode }

export default function PipelineStep({ number, label, status, icon }) {
  const bubbleClass =
    status === 'done'
      ? 'bg-emerald-600 border-emerald-400 text-white shadow-emerald-500/40 shadow-md'
      : status === 'active'
      ? 'bg-amber-500 border-amber-300 text-white shadow-amber-500/40 shadow-md animate-pulse'
      : 'bg-gray-800 border-gray-700 text-gray-400'

  const labelClass =
    status === 'done'
      ? 'text-emerald-400 font-semibold'
      : status === 'active'
      ? 'text-amber-400 font-semibold'
      : 'text-gray-500'

  return (
    <div className="flex flex-col items-center gap-1.5 min-w-[80px]">
      <div
        className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-bold transition-all duration-300 ${bubbleClass}`}
      >
        {status === 'done' ? (
          <Check className="w-4 h-4 stroke-[3]" />
        ) : icon ? (
          icon
        ) : (
          number
        )}
      </div>
      <div className={`text-xs text-center transition-colors duration-300 flex items-center gap-1 ${labelClass}`}>
        {label}
      </div>
    </div>
  )
}
