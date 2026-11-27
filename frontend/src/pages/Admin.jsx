import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Send,
  Database,
  Cpu,
  BrainCircuit,
  AlertTriangle,
  ShieldCheck,
  BarChart3,
  Layers,
  Activity,
  Inbox,
  Fingerprint,
  KeyRound,
  Crosshair
} from 'lucide-react'
import PipelineStep from '../components/PipelineStep.jsx'
import ShapChart from '../components/ShapChart.jsx'
import LimeChart from '../components/LimeChart.jsx'
import AiExplanationCard from '../components/AiExplanationCard.jsx'
import {
  formatCategoryLabel,
  getTransactionHour,
  isForeignTransaction
} from '../utils/analytics.js'

const WS_URL = window.location.protocol === 'https:' ? `wss://${window.location.host}/ws` : `ws://${window.location.hostname}:8000/ws`

function formatINR(amount) {
  if (typeof amount !== 'number') amount = parseFloat(amount) || 0
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount)
}

function formatTime(ts) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleTimeString()
  } catch {
    return ts
  }
}

function getStepStatus(stepIndex, txState) {
  // stepIndex: 0=submitted, 1=in_db, 2=features, 3=model
  const ev = txState?.lastEvent
  if (!ev) return 'pending'

  const doneEvents = txState?.doneEvents || []

  const stepDoneMap = [
    ['tx_submitted'],
    ['tx_submitted'],
    ['features_ready'],
    ['inference_done'],
  ]

  const activeMap = [
    [],
    [],
    ['features_started'],
    ['inference_started', 'features_ready'],
  ]

  if (stepDoneMap[stepIndex].some((e) => doneEvents.includes(e))) return 'done'
  if (activeMap[stepIndex].some((e) => doneEvents.includes(e) || ev === e)) return 'active'
  return 'pending'
}

const FEATURE_LABELS = {
  amount: 'Amount',
  hour_of_day: 'Time of Day',
  day_of_week: 'Day of Week',
  is_weekend: 'Weekend',
  is_foreign: 'Foreign Location',
  category_encoded: 'Category',
  merchant_risk_score: 'Merchant Risk',
  amount_log: 'Amount Scale',
}

function formatFeatureLabel(name) {
  if (!name) return 'Unknown'
  return FEATURE_LABELS[name] || formatCategoryLabel(name)
}

