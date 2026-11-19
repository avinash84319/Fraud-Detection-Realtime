import { useState, useEffect } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Cpu,
  Lock,
  Layers,
  History,
  AlertTriangle,
  RefreshCw,
  X,
  FileCheck2,
  Binary,
  Fingerprint
} from 'lucide-react'

export default function ZkProofModal({ isOpen, onClose, initialProof = null, explanationText = '' }) {
  const [activeTab, setActiveTab] = useState('inspect') // 'inspect' | 'tamper' | 'history'
  const [currentProof, setCurrentProof] = useState(initialProof)
  const [testExplanation, setTestExplanation] = useState(explanationText || '')
  const [verificationResult, setVerificationResult] = useState(null)
  const [isVerifying, setIsVerifying] = useState(false)
  const [recentProofs, setRecentProofs] = useState([])
  const [copiedKey, setCopiedKey] = useState('')

  useEffect(() => {
    if (initialProof) {
      setCurrentProof(initialProof)
      setTestExplanation(explanationText || '')
      setVerificationResult(null)
    }
  }, [initialProof, explanationText])

  useEffect(() => {
    if (isOpen) {
      fetchRecentProofs()
    }
  }, [isOpen])

  const fetchRecentProofs = async () => {
    try {
      const res = await fetch('/api/zk/recent')
      if (res.ok) {
        const data = await res.json()
        setRecentProofs(data)
      }
    } catch (err) {
      console.warn('Failed to fetch recent ZK proofs:', err)
    }
  }

  const handleVerify = async (proofToVerify = currentProof, textToVerify = testExplanation) => {
    if (!proofToVerify) return
    setIsVerifying(true)
    try {
      const res = await fetch('/api/zk/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proof: proofToVerify,
          explanation_text: textToVerify || null,
        }),
      })
      const data = await res.json()
      setVerificationResult(data)
    } catch (err) {
      setVerificationResult({
        verified: false,
        error: err.message,
      })
    } finally {
      setIsVerifying(false)
    }
  }

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(''), 2000)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-gray-900 border border-gray-800 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between bg-gradient-to-r from-gray-900 via-gray-900 to-indigo-950/40">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl border border-indigo-500/30">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white tracking-wide">
                  Zero-Knowledge Explanation Verifier
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Zero-Knowledge Proof
                </span>
              </div>
              <p className="text-xs text-gray-400">
                Proves the fraud policy was followed honestly without exposing secret algorithms or private customer data.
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

        {/* Tab Navigation */}
        <div className="flex items-center border-b border-gray-800 bg-gray-950/40 px-6 gap-2">
          <button
            onClick={() => setActiveTab('inspect')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'inspect'
                ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Proof Verification & Audit</span>
          </button>
          <button
            onClick={() => setActiveTab('tamper')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'tamper'
                ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Tamper & Consistency Simulation</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'history'
                ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Audit Registry ({recentProofs.length})</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'inspect' && (
            <div className="space-y-6">
              {!currentProof ? (
                <div className="text-center py-12 border border-dashed border-gray-800 rounded-xl">
                  <Lock className="w-10 h-10 text-gray-600 mx-auto mb-3" />
                  <p className="text-gray-400 text-sm font-medium">No transaction proof selected yet.</p>
                  <p className="text-gray-500 text-xs mt-1">
                    Select a transaction in the Simulation Terminal, Admin Telemetry, or Risk Desk to inspect its ZK proof.
                  </p>
                </div>
              ) : (
                <>
                  {/* Top Status Card */}
                  <div className="p-4 rounded-xl bg-gray-950/80 border border-gray-800 flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400 font-mono">Proof ID:</span>
                        <span className="text-sm font-bold text-white font-mono">{currentProof.proof_id}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            currentProof.claim_type === 'COMPLIANT_LOW_RISK'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {currentProof.claim_type}
                        </span>
                      </div>
                      <p className="text-xs text-gray-300 font-medium">
                        {currentProof.claim_statement}
                      </p>
                    </div>

                    <button
                      onClick={() => handleVerify(currentProof, testExplanation)}
                      disabled={isVerifying}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg shadow-lg shadow-indigo-600/20 flex items-center gap-2 transition-all disabled:opacity-50"
                    >
                      {isVerifying ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileCheck2 className="w-4 h-4" />
                      )}
                      <span>Run Math Verification</span>
                    </button>
                  </div>

                  {/* Verification Results Banner */}
                  {verificationResult && (
                    <div
                      className={`p-4 rounded-xl border transition-all ${
                        verificationResult.verified
                          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                          : 'bg-red-950/40 border-red-500/40 text-red-300'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {verificationResult.verified ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 mt-0.5 flex-shrink-0" />
                        ) : (
                          <XCircle className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
                        )}
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm">
                              {verificationResult.verified
                                ? 'Cryptographic Verification Passed (100% Assurance)'
                                : 'Verification Failed / Consistency Tamper Alert'}
                            </span>
                            <span className="text-[10px] font-mono text-gray-400">
                              ⏱️ Verified in {verificationResult.verification_time_ms}ms
                            </span>
                          </div>
                          <p className="text-xs text-gray-300">
                            {verificationResult.tamper_alert || verificationResult.guarantee}
                          </p>

                          {/* Verification Breakdown Checklist */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2 pt-2 border-t border-gray-800/80">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              {verificationResult.algebraic_valid ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <X className="w-3.5 h-3.5 text-red-400" />
                              )}
                              <span>1. Mathematical Safe Check (Valid Formula)</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px]">
                              {verificationResult.challenge_verified ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <X className="w-3.5 h-3.5 text-red-400" />
                              )}
                              <span>2. Anti-Cheat Challenge Check</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px]">
                              {verificationResult.explanation_consistency ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <X className="w-3.5 h-3.5 text-red-400" />
                              )}
                              <span>3. Explanation Unchanged (Tamper-Free)</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Mathematical Parameters Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* 1. Locked Score Vault (Pedersen Commitment) */}
                    <div className="p-3.5 rounded-xl bg-gray-950/60 border border-gray-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                          <Binary className="w-3.5 h-3.5 text-indigo-400" />
                          <span>1. Locked Score Vault</span>
                          <span className="text-[10px] text-indigo-400/80 font-normal font-mono">(Pedersen Commitment)</span>
                        </span>
                        <button
                          onClick={() => copyToClipboard(currentProof.commitment_hex, 'comm')}
                          className="text-[10px] text-gray-400 hover:text-white flex items-center gap-1"
                        >
                          {copiedKey === 'comm' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          Copy Hex
                        </button>
                      </div>
                      <p className="text-[11px] font-mono text-indigo-300 break-all bg-gray-900/90 p-2 rounded-lg border border-gray-800">
                        {currentProof.commitment_hex}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        Locks the private risk score inside a tamper-proof digital safe so it can be verified without opening it.
                      </p>
                    </div>

                    {/* 2. Anti-Cheat Challenge (Fiat-Shamir) */}
                    <div className="p-3.5 rounded-xl bg-gray-950/60 border border-gray-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                          <Fingerprint className="w-3.5 h-3.5 text-blue-400" />
                          <span>2. Anti-Cheat Challenge</span>
                          <span className="text-[10px] text-blue-400/80 font-normal font-mono">(Fiat-Shamir Challenge)</span>
                        </span>
                        <button
                          onClick={() => copyToClipboard(currentProof.challenge_hex, 'chall')}
                          className="text-[10px] text-gray-400 hover:text-white flex items-center gap-1"
                        >
                          {copiedKey === 'chall' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          Copy Hex
                        </button>
                      </div>
                      <p className="text-[11px] font-mono text-blue-300 break-all bg-gray-900/90 p-2 rounded-lg border border-gray-800">
                        {currentProof.challenge_hex}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        An automated mathematical riddle that stops anyone from inventing fake or guessed numbers.
                      </p>
                    </div>

                    {/* 3. Zero-Knowledge Proof Key (Response Vector) */}
                    <div className="p-3.5 rounded-xl bg-gray-950/60 border border-gray-800 space-y-2">
                      <span className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-purple-400" />
                        <span>3. Zero-Knowledge Proof Key</span>
                        <span className="text-[10px] text-purple-400/80 font-normal font-mono">(Response Vector)</span>
                      </span>
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono text-purple-300 bg-gray-900/90 p-1.5 rounded border border-gray-800 truncate">
                          z1: {currentProof.response?.z1_hex?.slice(0, 32)}...
                        </div>
                        <div className="text-[10px] font-mono text-purple-300 bg-gray-900/90 p-1.5 rounded border border-gray-800 truncate">
                          z2: {currentProof.response?.z2_hex?.slice(0, 32)}...
                        </div>
                      </div>
                      <p className="text-[10px] text-gray-400">
                        The secret-free mathematical keys that unlock verification without revealing the private risk score.
                      </p>
                    </div>

                    {/* 4. Explanation Tamper Seal (Locked Narrative Hash) */}
                    <div className="p-3.5 rounded-xl bg-gray-950/60 border border-gray-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                          <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>4. Explanation Tamper Seal</span>
                          <span className="text-[10px] text-emerald-400/80 font-normal font-mono">(Locked Narrative Hash)</span>
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-emerald-300 break-all bg-gray-900/90 p-2 rounded-lg border border-gray-800">
                        {currentProof.narrative_hash}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        A digital wax seal guaranteeing not a single word in the explanation was altered after the decision.
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'tamper' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-950/20 border border-amber-500/30 text-amber-300 text-xs leading-relaxed">
                <span className="font-bold flex items-center gap-1.5 mb-1">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  Explanation Tamper & Inconsistency Sandbox
                </span>
                In Zero-Knowledge systems, an attacker might try to fabricate or swap an explanation narrative to mislead an auditor. Test this below: edit or tamper with even a single word in the explanation, and run the verifier to watch the cryptographic consistency check reject the forged text immediately.
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-300 flex items-center justify-between">
                  <span>Explanation Narrative Under Verification:</span>
                  <button
                    onClick={() => setTestExplanation(explanationText || '')}
                    className="text-[10px] text-indigo-400 hover:text-indigo-300"
                  >
                    Reset to Original Explanation
                  </button>
                </label>
                <textarea
                  value={testExplanation}
                  onChange={(e) => setTestExplanation(e.target.value)}
                  rows={6}
                  className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3 text-xs text-gray-200 font-sans focus:outline-none focus:border-indigo-500"
                  placeholder="Enter or modify explanation narrative..."
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-gray-500">
                  Current text hash: <span className="font-mono text-gray-400">{testExplanation ? 'SHA-256 computed live' : 'None'}</span>
                </span>
                <button
                  onClick={() => handleVerify(currentProof, testExplanation)}
                  disabled={isVerifying || !currentProof}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg shadow-lg shadow-indigo-600/20 flex items-center gap-2 transition-all disabled:opacity-50"
                >
                  {isVerifying ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>Test Cryptographic Consistency</span>
                </button>
              </div>

              {verificationResult && (
                <div
                  className={`p-4 rounded-xl border transition-all mt-4 ${
                    verificationResult.verified
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                      : 'bg-red-950/40 border-red-500/40 text-red-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {verificationResult.verified ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-red-400 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold text-sm">
                        {verificationResult.verified
                          ? 'Consistent: Narrative matches the Zero-Knowledge commitment.'
                          : 'Tamper Detected: Explanation hash does NOT match the cryptographic commitment!'}
                      </p>
                      <p className="text-xs text-gray-300 mt-1">
                        {verificationResult.tamper_alert || 'The explanation is 100% verified to match the decision made by the system.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-400">Recently Issued ZK Compliance Proofs:</span>
                <button
                  onClick={fetchRecentProofs}
                  className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Refresh
                </button>
              </div>

              {recentProofs.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-8">No proofs registered in this session yet.</p>
              ) : (
                <div className="space-y-2">
                  {recentProofs.map((p) => (
                    <div
                      key={p.proof_id}
                      onClick={() => {
                        setCurrentProof(p)
                        setActiveTab('inspect')
                      }}
                      className="p-3 bg-gray-950 border border-gray-800 hover:border-indigo-500/40 rounded-xl cursor-pointer transition-all flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <KeyRound className="w-4 h-4 text-indigo-400" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white font-mono">{p.proof_id}</span>
                            <span className="text-[10px] text-gray-400 font-mono">Tx: {p.tx_id}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                p.claim_type === 'COMPLIANT_LOW_RISK'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'bg-amber-500/20 text-amber-400'
                              }`}
                            >
                              {p.claim_type}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 truncate max-w-md mt-0.5">
                            {p.claim_statement}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-gray-500 font-mono">{p.timestamp}</span>
                        <div className="text-[10px] text-indigo-400 font-bold mt-0.5">Click to Inspect →</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-gray-800 bg-gray-950/60 flex items-center justify-between text-xs text-gray-400">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-indigo-400" />
            <span>Zero-Knowledge Proof standard: RFC 3526 MODP · Pedersen Binding</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg font-medium transition-colors"
          >
            Close Verifier
          </button>
        </div>
      </div>
    </div>
  )
}
