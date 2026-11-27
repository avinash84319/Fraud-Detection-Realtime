import { useState, useMemo, useRef } from 'react'
import {
  Layers,
  Upload,
  FileSpreadsheet,
  Play,
  Download,
  AlertTriangle,
  ShieldCheck,
  Search,
  Trash2,
  Eye,
  X,
  IndianRupee,
  BarChart3,
  Loader2,
  CheckCircle2,
  Database,
  Sparkles,
  FileText
} from 'lucide-react'
import { STATIC_SAMPLE_TRANSACTIONS } from './Transactor.jsx'
import CategoryIcon from '../components/CategoryIcon.jsx'
import AiExplanationCard from '../components/AiExplanationCard.jsx'
import ShapChart from '../components/ShapChart.jsx'
import LimeChart from '../components/LimeChart.jsx'
import { formatCategoryLabel } from '../utils/analytics.js'

function formatINR(amount) {
  if (typeof amount !== 'number') amount = parseFloat(amount) || 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount)
}

function splitCsvLine(line) {
  const cells = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function parseCsvTransactions(text) {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one transaction row.')
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'))
  const rows = []
  for (let i = 1; i < lines.length; i += 1) {
    const values = splitCsvLine(lines[i])
    if (values.every((v) => v === '')) continue
    const obj = {}
    headers.forEach((h, idx) => {
      if (values[idx] !== undefined && values[idx] !== '') {
        obj[h] = values[idx]
      }
    })
    if (obj.amount !== undefined) obj.amount = parseFloat(obj.amount) || 0
    if (obj.hour_of_day !== undefined) obj.hour_of_day = parseInt(obj.hour_of_day, 10)
    if (obj.hour !== undefined && obj.hour_of_day === undefined) {
      obj.hour_of_day = parseInt(obj.hour, 10)
    }
    if (obj.day_of_week !== undefined) obj.day_of_week = parseInt(obj.day_of_week, 10)
    if (obj.is_weekend !== undefined) obj.is_weekend = parseInt(obj.is_weekend, 10)
    rows.push(obj)
  }

  if (rows.length === 0) {
    throw new Error('No valid transaction rows found in CSV.')
  }
  return rows
}

function parseBatchInput(rawText) {
  const trimmed = rawText.trim()
  if (!trimmed) throw new Error('Input is empty.')

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed)
    const list = Array.isArray(parsed) ? parsed : parsed.transactions
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('JSON must be a non-empty array of transactions or {"transactions": [...]}.')
    }
    return list
  }
  return parseCsvTransactions(trimmed)
}

