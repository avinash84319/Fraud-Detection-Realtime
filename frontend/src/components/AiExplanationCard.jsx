import React, { useState } from 'react';
import {
  BrainCircuit,
  Fingerprint,
  KeyRound,
  Crosshair,
  Store,
  Clock,
  MapPin,
  CreditCard,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  Sliders,
  Layers,
  ArrowRight,
  Scale
} from 'lucide-react';
import ShapChart from './ShapChart.jsx';
import LimeChart from './LimeChart.jsx';

/**
 * Parses raw explanation text into structured sections.
 */
function parseExplanation(rawText) {
  if (!rawText) return null;

  // Strip invisible canary zero-width characters for clean rendering
  const clean = rawText.replace(/[\u200b\u200c\u200d\ufeff]/g, '').trim();
  const isFraud = /🚨|FRAUD|FLAGGED|ANOMALY|HIGH RISK/i.test(clean);

  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);

  let headerLine = '';
  let verdictLine = '';
  const bulletItems = [];
  const attributionItems = [];
  const normalParagraphs = [];

  let inAttribution = false;

  for (const line of lines) {
    if (
      line.startsWith('🚨') ||
      line.startsWith('✅') ||
      line.includes('ML Risk Engine Confidence') ||
      line.includes('Behavioral Confidence')
    ) {
      headerLine = line;
    } else if (line.toLowerCase().startsWith('verdict:')) {
      verdictLine = line.replace(/^verdict:\s*/i, '');
    } else if (line.includes('Explainability Attribution')) {
      inAttribution = true;
    } else if (line.startsWith('•') || line.startsWith('-') || line.startsWith('*')) {
      const cleanItem = line.replace(/^[•\-*]\s*/, '');
      if (inAttribution) {
        attributionItems.push(cleanItem);
      } else {
        bulletItems.push(cleanItem);
      }
    } else {
      normalParagraphs.push(line);
    }
  }

  const isStructured = bulletItems.length > 0 || attributionItems.length > 0 || Boolean(verdictLine);

  return {
    isFraud,
    headerLine,
    bulletItems,
    attributionItems,
    verdictLine,
    normalParagraphs,
    rawText: clean,
    isStructured,
  };
}

/**
 * Normalizes SHAP data from objects, JSON strings, or arrays.
 */
function normalizeShap(shapInput) {
  if (!shapInput) return [];
  if (Array.isArray(shapInput)) return shapInput;
  let obj = shapInput;
  if (typeof shapInput === 'string') {
    try {
      obj = JSON.parse(shapInput);
    } catch {
      return [];
    }
  }
  if (typeof obj === 'object') {
    return Object.entries(obj).map(([name, value]) => ({
      name,
      value: typeof value === 'number' ? value : parseFloat(value) || 0,
    }));
  }
  return [];
}

/**
 * Normalizes LIME data from objects, JSON strings, or arrays.
 */
function normalizeLime(limeInput) {
  if (!limeInput) return [];
  if (Array.isArray(limeInput)) return limeInput;
  let obj = limeInput;
  if (typeof limeInput === 'string') {
    try {
      obj = JSON.parse(limeInput);
    } catch {
      return [];
    }
  }
  if (typeof obj === 'object') {
    return Object.entries(obj).map(([rule, weight]) => ({
      rule,
      weight: typeof weight === 'number' ? weight : parseFloat(weight) || 0,
    }));
  }
  return [];
}

/**
 * Maps a bullet string to an icon and accent color.
 */
function getBulletMeta(text) {
  const lower = text.toLowerCase();
  if (lower.includes('merchant')) {
    return {
      icon: Store,
      title: 'Merchant & Brand Profile',
      color: 'text-blue-400',
      bgColor: 'bg-blue-500/10 border-blue-500/20',
    };
  }
  if (lower.includes('timing') || lower.includes('hour') || lower.includes('window')) {
    return {
      icon: Clock,
      title: 'Temporal Window',
      color: 'text-amber-400',
      bgColor: 'bg-amber-500/10 border-amber-500/20',
    };
  }
  if (lower.includes('geographic') || lower.includes('terminal') || lower.includes('corridor') || lower.includes('location')) {
    return {
      icon: MapPin,
      title: 'Location Corridor',
      color: 'text-purple-400',
      bgColor: 'bg-purple-500/10 border-purple-500/20',
    };
  }
  if (lower.includes('spending') || lower.includes('volume') || lower.includes('ticket') || lower.includes('₹') || lower.includes('amount')) {
    return {
      icon: CreditCard,
      title: 'Capital Exposure & Scale',
      color: 'text-emerald-400',
      bgColor: 'bg-emerald-500/10 border-emerald-500/20',
    };
  }
  return {
    icon: Sparkles,
    title: 'Behavioral Observation',
    color: 'text-cyan-400',
    bgColor: 'bg-cyan-500/10 border-cyan-500/20',
  };
}

