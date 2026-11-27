import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  PieChart,
  AlertTriangle,
  ShieldCheck,
  IndianRupee,
  RefreshCw,
  ArrowRight,
  Inbox,
  BrainCircuit,
  CheckCircle2,
  Download
} from 'lucide-react'
import { computeTransactionAnalytics, extractNormalizedResult } from '../utils/analytics.js'

const WS_URL =
  window.location.protocol === 'https:'
    ? `wss://${window.location.host}/ws`
    : `ws://${window.location.hostname}:8000/ws`

function formatINR(amount) {
  if (typeof amount !== 'number') amount = parseFloat(amount) || 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatPct(value) {
  return `${(Number(value) || 0).toFixed(1)}%`
}

function SimpleDonut({ segments, centerValue, centerLabel }) {
  const size = 168
  const strokeWidth = 20
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  let cumulativePct = 0

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="rgb(31 41 55)"
          strokeWidth={strokeWidth}
        />
        {segments.map((seg) => {
          const clamped = Math.max(0, Math.min(100, seg.pct || 0))
          if (clamped <= 0) return null
          const dashLength = (clamped / 100) * circumference
          const dashOffset = -((cumulativePct / 100) * circumference)
          cumulativePct += clamped

          return (
            <circle
              key={seg.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={seg.stroke}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLength} ${circumference}`}
              strokeDashoffset={dashOffset}
              className="transition-all duration-700"
            />
          )
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span className="text-2xl font-black text-white">{centerValue}</span>
        <span className="text-[11px] text-gray-400">{centerLabel}</span>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [txMap, setTxMap] = useState(new Map())
  const [txOrder, setTxOrder] = useState([])
  const [loading, setLoading] = useState(true)
  const [wsConnected, setWsConnected] = useState(false)
  const [feedbackMetrics, setFeedbackMetrics] = useState(null)
  const [retraining, setRetraining] = useState(false)
  const [retrainNotice, setRetrainNotice] = useState('')
  const [benchmark, setBenchmark] = useState(null)
  const [runningBenchmark, setRunningBenchmark] = useState(false)

  const wsRef = useRef(null)
  const reconnectRef = useRef(null)

  const loadTransactions = useCallback(() => {
    setLoading(true)
    fetch('/api/transactions')
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) return
        const nextMap = new Map()
        const order = []
        for (const item of data) {
          order.push(item.id)
          nextMap.set(item.id, {
            tx: item,
            result: extractNormalizedResult(item),
            status: item.status || 'submitted',
          })
        }
        setTxMap(nextMap)
        setTxOrder(order)
      })
      .catch((err) => console.error('Failed to load transactions:', err))
      .finally(() => setLoading(false))
  }, [])

  const loadFeedbackMetrics = useCallback(() => {
    fetch('/api/feedback/metrics')
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data.total_reviewed === 'number') {
          setFeedbackMetrics(data)
        }
      })
      .catch(() => {})
  }, [])

  const loadBenchmark = useCallback(() => {
    fetch('/api/novelty/benchmark')
      .then((r) => r.json())
      .then((data) => {
        if (data && data.baseline_model) setBenchmark(data)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadTransactions()
    loadFeedbackMetrics()
    loadBenchmark()
  }, [loadTransactions, loadFeedbackMetrics, loadBenchmark])

  const updateTx = useCallback((txId, updater) => {
    setTxMap((prev) => {
      const next = new Map(prev)
      const existing = next.get(txId) || { tx: { id: txId }, result: null, status: 'submitted' }
      next.set(txId, updater(existing))
      return next
    })
  }, [])

  const prependOrder = useCallback((txId) => {
    setTxOrder((prev) => [txId, ...prev.filter((id) => id !== txId)])
  }, [])

  useEffect(() => {
    function connect() {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => setWsConnected(true)

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data)
          const { event, tx_id, data } = msg

          if (event === 'transactions_cleared') {
            setTxMap(new Map())
            setTxOrder([])
            loadFeedbackMetrics()
            return
          }
          if (event === 'batch_completed') {
            loadTransactions()
            return
          }
          if (event === 'feedback_updated' || event === 'model_retrained') {
            if (data?.metrics) setFeedbackMetrics(data.metrics)
            else loadFeedbackMetrics()
            return
          }

          if (!tx_id) return

          if (event === 'tx_submitted') {
            prependOrder(tx_id)
            updateTx(tx_id, (prev) => ({
              ...prev,
              tx: data || prev.tx,
              status: 'submitted',
            }))
          } else if (event === 'features_ready') {
            updateTx(tx_id, (prev) => ({ ...prev, status: 'features_ready' }))
          } else if (event === 'inference_done') {
            const res = extractNormalizedResult({ result: data })
            updateTx(tx_id, (prev) => ({
              ...prev,
              result: res || prev.result,
              status: 'inference_done',
            }))
          } else if (event === 'error') {
            updateTx(tx_id, (prev) => ({ ...prev, status: 'error' }))
          }
        } catch {}
      }

      ws.onclose = () => {
        setWsConnected(false)
        reconnectRef.current = setTimeout(connect, 2000)
      }
      ws.onerror = () => ws.close()
    }

    connect()
    return () => {
      clearTimeout(reconnectRef.current)
      wsRef.current?.close()
    }
  }, [updateTx, prependOrder, loadTransactions, loadFeedbackMetrics])

  async function handleRetrainModel() {
    setRetraining(true)
    setRetrainNotice('')
    try {
      const res = await fetch('/api/model/retrain', { method: 'POST' })
      const data = await res.json()
      if (res.ok) {
        if (data.metrics) setFeedbackMetrics(data.metrics)
        setRetrainNotice(
          `Model retrained with ${data.run?.feedback_samples ?? 0} analyst feedback sample(s) · Accuracy ${(
            (data.run?.accuracy ?? 1) * 100
          ).toFixed(1)}%`
        )
      }
    } catch {
      setRetrainNotice('Retraining failed — backend unreachable')
    } finally {
      setRetraining(false)
    }
  }

  async function handleRunBenchmark() {
    setRunningBenchmark(true)
    try {
      const res = await fetch('/api/novelty/run', { method: 'POST' })
      if (res.ok) {
        setBenchmark(await res.json())
      }
    } catch {}
    finally {
      setRunningBenchmark(false)
    }
  }

  function handleExportBenchmarkMd() {
    if (!benchmark) return
    const b = benchmark
    const md = [
      '# FraudLens AI — Novelty Benchmark & Ablation Report',
      `Generated: ${b.generated_at} (${b.duration_sec}s)`,
      '',
      '| Component / Objective | Key Result | Secondary Metric |',
      '|---|---|---|',
      `| Baseline XGBoost (20% Holdout, n=${b.baseline_model.test_samples}) | Accuracy ${b.baseline_model.accuracy_pct}%, F1 ${b.baseline_model.f1_pct}% | ROC-AUC ${b.baseline_model.roc_auc}, PR-AUC ${b.baseline_model.pr_auc} |`,
      `| 1. Canary Watermark (n=${b.objective_1_watermark.samples}) | Exact Recovery ${b.objective_1_watermark.exact_recovery_pct}%, Paraphrase Survival ${b.objective_1_watermark.paraphrase_survival_pct}% | Avg Paraphrase Confidence ${b.objective_1_watermark.avg_paraphrase_confidence_pct}% |`,
      `| 2. Zero-Knowledge Proof (n=${b.objective_2_zk_proof.samples}) | Valid Pass ${b.objective_2_zk_proof.valid_proof_pass_pct}%, Tamper Caught ${b.objective_2_zk_proof.tamper_detection_pct}% | Avg Verify ${b.objective_2_zk_proof.avg_verify_ms} ms |`,
      `| 3. Moving-Target Defense (${b.objective_3_moving_target.total_probes} probes) | Static Evasion ${b.objective_3_moving_target.static_threshold_evasion_pct}% -> MT ${b.objective_3_moving_target.mt_post_trigger_evasion_pct}% | Probe Detection ${b.objective_3_moving_target.probing_detection_pct}% |`,
      `| 4. What-If & Fairness (${b.objective_4_counterfactual_fairness.fraud_cases_tested} cases) | Recourse Flip ${b.objective_4_counterfactual_fairness.recourse_flip_success_pct}% (avg ${b.objective_4_counterfactual_fairness.avg_minimal_edits} edits) | Fairness Score ${b.objective_4_counterfactual_fairness.fairness_stability_score}/100 |`,
      `| 5. HITL Retraining (${b.objective_5_hitl_retraining.edge_cases_tested} borderline cases) | False-Positive Rate ${b.objective_5_hitl_retraining.false_positive_before_pct}% -> ${b.objective_5_hitl_retraining.false_positive_after_pct}% | Holdout AUC ${b.objective_5_hitl_retraining.roc_auc_before} -> ${b.objective_5_hitl_retraining.roc_auc_after} |`,
      '',
    ].join('\n')
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'fraudlens_benchmark_report.md'
    a.click()
    URL.revokeObjectURL(url)
  }

  const items = useMemo(
    () => txOrder.map((id) => txMap.get(id)).filter(Boolean),
    [txOrder, txMap]
  )

  const stats = useMemo(() => computeTransactionAnalytics(items), [items])

  const donutSegments = useMemo(() => {
    const segs = [
      {
        key: 'fraud',
        label: 'Fraud',
        pct: stats.fraudOfTotalPct,
        count: stats.fraudCount,
        amount: stats.fraudAmount,
        stroke: '#ef4444',
        dotClass: 'bg-red-500',
        textClass: 'text-red-400',
      },
      {
        key: 'safe',
        label: 'Safe',
        pct: stats.safeOfTotalPct,
        count: stats.safeCount,
        amount: stats.safeAmount,
        stroke: '#10b981',
        dotClass: 'bg-emerald-500',
        textClass: 'text-emerald-400',
      },
    ]
    if (stats.pendingCount + stats.errorCount > 0) {
      segs.push({
        key: 'pending',
        label: 'Processing',
        pct: stats.pendingOfTotalPct,
        count: stats.pendingCount + stats.errorCount,
        amount: stats.pendingAmount,
        stroke: '#f59e0b',
        dotClass: 'bg-amber-500',
        textClass: 'text-amber-400',
      })
    }
    return segs
  }, [stats])

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {/* Simple Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-cyan-600/20 border border-cyan-500/30 rounded-xl">
            <PieChart className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Transaction Percentage Dashboard</h1>
            <p className="text-sm text-gray-400">
              {stats.totalCount} transaction{stats.totalCount !== 1 ? 's' : ''} ·{' '}
              <span className={wsConnected ? 'text-emerald-400' : 'text-gray-500'}>
                {wsConnected ? 'Live' : 'Connecting…'}
              </span>
            </p>
          </div>
        </div>

        <button
          onClick={loadTransactions}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 border border-gray-800 text-xs font-bold text-gray-300 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Empty State */}
      {stats.totalCount === 0 && !loading ? (
        <div className="bg-gray-900/70 border border-gray-800 rounded-2xl py-20 px-6 text-center flex flex-col items-center space-y-4">
          <div className="p-4 bg-gray-800/80 rounded-2xl border border-gray-700">
            <Inbox className="w-10 h-10 text-gray-400 stroke-[1.5]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white">No transactions yet</h2>
            <p className="text-sm text-gray-400">
              Send a transaction from the Simulation Terminal to see live percentages.
            </p>
          </div>
          <Link
            to="/transactor"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
          >
            <span>Open Simulation Terminal</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <>
          {/* 1. Three Core Percentage Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-400 font-bold uppercase">
                <span>Fraud Percentage</span>
                <AlertTriangle className="w-4 h-4 text-red-400" />
              </div>
              <div className="text-3xl font-black text-red-400">{formatPct(stats.fraudRatePct)}</div>
              <div className="text-xs text-gray-400">
                {stats.fraudCount} of {stats.scoredCount} scored transactions
              </div>
            </div>

            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-400 font-bold uppercase">
                <span>Safe Percentage</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-3xl font-black text-emerald-400">{formatPct(stats.safeRatePct)}</div>
              <div className="text-xs text-gray-400">
                {stats.safeCount} of {stats.scoredCount} scored transactions
              </div>
            </div>

            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-400 font-bold uppercase">
                <span>Amount at Risk</span>
                <IndianRupee className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-3xl font-black text-amber-300">{formatPct(stats.fraudAmountPct)}</div>
              <div className="text-xs text-gray-400">
                {formatINR(stats.fraudAmount)} of {formatINR(stats.totalAmount)}
              </div>
            </div>
          </div>

          {/* 2. Donut + Risk Levels */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Fraud vs Safe Split */}
            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-white">Transaction Split (%)</h2>
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <SimpleDonut
                  segments={donutSegments}
                  centerValue={formatPct(stats.fraudRatePct)}
                  centerLabel="Fraud Rate"
                />
                <div className="flex-1 w-full space-y-2.5">
                  {donutSegments.map((seg) => (
                    <div
                      key={seg.key}
                      className="flex items-center justify-between bg-gray-950/70 border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${seg.dotClass}`} />
                        <span className="font-semibold text-gray-200">{seg.label}</span>
                        <span className="text-gray-500">({seg.count})</span>
                      </div>
                      <span className={`font-mono font-bold ${seg.textClass}`}>{formatPct(seg.pct)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Risk Probability Bands */}
            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-white">Risk Score Breakdown (%)</h2>
              <div className="space-y-3">
                {stats.riskBands.map((band) => {
                  const barColor =
                    band.key === 'low'
                      ? 'bg-emerald-500'
                      : band.key === 'moderate'
                      ? 'bg-amber-500'
                      : 'bg-red-500'
                  const textColor =
                    band.key === 'low'
                      ? 'text-emerald-400'
                      : band.key === 'moderate'
                      ? 'text-amber-400'
                      : 'text-red-400'

                  return (
                    <div key={band.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-300 font-medium">{band.label}</span>
                        <span className={`font-mono font-bold ${textColor}`}>
                          {formatPct(band.pctOfScored)} <span className="text-gray-500 font-normal">({band.count})</span>
                        </span>
                      </div>
                      <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor} transition-all duration-700`}
                          style={{ width: `${band.pctOfScored > 0 ? Math.max(band.pctOfScored, 3) : 0}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* 3. Simple Category Breakdown */}
          <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">By Category (%)</h2>
            <div className="space-y-3">
              {stats.categories.map((cat) => (
                <div key={cat.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-gray-200 font-semibold">{cat.label}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-cyan-300 font-mono font-bold">
                        {formatPct(cat.sharePct)} of total
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          cat.fraudRatePct >= 50
                            ? 'text-red-400'
                            : cat.fraudRatePct > 0
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {formatPct(cat.fraudRatePct)} fraud
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-cyan-500 transition-all duration-700"
                      style={{ width: `${cat.sharePct > 0 ? Math.max(cat.sharePct, 3) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 4. Location & Time Window Splits */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-white">By Location (%)</h2>
              <div className="space-y-3">
                {stats.geoSplit.map((geo) => (
                  <div key={geo.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-gray-200 font-semibold">
                        {geo.label} <span className="text-gray-500 font-normal">({geo.count})</span>
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-cyan-300 font-mono font-bold">
                          {formatPct(geo.sharePct)} share
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            geo.fraudRatePct >= 50
                              ? 'text-red-400'
                              : geo.fraudRatePct > 0
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {formatPct(geo.fraudRatePct)} fraud
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          geo.key === 'foreign' ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${geo.sharePct > 0 ? Math.max(geo.sharePct, 3) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-white">By Time of Day (%)</h2>
              <div className="space-y-3">
                {stats.timeWindows.map((tw) => (
                  <div key={tw.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-gray-200 font-semibold">
                        {tw.label} <span className="text-gray-500 font-normal">({tw.count})</span>
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-cyan-300 font-mono font-bold">
                          {formatPct(tw.sharePct)} share
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            tw.fraudRatePct >= 50
                              ? 'text-red-400'
                              : tw.fraudRatePct > 0
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {formatPct(tw.fraudRatePct)} fraud
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          tw.key === 'nocturnal' ? 'bg-red-500' : 'bg-indigo-500'
                        }`}
                        style={{ width: `${tw.sharePct > 0 ? Math.max(tw.sharePct, 3) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 5. Top Merchants Breakdown */}
          {stats.merchants.length > 0 && (
            <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">Top Merchants (%)</h2>
                <span className="text-xs text-gray-400 font-mono">
                  Avg Risk: {formatPct(stats.avgFraudProbabilityPct)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {stats.merchants.slice(0, 6).map((m) => (
                  <div
                    key={m.merchant}
                    className="bg-gray-950/70 border border-gray-800 rounded-xl p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-white truncate">{m.merchant}</span>
                      <span className="text-gray-400 shrink-0 font-mono">
                        {m.count} tx · {formatPct(m.sharePct)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-gray-400">
                        Avg Risk: <strong className="text-amber-300 font-mono">{formatPct(m.avgRiskPct)}</strong>
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          m.fraudRatePct >= 50
                            ? 'text-red-400'
                            : m.fraudRatePct > 0
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {formatPct(m.fraudRatePct)} fraud
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Model Accuracy & Retraining (Objective 5) */}
      <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-600/20 border border-indigo-500/30 rounded-xl text-indigo-400">
              <BrainCircuit className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Model Accuracy & Retraining</h2>
              <p className="text-xs text-gray-400">
                Tracks analyst feedback from Risk Desk and updates the XGBoost model with corrections.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRetrainModel}
            disabled={retraining}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
            <span>{retraining ? 'Retraining…' : 'Retrain Model'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3">
            <div className="text-gray-400 text-[11px] uppercase font-semibold">Reviewed</div>
            <div className="text-xl font-black text-white mt-1">
              {feedbackMetrics?.total_reviewed ?? 0}
            </div>
          </div>
          <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3">
            <div className="text-gray-400 text-[11px] uppercase font-semibold">AI Accuracy</div>
            <div className="text-xl font-black text-emerald-400 mt-1">
              {feedbackMetrics ? formatPct(feedbackMetrics.accuracy_pct) : '100.0%'}
            </div>
          </div>
          <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3">
            <div className="text-gray-400 text-[11px] uppercase font-semibold">False Alarm Rate</div>
            <div className="text-xl font-black text-amber-300 mt-1">
              {feedbackMetrics ? formatPct(feedbackMetrics.false_positive_rate_pct) : '0.0%'}
            </div>
          </div>
          <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3">
            <div className="text-gray-400 text-[11px] uppercase font-semibold">Model Health</div>
            <div
              className={`text-sm font-bold mt-1.5 ${
                feedbackMetrics?.drift_alert ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {feedbackMetrics?.drift_alert ? 'Retrain Suggested' : 'Healthy'}
            </div>
          </div>
        </div>

        {retrainNotice && (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{retrainNotice}</span>
          </div>
        )}

        {feedbackMetrics?.last_retrained && !retrainNotice && (
          <div className="text-[11px] text-gray-400 font-mono">
            Last retrained: {new Date(feedbackMetrics.last_retrained.created_at).toLocaleString()} ·{' '}
            {feedbackMetrics.last_retrained.feedback_samples} feedback sample(s) included
          </div>
        )}
      </div>

      {/* Research Benchmark & Ablation Summary (Objectives 1-5) */}
      <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-sm font-bold text-white">Novelty Benchmarks (Objectives 1–5)</h2>
            <p className="text-xs text-gray-400">
              Live ablation metrics across holdout XGBoost classification, watermarking, ZK proofs, moving-target defense, recourse, and retraining.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {benchmark && (
              <button
                type="button"
                onClick={handleExportBenchmarkMd}
                className="px-3.5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>Export Report (.md)</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRunBenchmark}
              disabled={runningBenchmark}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningBenchmark ? 'animate-spin' : ''}`} />
              <span>{runningBenchmark ? 'Running Suite…' : 'Run Benchmark Suite'}</span>
            </button>
          </div>
        </div>

        {benchmark ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3.5 space-y-1">
              <div className="text-gray-400 font-bold uppercase text-[10px]">Baseline XGBoost (20% Holdout)</div>
              <div className="text-white font-bold">
                Acc {benchmark.baseline_model.accuracy_pct}% · F1 {benchmark.baseline_model.f1_pct}%
              </div>
              <div className="text-cyan-300 font-mono text-[11px]">
                ROC-AUC {benchmark.baseline_model.roc_auc} · PR-AUC {benchmark.baseline_model.pr_auc}
              </div>
            </div>

            <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3.5 space-y-1">
              <div className="text-gray-400 font-bold uppercase text-[10px]">1. Canary Watermark</div>
              <div className="text-white font-bold">
                Exact {benchmark.objective_1_watermark.exact_recovery_pct}% · Paraphrase {benchmark.objective_1_watermark.paraphrase_survival_pct}%
              </div>
              <div className="text-cyan-300 font-mono text-[11px]">
                Avg Paraphrase Confidence {benchmark.objective_1_watermark.avg_paraphrase_confidence_pct}%
              </div>
            </div>

            <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3.5 space-y-1">
              <div className="text-gray-400 font-bold uppercase text-[10px]">2. Zero-Knowledge Proof</div>
              <div className="text-white font-bold">
                Valid {benchmark.objective_2_zk_proof.valid_proof_pass_pct}% · Tamper Caught {benchmark.objective_2_zk_proof.tamper_detection_pct}%
              </div>
              <div className="text-indigo-300 font-mono text-[11px]">
                Verify Latency {benchmark.objective_2_zk_proof.avg_verify_ms} ms
              </div>
            </div>

            <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3.5 space-y-1">
              <div className="text-gray-400 font-bold uppercase text-[10px]">3. Moving-Target Ablation</div>
              <div className="text-white font-bold">
                Static Evasion {benchmark.objective_3_moving_target.static_threshold_evasion_pct}% → MT {benchmark.objective_3_moving_target.mt_post_trigger_evasion_pct}%
              </div>
              <div className="text-amber-300 font-mono text-[11px]">
                Probe Detection {benchmark.objective_3_moving_target.probing_detection_pct}%
              </div>
            </div>

            <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3.5 space-y-1">
              <div className="text-gray-400 font-bold uppercase text-[10px]">4. What-If & Fairness</div>
              <div className="text-white font-bold">
                Recourse Flip {benchmark.objective_4_counterfactual_fairness.recourse_flip_success_pct}% (avg {benchmark.objective_4_counterfactual_fairness.avg_minimal_edits} edits)
              </div>
              <div className="text-teal-300 font-mono text-[11px]">
                Fairness Score {benchmark.objective_4_counterfactual_fairness.fairness_stability_score}/100
              </div>
            </div>

            <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3.5 space-y-1">
              <div className="text-gray-400 font-bold uppercase text-[10px]">5. HITL Retraining Impact</div>
              <div className="text-white font-bold">
                Borderline FP {benchmark.objective_5_hitl_retraining.false_positive_before_pct}% → {benchmark.objective_5_hitl_retraining.false_positive_after_pct}%
              </div>
              <div className="text-emerald-300 font-mono text-[11px]">
                AUC {benchmark.objective_5_hitl_retraining.roc_auc_before} → {benchmark.objective_5_hitl_retraining.roc_auc_after}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-500">Loading benchmark report…</p>
        )}
      </div>
    </div>
  )
}
