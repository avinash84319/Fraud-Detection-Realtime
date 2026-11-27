import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  Search,
  Activity,
  BrainCircuit,
  BarChart3,
  Layers,
  Sliders,
  Send,
  Mail,
  MailCheck,
  CheckCircle2,
  MousePointerClick,
  Inbox,
  Clock,
  MapPin,
  CreditCard,
  Building,
  User,
  Zap,
  X,
  Fingerprint,
  KeyRound,
  Crosshair,
  ThumbsUp,
  ThumbsDown
} from 'lucide-react'
import CategoryIcon from '../components/CategoryIcon.jsx'
import ShapChart from '../components/ShapChart.jsx'
import LimeChart from '../components/LimeChart.jsx'
import AiExplanationCard from '../components/AiExplanationCard.jsx'

const WS_URL = window.location.protocol === 'https:' ? `wss://${window.location.host}/ws` : `ws://${window.location.hostname}:8000/ws`

function formatINR(amount) {
  if (typeof amount !== 'number') amount = parseFloat(amount) || 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount)
}

function formatRelativeTime(ts) {
  if (!ts) return ''
  try {
    const d = new Date(ts)
    const now = new Date()
    const diffSec = Math.round((now - d) / 1000)
    if (diffSec < 45) return 'Just now'
    if (diffSec < 90) return '1m ago'
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ts
  }
}

function formatDateTime(ts) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return ts
  }
}

function extractResult(item) {
  if (!item) return null
  if (item.result) {
    return {
      is_fraud: Boolean(item.result.is_fraud),
      fraud_probability: typeof item.result.fraud_probability === 'number' ? item.result.fraud_probability : 0.0,
      effective_threshold: item.result.effective_threshold ?? item.result.moving_target?.effective_threshold,
      shap_values: item.result.shap_values || item.result.shap_json || {},
      lime_values: item.result.lime_values || item.result.lime_json || {},
      llm_explanation: item.result.llm_explanation || '',
      llm_provider: item.result.llm_provider || '',
      llm_model: item.result.llm_model || '',
      watermark_id: item.result.watermark_id,
      zk_proof: item.result.zk_proof,
      moving_target: item.result.moving_target,
    }
  }
  if (item.is_fraud !== null && item.is_fraud !== undefined) {
    return {
      is_fraud: Boolean(item.is_fraud),
      fraud_probability: typeof item.fraud_probability === 'number' ? item.fraud_probability : 0.0,
      effective_threshold: item.effective_threshold ?? item.moving_target?.effective_threshold,
      shap_values: item.shap_json || item.shap_values || {},
      lime_values: item.lime_json || item.lime_values || {},
      llm_explanation: item.llm_explanation || '',
      llm_provider: item.llm_provider || '',
      llm_model: item.llm_model || '',
      watermark_id: item.watermark_id,
      zk_proof: item.zk_proof,
      moving_target: item.moving_target,
    }
  }
  return null
}

