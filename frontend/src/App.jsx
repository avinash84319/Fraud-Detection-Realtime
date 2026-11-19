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
  Crosshair
} from 'lucide-react'
import Transactor from './pages/Transactor.jsx'
import Admin from './pages/Admin.jsx'
import Banker from './pages/Banker.jsx'
import LlmSettingsModal from './components/LlmSettingsModal.jsx'
import WatermarkInspectorModal from './components/WatermarkInspectorModal.jsx'
import ZkProofModal from './components/ZkProofModal.jsx'
import MovingTargetModal from './components/MovingTargetModal.jsx'

function App() {
  const [isLlmModalOpen, setIsLlmModalOpen] = useState(false)
  const [llmConfig, setLlmConfig] = useState(null)
  const [isWatermarkModalOpen, setIsWatermarkModalOpen] = useState(false)
  const [watermarkInspectText, setWatermarkInspectText] = useState('')
  const [isZkModalOpen, setIsZkModalOpen] = useState(false)
  const [zkModalProof, setZkModalProof] = useState(null)
  const [zkModalExplanation, setZkModalExplanation] = useState('')
  const [isMovingTargetModalOpen, setIsMovingTargetModalOpen] = useState(false)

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

    return () => {
      window.removeEventListener('open-watermark-inspector', handleOpenWatermark)
      window.removeEventListener('open-zk-inspector', handleOpenZk)
      window.removeEventListener('open-moving-target-modal', handleOpenMovingTarget)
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
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-6">
            {/* FraudLens AI Brand */}
            <div className="flex items-center gap-2.5 mr-2">
              <div className="p-1.5 bg-gradient-to-tr from-cyan-600 to-blue-600 rounded-xl shadow-lg shadow-cyan-500/20 flex items-center justify-center">
                <ScanLine className="w-5 h-5 text-white stroke-[2.5]" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-black text-xl tracking-tight bg-gradient-to-r from-white via-gray-100 to-cyan-300 bg-clip-text text-transparent">
                  FraudLens
                </span>
                <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 tracking-wider">
                  AI
                </span>
              </div>
            </div>

            {/* Navigation Links */}
            <div className="flex items-center gap-2">
              <NavLink
                to="/transactor"
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-cyan-600/20 text-cyan-400 border border-cyan-500/30 shadow-sm shadow-cyan-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Simulation Terminal</span>
              </NavLink>

              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm shadow-blue-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Pipeline Telemetry</span>
              </NavLink>

              <NavLink
                to="/banker"
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 shadow-sm shadow-indigo-900/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                  }`
                }
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Risk Operations Desk</span>
              </NavLink>
            </div>
          </div>

          {/* Right Status Controls */}
          <div className="flex items-center gap-3">
            {/* Interactive LLM Engine Status Pill */}
            <button
              onClick={() => setIsLlmModalOpen(true)}
              className="group flex items-center gap-2 bg-gray-900/90 hover:bg-gray-850 px-3 py-1.5 rounded-xl border border-gray-700/80 hover:border-cyan-500/50 text-[11px] text-gray-300 transition-all shadow-sm"
              title="Click to configure LLM Provider and API Keys"
            >
              <div className="p-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400 group-hover:scale-105 transition-transform">
                <BrainCircuit className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-1.5 text-left">
                <span className="text-gray-400 hidden md:inline font-medium">LLM:</span>
                <span className="font-bold text-white capitalize">
                  {isContextual ? 'Contextual Fallback' : activeProvider}
                </span>
                <span className="text-[10px] text-gray-400 hidden lg:inline font-mono">
                  ({activeModel.split('-').slice(0, 2).join('-')})
                </span>
              </div>
              <Settings className="w-3 h-3 text-gray-400 group-hover:text-cyan-400 transition-colors ml-0.5" />
            </button>

            {/* Canary Forensic Studio Navbar Trigger */}
            <button
              onClick={() => {
                setWatermarkInspectText('')
                setIsWatermarkModalOpen(true)
              }}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-3 py-1.5 rounded-xl border border-gray-700/80 hover:border-cyan-500/50 text-[11px] text-gray-300 transition-all shadow-sm"
              title="Open Canary Watermark Forensic Studio"
            >
              <Fingerprint className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform" />
              <span className="hidden xl:inline font-medium">Canary Forensics</span>
            </button>

            {/* Zero-Knowledge Explanation Verifier Quick Launch */}
            <button
              onClick={() => {
                setZkModalProof(null)
                setZkModalExplanation('')
                setIsZkModalOpen(true)
              }}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-3 py-1.5 rounded-xl border border-gray-700/80 hover:border-indigo-500/50 text-[11px] text-gray-300 transition-all shadow-sm"
              title="Open Zero-Knowledge Compliance & Explanation Verifier"
            >
              <KeyRound className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
              <span className="hidden xl:inline font-medium">ZK Verifier</span>
            </button>

            {/* Moving-Target Decision Boundaries Quick Launch */}
            <button
              onClick={() => setIsMovingTargetModalOpen(true)}
              className="group flex items-center gap-1.5 bg-gray-900/90 hover:bg-gray-850 px-3 py-1.5 rounded-xl border border-gray-700/80 hover:border-amber-500/50 text-[11px] text-gray-300 transition-all shadow-sm"
              title="Open Moving-Target Decision Boundaries & Probing Shield"
            >
              <Crosshair className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
              <span className="hidden xl:inline font-medium">Moving Target</span>
            </button>

            {/* Engine Status Indicator */}
            <div className="hidden sm:flex items-center gap-2 bg-gray-900/80 px-3 py-1.5 rounded-xl border border-gray-800 text-[11px] text-gray-400">
              <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              <span className="font-medium">Realtime Engine</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="text-emerald-400 font-bold uppercase text-[10px]">Active</span>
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
    </div>
  )
}

export default App