function TxMiniDashboard({ tx, result, shap }) {
  const probPct = Math.max(0, Math.min(100, (result?.fraud_probability ?? 0) * 100))
  const cutoff = result?.effective_threshold ?? result?.moving_target?.effective_threshold ?? 0.5
  const cutoffPct = Math.max(0, Math.min(100, cutoff * 100))
  const isFraud = Boolean(result?.is_fraud)
  const diffPct = Math.abs(cutoffPct - probPct)
  const riskTier = isFraud || probPct >= cutoffPct
    ? { label: 'High Risk', badge: 'bg-red-500/20 text-red-300 border-red-500/40', bar: 'bg-gradient-to-r from-red-600 to-rose-400', text: 'text-red-400' }
    : probPct >= 25
      ? { label: 'Watch', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', bar: 'bg-gradient-to-r from-amber-500 to-yellow-400', text: 'text-amber-300' }
      : { label: 'Low Risk', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', bar: 'bg-gradient-to-r from-emerald-500 to-teal-400', text: 'text-emerald-400' }

  const topDriver = shap.reduce((best, cur) => {
    if (!best) return cur
    return Math.abs(cur.value) > Math.abs(best.value) ? cur : best
  }, null)

  const isForeign = isForeignTransaction(tx)
  const hour = getTransactionHour(tx)
  const isStrict = Boolean(result?.moving_target?.probing_attack_active)

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
      {/* 1. Risk Score */}
      <div className="bg-gray-900/70 border border-gray-700/80 rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-1 text-[11px]">
          <span className="text-gray-400 font-semibold uppercase">Risk Score</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${riskTier.badge}`}>
            {riskTier.label}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className={`text-xl font-black font-mono leading-none ${riskTier.text}`}>
            {probPct.toFixed(1)}%
          </span>
          <span className="text-[10px] text-gray-400 font-medium">
            {probPct >= cutoffPct ? `${diffPct.toFixed(1)}% over limit` : `${diffPct.toFixed(1)}% safety margin`}
          </span>
        </div>
        <div className="relative h-2 bg-gradient-to-r from-emerald-950/80 via-amber-950/60 to-red-950/80 rounded-full overflow-visible border border-gray-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${riskTier.bar}`}
            style={{ width: `${Math.max(probPct, 3)}%` }}
          />
          <div
            className="absolute -top-1 w-1 h-4 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.8)]"
            style={{ left: `calc(${cutoffPct}% - 2px)` }}
            title={`Alert limit: ${cutoffPct.toFixed(1)}%`}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-gray-500">
          <span>0%</span>
          <span className="text-amber-300/90 font-medium">Limit {cutoffPct.toFixed(0)}%</span>
          <span>100%</span>
        </div>
      </div>

      {/* 2. Main Factor */}
      <div className="bg-gray-900/70 border border-gray-700/80 rounded-xl p-3 space-y-1">
        <div className="text-[11px] text-gray-400 font-semibold uppercase">Main Factor</div>
        {topDriver ? (
          <>
            <div className="text-xs font-bold text-white truncate" title={topDriver.name}>
              {formatFeatureLabel(topDriver.name)}
            </div>
            <div className={`text-[11px] font-medium ${topDriver.value >= 0 ? 'text-red-400' : 'text-blue-400'}`}>
              {topDriver.value >= 0 ? 'Increases risk' : 'Lowers risk'}
            </div>
          </>
        ) : (
          <div className="text-xs text-gray-500">No data</div>
        )}
      </div>

      {/* 3. Details */}
      <div className="bg-gray-900/70 border border-gray-700/80 rounded-xl p-3 space-y-1">
        <div className="text-[11px] text-gray-400 font-semibold uppercase">Details</div>
        <div className="text-xs font-bold text-white truncate">
          {formatCategoryLabel(tx.category)} · {formatINR(tx.amount)}
        </div>
        <div className="text-[11px] text-gray-400 truncate">
          {isForeign ? 'Foreign' : 'Local'} · {String(hour).padStart(2, '0')}:00
        </div>
      </div>

      {/* 4. Objectives Status */}
      <div className="bg-gray-900/70 border border-gray-700/80 rounded-xl p-3 space-y-1.5">
        <div className="text-[11px] text-gray-400 font-semibold uppercase">Objectives</div>
        <div className="space-y-1 text-[10px]">
          <div className="flex items-center justify-between gap-1">
            <span className="text-gray-400">1. Canary Watermark</span>
            <span className="font-mono font-semibold text-cyan-300 truncate">
              {result?.watermark_id || 'Active'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="text-gray-400">2. Zero-Knowledge</span>
            <span className="font-semibold text-indigo-300">
              {result?.zk_proof ? 'Verified' : 'Ready'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="text-gray-400">3. Moving-Target</span>
            <span className="font-semibold text-amber-300">
              {cutoffPct.toFixed(1)}% cutoff
            </span>
          </div>
        </div>
        <div className="pt-1 border-t border-gray-800 flex items-center justify-between text-[10px]">
          <span className="text-gray-400 font-semibold">Target</span>
          <span
            className={`px-1.5 py-0.5 rounded font-bold border ${
              isStrict
                ? 'bg-red-950/70 text-red-300 border-red-500/30'
                : 'bg-emerald-950/70 text-emerald-300 border-emerald-500/30'
            }`}
          >
            {isStrict ? 'Strict' : 'Normal'}
          </span>
        </div>
      </div>
    </div>
  )
}

function TxCard({ txState }) {
  const { tx, result, doneEvents = [] } = txState
  const done = doneEvents.includes('inference_done')

  const shapObj = result?.shap_values || result?.shap_json || {}
  const shap = Object.entries(shapObj).map(([name, value]) => ({ name, value }))

  const limeObj = result?.lime_values || result?.lime_json || {}
  const limeRules = Object.entries(limeObj).map(([rule, weight]) => ({
    rule,
    weight: typeof weight === 'number' ? weight : parseFloat(weight) || 0,
  }))

  const [explainTab, setExplainTab] = useState('shap')

  const pipelineSteps = [
    { label: 'Submitted', idx: 0, icon: <Send className="w-3.5 h-3.5" /> },
    { label: 'In DB', idx: 1, icon: <Database className="w-3.5 h-3.5" /> },
    { label: 'Features', idx: 2, icon: <Cpu className="w-3.5 h-3.5" /> },
    { label: 'Model', idx: 3, icon: <BrainCircuit className="w-3.5 h-3.5" /> },
  ]

  return (
    <div className="bg-gray-800 rounded-xl shadow-lg p-5 border border-gray-700 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-2">
        <div>
          <div className="font-bold text-white text-lg">{tx.merchant}</div>
          <div className="text-sm text-gray-400">
            {formatINR(tx.amount)} · ····{tx.card_last4} · {tx.city || tx.location}
          </div>
          <div className="text-xs text-gray-500 mt-0.5">{formatTime(tx.timestamp)}</div>
        </div>
        {done && result && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
              result.is_fraud
                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
            }`}
          >
            {result.is_fraud ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>FRAUD</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>LEGITIMATE</span>
              </>
            )}
          </span>
        )}
      </div>

      {/* Pipeline steps */}
      <div className="flex items-center gap-1">
        {pipelineSteps.map(({ label, idx, icon }, i) => (
          <div key={i} className="flex items-center">
            <PipelineStep
              number={idx + 1}
              label={label}
              icon={icon}
              status={getStepStatus(idx, txState)}
            />
            {i < 3 && (
              <div
                className={`h-0.5 w-6 mx-1 transition-colors duration-500 ${
                  getStepStatus(idx, txState) === 'done' ? 'bg-emerald-500' : 'bg-gray-700'
                }`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Results section */}
      {done && result && (
        <div className="space-y-3 border-t border-gray-700 pt-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm text-gray-400">Fraud probability:</span>
            <span
              className={`font-bold text-lg ${
                result.is_fraud ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {(result.fraud_probability * 100).toFixed(1)}%
            </span>
          </div>

          <div className="border border-gray-700 rounded-xl p-3 bg-gray-900/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-300 font-bold uppercase tracking-wide">
                SHAP & LIME
              </span>
              <div className="flex gap-1 bg-gray-900 p-0.5 rounded-lg border border-gray-700 text-xs">
                <button
                  onClick={() => setExplainTab('shap')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-bold text-[11px] transition-colors ${
                    explainTab === 'shap' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>SHAP ({shap.length})</span>
                </button>
                <button
                  onClick={() => setExplainTab('lime')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-bold text-[11px] transition-colors ${
                    explainTab === 'lime' ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>LIME ({limeRules.length})</span>
                </button>
              </div>
            </div>

            {explainTab === 'shap' ? (
              <ShapChart features={shap} />
            ) : (
              <LimeChart rules={limeRules} />
            )}
          </div>

          {result.llm_explanation && (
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

          <TxMiniDashboard tx={tx} result={result} shap={shap} />
        </div>
      )}
    </div>
  )
}

export default function Admin() {
  // Map: tx_id → { tx, result, doneEvents: string[], lastEvent: string }
  const [txMap, setTxMap] = useState(new Map())
  const [txOrder, setTxOrder] = useState([]) // most recent first
  const wsRef = useRef(null)
  const reconnectRef = useRef(null)

  const updateTx = useCallback((txId, updater) => {
    setTxMap((prev) => {
      const next = new Map(prev)
      const existing = next.get(txId) || { tx: {}, result: null, doneEvents: [], lastEvent: '' }
      next.set(txId, updater(existing))
      return next
    })
  }, [])

  const ensureOrder = useCallback((txId) => {
    setTxOrder((prev) => {
      const filtered = prev.filter((id) => id !== txId)
      return [txId, ...filtered]
    })
  }, [])

  // Load existing transactions on mount and after batch runs
  const loadTransactions = useCallback(() => {
    fetch('/api/transactions')
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) return
        const newMap = new Map()
        const order = []
        for (const item of data) {
          const txId = item.id
          order.push(txId)
          const doneEvents = []
          if (item.status === 'submitted') doneEvents.push('tx_submitted')
          if (item.status === 'features_ready') {
            doneEvents.push('tx_submitted', 'features_ready')
          }
          if (item.status === 'inference_done') {
            doneEvents.push('tx_submitted', 'features_ready', 'inference_done')
          }
          const res = item.result || (item.is_fraud !== null && item.is_fraud !== undefined ? {
            is_fraud: Boolean(item.is_fraud),
            fraud_probability: typeof item.fraud_probability === 'number' ? item.fraud_probability : 0.0,
            effective_threshold: item.effective_threshold ?? item.moving_target?.effective_threshold,
            shap_values: item.shap_json || item.shap_values || {},
            lime_values: item.lime_json || item.lime_values || {},
            llm_explanation: item.llm_explanation || '',
            watermark_id: item.watermark_id,
            zk_proof: item.zk_proof,
            moving_target: item.moving_target,
          } : null)
          newMap.set(txId, {
            tx: item,
            result: res,
            doneEvents,
            lastEvent: doneEvents[doneEvents.length - 1] || '',
          })
        }
        setTxMap(newMap)
        setTxOrder(order)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadTransactions()
  }, [loadTransactions])

  // WebSocket connection with reconnect
  useEffect(() => {
    function connect() {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data)
          const { event, tx_id, data } = msg
          if (event === 'transactions_cleared') {
            setTxMap(new Map())
            setTxOrder([])
            return
          }
          if (event === 'batch_completed') {
            loadTransactions()
            return
          }
          if (!tx_id) return

          if (event === 'tx_submitted') {
            ensureOrder(tx_id)
            updateTx(tx_id, (prev) => ({
              ...prev,
              tx: data || prev.tx,
              doneEvents: ['tx_submitted'],
              lastEvent: 'tx_submitted',
            }))
          } else if (event === 'features_started') {
            updateTx(tx_id, (prev) => ({
              ...prev,
              lastEvent: 'features_started',
            }))
          } else if (event === 'features_ready') {
            updateTx(tx_id, (prev) => ({
              ...prev,
              doneEvents: [...new Set([...prev.doneEvents, 'features_ready'])],
              lastEvent: 'features_ready',
            }))
          } else if (event === 'inference_started') {
            updateTx(tx_id, (prev) => ({
              ...prev,
              lastEvent: 'inference_started',
            }))
          } else if (event === 'inference_done') {
            updateTx(tx_id, (prev) => ({
              ...prev,
              result: data || prev.result,
              doneEvents: [...new Set([...prev.doneEvents, 'inference_done'])],
              lastEvent: 'inference_done',
            }))
          }
        } catch {}
      }

      ws.onclose = () => {
        reconnectRef.current = setTimeout(connect, 2000)
      }
      ws.onerror = () => ws.close()
    }

    connect()
    return () => {
      clearTimeout(reconnectRef.current)
      wsRef.current?.close()
    }
  }, [updateTx, ensureOrder, loadTransactions])

  const txList = txOrder.map((id) => [id, txMap.get(id)]).filter(([, v]) => v)

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="mb-6 flex items-center gap-3">
        <div className="p-2.5 bg-blue-600/20 border border-blue-500/30 rounded-xl">
          <Activity className="w-6 h-6 text-blue-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Admin Pipeline Monitor</h1>
          <p className="text-gray-400 text-sm mt-0.5">
            Real-time 4-step fraud detection pipeline · {txList.length} transaction
            {txList.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {txList.length === 0 ? (
        <div className="text-center py-24 text-gray-400 flex flex-col items-center">
          <div className="p-4 bg-gray-800/80 rounded-2xl border border-gray-700 mb-4">
            <Inbox className="w-10 h-10 text-gray-400 stroke-[1.5]" />
          </div>
          <p className="text-lg font-medium text-gray-200">No transactions yet.</p>
          <p className="text-sm mt-1 text-gray-400">
            Go to the <span className="text-blue-400 font-semibold">Transactor</span> page to send one.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {txList.map(([id, state]) => (
            <TxCard key={id} txState={state} />
          ))}
        </div>
      )}
    </div>
  )
}