function NotifyModal({ tx, result, onClose, onAlertDispatched }) {
  const isFraud = Boolean(result?.is_fraud)
  const defaultMsg = isFraud
    ? `URGENT SECURITY ALERT\n\nDear Customer,\n\nOur real-time fraud prevention systems have flagged an unauthorized charge of ${formatINR(tx.amount)} at ${tx.merchant} on ${formatDateTime(tx.timestamp)}.\n\nCard: ····${tx.card_last4 || '----'}\nRisk Level: HIGH (${((result?.fraud_probability || 1) * 100).toFixed(0)}% confidence score)\nReason: Suspicious nocturnal / high-velocity cross-border terminal.\n\nIf you DID NOT authorize this payment, please reply immediately or contact our 24/7 Fraud Desk at 1800-425-0199 to freeze your card.\n\nFraudLens Risk Intelligence Team\nFraudLens Security Operations`
    : `TRANSACTION CONFIRMATION\n\nDear Customer,\n\nYour transaction of ${formatINR(tx.amount)} at ${tx.merchant} on ${formatDateTime(tx.timestamp)} was verified and cleared.\n\nCard: ····${tx.card_last4 || '----'}\nStatus: Cleared Legitimate (Risk: Safe)\n\nThank you for banking with us.\n\nFraudLens Risk Operations\nFraudLens Security Operations`

  const [message, setMessage] = useState(defaultMsg)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSend() {
    setSending(true)
    try {
      await fetch(`/api/transaction/${tx.id}/notify-customer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      })
      setSent(true)
      if (onAlertDispatched) {
        onAlertDispatched({
          tx,
          result,
          message,
          dispatchedAt: new Date().toISOString(),
        })
      }
      setTimeout(onClose, 1200)
    } catch {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-2xl shadow-2xl border border-gray-700 w-full max-w-lg p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-gray-700 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-blue-600/20 border border-blue-500/30">
              <Mail className="w-5 h-5 text-blue-400" />
            </div>
            <h3 className="text-lg font-bold text-white">Direct Cardholder Dispatch</h3>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-gray-700 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        {sent ? (
          <div className="text-center py-8 text-emerald-400 font-semibold text-base space-y-2">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-400 animate-bounce" />
            <div>Alert saved & dispatched to cardholder device!</div>
          </div>
        ) : (
          <>
            <p className="text-xs text-gray-400">
              Review and adjust the notification message before sending:
            </p>
            <textarea
              className="w-full h-56 bg-gray-900 border border-gray-700 rounded-xl p-3.5 text-xs text-gray-200 focus:outline-none focus:border-blue-500 font-mono leading-relaxed resize-none"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-300 text-xs font-medium transition-colors"
              >
                Dismiss
              </button>
              <button
                onClick={handleSend}
                disabled={sending}
                className={`px-5 py-2 rounded-lg font-bold text-xs transition-colors flex items-center gap-2 shadow-lg ${
                  isFraud ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                {sending ? (
                  <span>Sending…</span>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Dispatch Alert</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function DetailPanel({ txState, dispatchedAlert, onNotify, onSubmitFeedback }) {
  const [activeExplainTab, setActiveExplainTab] = useState('shap') // 'shap' | 'lime'
  const [savingFeedback, setSavingFeedback] = useState(false)

  if (!txState) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-500 p-8">
        <div className="text-center max-w-sm space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-gray-800 border border-gray-700 mx-auto flex items-center justify-center text-gray-400 shadow-inner">
            <MousePointerClick className="w-8 h-8 text-blue-400 stroke-[1.5]" />
          </div>
          <h3 className="text-lg font-bold text-gray-200">Select a Transaction</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            Choose any transaction from the live monitor on the left to review its fraud decision, SHAP & LIME explainability, and contextual behavioral analysis.
          </p>
        </div>
      </div>
    )
  }

  const { tx, result, lastEvent, doneEvents = [] } = txState
  const isDone =
    lastEvent === 'inference_done' ||
    doneEvents.includes('inference_done') ||
    tx?.status === 'inference_done' ||
    result != null

  const isFraud = Boolean(result?.is_fraud)
  const prob = result?.fraud_probability ?? 0

  // SHAP data
  const rawShap = result?.shap_values || result?.shap_json || {}
  const shapList = Object.entries(rawShap).map(([name, value]) => ({
    name,
    value: typeof value === 'number' ? value : parseFloat(value) || 0,
  }))

  // LIME data
  const rawLime = result?.lime_values || result?.lime_json || {}
  const limeList = Object.entries(rawLime).map(([rule, weight]) => ({
    rule,
    weight: typeof weight === 'number' ? weight : parseFloat(weight) || 0,
  }))

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-5xl">
      {/* 0. Dispatched Alert Status Banner */}
      {dispatchedAlert && (
        <div className="bg-gradient-to-r from-blue-950 via-indigo-950 to-gray-900 border border-blue-500/70 rounded-2xl p-4 shadow-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400 flex items-center justify-center text-blue-300 shrink-0">
              <MailCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <span>Alert Dispatched to Cardholder</span>
                <span className="text-[10px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-mono uppercase">Saved in Log</span>
              </div>
              <div className="text-[11px] text-blue-300 mt-0.5">
                Sent on {formatDateTime(dispatchedAlert.dispatchedAt)} · Direct customer notification logged
              </div>
            </div>
          </div>
          <span className="text-xs font-bold text-blue-300 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Delivered
          </span>
        </div>
      )}

      {/* 1. Hero Verdict Banner */}
      {isDone && result ? (
        <div
          className={`rounded-2xl p-6 border shadow-2xl relative overflow-hidden flex items-center justify-between flex-wrap gap-4 ${
            isFraud
              ? 'bg-gradient-to-r from-red-950 via-red-900/80 to-gray-900 border-red-600/70 shadow-red-950/40'
              : 'bg-gradient-to-r from-emerald-950 via-emerald-900/80 to-gray-900 border-emerald-600/70 shadow-emerald-950/40'
          }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl shadow-lg border ${
                isFraud ? 'bg-red-600 text-white border-red-400' : 'bg-emerald-600 text-white border-emerald-400'
              }`}
            >
              {isFraud ? <AlertOctagon className="w-8 h-8 text-white" /> : <ShieldCheck className="w-8 h-8 text-white" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-[11px] uppercase tracking-wider font-extrabold px-2.5 py-0.5 rounded-full ${
                    isFraud ? 'bg-red-500 text-white shadow-sm' : 'bg-emerald-500 text-white shadow-sm'
                  }`}
                >
                  {isFraud ? 'HIGH RISK FRAUD' : 'CLEARED LEGITIMATE'}
                </span>
                <span className="text-xs text-gray-400 font-mono">TX-{tx.id?.slice(0, 8)}</span>
              </div>
              <h1 className="text-2xl font-black text-white mt-1">
                {isFraud ? 'Fraudulent Transaction Detected' : 'Legitimate Transaction Approved'}
              </h1>
              <p className="text-xs text-gray-300 max-w-xl mt-0.5 leading-relaxed">
                {isFraud
                  ? 'Multi-model ensemble (XGBoost + SHAP + LIME) identified severe anomaly signatures.'
                  : 'Transaction metrics align seamlessly with baseline consumer spending habits.'}
              </p>
            </div>
          </div>

          {/* Probability Gauge Card */}
          <div className="bg-gray-900/90 rounded-2xl p-4 border border-gray-700 min-w-[210px] text-right shadow-inner">
            <div className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Fraud Probability</div>
            <div className={`text-3xl font-black ${isFraud ? 'text-red-400' : 'text-emerald-400'}`}>
              {(prob * 100).toFixed(1)}%
            </div>
            <div className="w-full bg-gray-800 rounded-full h-2.5 mt-2.5 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-1000 ${
                  isFraud ? 'bg-gradient-to-r from-red-600 to-red-400' : 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                }`}
                style={{ width: `${Math.max(prob * 100, 4)}%` }}
              />
            </div>
            <div className="text-[10px] text-gray-500 mt-1">
              {isFraud ? 'Requires customer contact' : 'Automated bypass granted'}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-900/40 border border-blue-500 flex items-center justify-center text-blue-400">
            <Activity className="w-6 h-6 animate-spin" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Pipeline Executing</h3>
            <p className="text-xs text-gray-400">
              Current state: <span className="text-blue-400 font-semibold">{lastEvent || tx?.status || 'Analyzing'}</span>
            </p>
          </div>
        </div>
      )}

      {/* 2. Transaction Profile Details */}
      <div className="bg-gray-800/90 rounded-2xl p-5 border border-gray-700/80 shadow-lg space-y-3">
        <div className="flex items-center justify-between border-b border-gray-700/80 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-gray-900 border border-gray-700 text-blue-400">
              <CategoryIcon category={tx.category} merchant={tx.merchant} className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-bold text-white">Transaction Profile</h2>
          </div>
          <span className="text-xs font-mono text-gray-400">{tx.id}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-gray-900/70 p-3 rounded-xl border border-gray-800">
            <div className="text-gray-400 mb-0.5">Merchant</div>
            <div className="text-white font-bold text-sm truncate">{tx.merchant}</div>
          </div>
          <div className="bg-gray-900/70 p-3 rounded-xl border border-gray-800">
            <div className="text-gray-400 mb-0.5">Amount (INR)</div>
            <div className="text-amber-300 font-black text-sm">{formatINR(tx.amount)}</div>
          </div>
          <div className="bg-gray-900/70 p-3 rounded-xl border border-gray-800">
            <div className="text-gray-400 mb-0.5">Card Number</div>
            <div className="text-white font-mono font-semibold">····{tx.card_last4 || '----'}</div>
          </div>
          <div className="bg-gray-900/70 p-3 rounded-xl border border-gray-800">
            <div className="text-gray-400 mb-0.5">Processing Terminal</div>
            <div className="text-white font-medium truncate">{tx.city || tx.location || 'India'}, {tx.country || ''}</div>
          </div>
          <div className="bg-gray-900/70 p-3 rounded-xl border border-gray-800">
            <div className="text-gray-400 mb-0.5">Category</div>
            <div className="text-white capitalize font-medium">{tx.category || 'N/A'}</div>
          </div>
          <div className="bg-gray-900/70 p-3 rounded-xl border border-gray-800">
            <div className="text-gray-400 mb-0.5">Cardholder ID</div>
            <div className="text-white font-mono truncate">{tx.user_id || 'N/A'}</div>
          </div>
          <div className="bg-gray-900/70 p-3 rounded-xl border border-gray-800 sm:col-span-2">
            <div className="text-gray-400 mb-0.5">Submission Timestamp</div>
            <div className="text-white font-medium">{formatDateTime(tx.timestamp)}</div>
          </div>
        </div>
      </div>

      {/* 3. AI Contextual & Behavioral Explanation */}
      {isDone && result?.llm_explanation && (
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

      {/* 4. SHAP & LIME */}
      {isDone && result && (
        <div className="bg-gray-800/90 rounded-2xl p-5 border border-gray-700/80 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-gray-700/80 pb-3 flex-wrap gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span>SHAP & LIME</span>
              </h2>
            </div>

            {/* Switcher Tabs */}
            <div className="flex items-center bg-gray-900 p-1 rounded-xl border border-gray-700 text-xs">
              <button
                onClick={() => setActiveExplainTab('shap')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                  activeExplainTab === 'shap'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>SHAP Values</span>
                <span className="text-[10px] bg-black/30 px-1.5 py-0.5 rounded-full">{shapList.length}</span>
              </button>
              <button
                onClick={() => setActiveExplainTab('lime')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                  activeExplainTab === 'lime'
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>LIME Rules</span>
                <span className="text-[10px] bg-black/30 px-1.5 py-0.5 rounded-full">{limeList.length}</span>
              </button>
            </div>
          </div>

          {activeExplainTab === 'shap' ? (
            <div className="space-y-3">
              <div className="text-xs text-gray-300">
                <span className="font-semibold text-white">SHAP (SHapley Additive exPlanations):</span> Quantifies the additive marginal contribution of each input feature towards the final fraud probability.
              </div>
              <ShapChart features={shapList} />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs text-gray-300">
                <span className="font-semibold text-white">LIME (Local Interpretable Model-agnostic Explanations):</span> Builds an interpretable local surrogate model around this exact transaction to extract threshold-based decision rules.
              </div>
              <LimeChart rules={limeList} />
            </div>
          )}
        </div>
      )}

      {/* 5. Extracted Model Features Card */}
      {tx.feature_json && (
        <div className="bg-gray-800/80 rounded-2xl p-5 border border-gray-700/80">
          <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-gray-400" />
            <span>Raw Engineered Model Vector</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {Object.entries(tx.feature_json).map(([k, v]) => (
              <div key={k} className="bg-gray-900 p-2.5 rounded-xl border border-gray-800/80">
                <div className="text-gray-400 text-[10px] truncate mb-0.5">{k}</div>
                <div className="text-white font-mono font-bold truncate">
                  {typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(3)) : String(v)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Analyst Feedback (Objective 5) */}
      {isDone && result && (
        <div className="bg-gray-800/80 rounded-2xl p-5 border border-gray-700/80 flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <span>Analyst Review</span>
              {tx.analyst_feedback && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    tx.analyst_feedback.feedback_label === 'false_positive' ||
                    tx.analyst_feedback.feedback_label === 'missed_fraud'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  {tx.analyst_feedback.feedback_label === 'confirmed_fraud'
                    ? 'Confirmed Fraud'
                    : tx.analyst_feedback.feedback_label === 'false_positive'
                    ? 'False Alarm (Safe)'
                    : tx.analyst_feedback.feedback_label === 'missed_fraud'
                    ? 'Missed Fraud'
                    : 'Confirmed Safe'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Mark whether the AI decision was right or wrong to track accuracy and retrain the model.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={savingFeedback}
              onClick={async () => {
                setSavingFeedback(true)
                await onSubmitFeedback(tx.id, true)
                setSavingFeedback(false)
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                tx.analyst_feedback?.actual_fraud === true
                  ? 'bg-red-600 text-white border-red-400'
                  : 'bg-red-950/50 hover:bg-red-900/60 text-red-300 border-red-500/40'
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>{isFraud ? 'Confirm Fraud' : 'Missed Fraud'}</span>
            </button>

            <button
              type="button"
              disabled={savingFeedback}
              onClick={async () => {
                setSavingFeedback(true)
                await onSubmitFeedback(tx.id, false)
                setSavingFeedback(false)
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                tx.analyst_feedback?.actual_fraud === false
                  ? 'bg-emerald-600 text-white border-emerald-400'
                  : 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border-emerald-500/40'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>{isFraud ? 'False Alarm (Safe)' : 'Confirm Safe'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 7. One-Click Customer Notification Action */}
      {isDone && (
        <button
          onClick={onNotify}
          className={`w-full py-3.5 px-4 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-xl ${
            isFraud
              ? 'bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white shadow-red-950/50'
              : 'bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white shadow-blue-950/50'
          }`}
        >
          <Send className="w-4 h-4" />
          <span>{isFraud ? 'Send Urgent Fraud Alert to Cardholder' : 'Send Transaction Confirmation to Cardholder'}</span>
        </button>
      )}
    </div>
  )
}

export default function Banker() {
  const [txMap, setTxMap] = useState(new Map())
  const [txOrder, setTxOrder] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [showNotify, setShowNotify] = useState(false)
  const [sidebarTab, setSidebarTab] = useState('feed') // 'feed' | 'alerts'
  const [filterMode, setFilterMode] = useState('all') // 'all' | 'fraud' | 'safe'
  const [searchQuery, setSearchQuery] = useState('')
  const [sentAlerts, setSentAlerts] = useState(() => {
    try {
      const saved = localStorage.getItem('fraudguard_banker_alerts')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  const wsRef = useRef(null)
  const reconnectRef = useRef(null)

  // Persist sent alerts
  useEffect(() => {
    try {
      localStorage.setItem('fraudguard_banker_alerts', JSON.stringify(sentAlerts))
    } catch {}
  }, [sentAlerts])

  // Fetch persisted alerts from backend
  useEffect(() => {
    fetch('/api/customer-alerts')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setSentAlerts((prev) => {
            const map = new Map()
            for (const a of data) map.set(a.tx?.id || a.tx_id, a)
            for (const a of prev) {
              const k = a.tx?.id || a.tx_id
              if (!map.has(k)) map.set(k, a)
            }
            return Array.from(map.values())
          })
        }
      })
      .catch(() => {})
  }, [])

  const handleAlertDispatched = useCallback((alertItem) => {
    setSentAlerts((prev) => [alertItem, ...prev.filter((a) => a.tx.id !== alertItem.tx.id)])
  }, [])

  const handleSubmitFeedback = useCallback(async (txId, actualFraud) => {
    try {
      const res = await fetch(`/api/transaction/${txId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actual_fraud: actualFraud }),
      })
      if (res.ok) {
        const data = await res.json()
        setTxMap((prev) => {
          const next = new Map(prev)
          const existing = next.get(txId)
          if (existing) {
            next.set(txId, {
              ...existing,
              tx: { ...existing.tx, analyst_feedback: data.feedback },
            })
          }
          return next
        })
      }
    } catch (err) {
      console.error('Feedback submit failed:', err)
    }
  }, [])

  const updateTx = useCallback((txId, updater) => {
    setTxMap((prev) => {
      const next = new Map(prev)
      const existing = next.get(txId) || { tx: {}, result: null, doneEvents: [], lastEvent: '' }
      next.set(txId, updater(existing))
      return next
    })
  }, [])

  // Ensure most recent transaction is always at index 0 (top)
  const prependOrder = useCallback((txId) => {
    setTxOrder((prev) => {
      const filtered = prev.filter((id) => id !== txId)
      return [txId, ...filtered]
    })
  }, [])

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
          if (['submitted', 'features_ready', 'inference_done'].includes(item.status)) {
            doneEvents.push('tx_submitted')
          }
          if (['features_ready', 'inference_done'].includes(item.status)) {
            doneEvents.push('features_ready')
          }
          if (item.status === 'inference_done') doneEvents.push('inference_done')

          const res = extractResult(item)

          newMap.set(txId, {
            tx: item,
            result: res,
            doneEvents,
            lastEvent: item.status === 'inference_done' ? 'inference_done' : item.status || '',
          })
        }
        setTxMap(newMap)
        setTxOrder(order)
        if (order.length > 0) setSelectedId((prev) => prev || order[0])
      })
      .catch((err) => console.error('Failed to load transactions:', err))
  }, [])

  useEffect(() => {
    loadTransactions()
  }, [loadTransactions])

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
            setSelectedId(null)
            return
          }
          if (event === 'batch_completed') {
            loadTransactions()
            return
          }
          if (!tx_id) return

          if (event === 'tx_submitted') {
            prependOrder(tx_id)
            setSelectedId(tx_id) // Auto-focus newest transaction
            updateTx(tx_id, (prev) => ({
              ...prev,
              tx: data || prev.tx,
              doneEvents: ['tx_submitted'],
              lastEvent: 'tx_submitted',
            }))
          } else if (event === 'features_started') {
            updateTx(tx_id, (prev) => ({ ...prev, lastEvent: 'features_started' }))
          } else if (event === 'features_ready') {
            updateTx(tx_id, (prev) => ({
              ...prev,
              doneEvents: [...new Set([...prev.doneEvents, 'features_ready'])],
              lastEvent: 'features_ready',
            }))
          } else if (event === 'inference_started') {
            updateTx(tx_id, (prev) => ({ ...prev, lastEvent: 'inference_started' }))
          } else if (event === 'inference_done') {
            const res = extractResult({ result: data })
            updateTx(tx_id, (prev) => ({
              ...prev,
              result: res || prev.result,
              doneEvents: [...new Set([...prev.doneEvents, 'inference_done'])],
              lastEvent: 'inference_done',
            }))
          } else if (event === 'customer_alert_sent' && data) {
            handleAlertDispatched(data)
          } else if (event === 'feedback_updated' && data?.feedback) {
            updateTx(tx_id, (prev) => ({
              ...prev,
              tx: { ...prev.tx, analyst_feedback: data.feedback },
            }))
          }
        } catch (err) {
          console.error('WebSocket parse error:', err)
        }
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
  }, [updateTx, prependOrder, loadTransactions])

  // Counts for top bar
  const counts = useMemo(() => {
    let total = txOrder.length
    let fraud = 0
    let safe = 0
    for (const id of txOrder) {
      const s = txMap.get(id)
      if (s?.result) {
        if (s.result.is_fraud) fraud++
        else safe++
      }
    }
    return { total, fraud, safe }
  }, [txOrder, txMap])

  // Filtered order list
  const filteredOrder = useMemo(() => {
    return txOrder.filter((id) => {
      const s = txMap.get(id)
      if (!s) return false

      if (filterMode === 'fraud') {
        if (!s.result || !s.result.is_fraud) return false
      } else if (filterMode === 'safe') {
        if (!s.result || s.result.is_fraud) return false
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const merchant = (s.tx?.merchant || '').toLowerCase()
        const card = (s.tx?.card_last4 || '').toLowerCase()
        const user = (s.tx?.user_id || '').toLowerCase()
        const amount = String(s.tx?.amount || '')
        if (!merchant.includes(q) && !card.includes(q) && !user.includes(q) && !amount.includes(q)) {
          return false
        }
      }

      return true
    })
  }, [txOrder, txMap, filterMode, searchQuery])

  const selectedState = selectedId ? txMap.get(selectedId) : null
  const currentDispatchedAlert = selectedId ? sentAlerts.find((a) => a.tx.id === selectedId) : null

  return (
    <div className="flex h-[calc(100vh-57px)] overflow-hidden bg-gray-900">
      {/* ============================================================== */}
      {/* Left Sidebar */}
      {/* ============================================================== */}
      <div className="w-96 lg:w-[410px] shrink-0 bg-gray-950 border-r border-gray-800 flex flex-col overflow-hidden shadow-2xl">
        {/* Top Header & Navigation Switcher */}
        <div className="p-4 border-b border-gray-800/80 space-y-3.5 bg-gray-950">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h2 className="font-extrabold text-white text-sm tracking-wide">Banker Monitor</h2>
            </div>

            {/* Sidebar View Switcher: Live Stream vs Sent Alerts */}
            <div className="flex items-center bg-gray-900 p-1 rounded-xl border border-gray-800 text-xs">
              <button
                onClick={() => setSidebarTab('feed')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                  sidebarTab === 'feed'
                    ? 'bg-blue-600 text-white shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Feed</span>
                <span className="text-[10px] bg-black/40 px-1.5 py-0.5 rounded-full font-mono">{counts.total}</span>
              </button>
              <button
                onClick={() => setSidebarTab('alerts')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                  sidebarTab === 'alerts'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <MailCheck className="w-3.5 h-3.5" />
                <span>Alerts</span>
                <span className="text-[10px] bg-black/40 px-1.5 py-0.5 rounded-full font-mono font-bold">{sentAlerts.length}</span>
              </button>
            </div>
          </div>

          {sidebarTab === 'feed' ? (
            <>
              {/* Quick Stats Pill Bar */}
              <div className="grid grid-cols-3 gap-1.5 bg-gray-900 p-1.5 rounded-xl border border-gray-800/90 text-xs">
                <button
                  onClick={() => setFilterMode('all')}
                  className={`py-1.5 px-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
                    filterMode === 'all'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
                >
                  <span>All</span>
                  <span className="text-[10px] bg-black/40 px-1.5 py-0.5 rounded-full font-mono">{counts.total}</span>
                </button>
                <button
                  onClick={() => setFilterMode('fraud')}
                  className={`py-1.5 px-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
                    filterMode === 'fraud'
                      ? 'bg-red-600 text-white shadow-md shadow-red-900/40'
                      : 'text-red-400 hover:text-red-300 hover:bg-red-950/30'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Fraud</span>
                  <span className="text-[10px] bg-black/40 px-1.5 py-0.5 rounded-full font-mono font-black">{counts.fraud}</span>
                </button>
                <button
                  onClick={() => setFilterMode('safe')}
                  className={`py-1.5 px-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
                    filterMode === 'safe'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/40'
                      : 'text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/30'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Safe</span>
                  <span className="text-[10px] bg-black/40 px-1.5 py-0.5 rounded-full font-mono font-black">{counts.safe}</span>
                </button>
              </div>

              {/* Search Box */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Filter by merchant, card (4521), amount…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-gray-900/90 border border-gray-800 rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2 text-gray-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="bg-gray-900/70 p-2.5 rounded-xl border border-gray-800 text-xs text-gray-400 flex items-center justify-between">
              <span>Showing all customer alerts dispatched</span>
              {sentAlerts.length > 0 && (
                <button
                  onClick={() => setSentAlerts([])}
                  className="text-xs text-red-400 hover:text-red-300 font-semibold"
                >
                  Clear Log
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Transaction List */}
        <div className="flex-1 overflow-y-auto divide-y divide-gray-850 p-2 space-y-1.5">
          {sidebarTab === 'feed' ? (
            filteredOrder.length === 0 ? (
              <div className="p-8 text-center text-gray-500 text-xs space-y-2 flex flex-col items-center">
                <Inbox className="w-8 h-8 text-gray-500 stroke-[1.5]" />
                <p className="font-semibold text-gray-400">No transactions match filter</p>
                <p className="text-[11px] text-gray-500">Try adjusting your search query or switching filters.</p>
              </div>
            ) : (
              filteredOrder.map((id) => {
                const state = txMap.get(id)
                if (!state) return null
                const { tx, result } = state
                const isSelected = id === selectedId
                const isFraud = result?.is_fraud
                const alertLogged = sentAlerts.some((a) => a.tx.id === id)

                return (
                  <button
                    key={id}
                    onClick={() => setSelectedId(id)}
                    className={`w-full text-left p-3.5 rounded-xl transition-all flex items-start gap-3 border ${
                      isSelected
                        ? isFraud
                          ? 'bg-red-950/50 border-red-500/80 shadow-lg shadow-red-950/30'
                          : 'bg-blue-950/50 border-blue-500/80 shadow-lg shadow-blue-950/30'
                        : 'bg-gray-900/50 hover:bg-gray-900 border-gray-850 hover:border-gray-750'
                    }`}
                  >
                    {/* Category Avatar */}
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isFraud
                          ? 'bg-red-900/40 border-red-700/60 text-red-200'
                          : 'bg-gray-800 border-gray-700 text-gray-300'
                      }`}
                    >
                      <CategoryIcon category={tx.category} merchant={tx.merchant} className="w-5 h-5" />
                    </div>

                    {/* Body */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="font-bold text-white text-xs truncate">{tx.merchant}</span>
                        <span className="text-amber-300 font-black text-xs shrink-0">{formatINR(tx.amount)}</span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-gray-400 mb-2">
                        <span className="font-mono">····{tx.card_last4 || '----'}</span>
                        <span className="text-gray-500">{formatRelativeTime(tx.timestamp)}</span>
                      </div>

                      {/* Bottom Status Tags */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {result ? (
                          isFraud ? (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-red-600 text-white flex items-center gap-1 shadow-sm">
                              <AlertTriangle className="w-3 h-3" />
                              <span>FRAUD</span>
                              <span className="text-red-200 font-normal">({Math.round((result.fraud_probability ?? 1) * 100)}%)</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white flex items-center gap-1 shadow-sm">
                              <ShieldCheck className="w-3 h-3" />
                              <span>SAFE</span>
                              <span className="text-emerald-200 font-normal">({Math.round((1 - (result.fraud_probability ?? 0)) * 100)}%)</span>
                            </span>
                          )
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-900/70 text-amber-300 border border-amber-700 animate-pulse">
                            Analyzing…
                          </span>
                        )}

                        {alertLogged && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-900/80 text-blue-200 border border-blue-600 flex items-center gap-1">
                            <MailCheck className="w-2.5 h-2.5 text-blue-300" />
                            <span>Alerted</span>
                          </span>
                        )}

                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-400 border border-gray-700/60 capitalize">
                          {tx.city || tx.location || 'India'}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })
            )
          ) : (
            /* Sent Alerts Sub-View */
            sentAlerts.length === 0 ? (
              <div className="p-8 text-center text-gray-500 text-xs space-y-2 flex flex-col items-center">
                <Mail className="w-8 h-8 text-gray-500 stroke-[1.5]" />
                <p className="font-semibold text-gray-400">No customer alerts dispatched yet</p>
                <p className="text-[11px] text-gray-500">Click "Notify Customer" on any transaction to send and save an alert.</p>
              </div>
            ) : (
              sentAlerts.map((alert, idx) => {
                const { tx, result, dispatchedAt } = alert
                const isSelected = tx.id === selectedId
                const isFraud = result?.is_fraud

                return (
                  <button
                    key={alert.tx.id || idx}
                    onClick={() => {
                      if (!txMap.has(tx.id)) {
                        updateTx(tx.id, () => ({
                          tx,
                          result,
                          doneEvents: ['inference_done'],
                          lastEvent: 'inference_done',
                        }))
                      }
                      setSelectedId(tx.id)
                    }}
                    className={`w-full text-left p-3.5 rounded-xl transition-all border space-y-2 ${
                      isSelected
                        ? 'bg-blue-950/60 border-blue-500 text-white shadow-lg'
                        : 'bg-gray-900/60 hover:bg-gray-900 border-gray-800 text-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-2">
                        <CategoryIcon category={tx.category} merchant={tx.merchant} className="w-4 h-4 text-gray-400" />
                        <span className="font-bold text-white text-xs truncate">{tx.merchant}</span>
                      </div>
                      <span className="text-amber-300 font-black text-xs">{formatINR(tx.amount)}</span>
                    </div>

                    <div className="text-[10px] text-gray-400 bg-gray-950/80 p-2 rounded-lg border border-gray-800/80 line-clamp-2 font-mono">
                      {alert.message}
                    </div>

                    <div className="flex items-center justify-between text-[10px] pt-1">
                      <span className={`font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                        isFraud ? 'bg-red-900 text-red-200' : 'bg-emerald-900 text-emerald-200'
                      }`}>
                        {isFraud ? (
                          <>
                            <AlertTriangle className="w-3 h-3" />
                            <span>Fraud Incident Alert</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3 h-3" />
                            <span>Clearance Notice</span>
                          </>
                        )}
                      </span>
                      <span className="text-gray-500">{formatRelativeTime(dispatchedAt)}</span>
                    </div>
                  </button>
                )
              })
            )
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* Right Detail Panel */}
      {/* ============================================================== */}
      <div className="flex-1 overflow-hidden flex flex-col bg-gray-900">
        <DetailPanel
          txState={selectedState}
          dispatchedAlert={currentDispatchedAlert}
          onNotify={() => setShowNotify(true)}
          onSubmitFeedback={handleSubmitFeedback}
        />
      </div>

      {/* Notification Modal */}
      {showNotify && selectedState && (
        <NotifyModal
          tx={selectedState.tx}
          result={selectedState.result}
          onClose={() => setShowNotify(false)}
          onAlertDispatched={handleAlertDispatched}
        />
      )}
    </div>
  )
}