function csvEscape(val) {
  const s = String(val ?? '')
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function BatchDetailModal({ item, onClose }) {
  const [tab, setTab] = useState('shap')
  if (!item) return null

  const { tx, result } = item
  const isFraud = Boolean(result?.is_fraud)
  const probPct = ((result?.fraud_probability ?? 0) * 100).toFixed(1)
  const limitPct = (((result?.effective_threshold ?? result?.moving_target?.effective_threshold) ?? 0.5) * 100).toFixed(1)

  const shapList = Object.entries(result?.shap_values || {}).map(([name, value]) => ({
    name,
    value: typeof value === 'number' ? value : parseFloat(value) || 0,
  }))
  const limeList = Object.entries(result?.lime_values || {}).map(([rule, weight]) => ({
    rule,
    weight: typeof weight === 'number' ? weight : parseFloat(weight) || 0,
  }))

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2 rounded-xl border ${isFraud ? 'bg-red-950/50 border-red-600/40 text-red-400' : 'bg-emerald-950/50 border-emerald-600/40 text-emerald-400'}`}>
              <CategoryIcon category={tx.category} merchant={tx.merchant} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-white truncate">{tx.merchant}</h3>
                <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${isFraud ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'}`}>
                  {isFraud ? 'FRAUD' : 'SAFE'}
                </span>
              </div>
              <p className="text-xs text-gray-400 font-mono">
                Row #{item.row_index + 1} · {formatINR(tx.amount)} · Risk {probPct}% (Limit {limitPct}%)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {result?.llm_explanation && (
            <AiExplanationCard
              explanation={result.llm_explanation}
              provider={result.llm_provider}
              model={result.llm_model}
              watermarkId={result.watermark_id}
              zkProof={result.zk_proof}
              movingTarget={result.moving_target}
              tx={tx}
              simple
            />
          )}

          <div className="bg-gray-950/60 border border-gray-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-gray-300 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span>SHAP & LIME</span>
              </span>
              <div className="flex gap-1 bg-gray-900 p-0.5 rounded-lg border border-gray-800 text-xs">
                <button
                  onClick={() => setTab('shap')}
                  className={`px-2.5 py-1 rounded font-bold text-[11px] ${tab === 'shap' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'}`}
                >
                  SHAP ({shapList.length})
                </button>
                <button
                  onClick={() => setTab('lime')}
                  className={`px-2.5 py-1 rounded font-bold text-[11px] ${tab === 'lime' ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white'}`}
                >
                  LIME ({limeList.length})
                </button>
              </div>
            </div>
            {tab === 'shap' ? (
              <ShapChart features={shapList} />
            ) : limeList.length > 0 ? (
              <LimeChart rules={limeList} />
            ) : (
              <p className="text-xs text-gray-500 py-4 text-center">LIME was skipped for this batch run.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function BatchAnalysis() {
  const [queuedRows, setQueuedRows] = useState([])
  const [sourceLabel, setSourceLabel] = useState('')
  const [persistResults, setPersistResults] = useState(true)
  const [includeLime, setIncludeLime] = useState(true)
  const [showPasteBox, setShowPasteBox] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [parseError, setParseError] = useState('')

  const [isRunning, setIsRunning] = useState(false)
  const [runError, setRunError] = useState('')
  const [batchOutput, setBatchOutput] = useState(null)

  const [verdictFilter, setVerdictFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [inspectedItem, setInspectedItem] = useState(null)

  const fileInputRef = useRef(null)

  async function handleLoadSampleBatch() {
    setParseError('')
    setRunError('')
    try {
      const res = await fetch('/api/sample-transactions')
      const data = res.ok ? await res.json() : STATIC_SAMPLE_TRANSACTIONS
      const list = Array.isArray(data) && data.length > 0 ? data : STATIC_SAMPLE_TRANSACTIONS
      setQueuedRows(list.map((tx) => ({ ...tx, id: undefined })))
      setSourceLabel(`Sample Scenario Batch (${list.length} transactions)`)
      setBatchOutput(null)
    } catch {
      setQueuedRows(STATIC_SAMPLE_TRANSACTIONS.map((tx) => ({ ...tx, id: undefined })))
      setSourceLabel(`Sample Scenario Batch (${STATIC_SAMPLE_TRANSACTIONS.length} transactions)`)
      setBatchOutput(null)
    }
  }

  function handleDownloadSampleCsv() {
    const headers = ['merchant', 'category', 'amount', 'country', 'city', 'hour_of_day', 'day_of_week', 'is_weekend', 'card_last4', 'user_id']
    const lines = [
      headers.join(','),
      ...STATIC_SAMPLE_TRANSACTIONS.slice(0, 12).map((tx) =>
        headers.map((h) => csvEscape(tx[h] ?? '')).join(',')
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'fraudlens_sample_batch.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleFileSelected(file) {
    if (!file) return
    setParseError('')
    setRunError('')
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = parseBatchInput(String(reader.result || ''))
        setQueuedRows(parsed)
        setSourceLabel(`${file.name} (${parsed.length} rows)`)
        if (parsed.length > 50) setIncludeLime(false)
        setBatchOutput(null)
      } catch (err) {
        setParseError(err.message || 'Could not parse uploaded file.')
      }
    }
    reader.readAsText(file)
  }

  function handleApplyPaste() {
    setParseError('')
    setRunError('')
    try {
      const parsed = parseBatchInput(pasteText)
      setQueuedRows(parsed)
      setSourceLabel(`Pasted Data (${parsed.length} rows)`)
      if (parsed.length > 50) setIncludeLime(false)
      setShowPasteBox(false)
      setBatchOutput(null)
    } catch (err) {
      setParseError(err.message || 'Invalid CSV or JSON format.')
    }
  }

  async function handleRunBatch() {
    if (queuedRows.length === 0) return
    setIsRunning(true)
    setRunError('')
    try {
      const res = await fetch('/api/transactions/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactions: queuedRows,
          persist: persistResults,
          include_lime: includeLime,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || 'Batch analysis request failed')
      }
      setBatchOutput(data)
      setVerdictFilter('all')
      setSearchQuery('')
    } catch (err) {
      setRunError(err.message || 'Failed to execute batch analysis')
    } finally {
      setIsRunning(false)
    }
  }

  function handleExportResultsCsv() {
    if (!batchOutput?.results?.length) return
    const headers = [
      'row_index',
      'tx_id',
      'merchant',
      'category',
      'amount',
      'country',
      'hour_of_day',
      'verdict',
      'fraud_probability_pct',
      'effective_threshold_pct',
      'top_shap_factor',
    ]
    const lines = [
      headers.join(','),
      ...batchOutput.results.map((item) => {
        const { tx, result } = item
        const topFactor = Object.entries(result.shap_values || {})[0]?.[0] || ''
        return [
          item.row_index + 1,
          tx.id,
          tx.merchant,
          tx.category,
          tx.amount,
          tx.country,
          tx.hour_of_day,
          result.is_fraud ? 'FRAUD' : 'SAFE',
          ((result.fraud_probability ?? 0) * 100).toFixed(2),
          ((result.effective_threshold ?? 0.5) * 100).toFixed(2),
          topFactor,
        ]
          .map(csvEscape)
          .join(',')
      }),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${batchOutput.batch_id || 'batch'}_results.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filteredResults = useMemo(() => {
    if (!batchOutput?.results) return []
    return batchOutput.results.filter((item) => {
      const isFraud = Boolean(item.result?.is_fraud)
      if (verdictFilter === 'fraud' && !isFraud) return false
      if (verdictFilter === 'safe' && isFraud) return false

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const m = (item.tx?.merchant || '').toLowerCase()
        const c = (item.tx?.category || '').toLowerCase()
        const card = (item.tx?.card_last4 || '').toLowerCase()
        const country = (item.tx?.country || '').toLowerCase()
        if (!m.includes(q) && !c.includes(q) && !card.includes(q) && !country.includes(q)) {
          return false
        }
      }
      return true
    })
  }, [batchOutput, verdictFilter, searchQuery])

  const summary = batchOutput?.summary

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-violet-600/20 border border-violet-500/30 rounded-xl text-violet-400">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <span>Batch-Wise Fraud Analysis</span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
                XGBoost + SHAP + LIME
              </span>
            </h1>
            <p className="text-xs text-gray-400 mt-0.5">
              Upload a CSV/JSON batch or load scenarios to score up to 500 transactions together with batch-level risk intelligence.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleDownloadSampleCsv}
            className="px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-750 border border-gray-700 text-xs font-bold text-gray-200 flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Sample CSV</span>
          </button>

          <button
            onClick={handleLoadSampleBatch}
            className="px-3.5 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-xs font-bold text-cyan-300 flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Load 20-Tx Sample Batch</span>
          </button>
        </div>
      </div>

      {/* Input & Queue Staging Card */}
      <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const f = e.dataTransfer.files?.[0]
              if (f) handleFileSelected(f)
            }}
            onClick={() => fileInputRef.current?.click()}
            className="lg:col-span-5 border-2 border-dashed border-gray-700 hover:border-violet-500/60 bg-gray-950/60 rounded-xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors space-y-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
            <div className="p-3 bg-violet-600/15 border border-violet-500/30 rounded-xl text-violet-400">
              <Upload className="w-6 h-6" />
            </div>
            <div className="text-sm font-bold text-white">Drop CSV or JSON file here, or click to browse</div>
            <p className="text-[11px] text-gray-400 max-w-sm">
              Columns: <span className="font-mono text-gray-300">amount, merchant, category, country, hour_of_day, card_last4</span>
            </p>
          </div>

          {/* Staging Controls */}
          <div className="lg:col-span-7 bg-gray-950/60 border border-gray-800 rounded-xl p-4 flex flex-col justify-between space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-gray-400 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-violet-400" />
                  <span>Staged Batch Queue</span>
                </div>
                <div className="text-base font-bold text-white mt-1">
                  {queuedRows.length > 0 ? sourceLabel : 'No transactions staged yet'}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteBox((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                  <span>{showPasteBox ? 'Hide Paste Box' : 'Paste CSV / JSON'}</span>
                </button>
                {queuedRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQueuedRows([])
                      setSourceLabel('')
                      setBatchOutput(null)
                    }}
                    className="p-1.5 rounded-lg bg-gray-800 hover:bg-red-950/50 border border-gray-700 hover:border-red-700 text-gray-400 hover:text-red-400"
                    title="Clear staged queue"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-gray-800">
              <div className="flex items-center gap-4 flex-wrap text-xs text-gray-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={persistResults}
                    onChange={(e) => setPersistResults(e.target.checked)}
                    className="accent-violet-500 rounded"
                  />
                  <span className="flex items-center gap-1">
                    <Database className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Save to Live Monitor & Dashboard</span>
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLime}
                    onChange={(e) => setIncludeLime(e.target.checked)}
                    className="accent-amber-500 rounded"
                  />
                  <span>Compute LIME rules</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleRunBatch}
                disabled={queuedRows.length === 0 || isRunning}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-all"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing {queuedRows.length} Transactions…</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Run Batch Analysis ({queuedRows.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {showPasteBox && (
          <div className="bg-gray-950 border border-gray-800 rounded-xl p-4 space-y-3">
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Paste CSV (with header row) or JSON array...\namount,merchant,category,country,hour_of_day\n4500,Casino Royale,gambling,MO,3\n42.5,Amazon,online_retail,US,14'}
              className="w-full h-36 bg-gray-900 border border-gray-800 rounded-xl p-3 text-xs font-mono text-gray-200 focus:outline-none focus:border-violet-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="px-3 py-1.5 rounded-lg bg-gray-800 text-xs font-semibold text-gray-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyPaste}
                className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white"
              >
                Stage Pasted Rows
              </button>
            </div>
          </div>
        )}

        {(parseError || runError) && (
          <div className="p-3 rounded-xl bg-red-950/50 border border-red-700/60 text-xs text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{parseError || runError}</span>
          </div>
        )}

        {/* Staged Preview (before run) */}
        {queuedRows.length > 0 && !batchOutput && (
          <div className="border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-gray-950 border-b border-gray-800 flex items-center justify-between text-xs">
              <span className="font-bold text-gray-300">Staged Preview (showing first {Math.min(8, queuedRows.length)} of {queuedRows.length})</span>
              <span className="text-gray-500 font-mono">Ready for batch inference</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-950/80 text-gray-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-2">#</th>
                    <th className="px-4 py-2">Merchant</th>
                    <th className="px-4 py-2">Category</th>
                    <th className="px-4 py-2">Amount</th>
                    <th className="px-4 py-2">Country</th>
                    <th className="px-4 py-2">Hour</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/80">
                  {queuedRows.slice(0, 8).map((row, idx) => (
                    <tr key={idx} className="bg-gray-900/40">
                      <td className="px-4 py-2 font-mono text-gray-500">{idx + 1}</td>
                      <td className="px-4 py-2 font-semibold text-white">{row.merchant || `Merchant #${idx + 1}`}</td>
                      <td className="px-4 py-2 text-gray-300">{formatCategoryLabel(row.category || 'online_retail')}</td>
                      <td className="px-4 py-2 font-mono text-amber-300">{formatINR(row.amount || 0)}</td>
                      <td className="px-4 py-2 font-mono text-gray-300">{(row.country || row.location || 'IN').toUpperCase()}</td>
                      <td className="px-4 py-2 font-mono text-gray-400">{String(row.hour_of_day ?? row.hour ?? 12).padStart(2, '0')}:00</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Batch Results Section */}
      {batchOutput && summary && (
        <div className="space-y-6">
          {/* Status Banner */}
          <div className="bg-emerald-950/30 border border-emerald-700/40 rounded-2xl px-5 py-3 flex items-center justify-between flex-wrap gap-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>
                Batch <span className="font-mono text-white">{summary.batch_id}</span> analyzed {summary.total_count} transactions
                {batchOutput.persisted ? ' · Saved to SQLite & synced to Live Monitor / Dashboard' : ' · Preview only (not saved to DB)'}
              </span>
            </div>
            <button
              onClick={handleExportResultsCsv}
              className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Scored CSV</span>
            </button>
          </div>

          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-gray-400">Batch Size</div>
              <div className="text-3xl font-black text-white">{summary.total_count}</div>
              <div className="text-xs text-gray-400 font-mono">
                Total Volume: {formatINR(summary.total_amount)}
              </div>
            </div>

            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-gray-400 flex items-center justify-between">
                <span>Fraud Flagged</span>
                <AlertTriangle className="w-4 h-4 text-red-400" />
              </div>
              <div className="text-3xl font-black text-red-400">{summary.fraud_rate_pct.toFixed(1)}%</div>
              <div className="text-xs text-gray-400">
                {summary.fraud_count} of {summary.total_count} flagged
              </div>
            </div>

            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-gray-400 flex items-center justify-between">
                <span>Cleared Safe</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-3xl font-black text-emerald-400">{summary.safe_rate_pct.toFixed(1)}%</div>
              <div className="text-xs text-gray-400">
                {summary.safe_count} of {summary.total_count} cleared
              </div>
            </div>

            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-gray-400 flex items-center justify-between">
                <span>Volume at Risk</span>
                <IndianRupee className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-3xl font-black text-amber-300">{summary.amount_at_risk_pct.toFixed(1)}%</div>
              <div className="text-xs text-gray-400 font-mono">
                {formatINR(summary.fraud_amount)} · Avg Score {summary.avg_fraud_probability_pct.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Risk Bands & Top Batch Drivers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-white">Batch Risk Score Bands</h2>
              <div className="space-y-3">
                {summary.risk_bands.map((band) => {
                  const barCls =
                    band.key === 'low' ? 'bg-emerald-500' : band.key === 'moderate' ? 'bg-amber-500' : 'bg-red-500'
                  return (
                    <div key={band.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-300 font-medium">{band.label}</span>
                        <span className="font-mono font-bold text-white">
                          {band.pct.toFixed(1)}% <span className="text-gray-500 font-normal">({band.count})</span>
                        </span>
                      </div>
                      <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barCls}`}
                          style={{ width: `${band.pct > 0 ? Math.max(band.pct, 3) : 0}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-white">Top Batch Risk Drivers (Avg SHAP)</h2>
              <div className="space-y-2.5">
                {summary.top_risk_factors.map((f) => (
                  <div
                    key={f.feature}
                    className="flex items-center justify-between bg-gray-950/70 border border-gray-800 rounded-xl px-3.5 py-2 text-xs"
                  >
                    <span className="font-semibold text-white">{formatCategoryLabel(f.feature)}</span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className={f.avg_signed_impact >= 0 ? 'text-red-400' : 'text-blue-400'}>
                        {f.avg_signed_impact >= 0 ? '+' : ''}
                        {f.avg_signed_impact.toFixed(3)} avg
                      </span>
                      <span className="text-gray-500">{f.occurrences} rows</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Scored Results Table */}
          <div className="bg-gray-900/90 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 bg-gray-950 p-1 rounded-xl border border-gray-800 text-xs">
                <button
                  onClick={() => setVerdictFilter('all')}
                  className={`px-3 py-1 rounded-lg font-bold ${verdictFilter === 'all' ? 'bg-violet-600 text-white' : 'text-gray-400 hover:text-white'}`}
                >
                  All ({summary.total_count})
                </button>
                <button
                  onClick={() => setVerdictFilter('fraud')}
                  className={`px-3 py-1 rounded-lg font-bold ${verdictFilter === 'fraud' ? 'bg-red-600 text-white' : 'text-red-400 hover:text-red-300'}`}
                >
                  Fraud ({summary.fraud_count})
                </button>
                <button
                  onClick={() => setVerdictFilter('safe')}
                  className={`px-3 py-1 rounded-lg font-bold ${verdictFilter === 'safe' ? 'bg-emerald-600 text-white' : 'text-emerald-400 hover:text-emerald-300'}`}
                >
                  Safe ({summary.safe_count})
                </button>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by merchant, category, country…"
                  className="w-full bg-gray-950 border border-gray-800 rounded-xl pl-8 pr-8 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-violet-500"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-2 text-gray-400 hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-950 text-gray-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Merchant</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Origin / Time</th>
                    <th className="px-4 py-3">Risk vs Limit</th>
                    <th className="px-4 py-3">Verdict</th>
                    <th className="px-4 py-3">Main Factor</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/80">
                  {filteredResults.map((item) => {
                    const { tx, result } = item
                    const isFraud = Boolean(result.is_fraud)
                    const probPct = (result.fraud_probability ?? 0) * 100
                    const limitPct = (result.effective_threshold ?? 0.5) * 100
                    const topFactor = Object.entries(result.shap_values || {})[0]

                    return (
                      <tr key={tx.id} className="hover:bg-gray-800/40 transition-colors">
                        <td className="px-4 py-3 font-mono text-gray-500">{item.row_index + 1}</td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-white">{tx.merchant}</div>
                          <div className="text-[10px] font-mono text-gray-500">····{tx.card_last4}</div>
                        </td>
                        <td className="px-4 py-3 text-gray-300">{formatCategoryLabel(tx.category)}</td>
                        <td className="px-4 py-3 font-mono font-bold text-amber-300">{formatINR(tx.amount)}</td>
                        <td className="px-4 py-3 text-gray-300 font-mono">
                          {tx.country} · {String(tx.hour_of_day).padStart(2, '0')}:00
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-mono">
                            <span className={`font-bold ${isFraud ? 'text-red-400' : 'text-emerald-400'}`}>
                              {probPct.toFixed(1)}%
                            </span>
                            <span className="text-gray-500 text-[10px]">/ {limitPct.toFixed(0)}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              isFraud
                                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {isFraud ? <AlertTriangle className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                            <span>{isFraud ? 'FRAUD' : 'SAFE'}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-300">
                          {topFactor ? formatCategoryLabel(topFactor[0]) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => setInspectedItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-violet-600 text-gray-200 hover:text-white font-semibold transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <BatchDetailModal item={inspectedItem} onClose={() => setInspectedItem(null)} />
    </div>
  )
}
