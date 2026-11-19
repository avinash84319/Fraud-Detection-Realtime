import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  Send,
  Zap,
  MapPin,
  Clock,
  CheckCircle2,
  History,
  CreditCard,
  Sliders,
  Filter,
  Bell,
  Mail,
  MailCheck,
  MessageSquare,
  ShieldAlert,
  ChevronRight,
  Eye,
  X,
  ScanLine,
  Plus,
  Trash2,
  Search,
  Loader2,
  RefreshCw,
  ArrowUpRight,
  BrainCircuit,
  Fingerprint,
  KeyRound,
  Crosshair
} from 'lucide-react'
import CategoryIcon from '../components/CategoryIcon.jsx'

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

export function detectProfile(tx) {
  if (tx.expected_type === 'fraud' || tx.expected_type === 'normal') {
    return tx.expected_type
  }
  const fraudMerchants = [
    'marriott',
    'dünyası',
    'dunyasi',
    'crypto',
    'goldbazaar',
    'fx trading',
    'luxwatch',
    'casino',
    'rolex',
    'gucci',
    'atm cash',
  ]
  const m = (tx.merchant || '').toLowerCase()
  if (fraudMerchants.some((f) => m.includes(f))) return 'fraud'
  if (['gambling', 'luxury', 'financial_services'].includes(tx.category?.toLowerCase())) return 'fraud'
  if (tx.amount >= 2000 && (tx.country !== 'US' || (tx.hour_of_day !== undefined && (tx.hour_of_day < 6 || tx.hour_of_day >= 22)))) {
    return 'fraud'
  }
  return 'normal'
}

