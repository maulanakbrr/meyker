import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { AIAdvisorModal } from '../AIAdvisorModal'
import { MOCK_CATEGORIES, MOCK_TRANSACTIONS, MOCK_RECURRING_RULES, MOCK_SAVINGS_GOALS } from '../../../lib/mockData'

describe('AIAdvisorModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders on-demand trigger button when open and displays advice after clicking', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        healthScore: 86,
        healthLabel: 'Excellent',
        headline: 'Keuangan Anda sangat sehat bulan ini.',
        keyObservations: ['Pemasukan melebihi pengeluaran.'],
        anomalies: [],
        actionableTips: ['Pertahankan rasio tabungan Anda.'],
        projectedEndMonthBalance: 12000000,
        forecastSummary: 'Arus kas diproyeksikan tetap positif.',
        generatedAt: new Date().toISOString(),
        engine: 'GEMINI',
      }),
    } as Response)

    render(
      <AIAdvisorModal
        isOpen={true}
        onClose={vi.fn()}
        transactions={MOCK_TRANSACTIONS}
        categories={MOCK_CATEGORIES}
        recurringRules={MOCK_RECURRING_RULES}
        savingsGoals={MOCK_SAVINGS_GOALS}
      />
    )

    const analyzeBtn = screen.getByRole('button', { name: /analisis keuangan saya/i })
    expect(analyzeBtn).toBeInTheDocument()

    fireEvent.click(analyzeBtn)

    await waitFor(() => {
      expect(screen.getByText('86')).toBeInTheDocument()
      expect(screen.getByText('Keuangan Anda sangat sehat bulan ini.')).toBeInTheDocument()
      expect(screen.getByText('Pertahankan rasio tabungan Anda.')).toBeInTheDocument()
    })
  })
})