/**
 * Splits text like "Merchant Profile: Amazon is..." into title & body.
 */
function formatBulletText(text) {
  const colonIndex = text.indexOf(':');
  if (colonIndex > 0 && colonIndex < 35) {
    const lead = text.slice(0, colonIndex).trim();
    const rest = text.slice(colonIndex + 1).trim();
    return { lead, rest };
  }
  return { lead: '', rest: text };
}

export default function AiExplanationCard({
  explanation,
  shapValues = null,
  limeValues = null,
  provider = '',
  model = '',
  watermarkId = '',
  zkProof = null,
  movingTarget = null,
  onOpenWatermark = null,
  onOpenZk = null,
  onOpenMovingTarget = null,
  tx = null,
  simple = false,
}) {
  const [activePerspective, setActivePerspective] = useState('all'); // 'llm' | 'shap' | 'lime' | 'all'

  const parsed = parseExplanation(explanation);
  if (!parsed) return null;

  const isFraud = parsed.isFraud;

  if (simple) {
    return (
      <div className="bg-gray-900/60 border border-gray-700 rounded-xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BrainCircuit className={`w-4 h-4 ${isFraud ? 'text-red-400' : 'text-emerald-400'}`} />
            <span className="text-xs font-bold uppercase tracking-wide text-gray-200">
              LLM Explanation
            </span>
          </div>
          {provider && (
            <span className="text-[11px] font-mono text-gray-400">
              {provider}{model ? ` · ${model}` : ''}
            </span>
          )}
        </div>

        {parsed.headerLine && (
          <p className={`text-xs font-semibold ${isFraud ? 'text-red-300' : 'text-emerald-300'}`}>
            {parsed.headerLine}
          </p>
        )}

        {parsed.isStructured ? (
          <ul className="space-y-1.5 text-xs text-gray-300 leading-relaxed">
            {parsed.bulletItems.map((item, idx) => {
              const { lead, rest } = formatBulletText(item);
              return (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-gray-500 mt-0.5">•</span>
                  <span>
                    {lead && <strong className="text-white">{lead}: </strong>}
                    {rest}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="space-y-1.5 text-xs text-gray-300 leading-relaxed">
            {parsed.normalParagraphs.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>
        )}

        {parsed.verdictLine && (
          <p className="text-xs text-gray-200 pt-2 border-t border-gray-800">
            <strong className="text-white">Verdict: </strong>
            {parsed.verdictLine}
          </p>
        )}

        <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-gray-800">
          <button
            type="button"
            onClick={() =>
              onOpenWatermark
                ? onOpenWatermark()
                : window.dispatchEvent(new CustomEvent('open-watermark-inspector', { detail: { text: explanation } }))
            }
            className="text-[11px] font-semibold text-cyan-300 bg-cyan-950/60 hover:bg-cyan-900/70 px-2.5 py-1 rounded-lg border border-cyan-500/30 flex items-center gap-1.5 transition-colors"
            title="Open Canary Watermark Forensics"
          >
            <Fingerprint className="w-3.5 h-3.5 text-cyan-400" />
            <span>Canary</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenZk
                ? onOpenZk()
                : window.dispatchEvent(new CustomEvent('open-zk-inspector', { detail: { proof: zkProof, explanation } }))
            }
            className="text-[11px] font-semibold text-indigo-300 bg-indigo-950/60 hover:bg-indigo-900/70 px-2.5 py-1 rounded-lg border border-indigo-500/30 flex items-center gap-1.5 transition-colors"
            title="Open Zero-Knowledge Verifier"
          >
            <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
            <span>Zero</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenMovingTarget
                ? onOpenMovingTarget()
                : window.dispatchEvent(new CustomEvent('open-moving-target-modal'))
            }
            className="text-[11px] font-semibold text-amber-300 bg-amber-950/60 hover:bg-amber-900/70 px-2.5 py-1 rounded-lg border border-amber-500/30 flex items-center gap-1.5 transition-colors"
            title="Open Moving Target Defense"
          >
            <Crosshair className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Moving Target
              {movingTarget?.effective_threshold !== undefined
                ? ` (${(movingTarget.effective_threshold * 100).toFixed(1)}%)`
                : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('open-counterfactual-modal', { detail: { tx, tab: 'whatif' } }))
            }
            className="text-[11px] font-semibold text-teal-300 bg-teal-950/60 hover:bg-teal-900/70 px-2.5 py-1 rounded-lg border border-teal-500/30 flex items-center gap-1.5 transition-colors"
            title="Open What-If Recourse & Fairness Audit"
          >
            <Scale className="w-3.5 h-3.5 text-teal-400" />
            <span>What-If Fix</span>
          </button>
        </div>
      </div>
    );
  }

  const normalizedShap = normalizeShap(shapValues);
  const normalizedLime = normalizeLime(limeValues);

  return (
    <div
      className={`rounded-2xl border transition-all shadow-xl overflow-hidden ${
        isFraud
          ? 'bg-gradient-to-br from-gray-900 via-gray-950 to-red-950/20 border-red-500/30 shadow-red-950/10'
          : 'bg-gradient-to-br from-gray-900 via-gray-950 to-emerald-950/20 border-emerald-500/30 shadow-emerald-950/10'
      }`}
    >
      {/* Top Header Bar */}
      <div className="px-5 py-3.5 border-b border-gray-800/80 bg-gray-950/40 flex items-center justify-between flex-wrap gap-2.5">
        <div className="flex items-center gap-2.5">
          <div
            className={`p-2 rounded-xl border ${
              isFraud
                ? 'bg-red-500/15 border-red-500/30 text-red-400'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
            }`}
          >
            <BrainCircuit className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white tracking-wide">
                Tri-Perspective Explainability Suite
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                  isFraud
                    ? 'bg-red-500/20 text-red-300 border-red-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                }`}
              >
                {isFraud ? 'High Risk Flagged' : 'Normal / Cleared'}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Multi-model explainability: LLM Context + SHAP Mathematical Weights + LIME Boundary Rules
            </p>
          </div>
        </div>

        {/* Action Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          {watermarkId && (
            <button
              type="button"
              onClick={() => onOpenWatermark ? onOpenWatermark() : window.dispatchEvent(new CustomEvent('open-watermark-inspector', { detail: { text: explanation } }))}
              className="text-xs font-mono font-semibold text-cyan-300 bg-cyan-950/70 hover:bg-cyan-900/80 px-2.5 py-1 rounded-lg border border-cyan-500/40 flex items-center gap-1.5 transition-all shadow-sm"
              title="Inspect Steganographic Canary Watermark & Provenance"
            >
              <Fingerprint className="w-3.5 h-3.5 text-cyan-400" />
              <span>{watermarkId}</span>
            </button>
          )}

          {zkProof && (
            <button
              type="button"
              onClick={() => onOpenZk ? onOpenZk() : window.dispatchEvent(new CustomEvent('open-zk-inspector', { detail: { proof: zkProof, explanation } }))}
              className="text-xs font-mono font-semibold text-indigo-300 bg-indigo-950/70 hover:bg-indigo-900/80 px-2.5 py-1 rounded-lg border border-indigo-500/40 flex items-center gap-1.5 transition-all shadow-sm"
              title="Verify Zero-Knowledge Policy Compliance"
            >
              <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
              <span>{zkProof.proof_id || 'ZK Proof'}</span>
            </button>
          )}

          {movingTarget && (
            <button
              type="button"
              onClick={() => onOpenMovingTarget ? onOpenMovingTarget() : window.dispatchEvent(new CustomEvent('open-moving-target-modal'))}
              className="text-xs font-mono font-semibold text-amber-300 bg-amber-950/70 hover:bg-amber-900/80 px-2.5 py-1 rounded-lg border border-amber-500/40 flex items-center gap-1.5 transition-all shadow-sm"
              title="Inspect Moving-Target Adaptive Boundary"
            >
              <Crosshair className="w-3.5 h-3.5 text-amber-400" />
              <span>τ={(movingTarget.effective_threshold * 100).toFixed(1)}%</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-counterfactual-modal', { detail: { tx, tab: 'whatif' } }))}
            className="text-xs font-semibold text-teal-300 bg-teal-950/70 hover:bg-teal-900/80 px-2.5 py-1 rounded-lg border border-teal-500/40 flex items-center gap-1.5 transition-all shadow-sm"
            title="Open What-If & Fairness"
          >
            <Scale className="w-3.5 h-3.5 text-teal-400" />
            <span>What-If Fix</span>
          </button>

          <span className="text-xs font-mono text-gray-300 bg-gray-900 px-2.5 py-1 rounded-lg border border-gray-700/80">
            {provider ? `${provider.toUpperCase()} · ${model || 'v2'}` : 'FraudLens AI'}
          </span>
        </div>
      </div>

      {/* THREE PERSPECTIVES SWITCHER TOOLBAR */}
      <div className="bg-gray-950/70 border-b border-gray-800/80 px-5 py-2.5 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1.5 bg-gray-900/90 p-1 rounded-xl border border-gray-800 text-xs">
          <button
            type="button"
            onClick={() => setActivePerspective('all')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activePerspective === 'all'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>360° All Perspectives</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePerspective('llm')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activePerspective === 'llm'
                ? 'bg-cyan-600 text-white shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5 text-cyan-200" />
            <span>1. LLM Context Story</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePerspective('shap')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activePerspective === 'shap'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-blue-200" />
            <span>2. SHAP Feature Weights</span>
            {normalizedShap.length > 0 && (
              <span className="text-[10px] bg-black/40 px-1.5 py-0.2 rounded-full font-mono">{normalizedShap.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActivePerspective('lime')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activePerspective === 'lime'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-amber-200" />
            <span>3. LIME Decision Rules</span>
            {normalizedLime.length > 0 && (
              <span className="text-[10px] bg-black/40 px-1.5 py-0.2 rounded-full font-mono">{normalizedLime.length}</span>
            )}
          </button>
        </div>

        <div className="text-[11px] text-gray-400 hidden sm:block">
          Perspective: <span className="font-semibold text-gray-200 capitalize">{activePerspective === 'all' ? 'Unified Executive & Mathematical Suite' : `${activePerspective.toUpperCase()} Angle`}</span>
        </div>
      </div>

      {/* Main Content Body */}
      <div className="p-5 space-y-6">

        {/* ========================================================================= */}
        {/* PERSPECTIVE 1: LLM EXECUTIVE STORY (Context & Behavioral Narrative)        */}
        {/* ========================================================================= */}
        {(activePerspective === 'all' || activePerspective === 'llm') && (
          <div className="space-y-3.5 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-cyan-500/10 text-cyan-400 rounded-lg border border-cyan-500/20">
                  <BrainCircuit className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Perspective 1: LLM Executive Story</span>
                    <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800">
                      Contextual Narrative
                    </span>
                  </h3>
                  <p className="text-xs text-gray-400">
                    Translates raw mathematical parameters into a plain-English behavioral narrative for bank managers and cardholders.
                  </p>
                </div>
              </div>
            </div>

            {/* Banner Line */}
            {parsed.headerLine && (
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                  isFraud
                    ? 'bg-red-950/30 border-red-500/40 text-red-200'
                    : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {isFraud ? (
                    <ShieldAlert className="w-5 h-5 text-red-400 flex-shrink-0" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                  )}
                  <span className="text-sm font-bold tracking-wide">
                    {parsed.headerLine}
                  </span>
                </div>
                <span className="text-xs font-mono font-bold uppercase px-2 py-0.5 rounded bg-gray-900/80 border border-gray-700">
                  Decision
                </span>
              </div>
            )}

            {/* 2-Column Observation Cards */}
            {parsed.isStructured ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {parsed.bulletItems.map((item, idx) => {
                  const meta = getBulletMeta(item);
                  const Icon = meta.icon;
                  const { lead, rest } = formatBulletText(item);

                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-gray-950/70 border border-gray-800/80 hover:border-gray-700 transition-all space-y-1.5 flex flex-col justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg border ${meta.bgColor}`}>
                          <Icon className={`w-4 h-4 ${meta.color}`} />
                        </div>
                        <span className="text-xs font-bold text-gray-200 tracking-wide">
                          {lead || meta.title}
                        </span>
                      </div>
                      <p className="text-sm text-gray-300 leading-relaxed font-sans">
                        {rest}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3 bg-gray-950/70 p-4 rounded-xl border border-gray-800/80">
                {parsed.normalParagraphs.map((para, idx) => (
                  <p key={idx} className="text-sm text-gray-200 leading-relaxed font-sans">
                    {para}
                  </p>
                ))}
              </div>
            )}

            {/* Executive Verdict Callout */}
            {parsed.verdictLine && (
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  isFraud
                    ? 'bg-red-950/25 border-red-500/40 text-red-200'
                    : 'bg-emerald-950/25 border-emerald-500/40 text-emerald-200'
                }`}
              >
                {isFraud ? (
                  <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    Executive Decision Verdict
                  </span>
                  <p className="text-sm font-semibold text-white leading-relaxed">
                    {parsed.verdictLine}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* PERSPECTIVE 2: SHAP PERSPECTIVE (Global Game-Theoretic Feature Weights)    */}
        {/* ========================================================================= */}
        {(activePerspective === 'all' || activePerspective === 'shap') && (
          <div className="space-y-3.5 animate-in fade-in duration-150 pt-2 border-t border-gray-800/60">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-blue-500/10 text-blue-400 rounded-lg border border-blue-500/20">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Perspective 2: SHAP Feature Attribution</span>
                    <span className="text-[10px] font-mono text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800">
                      Game Theory Math
                    </span>
                  </h3>
                  <p className="text-xs text-gray-400">
                    Measures exactly how much each individual input feature pushed the fraud risk score higher (+) or lower (-).
                  </p>
                </div>
              </div>
            </div>

            {/* Embedded SHAP Chart & Analysis */}
            <div className="bg-gray-950/70 p-4 rounded-xl border border-gray-800 space-y-3">
              {normalizedShap.length > 0 ? (
                <>
                  <div className="text-xs text-gray-300 font-medium flex items-center justify-between">
                    <span>Relative Feature Contribution Values (Additive Shapley Importance):</span>
                    <span className="text-[11px] text-gray-400 font-mono">Higher absolute value = Stronger influence</span>
                  </div>
                  <ShapChart features={normalizedShap} />
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-gray-300 leading-relaxed">
                    Feature weights extracted from the ML pipeline:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(parsed.attributionItems.filter(i => i.toLowerCase().includes('shap') || !i.toLowerCase().includes('lime'))).map((attr, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-gray-900 border border-gray-800 font-mono text-blue-300">
                        {attr}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 bg-blue-950/30 rounded-lg border border-blue-500/30 text-xs text-blue-200 leading-relaxed">
                <strong className="text-white">What SHAP tells the bank:</strong> It reveals the exact mathematical weight of each variable. For instance, an extreme transaction amount or unfamiliar foreign terminal adds positive weight directly driving the algorithm towards a block decision.
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PERSPECTIVE 3: LIME PERSPECTIVE (Local Surrogate Decision Boundary Rules)  */}
        {/* ========================================================================= */}
        {(activePerspective === 'all' || activePerspective === 'lime') && (
          <div className="space-y-3.5 animate-in fade-in duration-150 pt-2 border-t border-gray-800/60">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-amber-500/10 text-amber-400 rounded-lg border border-amber-500/20">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Perspective 3: LIME Local Decision Rules</span>
                    <span className="text-[10px] font-mono text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800">
                      Surrogate Thresholds
                    </span>
                  </h3>
                  <p className="text-xs text-gray-400">
                    Discovers the local IF-THEN threshold rules that triggered in the immediate neighborhood of this swipe.
                  </p>
                </div>
              </div>
            </div>

            {/* Embedded LIME Chart & Analysis */}
            <div className="bg-gray-950/70 p-4 rounded-xl border border-gray-800 space-y-3">
              {normalizedLime.length > 0 ? (
                <>
                  <div className="text-xs text-gray-300 font-medium flex items-center justify-between">
                    <span>Active Local Decision Rules & Threshold Multipliers:</span>
                    <span className="text-[11px] text-gray-400 font-mono">Surrogate rule significance</span>
                  </div>
                  <LimeChart rules={normalizedLime} />
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-gray-300 leading-relaxed">
                    Local surrogate rules detected by the explainability engine:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(parsed.attributionItems.filter(i => i.toLowerCase().includes('lime'))).map((attr, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-gray-900 border border-gray-800 font-mono text-amber-300">
                        {attr}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 bg-amber-950/30 rounded-lg border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
                <strong className="text-white">What LIME tells the bank:</strong> LIME creates a simplified decision boundary right around this single transaction. It answers: <em>"If this transaction had been under ₹25,000, would it have passed?"</em> It isolates the tipping-point conditions that triggered the alert.
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
