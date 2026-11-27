import { useState, useEffect } from 'react'
import {
  Crosshair,
  ShieldAlert,
  Play,
  RotateCcw,
  X,
  RefreshCw,
  Gauge
} from 'lucide-react'

export default function MovingTargetModal({ isOpen, onClose }) {
  const [telemetry, setTelemetry] = useState(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [simulationResults, setSimulationResults] = useState(null)
  const simTenant = 'adversary_bot_007'

  useEffect(() => {
    if (!isOpen) return
    fetchTelemetry()
    const interval = setInterval(fetchTelemetry, 3000)
    return () => clearInterval(interval)
  }, [isOpen])

  const fetchTelemetry = async () => {
    try {
      const res = await fetch('/api/moving-target/telemetry')
      if (res.ok) {
        setTelemetry(await res.json())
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

  const basePct = ((telemetry?.baseline_threshold ?? 0.5) * 100).toFixed(0)
  const activeEscalations = telemetry?.tenants_under_attack?.length || 0
  const recentEvents = (telemetry?.recent_events || []).slice(0, 8)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-800 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
              <Crosshair className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Moving Target Defense</h3>
              <p className="text-xs text-gray-400">
                Randomly shifts the fraud limit slightly and tightens automatically if repeated testing is detected.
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* 3 Simple Status Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-gray-950 border border-gray-800">
              <div className="text-[11px] font-bold uppercase text-gray-400 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-amber-400" />
                <span>Normal Limit</span>
              </div>
              <div className="text-2xl font-black text-white mt-1">{basePct}%</div>
              <div className="text-[11px] text-gray-400">Shifts ±3% per swipe</div>
            </div>

            <div className="p-3.5 rounded-xl bg-gray-950 border border-gray-800">
              <div className="text-[11px] font-bold uppercase text-gray-400">Strict Mode</div>
              <div className={`text-2xl font-black mt-1 ${activeEscalations > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {activeEscalations}
              </div>
              <div className="text-[11px] text-gray-400">Active tightened targets</div>
            </div>

            <div className="p-3.5 rounded-xl bg-gray-950 border border-gray-800">
              <div className="text-[11px] font-bold uppercase text-gray-400 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                <span>Attacks Caught</span>
              </div>
              <div className="text-2xl font-black text-red-400 mt-1">
                {telemetry?.total_probing_attacks_detected ?? 0}
              </div>
              <div className="text-[11px] text-gray-400">Probing bursts flagged</div>
            </div>
          </div>

          {/* Simple Test Simulator */}
          <div className="p-4 rounded-xl bg-gray-950 border border-amber-500/30 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wide">
                  Test Boundary Probing
                </h4>
                <p className="text-xs text-gray-400 mt-0.5">
                  Send 5 rapid test swipes near 50% to watch the limit drop automatically.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetTenant}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  onClick={handleSimulateProbe}
                  disabled={isSimulating}
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {isSimulating ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>Run Test</span>
                </button>
              </div>
            </div>

            {simulationResults && (
              <div className="space-y-1.5 pt-2 border-t border-gray-800">
                {simulationResults.map((probe, idx) => {
                  const strict = probe.escalation_level > 0
                  return (
                    <div
                      key={probe.tx_id}
                      className={`px-3 py-2 rounded-lg border flex items-center justify-between text-xs ${
                        strict ? 'bg-red-950/30 border-red-500/30' : 'bg-gray-900 border-gray-800'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-300">Swipe {idx + 1}</span>
                        {strict && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                            Strict Mode
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 font-mono">
                        <span className="text-gray-400">
                          Risk: <strong className="text-white">{(probe.fraud_probability * 100).toFixed(1)}%</strong>
                        </span>
                        <span className="text-gray-400">
                          Limit: <strong className="text-cyan-400">{(probe.effective_threshold * 100).toFixed(1)}%</strong>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-sans font-bold text-[10px] uppercase ${
                            probe.is_fraud
                              ? 'bg-red-500/20 text-red-400'
                              : 'bg-emerald-500/20 text-emerald-400'
                          }`}
                        >
                          {probe.is_fraud ? 'Blocked' : 'Allowed'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Recent Checks */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-gray-400 uppercase tracking-wide">
              Recent Decisions
            </div>
            {recentEvents.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-5 border border-dashed border-gray-800 rounded-xl">
                No transactions checked yet.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {recentEvents.map((evt, i) => (
                  <div
                    key={`${evt.tx_id}-${i}`}
                    className="px-3 py-2 bg-gray-950 border border-gray-800 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-white truncate">{evt.tenant_id}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          evt.probing_attack_active
                            ? 'bg-red-500/20 text-red-400'
                            : 'bg-gray-800 text-gray-400'
                        }`}
                      >
                        {evt.probing_attack_active ? 'Strict' : 'Normal'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                      <span className="text-amber-300">Risk {(evt.fraud_probability * 100).toFixed(1)}%</span>
                      <span className="text-cyan-400">Limit {(evt.effective_threshold * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
