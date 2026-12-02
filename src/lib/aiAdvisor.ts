import { GoogleGenAI } from '@google/genai'
import type { Transaction, Category, RecurringTransaction, SavingsGoal } from '../types'
import { calculateCategoryBudgets } from './dashboardUtils'
import { getDateRangeForPreset } from './dateUtils'

export interface FinancialSynthesis {
  periodDays: number
  last30Days: {
    income: number
    expenses: number
    netCashflow: number
    transactionCount: number
  }
  previous30Days: {
    income: number
    expenses: number
  }
  expenseChangePercent: number
  topCategories: Array<{ name: string; amount: number; sharePercent: number }>
  topTags: Array<{ tag: string; amount: number; count: number }>
  budgetAlerts: Array<{ categoryName: string; spent: number; limit: number; percentage: number; status: string }>
  recurringCommitments30d: {
    expectedIncome: number
    expectedExpenses: number
    activeRuleCount: number
  }
  savingsSummary: {
    totalSaved: number
    totalTarget: number
    goalCount: number
  }
}

export interface AISpendingAdvice {
  healthScore: number
  healthLabel: 'Excellent' | 'Good' | 'Fair' | 'Needs Attention'
  headline: string
  keyObservations: string[]
  anomalies: string[]
  actionableTips: string[]
  projectedEndMonthBalance: number
  forecastSummary: string
  generatedAt: string
  engine: 'GEMINI' | 'DETERMINISTIC_FALLBACK'
}

const MODELS_TO_TRY = [
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-1.5-flash',
  'gemini-1.5-flash-8b',
]

function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

/**
 * Aggregate 30-90 days of user transactions, budgets, recurring rules, and savings goals
 * into a compact summary for Gemini AI analysis.
 */
