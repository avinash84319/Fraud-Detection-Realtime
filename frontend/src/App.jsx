import { useState, useEffect } from 'react'
import { Routes, Route, NavLink, Navigate } from 'react-router-dom'
import {
  ShieldCheck,
  Terminal,
  Activity,
  Landmark,
  ScanLine,
  Radio,
  BrainCircuit,
  Sparkles,
  Settings,
  Fingerprint,
  KeyRound,
  Crosshair,
  PieChart,
  Layers,
  Scale
} from 'lucide-react'
import Transactor from './pages/Transactor.jsx'
import Admin from './pages/Admin.jsx'
import Banker from './pages/Banker.jsx'
import Dashboard from './pages/Dashboard.jsx'
import BatchAnalysis from './pages/BatchAnalysis.jsx'
import LlmSettingsModal from './components/LlmSettingsModal.jsx'
import WatermarkInspectorModal from './components/WatermarkInspectorModal.jsx'
import ZkProofModal from './components/ZkProofModal.jsx'
import MovingTargetModal from './components/MovingTargetModal.jsx'
import CounterfactualModal from './components/CounterfactualModal.jsx'

function App() {
  const [isLlmModalOpen, setIsLlmModalOpen] = useState(false)
  const [llmConfig, setLlmConfig] = useState(null)
  const [isWatermarkModalOpen, setIsWatermarkModalOpen] = useState(false)
  const [watermarkInspectText, setWatermarkInspectText] = useState('')
  const [isZkModalOpen, setIsZkModalOpen] = useState(false)
  const [zkModalProof, setZkModalProof] = useState(null)
  const [zkModalExplanation, setZkModalExplanation] = useState('')
  const [isMovingTargetModalOpen, setIsMovingTargetModalOpen] = useState(false)
  const [isCounterfactualModalOpen, setIsCounterfactualModalOpen] = useState(false)
  const [counterfactualTx, setCounterfactualTx] = useState(null)
  const [counterfactualTab, setCounterfactualTab] = useState('whatif')

  // Fetch initial LLM config
  useEffect(() => {
    fetch('/api/llm/config')
      .then((res) => res.json())
      .then((data) => setLlmConfig(data))
      .catch((err) => console.warn('Could not fetch LLM config:', err))

    // Listen to WS for live LLM config updates across tabs
    const wsUrl = window.location.protocol === 'https:'
      ? `wss://${window.location.host}/ws`
      : `ws://${window.location.hostname}:8000/ws`

    let ws
    try {
      ws = new WebSocket(wsUrl)
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.event === 'llm_config_updated' && msg.data) {
            setLlmConfig(msg.data)
          }
        } catch {}
      }
    } catch {}

    const handleOpenWatermark = (e) => {
      setWatermarkInspectText(e.detail?.text || '')
      setIsWatermarkModalOpen(true)
    }
    window.addEventListener('open-watermark-inspector', handleOpenWatermark)

    const handleOpenZk = (e) => {
      setZkModalProof(e.detail?.proof || null)
      setZkModalExplanation(e.detail?.explanation || '')
      setIsZkModalOpen(true)
    }
    window.addEventListener('open-zk-inspector', handleOpenZk)

    const handleOpenMovingTarget = () => {
      setIsMovingTargetModalOpen(true)
    }
    window.addEventListener('open-moving-target-modal', handleOpenMovingTarget)

    const handleOpenCounterfactual = (e) => {
      setCounterfactualTx(e.detail?.tx || null)
      setCounterfactualTab(e.detail?.tab || 'whatif')
      setIsCounterfactualModalOpen(true)
    }
    window.addEventListener('open-counterfactual-modal', handleOpenCounterfactual)

    return () => {
      window.removeEventListener('open-watermark-inspector', handleOpenWatermark)
      window.removeEventListener('open-zk-inspector', handleOpenZk)
      window.removeEventListener('open-moving-target-modal', handleOpenMovingTarget)
      window.removeEventListener('open-counterfactual-modal', handleOpenCounterfactual)
      if (ws) ws.close()
    }
  }, [])

  // Provider display formatting
  const activeProvider = llmConfig?.active_provider || 'groq'
  const activeModel = llmConfig?.active_model || 'llama-3.3-70b'
  const isContextual = activeProvider === 'contextual'

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      <nav className="bg-gray-900/90 backdrop-blur-md border-b border-gray-800 shadow-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-4 flex-wrap">
            {/* FraudLens AI Brand */}
            <div className="flex items-center gap-2 mr-1 shrink-0">
              <div className="p-1.5 bg-gradient-to-tr from-cyan-600 to-blue-600 rounded-xl shadow-lg shadow-cyan-500/20 flex items-center justify-center">
                <ScanLine className="w-5 h-5 text-white stroke-[2.5]" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-black text-lg tracking-tight bg-gradient-to-r from-white via-gray-100 to-cyan-300 bg-clip-text text-transparent">
                  FraudLens
                </span>
                <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 tracking-wider">
                  AI
                </span>
              </div>
            </div>

            {/* Navigation Links */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <NavLink
                to="/transactor"
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-cyan-600/20 text-cyan-400 border border-cyan-500/30 shadow-sm shadow-cyan-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Simulation</span>
              </NavLink>

              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm shadow-blue-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Telemetry</span>
              </NavLink>

              <NavLink
                to="/banker"
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 shadow-sm shadow-indigo-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Risk Desk</span>
              </NavLink>

              <NavLink
                to="/dashboard"
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 shadow-sm shadow-emerald-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <PieChart className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </NavLink>

              <NavLink
                to="/batch"
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-violet-600/20 text-violet-400 border border-violet-500/30 shadow-sm shadow-violet-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Batch</span>
              </NavLink>
            </div>
          </div>

          {/* Right Status Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Interactive LLM Engine Status Pill */}
            <button
              onClick={() => setIsLlmModalOpen(true)}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-2.5 py-1.5 rounded-xl border border-gray-700/80 hover:border-cyan-500/50 text-[11px] text-gray-300 transition-all shadow-sm"
              title="Click to configure LLM Provider and API Keys"
            >
              <div className="p-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400 group-hover:scale-105 transition-transform">
                <BrainCircuit className="w-3.5 h-3.5" />
              </div>
              <span className="font-bold text-white capitalize">
                {isContextual ? 'Contextual' : activeProvider}
              </span>
              <Settings className="w-3 h-3 text-gray-400 group-hover:text-cyan-400 transition-colors" />
            </button>

            {/* Canary Forensic Studio Navbar Trigger */}
            <button
              onClick={() => {
                setWatermarkInspectText('')
                setIsWatermarkModalOpen(true)
              }}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-2.5 py-1.5 rounded-xl border border-gray-700/80 hover:border-cyan-500/50 text-[11px] text-gray-300 transition-all shadow-sm whitespace-nowrap"
              title="Open Canary Watermark Forensic Studio"
            >
              <Fingerprint className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform" />
              <span className="font-medium">Canary</span>
            </button>

            {/* Zero-Knowledge Explanation Verifier Quick Launch */}
            <button
              onClick={() => {
                setZkModalProof(null)
                setZkModalExplanation('')
                setIsZkModalOpen(true)
              }}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-2.5 py-1.5 rounded-xl border border-gray-700/80 hover:border-indigo-500/50 text-[11px] text-gray-300 transition-all shadow-sm whitespace-nowrap"
              title="Open Zero-Knowledge Compliance & Explanation Verifier"
            >
              <KeyRound className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
              <span className="font-medium">ZK</span>
            </button>

            {/* Moving-Target Decision Boundaries Quick Launch */}
            <button
              onClick={() => setIsMovingTargetModalOpen(true)}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-2.5 py-1.5 rounded-xl border border-gray-700/80 hover:border-amber-500/50 text-[11px] text-gray-300 transition-all shadow-sm whitespace-nowrap"
              title="Open Moving-Target Decision Boundaries & Probing Shield"
            >
              <Crosshair className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
              <span className="font-medium">Moving Target</span>
            </button>

            {/* What-If & Fairness Quick Launch */}
            <button
              onClick={() => {
                setCounterfactualTx(null)
                setCounterfactualTab('whatif')
                setIsCounterfactualModalOpen(true)
              }}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-2.5 py-1.5 rounded-xl border border-gray-700/80 hover:border-teal-500/50 text-[11px] text-gray-300 transition-all shadow-sm whitespace-nowrap"
              title="Open What-If & Fairness"
            >
              <Scale className="w-3.5 h-3.5 text-teal-400 group-hover:scale-110 transition-transform" />
              <span className="font-medium">What-If</span>
            </button>

            {/* Engine Status Indicator */}
            <div className="hidden sm:flex items-center gap-1.5 bg-gray-900/80 px-2.5 py-1.5 rounded-xl border border-gray-800 text-[11px] text-gray-400">
              <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              <span className="text-emerald-400 font-bold uppercase text-[10px]">Live</span>
            </div>
          </div>
        </div>
      </nav>

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Navigate to="/transactor" replace />} />
          <Route path="/transactor" element={<Transactor />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/banker" element={<Banker />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/batch" element={<BatchAnalysis />} />
        </Routes>
      </main>

      {/* LLM Engine Settings Modal */}
      <LlmSettingsModal
        isOpen={isLlmModalOpen}
        onClose={() => setIsLlmModalOpen(false)}
        currentConfig={llmConfig}
        onConfigSaved={(updated) => setLlmConfig(updated)}
      />

      {/* Canary Watermark Forensic Studio Modal */}
      <WatermarkInspectorModal
        isOpen={isWatermarkModalOpen}
        onClose={() => setIsWatermarkModalOpen(false)}
        initialText={watermarkInspectText}
      />

      {/* Zero-Knowledge Explanation Verifier Modal */}
      <ZkProofModal
        isOpen={isZkModalOpen}
        onClose={() => setIsZkModalOpen(false)}
        initialProof={zkModalProof}
        explanationText={zkModalExplanation}
      />

      {/* Moving-Target Decision Boundaries & Probing Shield Modal */}
      <MovingTargetModal
        isOpen={isMovingTargetModalOpen}
        onClose={() => setIsMovingTargetModalOpen(false)}
      />

      {/* Counterfactual What-If Recourse & Fairness Audit Modal */}
      <CounterfactualModal
        isOpen={isCounterfactualModalOpen}
        onClose={() => setIsCounterfactualModalOpen(false)}
        initialTx={counterfactualTx}
        initialTab={counterfactualTab}
      />
    </div>
  )
}

export default App