export const STATIC_SAMPLE_TRANSACTIONS = [
  {
    id: 'sample-01',
    amount: 14.5,
    merchant: 'Starbucks Coffee',
    category: 'food_delivery',
    card_last4: '4521',
    location: 'NY',
    city: 'New York',
    country: 'US',
    user_id: 'user_001',
    hour_of_day: 8,
    day_of_week: 1,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Everyday Morning Coffee, Domestic Terminal',
  },
  {
    id: 'sample-02',
    amount: 87.2,
    merchant: 'Whole Foods Market',
    category: 'grocery',
    card_last4: '4521',
    location: 'NY',
    city: 'New York',
    country: 'US',
    user_id: 'user_001',
    hour_of_day: 18,
    day_of_week: 1,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Routine Grocery Purchase, Local Terminal',
  },
  {
    id: 'sample-03',
    amount: 4500.0,
    merchant: 'Casino Royale Macao',
    category: 'gambling',
    card_last4: '4521',
    location: 'MO',
    city: 'Macau',
    country: 'MO',
    user_id: 'user_001',
    hour_of_day: 3,
    day_of_week: 1,
    is_weekend: 0,
    expected_type: 'fraud',
    expected_label: 'Fraud Profile',
    risk_indicator: 'Offshore Gambling Velocity, Nocturnal 03:00 AM',
  },
  {
    id: 'sample-04',
    amount: 3200.0,
    merchant: 'Rolex Boutique Geneva',
    category: 'luxury',
    card_last4: '8834',
    location: 'CH',
    city: 'Geneva',
    country: 'CH',
    user_id: 'user_002',
    hour_of_day: 2,
    day_of_week: 2,
    is_weekend: 0,
    expected_type: 'fraud',
    expected_label: 'Fraud Profile',
    risk_indicator: 'High-Value Luxury Goods, Foreign Terminal',
  },
  {
    id: 'sample-05',
    amount: 62.4,
    merchant: 'Shell Gas Station',
    category: 'gas_station',
    card_last4: '8834',
    location: 'CA',
    city: 'Los Angeles',
    country: 'US',
    user_id: 'user_002',
    hour_of_day: 17,
    day_of_week: 2,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Commuter Fuel Fill, Normal Working Hours',
  },
  {
    id: 'sample-06',
    amount: 120.0,
    merchant: 'Amazon.com',
    category: 'online_retail',
    card_last4: '8834',
    location: 'CA',
    city: 'Los Angeles',
    country: 'US',
    user_id: 'user_002',
    hour_of_day: 14,
    day_of_week: 3,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Standard Verified E-Commerce Portal',
  },
  {
    id: 'sample-07',
    amount: 9800.0,
    merchant: 'CryptoExchange Pro',
    category: 'financial_services',
    card_last4: '1923',
    location: 'KY',
    city: 'George Town',
    country: 'KY',
    user_id: 'user_003',
    hour_of_day: 23,
    day_of_week: 3,
    is_weekend: 0,
    expected_type: 'fraud',
    expected_label: 'Fraud Profile',
    risk_indicator: 'Offshore Crypto Gateway, Non-reversible Drain',
  },
  {
    id: 'sample-08',
    amount: 34.99,
    merchant: 'Netflix Subscription',
    category: 'subscription',
    card_last4: '1923',
    location: 'IL',
    city: 'Chicago',
    country: 'US',
    user_id: 'user_003',
    hour_of_day: 10,
    day_of_week: 4,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Recurring Authorized Monthly Subscription',
  },
  {
    id: 'sample-09',
    amount: 1200.0,
    merchant: 'Apple Store Fifth Ave',
    category: 'electronics',
    card_last4: '1923',
    location: 'NY',
    city: 'New York',
    country: 'US',
    user_id: 'user_003',
    hour_of_day: 15,
    day_of_week: 4,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'In-Store POS with Chip-and-PIN Signature',
  },
  {
    id: 'sample-10',
    amount: 7500.0,
    merchant: 'GoldBazaar Dubai',
    category: 'luxury',
    card_last4: '7741',
    location: 'AE',
    city: 'Dubai',
    country: 'AE',
    user_id: 'user_004',
    hour_of_day: 1,
    day_of_week: 5,
    is_weekend: 0,
    expected_type: 'fraud',
    expected_label: 'Fraud Profile',
    risk_indicator: 'High-Ticket Bullion / Precious Metals Outlier',
  },
  {
    id: 'sample-11',
    amount: 45.0,
    merchant: 'Uber Rides',
    category: 'travel',
    card_last4: '7741',
    location: 'TX',
    city: 'Austin',
    country: 'US',
    user_id: 'user_004',
    hour_of_day: 19,
    day_of_week: 5,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Regular Rideshare Commute, Tokenized Card',
  },
  {
    id: 'sample-12',
    amount: 89.5,
    merchant: 'Zara Clothing',
    category: 'clothing',
    card_last4: '7741',
    location: 'TX',
    city: 'Austin',
    country: 'US',
    user_id: 'user_004',
    hour_of_day: 16,
    day_of_week: 5,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Domestic Mall Retail, Low Risk Velocity',
  },
  {
    id: 'sample-13',
    amount: 11500.0,
    merchant: 'FX Trading Global',
    category: 'financial_services',
    card_last4: '3312',
    location: 'SC',
    city: 'Victoria',
    country: 'SC',
    user_id: 'user_005',
    hour_of_day: 4,
    day_of_week: 6,
    is_weekend: 1,
    expected_type: 'fraud',
    expected_label: 'Fraud Profile',
    risk_indicator: 'High-Leverage Offshore Forex Account Funding',
  },
  {
    id: 'sample-14',
    amount: 23.8,
    merchant: 'Target Store',
    category: 'retail',
    card_last4: '3312',
    location: 'FL',
    city: 'Miami',
    country: 'US',
    user_id: 'user_005',
    hour_of_day: 12,
    day_of_week: 6,
    is_weekend: 1,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Everyday Household Retail Purchase',
  },
  {
    id: 'sample-15',
    amount: 156.0,
    merchant: 'Delta Air Lines',
    category: 'travel',
    card_last4: '3312',
    location: 'FL',
    city: 'Miami',
    country: 'US',
    user_id: 'user_005',
    hour_of_day: 11,
    day_of_week: 6,
    is_weekend: 1,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Domestic Flight Booking, Cardholder Name Match',
  },
  {
    id: 'sample-16',
    amount: 6800.0,
    merchant: 'LuxWatch Zurich',
    category: 'luxury',
    card_last4: '9901',
    location: 'CH',
    city: 'Zurich',
    country: 'CH',
    user_id: 'user_006',
    hour_of_day: 2,
    day_of_week: 0,
    is_weekend: 1,
    expected_type: 'fraud',
    expected_label: 'Fraud Profile',
    risk_indicator: 'Offshore Timepiece Merchant, Nocturnal 02:00 AM',
  },
  {
    id: 'sample-17',
    amount: 12.99,
    merchant: 'Spotify AB',
    category: 'subscription',
    card_last4: '9901',
    location: 'WA',
    city: 'Seattle',
    country: 'US',
    user_id: 'user_006',
    hour_of_day: 9,
    day_of_week: 0,
    is_weekend: 1,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Automated Micro-Billing, Established Account',
  },
  {
    id: 'sample-18',
    amount: 210.0,
    merchant: 'Marriott Hotel',
    category: 'hotel',
    card_last4: '9901',
    location: 'WA',
    city: 'Seattle',
    country: 'US',
    user_id: 'user_006',
    hour_of_day: 15,
    day_of_week: 0,
    is_weekend: 1,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Standard Business Hotel Reservation',
  },
  {
    id: 'sample-19',
    amount: 18.5,
    merchant: 'CVS Pharmacy',
    category: 'pharmacy',
    card_last4: '5567',
    location: 'MA',
    city: 'Boston',
    country: 'US',
    user_id: 'user_007',
    hour_of_day: 11,
    day_of_week: 4,
    is_weekend: 0,
    expected_type: 'normal',
    expected_label: 'Normal Profile',
    risk_indicator: 'Everyday Healthcare / Pharmacy',
  },
  {
    id: 'sample-20',
    amount: 12000.0,
    merchant: 'CasinoBet Online',
    category: 'gambling',
    card_last4: '7832',
    location: 'MT',
    city: 'Valletta',
    country: 'MT',
    user_id: 'user_002',
    hour_of_day: 23,
    day_of_week: 4,
    is_weekend: 0,
    expected_type: 'fraud',
    expected_label: 'Fraud Profile',
    risk_indicator: 'Offshore Casino Drain, Nocturnal 23:45 PM',
  },
]

