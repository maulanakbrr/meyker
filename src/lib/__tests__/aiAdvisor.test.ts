import { describe, it, expect, vi, beforeEach } from 'vitest'
import { synthesizeFinancialData, buildDeterministicAdvice, generateAISpendingAdvice } from '../aiAdvisor'
import { MOCK_CATEGORIES, MOCK_TRANSACTIONS, MOCK_RECURRING_RULES, MOCK_SAVINGS_GOALS } from '../mockData'

describe('aiAdvisor', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
  })

  it('synthesizes 30-day transactions, top categories, tags, and recurring commitments', () => {
    const synthesis = synthesizeFinancialData({
      transactions: MOCK_TRANSACTIONS,
      categories: MOCK_CATEGORIES,
      recurringRules: MOCK_RECURRING_RULES,
      savingsGoals: MOCK_SAVINGS_GOALS,
    })

    expect(synthesis.last30Days.transactionCount).toBeGreaterThan(0)
    expect(synthesis.last30Days.income).toBeGreaterThan(0)
    expect(synthesis.last30Days.expenses).toBeGreaterThan(0)
    expect(synthesis.topCategories.length).toBeGreaterThan(0)
    expect(synthesis.topTags.length).toBeGreaterThan(0)
    expect(synthesis.recurringCommitments30d.activeRuleCount).toBeGreaterThan(0)
    expect(synthesis.savingsSummary.goalCount).toBe(MOCK_SAVINGS_GOALS.length)
  })

  it('builds deterministic fallback advice with valid healthScore and forecast', () => {
    const synthesis = synthesizeFinancialData({
      transactions: MOCK_TRANSACTIONS,
      categories: MOCK_CATEGORIES,
      recurringRules: MOCK_RECURRING_RULES,
      savingsGoals: MOCK_SAVINGS_GOALS,
    })

    const advice = buildDeterministicAdvice(synthesis)
    expect(advice.healthScore).toBeGreaterThanOrEqual(15)
    expect(advice.healthScore).toBeLessThanOrEqual(98)
    expect(advice.headline.length).toBeGreaterThan(0)
    expect(advice.keyObservations.length).toBeGreaterThan(0)
    expect(advice.actionableTips.length).toBeGreaterThan(0)
    expect(advice.engine).toBe('DETERMINISTIC_FALLBACK')
  })

  it('falls back gracefully in generateAISpendingAdvice when no API key is configured', async () => {
    const origKey = process.env.GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY

    const advice = await generateAISpendingAdvice({
      transactions: MOCK_TRANSACTIONS,
      categories: MOCK_CATEGORIES,
      recurringRules: MOCK_RECURRING_RULES,
      savingsGoals: MOCK_SAVINGS_GOALS,
    })

    if (origKey !== undefined) {
      process.env.GEMINI_API_KEY = origKey
    }

    expect(advice.healthScore).toBeGreaterThan(0)
    expect(advice.engine).toBe('DETERMINISTIC_FALLBACK')
  })
})
