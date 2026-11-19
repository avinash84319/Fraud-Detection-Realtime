import React from 'react';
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
  AlertTriangle
} from 'lucide-react';

/**
 * Parses raw explanation text into structured sections.
 */
function parseExplanation(rawText) {
  if (!rawText) return null;

  // Strip invisible canary zero-width characters for visual rendering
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
  provider = '',
  model = '',
  watermarkId = '',
  zkProof = null,
  movingTarget = null,
  onOpenWatermark = null,
  onOpenZk = null,
  onOpenMovingTarget = null,
  compact = false,
}) {
  const parsed = parseExplanation(explanation);
  if (!parsed) return null;

  const isFraud = parsed.isFraud;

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
                AI Risk Intelligence Memo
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
              Domain-grounded explainability & multi-layer cryptographic verification
            </p>
          </div>
        </div>

        {/* Action Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Canary Watermark Badge */}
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

          {/* ZK Proof Badge */}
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

          {/* Moving-Target Boundary Badge */}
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

          {/* Engine Model Tag */}
          <span className="text-xs font-mono text-gray-300 bg-gray-900 px-2.5 py-1 rounded-lg border border-gray-700/80">
            {provider ? `${provider.toUpperCase()} · ${model || 'v2'}` : 'FraudLens AI'}
          </span>
        </div>
      </div>

      {/* Main Content Body with Larger, Elegant Typography */}
      <div className="p-5 space-y-4">
        {/* Banner Line if present */}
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
              Real-time
            </span>
          </div>
        )}

        {/* Structured Grid of Observations */}
        {parsed.isStructured ? (
          <>
            {/* Factor Cards Grid */}
            {parsed.bulletItems.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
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
            )}

            {/* Attribution Signals (SHAP & LIME) */}
            {parsed.attributionItems.length > 0 && (
              <div className="p-3.5 rounded-xl bg-gray-950/80 border border-indigo-900/40 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Feature Attribution Telemetry</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {parsed.attributionItems.map((attr, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-gray-900/90 border border-gray-800 text-gray-300 flex items-start gap-2"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 flex-shrink-0" />
                      <span className="font-mono text-xs leading-relaxed">{attr}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Final Verdict Callout Box */}
            {parsed.verdictLine && (
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  isFraud
                    ? 'bg-red-950/20 border-red-500/40 text-red-200'
                    : 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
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
          </>
        ) : (
          /* Plain Prose Paragraphs (e.g. from Custom External LLMs) */
          <div className="space-y-3.5 bg-gray-950/70 p-4 rounded-xl border border-gray-800/80">
            {parsed.normalParagraphs.map((para, idx) => (
              <p
                key={idx}
                className="text-sm text-gray-200 leading-relaxed font-sans tracking-wide"
              >
                {para}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
