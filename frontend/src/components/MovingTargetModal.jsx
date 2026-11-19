import { useState, useEffect } from 'react'
import {
  Crosshair,
  ShieldAlert,
  ShieldCheck,
  Activity,
  AlertTriangle,
  Play,
  RotateCcw,
  Zap,
  TrendingUp,
  X,
  RefreshCw,
  Gauge,
  Sliders,
  CheckCircle2,
  Lock
} from 'lucide-react'

export default function MovingTargetModal({ isOpen, onClose }) {
  const [telemetry, setTelemetry] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSimulating, setIsSimulating] = useState(false)
  const [simulationResults, setSimulationResults] = useState(null)
  const [simTenant, setSimTenant] = useState('adversary_bot_007')

  useEffect(() => {
    if (isOpen) {
      fetchTelemetry()
      const interval = setInterval(fetchTelemetry, 3000)
      return () => clearInterval(interval)
    }
  }, [isOpen])

  const fetchTelemetry = async () => {
    try {
      const res = await fetch('/api/moving-target/telemetry')
      if (res.ok) {
        const data = await res.json()
        setTelemetry(data)
      }
    } catch (err) {
      console.warn('Failed to fetch moving target telemetry:', err)
    }
  }

  const handleSimulateProbe = async () => {
    setIsSimulating(true)
    setSimulationResults(null)
    try {
      const res = await fetch('/api/moving-target/simulate-probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: simTenant }),
      })
      if (res.ok) {
        const data = await res.json()
        setSimulationResults(data.probes || [])
        fetchTelemetry()
      }
    } catch (err) {
      console.error('Probe simulation error:', err)
    } finally {
      setIsSimulating(false)
    }
  }

  const handleResetTenant = async () => {
    try {
      await fetch('/api/moving-target/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: simTenant }),
      })
      setSimulationResults(null)
      fetchTelemetry()
    } catch (err) {
      console.error('Reset error:', err)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-gray-900 border border-gray-800 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between bg-gradient-to-r from-gray-900 via-gray-900 to-amber-950/40">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
              <Crosshair className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white tracking-wide">
                  Moving-Target Decision Boundaries
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Probing Shield
                </span>
              </div>
              <p className="text-xs text-gray-400">
                Controlled stochastic micro-jitter & velocity-aware defensive escalation defeating adversarial threshold probing.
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

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Top Metrics Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-gray-950/80 border border-gray-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                <Gauge className="w-3 h-3 text-amber-400" />
                Baseline Boundary (τ₀)
              </span>
              <p className="text-lg font-black text-white font-mono">
                {((telemetry?.baseline_threshold ?? 0.5) * 100).toFixed(1)}%
              </p>
              <p className="text-[10px] text-gray-400">Default decision threshold</p>
            </div>

            <div className="p-3.5 rounded-xl bg-gray-950/80 border border-gray-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                <Activity className="w-3 h-3 text-cyan-400" />
                Micro-Jitter Range (ε)
              </span>
              <p className="text-lg font-black text-cyan-400 font-mono">
                ±3.0%
              </p>
              <p className="text-[10px] text-gray-400">[47.0% — 53.0%] normal band</p>
            </div>

            <div className="p-3.5 rounded-xl bg-gray-950/80 border border-gray-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                <Sliders className="w-3 h-3 text-indigo-400" />
                Sensitive Band (Δ)
              </span>
              <p className="text-lg font-black text-indigo-400 font-mono">
                ±8.0%
              </p>
              <p className="text-[10px] text-gray-400">Target boundary trigger zone</p>
            </div>

            <div className="p-3.5 rounded-xl bg-gray-950/80 border border-gray-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3 text-red-400" />
                Probes Intercepted
              </span>
              <p className="text-lg font-black text-red-400 font-mono">
                {telemetry?.total_probing_attacks_detected ?? 0}
              </p>
              <p className="text-[10px] text-gray-400">
                {telemetry?.tenants_under_attack?.length || 0} active tenant escalations
              </p>
            </div>
          </div>

          {/* Interactive Probing Attack Simulation Studio */}
          <div className="p-4 rounded-xl bg-gray-950/90 border border-amber-500/30 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400">
                  <Crosshair className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wide">
                    Live Adversarial Boundary-Probing Attack Simulator
                  </h4>
                  <p className="text-[11px] text-gray-400">
                    Simulate a bot performing micro-increment trial amounts near the threshold to test the moving-target defense.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetTenant}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors"
                  title="Reset tenant defense state"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Tenant</span>
                </button>
                <button
                  onClick={handleSimulateProbe}
                  disabled={isSimulating}
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-lg shadow-lg shadow-amber-600/20 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {isSimulating ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>Launch Probing Sequence</span>
                </button>
              </div>
            </div>

            {/* Simulation Results Sequence */}
            {simulationResults && (
              <div className="space-y-2 pt-2 border-t border-gray-800">
                <span className="text-[11px] font-bold text-gray-300">
                  Attack Sequence Telemetry:
                </span>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                  {simulationResults.map((probe, idx) => {
                    const isEscalated = probe.escalation_level > 0
                    return (
                      <div
                        key={probe.tx_id}
                        className={`p-2.5 rounded-xl border flex flex-col justify-between text-xs transition-all ${
                          isEscalated
                            ? 'bg-red-950/40 border-red-500/40 text-red-300'
                            : 'bg-gray-900/90 border-gray-800 text-gray-300'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase text-gray-400">
                              Step {idx + 1}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                                probe.is_fraud
                                  ? 'bg-red-500/20 text-red-400'
                                  : 'bg-emerald-500/20 text-emerald-400'
                              }`}
                            >
                              {probe.is_fraud ? 'BLOCKED' : 'CLEARED'}
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-white">
                            {probe.scenario_name}
                          </p>
                        </div>

                        <div className="space-y-0.5 mt-2 pt-1.5 border-t border-gray-800/80 font-mono text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-gray-500">Score:</span>
                            <span className="text-amber-400">{(probe.fraud_probability * 100).toFixed(1)}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">Threshold τ(t):</span>
                            <span className="text-cyan-400 font-bold">
                              {(probe.effective_threshold * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">Defense State:</span>
                            <span className="text-purple-300 font-bold truncate">
                              {probe.policy_state.replace('DEFENSIVE_ESCALATION_', 'ESCALATED ')}
                            </span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Recent Event Telemetry Feed */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wide">
                Live Transaction Boundary Telemetry (Recent 15 Events):
              </span>
              <button
                onClick={fetchTelemetry}
                className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Live Refresh
              </button>
            </div>

            {(!telemetry?.recent_events || telemetry.recent_events.length === 0) ? (
              <p className="text-xs text-gray-500 text-center py-6 border border-dashed border-gray-800 rounded-xl">
                No transactions processed yet. Dispatch transactions in the Simulation Terminal to populate the moving-target radar.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {telemetry.recent_events.map((evt, i) => (
                  <div
                    key={`${evt.tx_id}-${i}`}
                    className="p-2.5 bg-gray-950 border border-gray-800 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <Crosshair
                        className={`w-4 h-4 ${
                          evt.probing_attack_active ? 'text-red-400' : 'text-cyan-400'
                        }`}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-gray-300 font-bold">{evt.tx_id}</span>
                          <span className="text-[10px] text-gray-400 font-mono">Tenant: {evt.tenant_id}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                              evt.policy_state.includes('DEFENSIVE')
                                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                : 'bg-cyan-500/20 text-cyan-400'
                            }`}
                          >
                            {evt.policy_state}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-right font-mono text-[11px]">
                      <div>
                        <span className="text-gray-500 text-[10px] block">Score</span>
                        <span className="font-bold text-amber-400">{(evt.fraud_probability * 100).toFixed(1)}%</span>
                      </div>
                      <div>
                        <span className="text-gray-500 text-[10px] block">τ(t)</span>
                        <span className="font-bold text-cyan-400">{(evt.effective_threshold * 100).toFixed(1)}%</span>
                      </div>
                      <div>
                        <span className="text-gray-500 text-[10px] block">Jitter</span>
                        <span className="text-gray-400">{(evt.jitter * 100).toFixed(2)}%</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-800 bg-gray-950/60 flex items-center justify-between text-xs text-gray-400">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>Anti-Probing Strategy: Dynamic Micro-Jitter + Velocity-Band Escalation</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg font-medium transition-colors"
          >
            Close Shield
          </button>
        </div>
      </div>
    </div>
  )
}
