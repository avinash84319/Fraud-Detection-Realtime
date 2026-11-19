import { useState, useEffect } from 'react'
import {
  BrainCircuit,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Save,
  X,
  Zap,
  RefreshCw,
  Cpu,
  ShieldCheck,
  Server,
  Sparkles
} from 'lucide-react'

export default function LlmSettingsModal({ isOpen, onClose, currentConfig, onConfigSaved }) {
  const [provider, setProvider] = useState('groq')
  const [model, setModel] = useState('llama-3.3-70b-versatile')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434')
  
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)

  // Sync state when modal opens or currentConfig changes
  useEffect(() => {
    if (currentConfig) {
      setProvider(currentConfig.active_provider || 'groq')
      setModel(currentConfig.active_model || 'llama-3.3-70b-versatile')
      setOllamaUrl(currentConfig.ollama_url || 'http://localhost:11434')
      setApiKey('') // Keep input clear so user doesn't accidentally overwrite unless desired
      setTestResult(null)
      setSaveSuccess(false)
    }
  }, [currentConfig, isOpen])

  if (!isOpen) return null

  const providers = currentConfig?.providers || {
    groq: {
      name: 'Groq Cloud (Ultra-Fast & Free Tier)',
      default_model: 'llama-3.3-70b-versatile',
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
      requires_key: true,
      docs_url: 'https://console.groq.com/keys',
    },
    gemini: {
      name: 'Google Gemini (Free Tier)',
      default_model: 'gemini-2.0-flash',
      models: ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'],
      requires_key: true,
      docs_url: 'https://aistudio.google.com/app/apikey',
    },
    openai: {
      name: 'OpenAI',
      default_model: 'gpt-4o-mini',
      models: ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo'],
      requires_key: true,
      docs_url: 'https://platform.openai.com/api-keys',
    },
    ollama: {
      name: 'Local Ollama (Offline / Zero-Cost)',
      default_model: 'llama3.2',
      models: ['llama3.2', 'llama3.1', 'mistral', 'phi3'],
      requires_key: false,
      docs_url: 'https://ollama.com',
    },
    contextual: {
      name: 'FraudLens Contextual Engine (Built-in Rule Fallback)',
      default_model: 'domain-rules-v2',
      models: ['domain-rules-v2'],
      requires_key: false,
      docs_url: '',
    },
  }

  const activeMeta = providers[provider] || providers.contextual
  const hasExistingKey = currentConfig?.has_key?.[provider]
  const maskedKey = currentConfig?.masked_keys?.[provider]

  const handleProviderChange = (newProvider) => {
    setProvider(newProvider)
    const targetMeta = providers[newProvider]
    if (targetMeta) {
      setModel(targetMeta.default_model)
    }
    setApiKey('')
    setTestResult(null)
    setSaveSuccess(false)
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await fetch('/api/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model,
          api_key: apiKey.trim() || undefined,
          ollama_url: provider === 'ollama' ? ollamaUrl.trim() : undefined,
        }),
      })
      const data = await res.json()
      setTestResult(data)
    } catch (err) {
      setTestResult({
        success: false,
        error: `Network failure connecting to backend: ${err.message}`,
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/llm/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model,
          api_key: apiKey.trim() || undefined,
          ollama_url: provider === 'ollama' ? ollamaUrl.trim() : undefined,
        }),
      })
      const data = await res.json()
      setSaveSuccess(true)
      if (onConfigSaved) onConfigSaved(data)
      setTimeout(() => {
        onClose()
      }, 900)
    } catch (err) {
      alert(`Failed to save LLM settings: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 bg-gray-900/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-900/30">
              <BrainCircuit className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>LLM Risk Intelligence Engine</span>
                <span className="text-[10px] font-mono uppercase bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded-full">
                  v2.0
                </span>
              </h2>
              <p className="text-xs text-gray-400">Configure AI models that generate risk memos for officers</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">

          {/* Provider Selection Cards */}
          <div>
            <label className="block text-gray-300 font-semibold mb-2">Select Provider Gateway</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(providers).map(([key, meta]) => {
                const isSelected = provider === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleProviderChange(key)}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'bg-cyan-950/40 border-cyan-500 shadow-md shadow-cyan-950/50 text-white'
                        : 'bg-gray-850 bg-gray-800/40 border-gray-700/80 text-gray-400 hover:text-gray-200 hover:border-gray-600'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs capitalize text-white">
                        {key === 'contextual' ? 'Contextual' : key}
                      </span>
                      {key === 'groq' && (
                        <span className="text-[9px] font-extrabold uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                          Free & Fast
                        </span>
                      )}
                      {key === 'contextual' && (
                        <span className="text-[9px] font-extrabold uppercase bg-blue-500/20 text-blue-400 border border-blue-500/30 px-1.5 py-0.5 rounded">
                          Offline
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-gray-400 truncate">
                      {meta.default_model}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Provider Details & Documentation Link */}
          <div className="bg-gray-800/60 border border-gray-700/60 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white text-xs">{activeMeta.name}</span>
              {activeMeta.docs_url && (
                <a
                  href={activeMeta.docs_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <span>Get API Key</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {/* Model Selector */}
            <div className="pt-1">
              <label className="block text-gray-400 text-[11px] mb-1 font-medium">Model Variant</label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-cyan-500"
              >
                {(activeMeta.models || []).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {/* API Key Input (if required) */}
            {activeMeta.requires_key && (
              <div className="pt-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-gray-400 text-[11px] font-medium flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                    <span>API Key</span>
                  </label>
                  {hasExistingKey && (
                    <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.2 rounded font-mono">
                      Configured: {maskedKey}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    placeholder={hasExistingKey ? 'Leave blank to keep existing key, or paste new key' : 'Paste API Key (e.g. gsk_... or AIza...)'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 pr-9 text-white text-xs font-mono focus:outline-none focus:border-cyan-500 placeholder:text-gray-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-2.5 top-2.5 text-gray-400 hover:text-white"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Ollama Endpoint Input (if Ollama selected) */}
            {provider === 'ollama' && (
              <div className="pt-2">
                <label className="block text-gray-400 text-[11px] mb-1 font-medium flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Ollama Base Endpoint</span>
                </label>
                <input
                  type="text"
                  value={ollamaUrl}
                  onChange={(e) => setOllamaUrl(e.target.value)}
                  placeholder="http://localhost:11434"
                  className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                />
              </div>
            )}
          </div>

          {/* Test Diagnostic Output */}
          {testResult && (
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${
                testResult.success
                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                  : 'bg-red-950/30 border-red-500/40 text-red-300'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 leading-snug">
                <div className="font-bold text-xs">
                  {testResult.success ? 'Diagnostic Ping Succeeded' : 'Connection Handshake Failed'}
                </div>
                <div className="text-[11px] opacity-90">
                  {testResult.success ? testResult.message : testResult.error}
                </div>
                {testResult.latency_ms && (
                  <div className="text-[10px] opacity-75 font-mono">
                    Round-trip latency: {testResult.latency_ms}ms
                  </div>
                )}
              </div>
            </div>
          )}

          {saveSuccess && (
            <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/50 text-cyan-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-cyan-400" />
              <span className="font-semibold text-xs">Settings updated and activated across all terminals!</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-gray-800 bg-gray-900/80 flex items-center justify-between">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="px-3.5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 font-semibold text-xs transition-colors flex items-center gap-1.5"
          >
            {testing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                <span>Testing Connection…</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5 text-cyan-400" />
                <span>Test Connection</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-transparent hover:bg-gray-800 text-gray-400 hover:text-white font-medium text-xs transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs shadow-lg shadow-cyan-900/30 transition-all flex items-center gap-1.5"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving…</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Configuration</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