function Toast({ message, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500)
    return () => clearTimeout(t)
  }, [onClose])

  return (
    <div className="fixed bottom-6 right-6 z-50 bg-gray-900 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 border border-cyan-500/40">
      <CheckCircle2 className="w-5 h-5 text-cyan-400 shrink-0" />
      <span className="font-semibold text-xs tracking-wide">{message}</span>
    </div>
  )
}

function CustomPaymentModal({ isOpen, onClose, onSubmit }) {
  const [merchant, setMerchant] = useState('')
  const [amount, setAmount] = useState('4500')
  const [category, setCategory] = useState('online_retail')
  const [city, setCity] = useState('Mumbai')
  const [cardLast4, setCardLast4] = useState('4412')
  const [hourOfDay, setHourOfDay] = useState(14)
  const [isWeekend, setIsWeekend] = useState(0)

  if (!isOpen) return null

  function handleSubmit(e) {
    e.preventDefault()
    if (!merchant.trim()) return
    const customTx = {
      id: crypto.randomUUID(),
      merchant: merchant.trim(),
      amount: parseFloat(amount) || 100,
      category,
      card_last4: cardLast4.trim() || '1234',
      city: city.trim() || 'India',
      location: city.trim() || 'India',
      country: 'IN',
      user_id: `user_${Math.floor(Math.random() * 900 + 100)}`,
      hour_of_day: parseInt(hourOfDay, 10),
      day_of_week: isWeekend ? 6 : 2,
      is_weekend: parseInt(isWeekend, 10),
      timestamp: new Date().toISOString(),
    }
    onSubmit(customTx)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-gray-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-cyan-500/20 rounded-lg text-cyan-400">
              <Plus className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-white text-base">New Custom Payment</h3>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="text-gray-400 font-semibold mb-1 block">Merchant Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Swiggy, Apple Store, Casino Royale"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-gray-400 font-semibold mb-1 block">Amount (INR)</label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="text-gray-400 font-semibold mb-1 block">Card Last 4</label>
              <input
                type="text"
                maxLength="4"
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-gray-400 font-semibold mb-1 block">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="online_retail">Online Retail</option>
                <option value="grocery">Grocery / Supermarket</option>
                <option value="food_delivery">Food Delivery</option>
                <option value="electronics">Electronics</option>
                <option value="travel">Travel & Airlines</option>
                <option value="hotel">Hotels & Lodging</option>
                <option value="gas_station">Gas & Fuel</option>
                <option value="pharmacy">Pharmacy</option>
                <option value="clothing">Clothing / Fashion</option>
                <option value="subscription">Subscription / Streaming</option>
                <option value="gambling">Gambling / Casino (High Risk)</option>
                <option value="financial_services">Crypto / FX (High Risk)</option>
                <option value="luxury">Luxury Goods (High Risk)</option>
              </select>
            </div>
            <div>
              <label className="text-gray-400 font-semibold mb-1 block">City / Location</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-gray-400 font-semibold mb-1 block">Time (Hour: {hourOfDay}:00)</label>
              <input
                type="range"
                min="0"
                max="23"
                value={hourOfDay}
                onChange={(e) => setHourOfDay(e.target.value)}
                className="w-full accent-cyan-500 mt-2"
              />
            </div>
            <div>
              <label className="text-gray-400 font-semibold mb-1 block">Timing Profile</label>
              <select
                value={isWeekend}
                onChange={(e) => setIsWeekend(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="0">Weekday</option>
                <option value="1">Weekend</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-gray-800 text-gray-300 font-semibold hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold shadow-lg shadow-cyan-900/40"
            >
              Dispatch to Engine ▶
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ReceiptModal({ tx, onClose }) {
  if (!tx) return null
  const res = tx.result
  const isFraud = Boolean(res?.is_fraud)

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-gray-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-gray-800 text-cyan-400 border border-gray-700">
              <CategoryIcon category={tx.category} merchant={tx.merchant} className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">{tx.merchant}</h3>
              <p className="text-[11px] text-gray-400 font-mono">TX-{tx.id?.slice(0, 8)}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-850">
            <div className="text-gray-500 text-[10px] mb-0.5">Amount</div>
            <div className="text-white font-bold text-sm">{formatINR(tx.amount)}</div>
          </div>
          <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-850">
            <div className="text-gray-500 text-[10px] mb-0.5">Card Number</div>
            <div className="text-white font-mono font-semibold">····{tx.card_last4 || '----'}</div>
          </div>
          <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-850">
            <div className="text-gray-500 text-[10px] mb-0.5">Category</div>
            <div className="text-white capitalize font-medium">{tx.category || 'N/A'}</div>
          </div>
          <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-850">
            <div className="text-gray-500 text-[10px] mb-0.5">Location</div>
            <div className="text-white font-medium">{tx.city || tx.location || 'India'}</div>
          </div>
        </div>

        {/* Verdict Badge */}
        {res ? (
          <div className={`p-3.5 rounded-xl border flex items-center justify-between ${
            isFraud ? 'bg-red-950/40 border-red-800/80 text-red-200' : 'bg-emerald-950/40 border-emerald-800/80 text-emerald-200'
          }`}>
            <div className="flex items-center gap-2.5">
              {isFraud ? <AlertTriangle className="w-5 h-5 text-red-400" /> : <ShieldCheck className="w-5 h-5 text-emerald-400" />}
              <div>
                <div className="font-bold text-xs uppercase tracking-wide">
                  {isFraud ? 'High-Risk Fraud Anomaly' : 'Cleared Legitimate Transaction'}
                </div>
                <div className="text-[11px] text-gray-400 mt-0.5">
                  Confidence: {((res.fraud_probability ?? 0) * 100).toFixed(1)}%
                </div>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
              isFraud ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
            }`}>
              {isFraud ? 'FRAUD' : 'SAFE'}
            </span>
          </div>
        ) : (
          <div className="bg-gray-950 p-3 rounded-xl border border-gray-850 flex items-center gap-2 text-xs text-amber-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Processing in Real-Time Pipeline...</span>
          </div>
        )}

        {res?.llm_explanation && (
          <div className="bg-gray-950 p-3.5 rounded-xl border border-cyan-500/30 space-y-2">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <span className="text-xs font-bold text-cyan-400 flex items-center gap-1.5">
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>AI Risk Assessment Memo</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('open-watermark-inspector', { detail: { text: res.llm_explanation } }))}
                  className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 hover:bg-cyan-900/60 px-2 py-0.5 rounded-full border border-cyan-700/50 flex items-center gap-1 transition-colors"
                  title="Inspect Canary Watermark Forensics"
                >
                  <Fingerprint className="w-3 h-3 text-cyan-400" />
                  <span>{res.watermark_id || 'Canary Signed'}</span>
                </button>
                {res.zk_proof && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('open-zk-inspector', { detail: { proof: res.zk_proof, explanation: res.llm_explanation } }))}
                    className="text-[10px] font-mono text-indigo-400 bg-indigo-950/60 hover:bg-indigo-900/60 px-2 py-0.5 rounded-full border border-indigo-700/50 flex items-center gap-1 transition-colors"
                    title="Verify Zero-Knowledge Policy Compliance"
                  >
                    <KeyRound className="w-3 h-3 text-indigo-400" />
                    <span>{res.zk_proof.proof_id || 'ZK Proof'}</span>
                  </button>
                )}
                {res.moving_target && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('open-moving-target-modal'))}
                    className="text-[10px] font-mono text-amber-400 bg-amber-950/60 hover:bg-amber-900/60 px-2 py-0.5 rounded-full border border-amber-700/50 flex items-center gap-1 transition-colors"
                    title="Moving-Target Decision Boundary Status"
                  >
                    <Crosshair className="w-3 h-3 text-amber-400" />
                    <span>τ={(res.moving_target.effective_threshold * 100).toFixed(1)}%</span>
                  </button>
                )}
                <span className="text-[10px] font-mono text-gray-400 bg-gray-900 px-2 py-0.5 rounded-full border border-gray-800">
                  FraudLens AI
                </span>
              </div>
            </div>
            <div className="text-[11px] text-gray-300 font-sans leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap">
              {res.llm_explanation}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-gray-800">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-semibold text-xs"
          >
            Close Receipt
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Transactor() {
  const [transactions, setTransactions] = useState(STATIC_SAMPLE_TRANSACTIONS)
  const [searchQuery, setSearchQuery] = useState('')
  const [scenarioFilter, setScenarioFilter] = useState('all') // 'all' | 'normal' | 'fraud'
  const [historyFilter, setHistoryFilter] = useState('all') // 'all' | 'normal' | 'fraud'
  const [sidebarTab, setSidebarTab] = useState('history') // 'history' | 'alerts'
  
  const [historyList, setHistoryList] = useState([])
  const [customerAlerts, setCustomerAlerts] = useState([])
  
  const [selectedTxForReceipt, setSelectedTxForReceipt] = useState(null)
  const [selectedAlert, setSelectedAlert] = useState(null)
  const [customModalOpen, setCustomModalOpen] = useState(false)
  const [unreadAlerts, setUnreadAlerts] = useState(0)
  const [sendingId, setSendingId] = useState(null)
  const [toast, setToast] = useState(null)

  const wsRef = useRef(null)
  const reconnectRef = useRef(null)

  // 1. Fetch historical transactions from SQLite database
  const loadHistory = useCallback(() => {
    fetch('/api/transactions')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setHistoryList(data)
        }
      })
      .catch((err) => console.error('Failed to load transaction history:', err))
  }, [])

  // 2. Fetch customer alerts from SQLite database
  const loadAlerts = useCallback(() => {
    fetch('/api/customer-alerts')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCustomerAlerts(data)
        }
      })
      .catch((err) => console.error('Failed to load customer alerts:', err))
  }, [])

  useEffect(() => {
    loadHistory()
    loadAlerts()

    // Fetch sample scenarios from API or fallback
    fetch('/api/sample-transactions')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setTransactions(data)
        }
      })
      .catch(() => {})
  }, [loadHistory, loadAlerts])

  // 3. Realtime WebSocket listener
  useEffect(() => {
    function connect() {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data)
          const { event, tx_id, data } = msg

          if (event === 'tx_submitted') {
            setHistoryList((prev) => {
              const filtered = prev.filter((item) => item.id !== tx_id)
              return [{ id: tx_id, ...data, status: 'submitted' }, ...filtered]
            })
          } else if (event === 'inference_done') {
            setHistoryList((prev) =>
              prev.map((item) =>
                item.id === tx_id
                  ? {
                      ...item,
                      status: 'inference_done',
                      result: data,
                      is_fraud: data?.is_fraud ? 1 : 0,
                      fraud_probability: data?.fraud_probability,
                    }
                  : item
              )
            )
          } else if (event === 'customer_alert_sent' && data) {
            setCustomerAlerts((prev) => [data, ...prev.filter((a) => a.id !== data.id)])
            setUnreadAlerts((prev) => prev + 1)
            setSidebarTab('alerts')
            const isF = Boolean(data.result?.is_fraud)
            setToast(`${isF ? '🚨 Urgent Security Alert' : '✅ Clearance Notice'}: ${data.tx?.merchant || 'Cardholder Alert'}`)
          } else if (event === 'transactions_cleared') {
            setHistoryList([])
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
  }, [])

  // 4. Send transaction handler
  async function handleDispatch(rawTx) {
    const profile = detectProfile(rawTx)
    const isFraud = profile === 'fraud'
    const now = new Date()

    const tx = {
      ...rawTx,
      id: rawTx.id && !rawTx.id.startsWith('sample-') ? rawTx.id : crypto.randomUUID(),
      timestamp: now.toISOString(),
      hour_of_day: rawTx.hour_of_day !== undefined ? rawTx.hour_of_day : isFraud ? 2 : 14,
      day_of_week: rawTx.day_of_week !== undefined ? rawTx.day_of_week : now.getDay(),
      is_weekend: rawTx.is_weekend !== undefined ? rawTx.is_weekend : [0, 6].includes(now.getDay()) ? 1 : 0,
      expected_type: isFraud ? 'fraud' : 'normal',
      expected_label: isFraud ? 'Fraud Profile' : 'Normal Profile',
    }

    setSendingId(rawTx.id)
    try {
      const res = await fetch('/api/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tx),
      })
      if (res.ok) {
        setToast(`Dispatched ${isFraud ? '🚨 Anomaly' : '✅ Safe'}: ${tx.merchant} (${formatINR(tx.amount)})!`)
        // Ensure switch to history tab so user sees it enter
        setSidebarTab('history')
      } else {
        setToast('Error submitting transaction')
      }
    } catch {
      setToast('Network error: Backend server unreachable')
    } finally {
      setSendingId(null)
    }
  }

  // Quick Triggers
  function sendRandomNormal() {
    const normals = transactions.filter((t) => detectProfile(t) === 'normal')
    if (normals.length === 0) return
    const pick = normals[Math.floor(Math.random() * normals.length)]
    handleDispatch(pick)
  }

  function sendRandomFraud() {
    const frauds = transactions.filter((t) => detectProfile(t) === 'fraud')
    if (frauds.length === 0) return
    const pick = frauds[Math.floor(Math.random() * frauds.length)]
    handleDispatch(pick)
  }

  // Clear all transactions from SQLite database
  async function handleClearHistory() {
    if (!window.confirm('Clear all stored transactions from the SQLite database?')) return
    try {
      const res = await fetch('/api/transactions', { method: 'DELETE' })
      if (res.ok) {
        setHistoryList([])
        setToast('Transaction history cleared from database')
      }
    } catch {
      setToast('Failed to clear database history')
    }
  }

  // Filtered Scenario Catalog
  const filteredScenarios = useMemo(() => {
    return transactions.filter((t) => {
      const prof = detectProfile(t)
      if (scenarioFilter === 'normal' && prof !== 'normal') return false
      if (scenarioFilter === 'fraud' && prof !== 'fraud') return false

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const m = (t.merchant || '').toLowerCase()
        const c = (t.category || '').toLowerCase()
        const card = (t.card_last4 || '').toLowerCase()
        if (!m.includes(q) && !c.includes(q) && !card.includes(q)) return false
      }
      return true
    })
  }, [transactions, scenarioFilter, searchQuery])

  // Filtered History
  const filteredHistory = useMemo(() => {
    return historyList.filter((item) => {
      if (historyFilter === 'all') return true
      const isF = item.result ? item.result.is_fraud : item.is_fraud === 1
      if (historyFilter === 'fraud') return isF
      if (historyFilter === 'normal') return !isF
      return true
    })
  }, [historyList, historyFilter])

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* 1. Header & Quick Simulation Action Bar */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400">
              <ScanLine className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                <span>FraudLens Terminal</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 font-mono">
                  v2.0 Realtime
                </span>
              </h1>
              <p className="text-xs text-gray-400 mt-0.5">
                Stream transactions into the explainable AI risk engine. Inspect real-time SHAP/LIME evaluations and customer notices.
              </p>
            </div>
          </div>
        </div>

        {/* Action Triggers */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={sendRandomNormal}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/40 transition-all flex items-center gap-2 shadow-sm shadow-emerald-950/40"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Simulate Safe Charge</span>
          </button>

          <button
            onClick={sendRandomFraud}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/40 transition-all flex items-center gap-2 shadow-sm shadow-red-950/40"
          >
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span>Simulate Fraud Anomaly</span>
          </button>

          <button
            onClick={() => window.dispatchEvent(new CustomEvent('open-moving-target-modal'))}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600/20 hover:bg-amber-600/30 text-amber-400 border border-amber-500/40 transition-all flex items-center gap-2 shadow-sm shadow-amber-950/40"
            title="Launch Adversarial Decision-Boundary Probing Attack Simulation"
          >
            <Crosshair className="w-4 h-4 text-amber-400" />
            <span>Boundary Probe Shield</span>
          </button>

          <button
            onClick={() => setCustomModalOpen(true)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gray-800 hover:bg-gray-750 text-white border border-gray-700 transition-all flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4 text-cyan-400" />
            <span>Custom Payment</span>
          </button>

          {historyList.length > 0 && (
            <button
              onClick={handleClearHistory}
              title="Clear Database History"
              className="p-2 rounded-xl bg-gray-800 hover:bg-red-950/40 hover:text-red-400 hover:border-red-800 border border-gray-700 text-gray-400 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Main Two-Column Terminal Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Scenario Catalog (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 shadow-xl space-y-4">
            {/* Header with Search and Scenario Counter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800 pb-3">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-cyan-400" />
                  <span>Test Scenario Catalog</span>
                </h2>
                <p className="text-[11px] text-gray-400">Select any pre-configured merchant scenario to evaluate</p>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 bg-gray-950 p-1 rounded-xl border border-gray-850 text-xs">
                <button
                  onClick={() => setScenarioFilter('all')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all ${
                    scenarioFilter === 'all' ? 'bg-cyan-600 text-white shadow' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  All ({transactions.length})
                </button>
                <button
                  onClick={() => setScenarioFilter('normal')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all flex items-center gap-1 ${
                    scenarioFilter === 'normal' ? 'bg-emerald-600 text-white shadow' : 'text-emerald-400 hover:text-emerald-300'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Safe</span>
                </button>
                <button
                  onClick={() => setScenarioFilter('fraud')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all flex items-center gap-1 ${
                    scenarioFilter === 'fraud' ? 'bg-red-600 text-white shadow' : 'text-red-400 hover:text-red-300'
                  }`}
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>Fraud</span>
                </button>
              </div>
            </div>

            {/* Quick Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-500" />
              <input
                type="text"
                placeholder="Search scenarios by merchant, category, card last 4..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500 transition-colors"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-2 text-gray-400 hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Compact Scenario List */}
            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
              {filteredScenarios.length === 0 ? (
                <div className="py-12 text-center text-gray-500 text-xs">
                  No scenarios match your search query.
                </div>
              ) : (
                filteredScenarios.map((tx) => {
                  const isFraud = detectProfile(tx) === 'fraud'
                  const isSending = sendingId === tx.id

                  return (
                    <div
                      key={tx.id}
                      className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                        isFraud
                          ? 'bg-gray-950/70 hover:bg-gray-950 border-gray-850 hover:border-red-900/60'
                          : 'bg-gray-950/70 hover:bg-gray-950 border-gray-850 hover:border-emerald-900/60'
                      }`}
                    >
                      {/* Left: Category Icon & Details */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                          isFraud ? 'bg-red-950/40 border-red-800/60 text-red-300' : 'bg-gray-900 border-gray-800 text-cyan-400'
                        }`}>
                          <CategoryIcon category={tx.category} merchant={tx.merchant} className="w-4 h-4" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-xs truncate">{tx.merchant}</span>
                            <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-full border ${
                              isFraud ? 'bg-red-500/10 text-red-400 border-red-500/30' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            }`}>
                              {isFraud ? 'Anomaly' : 'Standard'}
                            </span>
                          </div>
                          <div className="text-[11px] text-gray-400 flex items-center gap-2 mt-0.5">
                            <span className="capitalize">{tx.category?.replace(/_/g, ' ')}</span>
                            <span>·</span>
                            <span>{tx.city || tx.location || 'India'}</span>
                            <span>·</span>
                            <span className="font-mono">····{tx.card_last4}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Amount & Action Button */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-black text-xs text-white tracking-tight">{formatINR(tx.amount)}</div>
                          <div className="text-[10px] text-gray-500 font-mono">{tx.hour_of_day}:00</div>
                        </div>

                        <button
                          onClick={() => handleDispatch(tx)}
                          disabled={isSending}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow ${
                            isFraud
                              ? 'bg-red-600/90 hover:bg-red-500 text-white shadow-red-950/40'
                              : 'bg-cyan-600/90 hover:bg-cyan-500 text-white shadow-cyan-950/40'
                          } disabled:bg-gray-800 disabled:text-gray-500`}
                        >
                          {isSending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <Send className="w-3 h-3" />
                              <span>Dispatch</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Persistent History & Cardholder Alerts (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 shadow-xl space-y-4">
            {/* Dual Tab Switcher */}
            <div className="flex items-center bg-gray-950 p-1 rounded-xl border border-gray-850 text-xs">
              <button
                onClick={() => setSidebarTab('history')}
                className={`flex-1 py-1.5 px-3 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
                  sidebarTab === 'history' ? 'bg-cyan-600 text-white shadow' : 'text-gray-400 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>DB History ({historyList.length})</span>
              </button>

              <button
                onClick={() => {
                  setSidebarTab('alerts')
                  setUnreadAlerts(0)
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 relative ${
                  sidebarTab === 'alerts' ? 'bg-indigo-600 text-white shadow' : 'text-gray-400 hover:text-white'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Bank Notices ({customerAlerts.length})</span>
                {unreadAlerts > 0 && (
                  <span className="w-2 h-2 rounded-full bg-red-500 absolute top-1.5 right-2 animate-ping" />
                )}
              </button>
            </div>

            {/* TAB 1: STORED TRANSACTION HISTORY */}
            {sidebarTab === 'history' && (
              <div className="space-y-3">
                {/* History Filter Pills */}
                <div className="flex items-center justify-between text-xs border-b border-gray-850 pb-2">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setHistoryFilter('all')}
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        historyFilter === 'all' ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      All
                    </button>
                    <button
                      onClick={() => setHistoryFilter('normal')}
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        historyFilter === 'normal' ? 'bg-emerald-950 text-emerald-400' : 'text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      Safe
                    </button>
                    <button
                      onClick={() => setHistoryFilter('fraud')}
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        historyFilter === 'fraud' ? 'bg-red-950 text-red-400' : 'text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      Fraud
                    </button>
                  </div>
                  <span className="text-[10px] text-gray-500 font-mono">SQLite Stored</span>
                </div>

                {filteredHistory.length === 0 ? (
                  <div className="py-12 text-center text-gray-500 text-xs space-y-1">
                    <History className="w-8 h-8 mx-auto text-gray-600 mb-2 stroke-[1.5]" />
                    <p className="font-semibold text-gray-400">No transactions recorded</p>
                    <p className="text-[11px] text-gray-600">Dispatched payments will persist here automatically.</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[570px] overflow-y-auto pr-1">
                    {filteredHistory.map((tx, idx) => {
                      const res = tx.result
                      const isFraud = res ? res.is_fraud : tx.is_fraud === 1
                      const prob = res?.fraud_probability ?? tx.fraud_probability ?? null

                      return (
                        <div
                          key={tx.id || idx}
                          onClick={() => setSelectedTxForReceipt(tx)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer hover:scale-[1.01] ${
                            isFraud
                              ? 'bg-red-950/20 border-red-900/40 hover:border-red-600'
                              : 'bg-gray-950 border-gray-850 hover:border-gray-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-bold text-white text-xs truncate">{tx.merchant || 'Charge'}</span>
                            <span className="text-white font-black text-xs font-mono">{formatINR(tx.amount)}</span>
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-gray-400 mb-2">
                            <span className="font-mono">····{tx.card_last4 || '----'}</span>
                            <span>{formatRelativeTime(tx.timestamp)}</span>
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-gray-850/80">
                            {res || tx.status === 'inference_done' ? (
                              isFraud ? (
                                <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-red-600 text-white flex items-center gap-1 shadow-sm">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  <span>FLAGGED FRAUD</span>
                                  {prob !== null && <span className="font-normal font-mono">({Math.round(prob * 100)}%)</span>}
                                </span>
                              ) : (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white flex items-center gap-1 shadow-sm">
                                  <ShieldCheck className="w-2.5 h-2.5" />
                                  <span>CLEARED SAFE</span>
                                  {prob !== null && <span className="font-normal font-mono">({Math.round((1 - prob) * 100)}%)</span>}
                                </span>
                              )
                            ) : (
                              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-900/60 text-amber-300 border border-amber-700 flex items-center gap-1 animate-pulse">
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                <span>Evaluating...</span>
                              </span>
                            )}

                            <span className="text-[10px] text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-0.5">
                              <span>Receipt</span>
                              <ChevronRight className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: BANK CUSTOMER ALERTS */}
            {sidebarTab === 'alerts' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs border-b border-gray-850 pb-2">
                  <span className="text-gray-400 font-semibold">Cardholder Security Notifications</span>
                  <span className="text-[10px] font-mono bg-indigo-900/60 text-indigo-300 px-2 py-0.5 rounded">
                    {customerAlerts.length} Sent
                  </span>
                </div>

                {customerAlerts.length === 0 ? (
                  <div className="py-12 text-center text-gray-500 text-xs space-y-1">
                    <Mail className="w-8 h-8 mx-auto text-gray-600 mb-2 stroke-[1.5]" />
                    <p className="font-semibold text-gray-400">No bank notices dispatched</p>
                    <p className="text-[11px] text-gray-600">
                      When the bank analyst issues an alert from Risk Operations Desk, it will land here in real time.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[570px] overflow-y-auto pr-1">
                    {customerAlerts.map((alert, idx) => {
                      const isFraud = Boolean(alert.result?.is_fraud)

                      return (
                        <div
                          key={alert.id || idx}
                          onClick={() => setSelectedAlert(alert)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer hover:scale-[1.01] ${
                            isFraud
                              ? 'bg-red-950/30 border-red-800/80 hover:border-red-500'
                              : 'bg-emerald-950/20 border-emerald-800/80 hover:border-emerald-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              isFraud ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
                            }`}>
                              {isFraud ? <AlertTriangle className="w-2.5 h-2.5" /> : <ShieldCheck className="w-2.5 h-2.5" />}
                              <span>{isFraud ? 'Security Alert' : 'Clearance Notice'}</span>
                            </span>
                            <span className="text-[10px] text-gray-400">{formatRelativeTime(alert.dispatchedAt)}</span>
                          </div>

                          <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                            <span className="truncate">{alert.tx?.merchant || 'Card Charge'}</span>
                            <span className="text-white font-mono">{formatINR(alert.tx?.amount || 0)}</span>
                          </div>

                          <div className="bg-gray-950 p-2 rounded-lg border border-gray-850 text-[10px] text-gray-300 font-mono line-clamp-2">
                            {alert.message}
                          </div>

                          <div className="text-[10px] text-indigo-400 font-bold flex items-center justify-end gap-1 mt-1">
                            <span>Open Notice</span>
                            <ChevronRight className="w-3 h-3" />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODALS */}
      <CustomPaymentModal
        isOpen={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onSubmit={handleDispatch}
      />

      <ReceiptModal
        tx={selectedTxForReceipt}
        onClose={() => setSelectedTxForReceipt(null)}
      />

      {selectedAlert && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
                  <Mail className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-white text-base">Bank Security Dispatch</h3>
              </div>
              <button onClick={() => setSelectedAlert(null)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-gray-950 p-4 rounded-xl border border-gray-800 text-xs text-gray-200 font-mono whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
              {selectedAlert.message}
            </div>

            <div className="flex justify-between items-center text-xs text-gray-400 pt-2 border-t border-gray-800">
              <div>Sent: {new Date(selectedAlert.dispatchedAt).toLocaleString()}</div>
              <button
                onClick={() => setSelectedAlert(null)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
              >
                Close Notice
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  )
}
