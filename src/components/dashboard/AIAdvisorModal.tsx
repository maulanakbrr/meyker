import { useState } from 'react'
import { Sparkles, TrendingUp, AlertTriangle, CheckCircle2, Lightbulb, RefreshCw } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'
import { generateAISpendingAdvice, type AISpendingAdvice } from '../../lib/aiAdvisor'
import { formatCurrency } from '../../lib/utils'
import type { Transaction, Category, RecurringTransaction, SavingsGoal } from '../../types'

interface AIAdvisorModalProps {
  isOpen: boolean
  onClose: () => void
  transactions: Transaction[]
  categories: Category[]
  recurringRules: RecurringTransaction[]
  savingsGoals: SavingsGoal[]
}

export function AIAdvisorModal({
  isOpen,
  onClose,
  transactions,
  categories,
  recurringRules,
  savingsGoals,
}: AIAdvisorModalProps) {
  const [loading, setLoading] = useState(false)
  const [advice, setAdvice] = useState<AISpendingAdvice | null>(null)
  const [errorMsg, setErrorMsg] = useState('')

  const handleAnalyze = async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const payload = { transactions, categories, recurringRules, savingsGoals }
      // Prefer server endpoint (/api/advisor) so server-side GEMINI_API_KEY is used
      let result: AISpendingAdvice | null = null
      try {
        const res = await fetch('/api/advisor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (res.ok) {
          result = await res.json()
        }
      } catch {
        // Fallback to client-side / deterministic engine if /api/advisor is unavailable
      }

      if (!result) {
        result = await generateAISpendingAdvice(payload)
      }

      setAdvice(result)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menjalankan analisis AI.')
    } finally {
      setLoading(false)
    }
  }

  const scoreColor =
    !advice
      ? 'text-indigo-400 border-indigo-500/30 bg-indigo-500/10'
      : advice.healthScore >= 80
        ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
        : advice.healthScore >= 55
          ? 'text-amber-400 border-amber-500/30 bg-amber-500/10'
          : 'text-rose-400 border-rose-500/30 bg-rose-500/10'

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl bg-gray-950 text-white border-gray-800 max-h-[88vh] overflow-y-auto space-y-4">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-white text-lg">AI Spending Advisor & Forecast</DialogTitle>
              <p className="text-xs text-gray-400">
                On-demand financial health review & 30-day cashflow projection
              </p>
            </div>
          </div>
        </DialogHeader>

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs p-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        {!advice ? (
          <div className="bg-gray-900/60 border border-gray-800 rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center mx-auto text-violet-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-white">Siap Menganalisis Keuangan Anda</h3>
              <p className="text-xs text-gray-400 max-w-sm mx-auto">
                AI akan mengevaluasi transaksi 30 hari terakhir, pemakaian anggaran, tag pengeluaran, dan aturan
                transaksi rutin Anda.
              </p>
            </div>
            <Button
              type="button"
              onClick={handleAnalyze}
              disabled={loading}
              className="bg-violet-600 hover:bg-violet-500 text-white font-semibold px-6 shadow-lg shadow-violet-600/20 gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {loading ? 'Menganalisis...' : 'Analisis Keuangan Saya'}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Health Score & Headline */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-gray-900/80 border border-gray-800 rounded-2xl p-4">
              <div
                className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${scoreColor}`}
              >
                <span className="text-xl font-extrabold leading-none">{advice.healthScore}</span>
                <span className="text-[9px] uppercase tracking-wider mt-1 font-semibold">/ 100</span>
              </div>
              <div className="space-y-1 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-violet-400">
                    {advice.healthLabel}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-gray-800 text-gray-400 border border-gray-700">
                    {advice.engine === 'GEMINI' ? 'Gemini AI' : 'Local Analytics'}
                  </span>
                </div>
                <p className="text-sm font-semibold text-white leading-snug">{advice.headline}</p>
              </div>
            </div>

            {/* 30-Day Cashflow Forecast */}
            <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                  <TrendingUp className="w-4 h-4" />
                  <span>Proyeksi Arus Kas 30 Hari</span>
                </div>
                <span
                  className={`text-sm font-bold ${
                    advice.projectedEndMonthBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {advice.projectedEndMonthBalance >= 0 ? '+' : ''}
                  {formatCurrency(advice.projectedEndMonthBalance)}
                </span>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">{advice.forecastSummary}</p>
            </div>

            {/* Anomalies / Alerts */}
            {advice.anomalies.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Perhatian & Anomali</span>
                </div>
                <ul className="space-y-1 text-xs text-amber-100/90 list-disc list-inside">
                  {advice.anomalies.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Key Observations */}
            {advice.keyObservations.length > 0 && (
              <div className="bg-gray-900/60 border border-gray-800 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Observasi Utama</span>
                </div>
                <ul className="space-y-1.5 text-xs text-gray-300 list-disc list-inside">
                  {advice.keyObservations.map((obs, idx) => (
                    <li key={idx}>{obs}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Actionable Tips */}
            {advice.actionableTips.length > 0 && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <Lightbulb className="w-4 h-4" />
                  <span>Saran Penghematan</span>
                </div>
                <ul className="space-y-1.5 text-xs text-gray-200 list-disc list-inside">
                  {advice.actionableTips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAnalyze}
                disabled={loading}
                className="bg-gray-900 border-gray-800 text-gray-300 hover:text-white text-xs gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Menganalisis...' : 'Analisis Ulang'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
