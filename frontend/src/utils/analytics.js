/**
 * Pure analytics helpers for computing transaction percentage metrics.
 */

export function pct(part, whole) {
  if (!whole || whole <= 0) return 0
  return (part / whole) * 100
}

export function formatCategoryLabel(category) {
  if (!category) return 'Uncategorized'
  return String(category)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function getTransactionCountry(tx) {
  const raw = tx?.raw_json || {}
  return String(tx?.country || raw.country || tx?.location || 'IN').toUpperCase()
}

export function isForeignTransaction(tx) {
  return getTransactionCountry(tx) !== 'IN'
}

export function getTransactionHour(tx) {
  const raw = tx?.raw_json || {}
  const explicit = tx?.hour_of_day ?? raw.hour_of_day
  if (explicit !== undefined && explicit !== null && !Number.isNaN(Number(explicit))) {
    return Number(explicit)
  }
  if (tx?.timestamp) {
    const d = new Date(tx.timestamp)
    if (!Number.isNaN(d.getTime())) return d.getUTCHours()
  }
  return 12
}

export function getTimeWindowKey(hour) {
  if (hour >= 8 && hour <= 21) return 'daytime'
  if (hour >= 22 || hour <= 5) return 'nocturnal'
  return 'early_morning'
}

export function extractNormalizedResult(item) {
  if (!item) return null
  if (item.result) {
    return {
      is_fraud: Boolean(item.result.is_fraud),
      fraud_probability:
        typeof item.result.fraud_probability === 'number'
          ? item.result.fraud_probability
          : parseFloat(item.result.fraud_probability) || 0,
    }
  }
  if (item.is_fraud !== null && item.is_fraud !== undefined) {
    return {
      is_fraud: Boolean(item.is_fraud),
      fraud_probability:
        typeof item.fraud_probability === 'number'
          ? item.fraud_probability
          : parseFloat(item.fraud_probability) || 0,
    }
  }
  return null
}

/**
 * Compute comprehensive percentage-based metrics from a list of transaction records.
 * Each item is expected to have `{ tx, result, status }`.
 */
export function computeTransactionAnalytics(items) {
  const totalCount = items.length

  let scoredCount = 0
  let fraudCount = 0
  let safeCount = 0
  let pendingCount = 0
  let errorCount = 0

  let totalAmount = 0
  let fraudAmount = 0
  let safeAmount = 0
  let pendingAmount = 0

  let probSum = 0

  const riskBands = {
    low: { key: 'low', label: 'Low Risk (0% – 30%)', count: 0, amount: 0 },
    moderate: { key: 'moderate', label: 'Moderate Risk (30% – 70%)', count: 0, amount: 0 },
    high: { key: 'high', label: 'Critical Risk (70% – 100%)', count: 0, amount: 0 },
  }

  const pipelineStages = {
    submitted: 0,
    features_ready: 0,
    inference_done: 0,
    error: 0,
  }

  const categoryMap = new Map()
  const merchantMap = new Map()
  const countryMap = new Map()

  const geoSplit = {
    domestic: { key: 'domestic', label: 'Local (IN)', count: 0, scored: 0, fraud: 0, amount: 0, fraudAmount: 0 },
    foreign: { key: 'foreign', label: 'Foreign', count: 0, scored: 0, fraud: 0, amount: 0, fraudAmount: 0 },
  }

  const timeWindows = {
    daytime: { key: 'daytime', label: 'Daytime (08:00 – 21:59)', count: 0, scored: 0, fraud: 0, amount: 0 },
    nocturnal: { key: 'nocturnal', label: 'Nocturnal (22:00 – 05:59)', count: 0, scored: 0, fraud: 0, amount: 0 },
    early_morning: { key: 'early_morning', label: 'Early Morning (06:00 – 07:59)', count: 0, scored: 0, fraud: 0, amount: 0 },
  }

  for (const entry of items) {
    const tx = entry.tx || entry
    const res = entry.result ?? extractNormalizedResult(tx)
    const status = entry.status || tx?.status || (res ? 'inference_done' : 'submitted')
    const amount = Number(tx?.amount) || 0

    totalAmount += amount

    if (status === 'error') {
      errorCount += 1
      pipelineStages.error += 1
    } else if (status === 'features_ready') {
      pipelineStages.features_ready += 1
    } else if (status === 'inference_done' || res) {
      pipelineStages.inference_done += 1
    } else {
      pipelineStages.submitted += 1
    }

    if (res) {
      scoredCount += 1
      const prob = Math.max(0, Math.min(1, Number(res.fraud_probability) || 0))
      probSum += prob

      if (res.is_fraud) {
        fraudCount += 1
        fraudAmount += amount
      } else {
        safeCount += 1
        safeAmount += amount
      }

      const probPct = prob * 100
      if (probPct < 30) {
        riskBands.low.count += 1
        riskBands.low.amount += amount
      } else if (probPct < 70) {
        riskBands.moderate.count += 1
        riskBands.moderate.amount += amount
      } else {
        riskBands.high.count += 1
        riskBands.high.amount += amount
      }
    } else if (status !== 'error') {
      pendingCount += 1
      pendingAmount += amount
    }

    // Category aggregation
    const catKey = String(tx?.category || 'uncategorized').toLowerCase()
    const catEntry = categoryMap.get(catKey) || {
      key: catKey,
      label: formatCategoryLabel(catKey),
      count: 0,
      scored: 0,
      fraud: 0,
      amount: 0,
      fraudAmount: 0,
    }
    catEntry.count += 1
    catEntry.amount += amount
    if (res) {
      catEntry.scored += 1
      if (res.is_fraud) {
        catEntry.fraud += 1
        catEntry.fraudAmount += amount
      }
    }
    categoryMap.set(catKey, catEntry)

    // Merchant aggregation
    const merchName = String(tx?.merchant || 'Unknown Merchant').trim() || 'Unknown Merchant'
    const merchEntry = merchantMap.get(merchName) || {
      merchant: merchName,
      category: catKey,
      count: 0,
      scored: 0,
      fraud: 0,
      amount: 0,
      probSum: 0,
    }
    merchEntry.count += 1
    merchEntry.amount += amount
    if (res) {
      merchEntry.scored += 1
      merchEntry.probSum += Number(res.fraud_probability) || 0
      if (res.is_fraud) merchEntry.fraud += 1
    }
    merchantMap.set(merchName, merchEntry)

    // Geo aggregation
    const country = getTransactionCountry(tx)
    const geoBucket = isForeignTransaction(tx) ? geoSplit.foreign : geoSplit.domestic
    geoBucket.count += 1
    geoBucket.amount += amount
    if (res) {
      geoBucket.scored += 1
      if (res.is_fraud) {
        geoBucket.fraud += 1
        geoBucket.fraudAmount += amount
      }
    }

    const cEntry = countryMap.get(country) || { country, count: 0, scored: 0, fraud: 0, amount: 0 }
    cEntry.count += 1
    cEntry.amount += amount
    if (res) {
      cEntry.scored += 1
      if (res.is_fraud) cEntry.fraud += 1
    }
    countryMap.set(country, cEntry)

    // Time window aggregation
    const hour = getTransactionHour(tx)
    const twKey = getTimeWindowKey(hour)
    const tw = timeWindows[twKey]
    tw.count += 1
    tw.amount += amount
    if (res) {
      tw.scored += 1
      if (res.is_fraud) tw.fraud += 1
    }
  }

  const categories = Array.from(categoryMap.values())
    .map((c) => ({
      ...c,
      sharePct: pct(c.count, totalCount),
      amountSharePct: pct(c.amount, totalAmount),
      fraudRatePct: pct(c.fraud, c.scored),
    }))
    .sort((a, b) => b.count - a.count || b.amount - a.amount)

  const merchants = Array.from(merchantMap.values())
    .map((m) => ({
      ...m,
      sharePct: pct(m.count, totalCount),
      amountSharePct: pct(m.amount, totalAmount),
      fraudRatePct: pct(m.fraud, m.scored),
      avgRiskPct: m.scored > 0 ? (m.probSum / m.scored) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count || b.fraudRatePct - a.fraudRatePct)

  const countries = Array.from(countryMap.values())
    .map((c) => ({
      ...c,
      sharePct: pct(c.count, totalCount),
      amountSharePct: pct(c.amount, totalAmount),
      fraudRatePct: pct(c.fraud, c.scored),
    }))
    .sort((a, b) => b.count - a.count)

  return {
    totalCount,
    scoredCount,
    fraudCount,
    safeCount,
    pendingCount,
    errorCount,
    totalAmount,
    fraudAmount,
    safeAmount,
    pendingAmount,
    // Percentages of scored transactions
    fraudRatePct: pct(fraudCount, scoredCount),
    safeRatePct: pct(safeCount, scoredCount),
    avgFraudProbabilityPct: scoredCount > 0 ? (probSum / scoredCount) * 100 : 0,
    // Percentages of total transactions
    fraudOfTotalPct: pct(fraudCount, totalCount),
    safeOfTotalPct: pct(safeCount, totalCount),
    pendingOfTotalPct: pct(pendingCount + errorCount, totalCount),
    completionPct: pct(scoredCount, totalCount),
    // Percentages of total INR volume
    fraudAmountPct: pct(fraudAmount, totalAmount),
    safeAmountPct: pct(safeAmount, totalAmount),
    pendingAmountPct: pct(pendingAmount, totalAmount),
    avgFraudTicket: fraudCount > 0 ? fraudAmount / fraudCount : 0,
    avgSafeTicket: safeCount > 0 ? safeAmount / safeCount : 0,
    riskBands: Object.values(riskBands).map((b) => ({
      ...b,
      pctOfScored: pct(b.count, scoredCount),
      amountPct: pct(b.amount, fraudAmount + safeAmount),
    })),
    pipelineStages: [
      { key: 'inference_done', label: 'Completed (Scored)', count: pipelineStages.inference_done, pct: pct(pipelineStages.inference_done, totalCount) },
      { key: 'features_ready', label: 'Features Ready', count: pipelineStages.features_ready, pct: pct(pipelineStages.features_ready, totalCount) },
      { key: 'submitted', label: 'Queued / Submitted', count: pipelineStages.submitted, pct: pct(pipelineStages.submitted, totalCount) },
      { key: 'error', label: 'Pipeline Error', count: pipelineStages.error, pct: pct(pipelineStages.error, totalCount) },
    ],
    geoSplit: Object.values(geoSplit).map((g) => ({
      ...g,
      sharePct: pct(g.count, totalCount),
      amountSharePct: pct(g.amount, totalAmount),
      fraudRatePct: pct(g.fraud, g.scored),
    })),
    timeWindows: Object.values(timeWindows).map((t) => ({
      ...t,
      sharePct: pct(t.count, totalCount),
      amountSharePct: pct(t.amount, totalAmount),
      fraudRatePct: pct(t.fraud, t.scored),
    })),
    categories,
    merchants,
    countries,
  }
}
