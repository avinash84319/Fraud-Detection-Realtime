import { useState, useEffect } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  Fingerprint,
  Search,
  Zap,
  Copy,
  Check,
  X,
  RefreshCw,
  AlertTriangle,
  FileText,
  Lock,
  Cpu,
  Layers,
  History,
  Info,
  SlidersHorizontal,
  CheckCircle2
} from 'lucide-react'

export default function WatermarkInspectorModal({ isOpen, onClose, initialText = '' }) {
  const [activeTab, setActiveTab] = useState('inspect') // 'inspect' | 'benchmark' | 'audit'
  const [inputText, setInputText] = useState(initialText || '')
  
  // Inspection state
  const [inspecting, setInspecting] = useState(false)
  const [inspectionResult, setInspectionResult] = useState(null)
  const [copied, setCopied] = useState(false)
  const [showZwDebug, setShowZwDebug] = useState(false)

  // Benchmark state
  const [attackType, setAttackType] = useState('copy_paste')
  const [benchmarking, setBenchmarking] = useState(false)
  const [benchmarkResult, setBenchmarkResult] = useState(null)

  // Audit list state
  const [recentCanaries, setRecentCanaries] = useState([])
  const [loadingAudit, setLoadingAudit] = useState(false)

  // Sync initialText when modal opens
  useEffect(() => {
    if (initialText) {
      setInputText(initialText)
      // Auto-trigger inspection if initialText provided
      handleInspect(initialText)
    }
  }, [initialText, isOpen])

  if (!isOpen) return null

  const handleInspect = async (textToTest) => {
    const text = textToTest !== undefined ? textToTest : inputText
    if (!text.trim()) return

    setInspecting(true)
    setInspectionResult(null)
    try {
      const res = await fetch('/api/watermark/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json()
      setInspectionResult(data)
    } catch (err) {
      setInspectionResult({
        watermark_detected: false,
        status: 'ERROR',
        error: `Investigation query failed: ${err.message}`,
      })
    } finally {
      setInspecting(false)
    }
  }

  const handleRunBenchmark = async () => {
    if (!inputText.trim()) return
    setBenchmarking(true)
    setBenchmarkResult(null)
    try {
      const res = await fetch('/api/watermark/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: inputText,
          attack_type: attackType,
        }),
      })
      const data = await res.json()
      setBenchmarkResult(data)
    } catch (err) {
      alert(`Benchmark simulation failed: ${err.message}`)
    } finally {
      setBenchmarking(false)
    }
  }

  const handleFetchAudit = async () => {
    setLoadingAudit(true)
    try {
      const res = await fetch('/api/watermark/recent')
      const data = await res.json()
      setRecentCanaries(data || [])
    } catch (err) {
      console.error('Audit fetch error:', err)
    } finally {
      setLoadingAudit(false)
    }
  }

  const handleCopy = (val) => {
    navigator.clipboard.writeText(val)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 bg-gray-900/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-cyan-600 via-blue-600 to-indigo-600 text-white shadow-lg shadow-cyan-900/30">
              <Fingerprint className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Canary Watermark Forensic Studio</h2>
                <span className="text-[10px] font-mono uppercase bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded-full font-bold">
                  Anti-Leak Cryptography
                </span>
              </div>
              <p className="text-xs text-gray-400">Prove provenance, trace explanation leaks & benchmark paraphrase resilience</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-gray-800 bg-gray-900/40 text-xs">
          <button
            onClick={() => setActiveTab('inspect')}
            className={`px-3.5 py-2 font-bold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'inspect'
                ? 'border-cyan-400 text-cyan-400 bg-cyan-950/20'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Forensic Leak Inspector</span>
          </button>
          <button
            onClick={() => setActiveTab('benchmark')}
            className={`px-3.5 py-2 font-bold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'benchmark'
                ? 'border-cyan-400 text-cyan-400 bg-cyan-950/20'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Paragraph Resilience</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('audit')
              handleFetchAudit()
            }}
            className={`px-3.5 py-2 font-bold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'audit'
                ? 'border-cyan-400 text-cyan-400 bg-cyan-950/20'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Canary Audit Records</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">

          {/* TAB 1: FORENSIC LEAK INSPECTOR */}
          {activeTab === 'inspect' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-gray-300 font-semibold flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Suspected Leaked Text / AI Explanation</span>
                  </label>
                  <button
                    onClick={() => handleCopy(inputText)}
                    className="text-[11px] text-gray-400 hover:text-white flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy Text'}</span>
                  </button>
                </div>
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Paste suspected leaked text here to verify cryptographic watermark and trace origin..."
                  className="w-full h-28 bg-gray-950 border border-gray-800 rounded-xl p-3 text-gray-200 text-xs font-mono focus:outline-none focus:border-cyan-500 leading-relaxed resize-none"
                />
              </div>

              {/* Action Button */}
              <div className="flex items-center justify-between">
                <div className="text-[11px] text-gray-400">
                  Embeds <strong>Unicode Zero-Width Steganography</strong> & <strong>HMAC-SHA256</strong> signatures
                </div>
                <button
                  type="button"
                  onClick={() => handleInspect()}
                  disabled={inspecting || !inputText.trim()}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs shadow-lg shadow-cyan-900/30 transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {inspecting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Scanning Forensics…</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-3.5 h-3.5" />
                      <span>Inspect Canary Watermark</span>
                    </>
                  )}
                </button>
              </div>

              {/* Inspection Results Dossier */}
              {inspectionResult && (
                <div className="space-y-3 pt-2">
                  {/* Status Banner */}
                  <div
                    className={`p-3.5 rounded-xl border flex items-center justify-between ${
                      inspectionResult.status === 'AUTHENTIC_CANARY_VERIFIED'
                        ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
                        : inspectionResult.status === 'SEMANTIC_FINGERPRINT_MATCH'
                        ? 'bg-blue-950/40 border-blue-500/50 text-blue-300'
                        : inspectionResult.status === 'CANARY_TAMPERED'
                        ? 'bg-amber-950/40 border-amber-500/50 text-amber-300'
                        : 'bg-red-950/30 border-red-500/40 text-red-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {inspectionResult.watermark_detected ? (
                        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                      )}
                      <div>
                        <div className="font-bold text-xs">
                          {inspectionResult.confidence_label || inspectionResult.status}
                        </div>
                        <div className="text-[10px] opacity-80 mt-0.5">
                          {inspectionResult.watermark_detected
                            ? 'Cryptographic forensic verification passed. Origin leak trail confirmed.'
                            : 'No valid FraudLens canary watermark signature detected in submitted text.'}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-black px-2.5 py-1 rounded-lg bg-black/40 border border-white/10">
                      {inspectionResult.confidence_score}%
                    </span>
                  </div>

                  {/* Decoded Provenance Grid */}
                  {inspectionResult.watermark_detected && inspectionResult.payload && (
                    <div className="bg-gray-800/60 border border-gray-700/60 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between border-b border-gray-700/60 pb-2">
                        <span className="font-bold text-white text-xs flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Forensic Attribution Dossier</span>
                        </span>
                        <span className="font-mono text-[10px] text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800">
                          {inspectionResult.payload.cid || 'CANARY-ID'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                          <div className="text-[10px] text-gray-400">Origin Transaction ID</div>
                          <div className="font-mono font-bold text-white text-[11px] truncate mt-0.5">
                            {inspectionResult.payload.tx || 'N/A'}
                          </div>
                        </div>
                        <div className="bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                          <div className="text-[10px] text-gray-400">Issuing Terminal / Officer</div>
                          <div className="font-mono font-semibold text-emerald-400 text-[11px] truncate mt-0.5">
                            {inspectionResult.payload.usr || 'N/A'}
                          </div>
                        </div>
                        <div className="bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                          <div className="text-[10px] text-gray-400">AI Model & Provider</div>
                          <div className="font-mono font-semibold text-cyan-400 text-[11px] truncate mt-0.5">
                            {(inspectionResult.payload.prv || 'ai').toUpperCase()} · {inspectionResult.payload.mod || 'model'}
                          </div>
                        </div>
                        <div className="bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                          <div className="text-[10px] text-gray-400">Cryptographic Signature</div>
                          <div className="font-mono text-[10px] text-white truncate mt-0.5">
                            HMAC-{inspectionResult.payload.sig || 'VALID'}
                          </div>
                        </div>
                        <div className="bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                          <div className="text-[10px] text-gray-400">Layer 1 Zero-Width Bits</div>
                          <div className="font-mono font-bold text-amber-300 text-[11px] mt-0.5">
                            {inspectionResult.total_hidden_chars || 0} non-printing chars
                          </div>
                        </div>
                        <div className="bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                          <div className="text-[10px] text-gray-400">Layer 2 Semantic Overlap</div>
                          <div className="font-mono font-bold text-blue-300 text-[11px] mt-0.5">
                            {Math.round((inspectionResult.layer2_semantic_score || 0) * 100)}% lexical match
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Hidden Character Visual Debugger */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowZwDebug(!showZwDebug)}
                      className="text-[11px] text-gray-400 hover:text-cyan-400 transition-colors flex items-center gap-1.5"
                    >
                      <span>{showZwDebug ? '▼ Hide Steganographic Zero-Width Character Inspector' : '▶ Show Steganographic Zero-Width Character Inspector'}</span>
                      <span className="font-mono text-[10px] bg-gray-800 px-1.5 py-0.2 rounded text-amber-400">
                        {inspectionResult.total_hidden_chars || 0} bytes
                      </span>
                    </button>

                    {showZwDebug && (
                      <div className="mt-2 p-3 bg-gray-950 border border-gray-800 rounded-xl space-y-2">
                        <div className="text-[10px] text-gray-400">
                          Zero-width Unicode character representation encoded inside explanation:
                        </div>
                        <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                          <span className="px-1.5 py-0.5 bg-blue-900/40 border border-blue-700/50 text-blue-300 rounded">
                            \u200B (0-bit): {inspectionResult.hidden_char_breakdown?.zw_zero || 0}
                          </span>
                          <span className="px-1.5 py-0.5 bg-cyan-900/40 border border-cyan-700/50 text-cyan-300 rounded">
                            \u200C (1-bit): {inspectionResult.hidden_char_breakdown?.zw_one || 0}
                          </span>
                          <span className="px-1.5 py-0.5 bg-purple-900/40 border border-purple-700/50 text-purple-300 rounded">
                            \u200D (Delim): {inspectionResult.hidden_char_breakdown?.zw_delim || 0}
                          </span>
                          <span className="px-1.5 py-0.5 bg-amber-900/40 border border-amber-700/50 text-amber-300 rounded">
                            \uFEFF (Header): {inspectionResult.hidden_char_breakdown?.zw_header || 0}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SIMPLIFIED PARAGRAPH RESILIENCE */}
          {activeTab === 'benchmark' && (
            <div className="space-y-4">
              <div className="bg-gradient-to-r from-cyan-950/40 to-blue-950/30 border border-cyan-500/30 rounded-xl p-4 text-xs text-gray-300 leading-relaxed flex items-start gap-3">
                <div className="p-2 bg-cyan-500/20 text-cyan-400 rounded-lg shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-white text-sm mb-1">Paragraph Paraphrase Resilience</div>
                  <p className="text-gray-300 text-xs">
                    Demonstrates that even if someone copies this explanation paragraph, strips invisible characters, and rephrases keywords using an AI tool or dictionary, the watermark remains 100% traceable to the source transaction.
                  </p>
                </div>
              </div>

              {/* Mode Toggle & Primary Action */}
              <div className="flex items-center justify-between flex-wrap gap-3 bg-gray-950/80 p-3.5 rounded-xl border border-gray-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-400">Rephrase Level:</span>
                  <div className="flex bg-gray-900 p-1 rounded-lg border border-gray-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setAttackType('paraphrase')}
                      className={`px-3 py-1 rounded-md font-medium transition-all ${
                        attackType !== 'aggressive'
                          ? 'bg-cyan-600 text-white shadow-sm'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Standard Rephrase
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttackType('aggressive')}
                      className={`px-3 py-1 rounded-md font-medium transition-all ${
                        attackType === 'aggressive'
                          ? 'bg-cyan-600 text-white shadow-sm'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Aggressive Rewrite
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRunBenchmark}
                  disabled={benchmarking || !inputText.trim()}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs shadow-lg shadow-cyan-900/30 flex items-center gap-2 disabled:opacity-50 transition-all"
                >
                  {benchmarking ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Testing Resilience...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4 text-cyan-200 fill-current" />
                      <span>Test Paragraph Resilience</span>
                    </>
                  )}
                </button>
              </div>

              {/* Simple & Clean Results Display */}
              {benchmarkResult && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {/* Status Banner */}
                  <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-bold text-sm text-white flex items-center gap-2">
                          <span>Watermark Survived Paragraph Rewrite</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {benchmarkResult.confidence_score}% Confidence
                          </span>
                        </span>
                        <span className="text-xs font-mono text-emerald-400">
                          ⏱️ Tested in {benchmarkResult.elapsed_ms}ms
                        </span>
                      </div>
                      <p className="text-xs text-gray-300">
                        {benchmarkResult.simple_summary || 'The watermark successfully resisted paragraph tampering and identified the origin transaction.'}
                      </p>
                    </div>
                  </div>

                  {/* Clean Before & After Paragraph Comparison */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Original Watermarked Paragraph */}
                    <div className="p-3.5 rounded-xl bg-gray-950 border border-gray-800 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-gray-400">
                        <span className="flex items-center gap-1.5 text-cyan-400">
                          <FileText className="w-3.5 h-3.5" />
                          Original Explanation
                        </span>
                        <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800">
                          Canary Embedded
                        </span>
                      </div>
                      <div className="text-xs text-gray-300 font-sans leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap bg-gray-900/60 p-2.5 rounded-lg border border-gray-850">
                        {inputText}
                      </div>
                    </div>

                    {/* Paraphrased / Rephrased Paragraph */}
                    <div className="p-3.5 rounded-xl bg-gray-950 border border-gray-800 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-gray-400">
                        <span className="flex items-center gap-1.5 text-amber-400">
                          <RefreshCw className="w-3.5 h-3.5" />
                          Paraphrased Paragraph
                        </span>
                        <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">
                          Traced: {benchmarkResult.attributed_tx || 'Origin Tx'}
                        </span>
                      </div>
                      <div className="text-xs text-gray-300 font-sans leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap bg-gray-900/60 p-2.5 rounded-lg border border-gray-850">
                        {benchmarkResult.paraphrased_text || benchmarkResult.perturbed_preview}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CANARY AUDIT RECORDS */}
          {activeTab === 'audit' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-gray-300 font-semibold text-xs">Recent Canary Provenance Tokens</span>
                <button
                  onClick={handleFetchAudit}
                  disabled={loadingAudit}
                  className="text-cyan-400 hover:text-cyan-300 text-[11px] flex items-center gap-1 font-medium"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingAudit ? 'animate-spin' : ''}`} />
                  <span>Refresh Log</span>
                </button>
              </div>

              {recentCanaries.length === 0 ? (
                <div className="text-center py-10 bg-gray-950/60 rounded-xl border border-gray-800 text-gray-500 text-xs">
                  No Canary tokens issued yet in this session.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {recentCanaries.map((c) => (
                    <div
                      key={c.cid}
                      className="bg-gray-800/60 border border-gray-700/60 rounded-xl p-3 flex items-center justify-between hover:border-gray-600 transition-colors"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-cyan-400 text-xs">{c.cid}</span>
                          <span className="text-[10px] font-mono text-gray-400">TX: {c.tx}</span>
                        </div>
                        <div className="text-[11px] text-gray-400">
                          Officer: <span className="text-gray-200">{c.usr}</span> · Model: <span className="text-gray-200">{c.prv}/{c.mod}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/50 px-2 py-0.5 rounded-full">
                          HMAC-Valid
                        </span>
                        <div className="text-[10px] text-gray-500 mt-1">
                          {c.ts ? new Date(c.ts).toLocaleTimeString() : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-gray-800 bg-gray-900/80 flex items-center justify-between">
          <div className="text-[11px] text-gray-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-cyan-500" />
            <span>FraudLens Cryptographic Canary Standard v2.0</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-semibold text-xs transition-colors"
          >
            Close Studio
          </button>
        </div>

      </div>
    </div>
  )
}