export function synthesizeFinancialData(input: {
  transactions: Transaction[]
  categories: Category[]
  recurringRules: RecurringTransaction[]
  savingsGoals: SavingsGoal[]
}): FinancialSynthesis {
  const now = Date.now()
  const dayMs = 86400000
  const thirtyDaysAgo = now - 30 * dayMs
  const sixtyDaysAgo = now - 60 * dayMs

  const last30Tx = input.transactions.filter((t) => {
    const ts = new Date(t.transactionDate).getTime()
    return ts >= thirtyDaysAgo && ts <= now + dayMs
  })

  const prev30Tx = input.transactions.filter((t) => {
    const ts = new Date(t.transactionDate).getTime()
    return ts >= sixtyDaysAgo && ts < thirtyDaysAgo
  })

  const last30Income = last30Tx.filter((t) => t.type === 'INCOME').reduce((s, t) => s + Number(t.amount), 0)
  const last30Expenses = last30Tx.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + Number(t.amount), 0)
  const prev30Income = prev30Tx.filter((t) => t.type === 'INCOME').reduce((s, t) => s + Number(t.amount), 0)
  const prev30Expenses = prev30Tx.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + Number(t.amount), 0)

  const expenseChangePercent =
    prev30Expenses > 0 ? Math.round(((last30Expenses - prev30Expenses) / prev30Expenses) * 100) : 0

  // Top spending categories in last 30 days
  const catTotals: Record<string, number> = {}
  last30Tx
    .filter((t) => t.type === 'EXPENSE')
    .forEach((t) => {
      const catName =
        t.category?.name ||
        input.categories.find((c) => c.id === t.categoryId)?.name ||
        'Miscellaneous'
      catTotals[catName] = (catTotals[catName] || 0) + Number(t.amount)
    })

  const topCategories = Object.entries(catTotals)
    .map(([name, amount]) => ({
      name,
      amount,
      sharePercent: last30Expenses > 0 ? Math.round((amount / last30Expenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)

  // Top tags in last 30 days
  const tagMap: Record<string, { amount: number; count: number }> = {}
  last30Tx
    .filter((t) => t.type === 'EXPENSE' && Array.isArray(t.tags))
    .forEach((t) => {
      t.tags!.forEach((rawTag) => {
        const tag = rawTag.trim().toLowerCase()
        if (!tag) return
        if (!tagMap[tag]) tagMap[tag] = { amount: 0, count: 0 }
        tagMap[tag].amount += Number(t.amount)
        tagMap[tag].count += 1
      })
    })

  const topTags = Object.entries(tagMap)
    .map(([tag, info]) => ({ tag, amount: info.amount, count: info.count }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)

  // Current month budget alerts
  const thisMonthRange = getDateRangeForPreset('THIS_MONTH')
  const budgets = calculateCategoryBudgets(input.transactions, thisMonthRange, input.categories)
  const budgetAlerts = budgets
    .filter((b) => b.status === 'CAUTION' || b.status === 'EXCEEDED')
    .map((b) => ({
      categoryName: b.categoryName,
      spent: b.spent,
      limit: b.limit,
      percentage: Math.round(b.percentage),
      status: b.status,
    }))

  // 30-day recurring commitments
  const activeRules = input.recurringRules.filter((r) => r.isActive)
  const monthlyMultiplier = (freq: string) => {
    switch (freq) {
      case 'DAILY':
        return 30
      case 'WEEKLY':
        return 4
      case 'MONTHLY':
        return 1
      case 'YEARLY':
        return 1 / 12
      default:
        return 1
    }
  }

  const expectedRecurringIncome = Math.round(
    activeRules
      .filter((r) => r.type === 'INCOME')
      .reduce((s, r) => s + Number(r.amount) * monthlyMultiplier(r.frequency), 0)
  )
  const expectedRecurringExpenses = Math.round(
    activeRules
      .filter((r) => r.type === 'EXPENSE')
      .reduce((s, r) => s + Number(r.amount) * monthlyMultiplier(r.frequency), 0)
  )

  const totalSaved = input.savingsGoals.reduce((s, g) => s + Number(g.currentAmount), 0)
  const totalTarget = input.savingsGoals.reduce((s, g) => s + Number(g.targetAmount), 0)

  return {
    periodDays: 30,
    last30Days: {
      income: last30Income,
      expenses: last30Expenses,
      netCashflow: last30Income - last30Expenses,
      transactionCount: last30Tx.length,
    },
    previous30Days: {
      income: prev30Income,
      expenses: prev30Expenses,
    },
    expenseChangePercent,
    topCategories,
    topTags,
    budgetAlerts,
    recurringCommitments30d: {
      expectedIncome: expectedRecurringIncome,
      expectedExpenses: expectedRecurringExpenses,
      activeRuleCount: activeRules.length,
    },
    savingsSummary: {
      totalSaved,
      totalTarget,
      goalCount: input.savingsGoals.length,
    },
  }
}

export function buildDeterministicAdvice(synthesis: FinancialSynthesis): AISpendingAdvice {
  const { last30Days, expenseChangePercent, topCategories, topTags, budgetAlerts, recurringCommitments30d } =
    synthesis

  let score = 70
  if (last30Days.income > 0) {
    const savingsRate = (last30Days.income - last30Days.expenses) / last30Days.income
    if (savingsRate >= 0.3) score += 20
    else if (savingsRate >= 0.15) score += 10
    else if (savingsRate < 0) score -= 20
  } else if (last30Days.expenses > 0) {
    score -= 15
  }

  const exceededCount = budgetAlerts.filter((b) => b.status === 'EXCEEDED').length
  score -= exceededCount * 10
  if (expenseChangePercent > 25) score -= 10
  score = Math.max(15, Math.min(98, score))

  const healthLabel: AISpendingAdvice['healthLabel'] =
    score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 50 ? 'Fair' : 'Needs Attention'

  const observations: string[] = []
  if (last30Days.transactionCount === 0) {
    observations.push('Belum ada transaksi yang tercatat dalam 30 hari terakhir.')
  } else {
    observations.push(
      `Arus kas bersih 30 hari terakhir sebesar ${formatIDR(last30Days.netCashflow)} (${last30Days.transactionCount} transaksi).`
    )
  }

  if (topCategories.length > 0) {
    const top = topCategories[0]
    observations.push(
      `Kategori pengeluaran terbesar adalah ${top.name} sebesar ${formatIDR(top.amount)} (${top.sharePercent}% dari total belanja).`
    )
  }

  if (topTags.length > 0) {
    const topT = topTags[0]
    observations.push(`Tag dengan pengeluaran tertinggi adalah #${topT.tag} (${formatIDR(topT.amount)}).`)
  }

  const anomalies: string[] = []
  if (expenseChangePercent >= 20) {
    anomalies.push(`Pengeluaran naik ${expenseChangePercent}% dibanding 30 hari sebelumnya.`)
  }
  budgetAlerts.forEach((b) => {
    anomalies.push(
      b.status === 'EXCEEDED'
        ? `Anggaran ${b.categoryName} melebihi batas (${b.percentage}% dari ${formatIDR(b.limit)}).`
        : `Anggaran ${b.categoryName} hampir habis (${b.percentage}% terpakai).`
    )
  })

  const actionableTips: string[] = []
  if (topCategories.length > 0) {
    actionableTips.push(
      `Pertimbangkan membatasi pengeluaran di kategori ${topCategories[0].name} sebesar 10–15% bulan depan untuk menambah tabungan.`
    )
  }
  if (budgetAlerts.length > 0) {
    actionableTips.push(`Fokus kendalikan belanja pada kategori ${budgetAlerts[0].categoryName} hingga akhir bulan.`)
  } else {
    actionableTips.push('Atur batas anggaran kategori di menu Category Budgets agar pengeluaran tetap terkontrol.')
  }
  if (recurringCommitments30d.activeRuleCount > 0) {
    actionableTips.push(
      `Evaluasi ${recurringCommitments30d.activeRuleCount} langganan/tagihan rutin senilai ${formatIDR(recurringCommitments30d.expectedExpenses)}/bulan.`
    )
  }

  const projectedNet =
    last30Days.netCashflow !== 0
      ? Math.round((last30Days.netCashflow + (recurringCommitments30d.expectedIncome - recurringCommitments30d.expectedExpenses)) / 2)
      : recurringCommitments30d.expectedIncome - recurringCommitments30d.expectedExpenses

  return {
    healthScore: score,
    healthLabel,
    headline:
      last30Days.netCashflow >= 0
        ? 'Arus kas Anda berada di jalur positif bulan ini.'
        : 'Pengeluaran 30 hari terakhir melebihi pemasukan—saatnya pengetatan anggaran.',
    keyObservations: observations,
    anomalies,
    actionableTips,
    projectedEndMonthBalance: projectedNet,
    forecastSummary: `Berdasarkan pola 30 hari terakhir dan komitmen rutin, proyeksi arus kas bersih 30 hari ke depan adalah ${formatIDR(projectedNet)}.`,
    generatedAt: new Date().toISOString(),
    engine: 'DETERMINISTIC_FALLBACK',
  }
}

export async function generateAISpendingAdvice(input: {
  transactions: Transaction[]
  categories: Category[]
  recurringRules: RecurringTransaction[]
  savingsGoals: SavingsGoal[]
}): Promise<AISpendingAdvice> {
  const synthesis = synthesizeFinancialData(input)

  const apiKey =
    (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_GEMINI_API_KEY : '') ||
    (typeof process !== 'undefined' && process.env ? process.env.GEMINI_API_KEY : '')

  if (!apiKey) {
    return buildDeterministicAdvice(synthesis)
  }

  const prompt = `You are Meyker AI, an insightful Indonesian personal financial advisor.
Analyze the following aggregated 30-day financial summary (amounts in IDR):
${JSON.stringify(synthesis, null, 2)}

Return ONLY a valid JSON object matching this exact schema (write all text fields in concise, natural Indonesian):
{
  "healthScore": number (integer 1-100),
  "healthLabel": "Excellent" | "Good" | "Fair" | "Needs Attention",
  "headline": string (1 punchy sentence summarizing financial condition),
  "keyObservations": string[] (2-3 concise bullet points referencing actual categories, tags, or amounts),
  "anomalies": string[] (0-3 alerts about budget overruns or spending spikes, empty array if none),
  "actionableTips": string[] (2-3 concrete, realistic savings tips based on the data),
  "projectedEndMonthBalance": number (estimated 30-day net cashflow projection in IDR),
  "forecastSummary": string (1-2 sentences explaining the 30-day cashflow forecast)
}

Do not include markdown fences or extra commentary outside the JSON.`

  const ai = new GoogleGenAI({ apiKey })

  for (const modelName of MODELS_TO_TRY) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      })

      const raw = (response.text || '').replace(/```json/gi, '').replace(/```/g, '').trim()
      const parsed = JSON.parse(raw)

      const score = Math.max(1, Math.min(100, Number(parsed.healthScore) || 70))
      const validLabels = ['Excellent', 'Good', 'Fair', 'Needs Attention']
      const healthLabel = validLabels.includes(parsed.healthLabel)
        ? parsed.healthLabel
        : score >= 85
          ? 'Excellent'
          : score >= 70
            ? 'Good'
            : score >= 50
              ? 'Fair'
              : 'Needs Attention'

      return {
        healthScore: score,
        healthLabel,
        headline: String(parsed.headline || 'Analisis keuangan Anda siap.'),
        keyObservations: Array.isArray(parsed.keyObservations) ? parsed.keyObservations.map(String) : [],
        anomalies: Array.isArray(parsed.anomalies) ? parsed.anomalies.map(String) : [],
        actionableTips: Array.isArray(parsed.actionableTips) ? parsed.actionableTips.map(String) : [],
        projectedEndMonthBalance: Number(parsed.projectedEndMonthBalance) || 0,
        forecastSummary: String(parsed.forecastSummary || ''),
        generatedAt: new Date().toISOString(),
        engine: 'GEMINI',
      }
    } catch (err: any) {
      console.warn(`[AI Advisor] Model ${modelName} failed:`, err?.message || err)
    }
  }

  return buildDeterministicAdvice(synthesis)
}
