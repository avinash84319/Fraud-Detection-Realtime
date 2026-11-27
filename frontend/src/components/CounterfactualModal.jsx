import { useState, useEffect, useRef } from 'react'
import {
  Scale,
  SlidersHorizontal,
  X,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  RotateCcw,
  RefreshCw,
  CheckCircle2
} from 'lucide-react'
import { formatCategoryLabel } from '../utils/analytics.js'
import ShapChart from './ShapChart.jsx'

const CATEGORY_OPTIONS = [
  'grocery',
  'pharmacy',
  'food_delivery',
  'subscription',
  'digital_goods',
  'online_retail',
  'clothing',
  'electronics',
  'travel',
  'gas_station',
  'luxury',
  'financial_services',
  'gambling',
]

function formatINR(amount) {
  if (typeof amount !== 'number') amount = parseFloat(amount) || 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export default function CounterfactualModal({ isOpen, onClose, initialTx = null, initialTab = 'whatif' }) {
  const [activeTab, setActiveTab] = useState(initialTab || 'whatif')
  const [txList, setTxList] = useState([])
  const [selectedTxId, setSelectedTxId] = useState('')
  const [analysis, setAnalysis] = useState(null)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const [analysisError, setAnalysisError] = useState('')

  // Interactive simulator controls
  const [simOverrides, setSimOverrides] = useState(null)
  const [simResult, setSimResult] = useState(null)
  const [simLoading, setSimLoading] = useState(false)

  // Fairness audit state
  const [fairness, setFairness] = useState(null)
  const [fairnessLoading, setFairnessLoading] = useState(false)

  const simTimerRef = useRef(null)
  const simAbortRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    setActiveTab(initialTab || 'whatif')
    setSimResult(null)
    setAnalysisError('')
    fetchFairness()

    fetch('/api/transactions')
      .then((r) => r.json())
      .then((list) => {
        const items = Array.isArray(list) ? list : []
        setTxList(items)

        if (initialTx) {
          setSelectedTxId(initialTx.id || '')
          runCounterfactualAnalysis(
            initialTx.id ? { tx_id: initialTx.id, tx: initialTx } : { tx: initialTx }
          )
        } else if (items.length > 0) {
          // Prefer the most recent flagged fraud transaction if one exists so recourse fixes are shown right away
          const firstFraud = items.find((t) => t.result?.is_fraud || t.is_fraud === 1) || items[0]
          setSelectedTxId(firstFraud.id)
          runCounterfactualAnalysis({ tx_id: firstFraud.id, tx: firstFraud })
        } else {
          setAnalysis(null)
          setSimOverrides(null)
        }
      })
      .catch(() => {
        if (initialTx) {
          setSelectedTxId(initialTx.id || '')
          runCounterfactualAnalysis(
            initialTx.id ? { tx_id: initialTx.id, tx: initialTx } : { tx: initialTx }
          )
        }
      })

    return () => {
      if (simTimerRef.current) clearTimeout(simTimerRef.current)
      if (simAbortRef.current) simAbortRef.current.abort()
    }
  }, [isOpen, initialTx, initialTab])

  async function runCounterfactualAnalysis(payload) {
    setLoadingAnalysis(true)
    setAnalysisError('')
    try {
      const res = await fetch('/api/counterfactual/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Could not analyze transaction')
      setAnalysis(data)

      const base = data.base_features || {}
      setSimOverrides({
        amount: Math.max(10, Math.round(Number(base.amount) || 0)),
        hour_of_day: Number(base.hour_of_day ?? 12),
        is_foreign: Number(base.is_foreign ?? 0),
        category: String(data.tx?.category || 'online_retail').toLowerCase(),
        merchant_risk_score: Number((base.merchant_risk_score ?? 0.5).toFixed(2)),
      })
      setSimResult(null)
    } catch (err) {
      setAnalysisError(err.message || 'Analysis failed')
    } finally {
      setLoadingAnalysis(false)
    }
  }

  function runSimulation(nextOverrides, debounceMs = 0) {
    if (!analysis) return
    setSimOverrides(nextOverrides)

    if (simTimerRef.current) clearTimeout(simTimerRef.current)
    const execute = async () => {
      if (simAbortRef.current) simAbortRef.current.abort()
      const controller = new AbortController()
      simAbortRef.current = controller
      setSimLoading(true)
      try {
        const res = await fetch('/api/counterfactual/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            tx_id: analysis.tx?.id || selectedTxId || undefined,
            tx: analysis.tx,
            overrides: nextOverrides,
            threshold: analysis.threshold,
          }),
        })
        if (res.ok) {
          setSimResult(await res.json())
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.warn('Simulation error:', err)
        }
      } finally {
        if (simAbortRef.current === controller) {
          setSimLoading(false)
        }
      }
    }

    if (debounceMs > 0) {
      simTimerRef.current = setTimeout(execute, debounceMs)
    } else {
      execute()
    }
  }

  async function fetchFairness() {
    setFairnessLoading(true)
    try {
      const res = await fetch('/api/fairness/audit')
      if (res.ok) {
        setFairness(await res.json())
      }
    } catch {}
    finally {
      setFairnessLoading(false)
    }
  }

  function handlePickTransaction(id) {
    setSelectedTxId(id)
    const found = txList.find((t) => t.id === id)
    if (found) {
      runCounterfactualAnalysis({ tx_id: found.id, tx: found })
    }
  }

  if (!isOpen) return null

  const origProbPct = ((analysis?.original_probability ?? 0) * 100).toFixed(1)
  const origIsFraud = Boolean(analysis?.original_is_fraud)
  const thresholdPct = ((analysis?.threshold ?? 0.5) * 100).toFixed(1)

  const currentProb = simResult ? simResult.new_probability : analysis?.original_probability ?? 0
  const currentProbPct = (currentProb * 100).toFixed(1)
  const currentIsFraud = simResult ? simResult.new_is_fraud : origIsFraud

  const simShapList = simResult?.shap_values
    ? Object.entries(simResult.shap_values).map(([name, value]) => ({ name, value }))
    : []

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-800 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Simple Header */}
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-teal-500/20 text-teal-400 rounded-xl border border-teal-500/30">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">What-If & Fairness</h3>
              <p className="text-xs text-gray-400">
                Test small changes that flip a payment verdict, and check model fairness.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Simple Tabs */}
        <div className="px-6 pt-2.5 border-b border-gray-800 flex items-center gap-2 bg-gray-950/50">
          <button
            type="button"
            onClick={() => setActiveTab('whatif')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'whatif'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>What-If</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('fairness')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'fairness'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Fairness</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'whatif' ? (
            <>
              {/* Transaction Selector when DB has transactions */}
              {txList.length > 0 && (
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="text-xs font-semibold text-gray-400">Transaction:</label>
                  <select
                    value={selectedTxId}
                    onChange={(e) => handlePickTransaction(e.target.value)}
                    className="flex-1 min-w-[240px] bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  >
                    {initialTx && !txList.some((t) => t.id === initialTx.id) && (
                      <option value={initialTx.id || ''}>
                        {initialTx.merchant || 'Selected Transaction'} · {formatINR(initialTx.amount)}
                      </option>
                    )}
                    {txList.map((t) => {
                      const isF = Boolean(t.result?.is_fraud || t.is_fraud === 1)
                      return (
                        <option key={t.id} value={t.id}>
                          [{isF ? 'FRAUD' : 'SAFE'}] {t.merchant} · {formatINR(t.amount)} · {t.country || t.location || 'IN'}
                        </option>
                      )
                    })}
                  </select>
                </div>
              )}

              {loadingAnalysis ? (
                <div className="py-12 text-center text-xs text-gray-400 flex flex-col items-center gap-2">
                  <RefreshCw className="w-5 h-5 animate-spin text-teal-400" />
                  <span>Finding minimal changes…</span>
                </div>
              ) : analysisError ? (
                <div className="p-4 rounded-xl bg-red-950/40 border border-red-700/50 text-xs text-red-300">
                  {analysisError}
                </div>
              ) : !analysis ? (
                <div className="py-12 text-center text-xs text-gray-400 border border-dashed border-gray-800 rounded-xl">
                  Send a transaction in the Simulation Terminal first to run a What-If check.
                </div>
              ) : (
                <>
                  {/* Transaction Summary */}
                  <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <div className="text-sm font-bold text-white">{analysis.tx?.merchant || 'Transaction'}</div>
                      <div className="text-xs text-gray-400 mt-0.5">
                        {formatINR(analysis.tx?.amount)} · {formatCategoryLabel(analysis.tx?.category)} ·{' '}
                        {analysis.base_features?.is_foreign ? 'Foreign' : 'Local'} ·{' '}
                        {String(analysis.base_features?.hour_of_day ?? 12).padStart(2, '0')}:00
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-bold text-gray-400">Original Score (Limit {thresholdPct}%)</div>
                      <div className={`text-xl font-black font-mono ${origIsFraud ? 'text-red-400' : 'text-emerald-400'}`}>
                        {origProbPct}% · {origIsFraud ? 'FRAUD' : 'SAFE'}
                      </div>
                    </div>
                  </div>

                  {/* Minimal Counterfactual Fixes */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-gray-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                      <span>
                        {origIsFraud
                          ? 'Smallest Changes to Make This Safe'
                          : 'Changes That Would Flag This as Fraud'}
                      </span>
                    </h4>

                    {analysis.counterfactuals?.length > 0 ? (
                      <div className="space-y-2">
                        {analysis.counterfactuals.map((cf, idx) => {
                          const newPct = (cf.new_probability * 100).toFixed(1)
                          const flippedSafe = !cf.new_is_fraud
                          return (
                            <div
                              key={idx}
                              className="p-3.5 rounded-xl bg-gray-950/80 border border-gray-800 flex items-center justify-between gap-3 flex-wrap"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                                    {cf.num_changes} {cf.num_changes === 1 ? 'Change' : 'Changes'}
                                  </span>
                                  <span className="text-xs font-semibold text-white">{cf.summary}</span>
                                </div>
                                <div className="text-[11px] text-gray-400 flex items-center gap-2">
                                  <span>{origProbPct}%</span>
                                  <ArrowRight className="w-3 h-3 text-gray-500" />
                                  <span className={`font-mono font-bold ${flippedSafe ? 'text-emerald-400' : 'text-red-400'}`}>
                                    {newPct}% ({flippedSafe ? 'SAFE' : 'FRAUD'})
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => runSimulation(cf.overrides, 0)}
                                className="px-3 py-1.5 rounded-lg bg-teal-600/20 hover:bg-teal-600/30 border border-teal-500/40 text-teal-300 text-xs font-bold shrink-0 transition-colors"
                              >
                                Try in Sandbox
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500 p-3 rounded-xl border border-dashed border-gray-800">
                        No small edit flipped the threshold on its own. Try adjusting values in the sandbox below.
                      </p>
                    )}
                  </div>

                  {/* Interactive What-If Sandbox */}
                  {simOverrides && (
                    <div className="p-4 rounded-xl bg-gray-950 border border-teal-500/30 space-y-4">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-white uppercase tracking-wide">What-If Sandbox</h4>
                          <p className="text-[11px] text-gray-400">
                            Adjust values below to see how the risk score changes.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const base = analysis.base_features || {}
                            runSimulation(
                              {
                                amount: Math.max(10, Math.round(Number(base.amount) || 0)),
                                hour_of_day: Number(base.hour_of_day ?? 12),
                                is_foreign: Number(base.is_foreign ?? 0),
                                category: String(analysis.tx?.category || 'online_retail').toLowerCase(),
                                merchant_risk_score: Number((base.merchant_risk_score ?? 0.5).toFixed(2)),
                              },
                              0
                            )
                          }}
                          className="px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-semibold flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="text-gray-400 font-semibold flex justify-between mb-1">
                            <span>Amount</span>
                            <span className="font-mono text-amber-300">{formatINR(simOverrides.amount)}</span>
                          </label>
                          <input
                            type="range"
                            min="10"
                            max={Math.max(15000, Math.round((analysis.base_features?.amount || 1000) * 1.5))}
                            step="10"
                            value={simOverrides.amount}
                            onChange={(e) => runSimulation({ ...simOverrides, amount: Number(e.target.value) }, 120)}
                            className="w-full accent-teal-400"
                          />
                        </div>

                        <div>
                          <label className="text-gray-400 font-semibold flex justify-between mb-1">
                            <span>Time of Day</span>
                            <span className="font-mono text-cyan-300">{String(simOverrides.hour_of_day).padStart(2, '0')}:00</span>
                          </label>
                          <input
                            type="range"
                            min="0"
                            max="23"
                            value={simOverrides.hour_of_day}
                            onChange={(e) => runSimulation({ ...simOverrides, hour_of_day: Number(e.target.value) }, 120)}
                            className="w-full accent-teal-400"
                          />
                        </div>

                        <div>
                          <label className="text-gray-400 font-semibold block mb-1">Location</label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => runSimulation({ ...simOverrides, is_foreign: 0 }, 0)}
                              className={`py-1.5 rounded-lg font-bold border ${
                                simOverrides.is_foreign === 0
                                  ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                                  : 'bg-gray-900 border-gray-800 text-gray-400'
                              }`}
                            >
                              Local
                            </button>
                            <button
                              type="button"
                              onClick={() => runSimulation({ ...simOverrides, is_foreign: 1 }, 0)}
                              className={`py-1.5 rounded-lg font-bold border ${
                                simOverrides.is_foreign === 1
                                  ? 'bg-amber-600/25 border-amber-500 text-amber-300'
                                  : 'bg-gray-900 border-gray-800 text-gray-400'
                              }`}
                            >
                              Foreign
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="text-gray-400 font-semibold block mb-1">Category</label>
                          <select
                            value={simOverrides.category}
                            onChange={(e) => runSimulation({ ...simOverrides, category: e.target.value }, 0)}
                            className="w-full bg-gray-900 border border-gray-800 rounded-lg px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-teal-500"
                          >
                            {CATEGORY_OPTIONS.map((c) => (
                              <option key={c} value={c}>
                                {formatCategoryLabel(c)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Live Simulated Result */}
                      <div className="p-3.5 rounded-xl bg-gray-900 border border-gray-800 flex items-center justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-2.5">
                          {currentIsFraud ? (
                            <AlertTriangle className="w-5 h-5 text-red-400" />
                          ) : (
                            <ShieldCheck className="w-5 h-5 text-emerald-400" />
                          )}
                          <div>
                            <div className="text-xs font-bold text-white">
                              Simulated Verdict: {currentIsFraud ? 'FLAGGED FRAUD' : 'CLEARED SAFE'}
                            </div>
                            <div className="text-[11px] text-gray-400">
                              {simLoading ? 'Recalculating…' : `Compared against ${thresholdPct}% limit`}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="text-xs text-gray-500">{origProbPct}%</span>
                          <ArrowRight className="w-3.5 h-3.5 text-gray-500" />
                          <span className={`text-xl font-black ${currentIsFraud ? 'text-red-400' : 'text-emerald-400'}`}>
                            {currentProbPct}%
                          </span>
                        </div>
                      </div>

                      {simShapList.length > 0 && (
                        <div className="pt-2 border-t border-gray-800 space-y-2">
                          <div className="text-[11px] font-bold uppercase text-gray-400">Updated SHAP Drivers</div>
                          <ShapChart features={simShapList} />
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          ) : fairnessLoading && !fairness ? (
            <div className="py-12 text-center text-xs text-gray-400 flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-teal-400" />
              <span>Checking model fairness…</span>
            </div>
          ) : fairness ? (
            <div className="space-y-5">
              {/* Overall Fairness Score */}
              <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 flex items-center justify-between flex-wrap gap-4">
                <div>
                  <div className="text-xs font-bold uppercase text-gray-400">Fairness Score</div>
                  <div className="text-xs text-gray-300 mt-1 max-w-md">
                    Checks how often changing just location or time of day flips a payment into Fraud on its own.
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`text-3xl font-black font-mono ${
                      fairness.fairness_score >= 75
                        ? 'text-emerald-400'
                        : fairness.fairness_score >= 50
                        ? 'text-amber-400'
                        : 'text-red-400'
                    }`}
                  >
                    {fairness.fairness_score}/100
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {fairness.live_scored_count} live transactions audited
                  </div>
                </div>
              </div>

              {/* Plain-English Findings */}
              <div className="space-y-2">
                {fairness.findings?.map((f, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                      f.severity === 'warning'
                        ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                        : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                    }`}
                  >
                    {f.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-bold text-white">{f.title}</div>
                      <div className="text-gray-300 mt-0.5">{f.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Controlled Sensitivity Tests */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">Location Check</span>
                    <span className="font-mono text-[11px] text-amber-300">
                      {fairness.controlled_parity.location.solo_flip_rate_pct}% solo flip
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-400">Local Flag Rate</span>
                      <span className="font-mono text-emerald-400 font-bold">
                        {fairness.controlled_parity.location.domestic_flag_rate_pct}%
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Foreign Flag Rate</span>
                      <span className="font-mono text-amber-400 font-bold">
                        {fairness.controlled_parity.location.foreign_flag_rate_pct}%
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">Time-of-Day Check</span>
                    <span className="font-mono text-[11px] text-amber-300">
                      {fairness.controlled_parity.time_of_day.solo_flip_rate_pct}% solo flip
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-400">Daytime (14:00) Flag Rate</span>
                      <span className="font-mono text-emerald-400 font-bold">
                        {fairness.controlled_parity.time_of_day.daytime_flag_rate_pct}%
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Night (02:00) Flag Rate</span>
                      <span className="font-mono text-red-400 font-bold">
                        {fairness.controlled_parity.time_of_day.nocturnal_flag_rate_pct}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live DB Portfolio Breakdown */}
              {fairness.live_scored_count > 0 && (
                <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 space-y-3">
                  <div className="text-xs font-bold uppercase text-gray-400">Live Flag Rate by Group</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    {[
                      { title: 'Location', rows: fairness.live_audit.location },
                      { title: 'Time', rows: fairness.live_audit.time_of_day },
                      { title: 'Amount', rows: fairness.live_audit.amount_tier },
                    ].map((group) => (
                      <div key={group.title} className="bg-gray-900/70 border border-gray-800 rounded-xl p-3 space-y-2">
                        <div className="font-bold text-white text-[11px] uppercase">{group.title}</div>
                        {group.rows.map((r) => (
                          <div key={r.key} className="flex items-center justify-between gap-1 text-[11px]">
                            <span className="text-gray-400 truncate">{r.label} ({r.count})</span>
                            <span className="font-mono font-bold text-cyan-300 shrink-0">{r.flag_rate_pct}%</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
