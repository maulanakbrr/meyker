import { Bot, InlineKeyboard, type Context } from 'grammy'
import { serviceRoleSupabase } from './serviceRoleSupabase'
import { parseTelegramText, formatTelegramTransactionReply, formatTelegramCurrency } from './telegramParser'
import { processReceiptImageWithGemini } from './geminiOcr'
import { generateAISpendingAdvice } from './aiAdvisor'
import { calculateDashboardStats, calculateCategoryBudgets } from './dashboardUtils'
import { getDateRangeForPreset, type DatePreset } from './dateUtils'
import { DEFAULT_CATEGORIES } from '../db/schema'
import type { Transaction, Category, PaymentMethod, RecurringTransaction, SavingsGoal } from '../types'

export interface PendingReceiptDraft {
  id: string
  userId: string
  amount: number
  type: 'INCOME' | 'EXPENSE'
  categoryId: string | null
  categoryName: string
  paymentMethod: PaymentMethod
  note: string
  tags: string[]
  engineNotice?: string
  createdAt: number
}

const pendingReceipts = new Map<string, PendingReceiptDraft>()
const DRAFT_TTL_MS = 15 * 60 * 1000

function cleanupExpiredDrafts() {
  const now = Date.now()
  for (const [key, draft] of pendingReceipts.entries()) {
    if (now - draft.createdAt > DRAFT_TTL_MS) {
      pendingReceipts.delete(key)
    }
  }
}

function getBotToken(): string {
  if (typeof process !== 'undefined' && process.env?.TELEGRAM_BOT_TOKEN) {
    return process.env.TELEGRAM_BOT_TOKEN
  }
  return ''
}

async function getLinkedUser(chatId: string): Promise<{ id: string; full_name?: string; email?: string } | null> {
  const { data, error } = await serviceRoleSupabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('telegram_chat_id', chatId)
    .maybeSingle()

  if (error) {
    console.error('[Telegram Bot] Error looking up user by chat_id:', error)
  }
  return data || null
}

async function matchCategory(
  userId: string,
  hint: string | undefined,
  type: 'INCOME' | 'EXPENSE'
): Promise<{ id: string | null; name: string }> {
  const { data: userCats } = await serviceRoleSupabase
    .from('categories')
    .select('id, name, type, is_default')
    .or(`user_id.eq.${userId},user_id.is.null`)
    .eq('type', type)

  const fallbackName = type === 'INCOME' ? 'Other Income' : 'Miscellaneous'
  if (!userCats || userCats.length === 0) {
    return { id: null, name: fallbackName }
  }

  if (hint) {
    const lowerHint = hint.toLowerCase()
    const matched = userCats.find(
      (c: any) => c.name.toLowerCase().includes(lowerHint) || lowerHint.includes(c.name.toLowerCase())
    )
    if (matched) return { id: matched.id, name: matched.name }
  }

  const defaultMisc = userCats.find(
    (c: any) => c.name.toLowerCase().includes('misc') || c.name.toLowerCase().includes('other')
  )
  if (defaultMisc) return { id: defaultMisc.id, name: defaultMisc.name }

  const fallbackDefault = DEFAULT_CATEGORIES.find((c) => c.type === type)
  return { id: userCats[0].id, name: userCats[0].name || fallbackDefault?.name || fallbackName }
}

async function fetchUserTransactionsAndCategories(userId: string): Promise<{
  transactions: Transaction[]
  categories: Category[]
}> {
  const [{ data: catData }, { data: txData }] = await Promise.all([
    serviceRoleSupabase
      .from('categories')
      .select('*')
      .or(`user_id.eq.${userId},user_id.is.null`),
    serviceRoleSupabase
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('transaction_date', { ascending: false }),
  ])

  const categories: Category[] = (catData || []).map((c: any) => ({
    id: c.id,
    userId: c.user_id,
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
    isDefault: c.is_default,
    monthlyBudget: c.monthly_budget ? Number(c.monthly_budget) : null,
  }))

  const transactions: Transaction[] = (txData || []).map((t: any) => ({
    id: t.id,
    userId: t.user_id,
    categoryId: t.category_id,
    amount: Number(t.amount),
    type: t.type,
    transactionDate: t.transaction_date,
    paymentMethod: t.payment_method,
    note: t.note,
    tags: Array.isArray(t.tags) ? t.tags : [],
    source: t.source,
    category: categories.find((c) => c.id === t.category_id) || null,
  }))

  return { transactions, categories }
}

const SALDO_PERIOD_LABELS: Record<DatePreset, string> = {
  TODAY: 'Hari Ini',
  YESTERDAY: 'Kemarin',
  THIS_WEEK: 'Minggu Ini',
  THIS_MONTH: 'Bulan Ini',
  LAST_MONTH: 'Bulan Lalu',
  LAST_3_MONTHS: '3 Bulan Terakhir',
  THIS_YEAR: 'Tahun Ini',
  LAST_YEAR: 'Tahun Lalu',
  ALL_TIME: 'Keseluruhan',
  CUSTOM: 'Custom',
}

export function parseSaldoPeriodArg(rawArg: string): DatePreset {
  const normalized = rawArg.trim().toLowerCase().replace(/[\s_-]+/g, '')
  if (!normalized || ['bulan', 'bulanini', 'month', 'thismonth'].includes(normalized)) {
    return 'THIS_MONTH'
  }
  if (['hari', 'hariini', 'today'].includes(normalized)) {
    return 'TODAY'
  }
  if (['minggu', 'mingguini', 'week', 'thisweek'].includes(normalized)) {
    return 'THIS_WEEK'
  }
  if (['bulanlalu', 'lastmonth'].includes(normalized)) {
    return 'LAST_MONTH'
  }
  if (['3bulan', '3bln', '3months', 'last3months'].includes(normalized)) {
    return 'LAST_3_MONTHS'
  }
  if (['tahun', 'tahunini', 'year', 'thisyear'].includes(normalized)) {
    return 'THIS_YEAR'
  }
  if (['tahunlalu', 'lastyear'].includes(normalized)) {
    return 'LAST_YEAR'
  }
  if (['semua', 'all', 'alltime'].includes(normalized)) {
    return 'ALL_TIME'
  }
  return 'THIS_MONTH'
}

function buildSaldoKeyboard(activePreset: DatePreset): InlineKeyboard {
  const label = (preset: DatePreset, text: string) => (activePreset === preset ? `✓ ${text}` : text)
  return new InlineKeyboard()
    .text(label('THIS_MONTH', 'Bulan Ini'), 'saldo_period:THIS_MONTH')
    .text(label('LAST_3_MONTHS', '3 Bulan'), 'saldo_period:LAST_3_MONTHS')
    .row()
    .text(label('THIS_YEAR', 'Tahun Ini'), 'saldo_period:THIS_YEAR')
    .text(label('ALL_TIME', 'Semua'), 'saldo_period:ALL_TIME')
}

function formatSaldoMessage(
  preset: DatePreset,
  stats: { totalIncome: number; totalExpenses: number; totalBalance: number }
): string {
  const periodLabel = SALDO_PERIOD_LABELS[preset] || 'Bulan Ini'
  return [
    `💰 *Ringkasan Saldo (${periodLabel})*`,
    '',
    `🟢 *Pemasukan:* ${formatTelegramCurrency(stats.totalIncome)}`,
    `🔴 *Pengeluaran:* ${formatTelegramCurrency(stats.totalExpenses)}`,
    `💎 *Saldo Bersih:* ${formatTelegramCurrency(stats.totalBalance)}`,
  ].join('\n')
}

function buildReceiptKeyboard(draftId: string): InlineKeyboard {
  return new InlineKeyboard()
    .text('✅ Simpan', `receipt_save:${draftId}`)
    .text('🔄 Ubah Tipe', `receipt_toggle:${draftId}`)
    .row()
    .text('❌ Batalkan', `receipt_cancel:${draftId}`)
}

function formatReceiptPreview(draft: PendingReceiptDraft): string {
  const emoji = draft.type === 'INCOME' ? '🟢' : '🔴'
  const lines = [
    `🧾 *Preview Struk OCR*`,
    '',
    `${emoji} *Tipe:* ${draft.type}`,
    `💰 *Nominal:* ${formatTelegramCurrency(draft.amount)}`,
    `🏷️ *Kategori:* ${draft.categoryName}`,
    `💳 *Metode:* ${draft.paymentMethod.replace('_', ' ')}`,
    `📝 *Catatan:* ${draft.note}`,
  ]
  if (draft.engineNotice) {
    lines.push('', `⚠️ _${draft.engineNotice}_`)
  }
  lines.push('', 'Konfirmasi untuk menyimpan transaksi ini:')
  return lines.join('\n')
}

export function createTelegramBot(token: string): Bot {
  const bot = new Bot(token)

  // /start and deep-link pairing (/start bind_<userId>)
  bot.command('start', async (ctx: Context) => {
    const chatId = String(ctx.chat?.id || '')
    const payload = typeof ctx.match === 'string' ? ctx.match.trim() : ''

    if (payload.startsWith('bind_')) {
      const userId = payload.slice(5).trim()
      if (!userId) {
        await ctx.reply('❌ Token pairing tidak valid. Silakan ulangi dari Dashboard Meyker.')
        return
      }

      const { data: updated, error } = await serviceRoleSupabase
        .from('profiles')
        .update({
          telegram_chat_id: chatId,
          telegram_username: ctx.from?.username || null,
        })
        .eq('id', userId)
        .select('id, full_name, email')
        .maybeSingle()

      if (error || !updated) {
        console.error('[Telegram Bot] Pairing error:', error)
        await ctx.reply('❌ Gagal menghubungkan akun Meyker. Pastikan akun Anda terdaftar dan coba lagi.')
        return
      }

      const name = updated.full_name || updated.email || 'Pengguna Meyker'
      await ctx.reply(
        [
          `✅ *Akun Telegram Berhasil Terhubung!*`,
          '',
          `Halo *${name}*! Sekarang Anda dapat mencatat transaksi langsung dari chat ini.`,
          '',
          `💡 *Contoh Penggunaan:*`,
          `• \`50k kopi susu #nongkrong\``,
          `• \`1.5jt gaji freelance #income #client\``,
          `• Kirim foto struk/nota untuk scan otomatis dengan Gemini OCR`,
          '',
          `📌 *Perintah Tersedia:*`,
          `/saldo — Ringkasan saldo (bisa: \`/saldo 3bulan\`, \`/saldo tahun\`, \`/saldo semua\`)`,
          `/budget — Cek status anggaran per kategori`,
          `/rekap — Rekap transaksi 7 hari terakhir`,
          `/advisor — Analisis AI & proyeksi arus kas 30 hari`,
          `/batal — Hapus transaksi terakhir`,
        ].join('\n'),
        { parse_mode: 'Markdown' }
      )
      return
    }

    const existing = await getLinkedUser(chatId)
    if (existing) {
      await ctx.reply(
        `👋 Halo *${existing.full_name || existing.email}*! Akun Telegram Anda sudah terhubung dengan Meyker.\n\nKirim pesan transaksi (mis. \`50k makan siang #food\`), foto struk, atau gunakan /saldo, /budget, /rekap, /batal.`,
        { parse_mode: 'Markdown' }
      )
    } else {
      await ctx.reply(
        `👋 Selamat datang di *Meyker Bot*!\n\nAkun Telegram Anda belum terhubung. Silakan buka *Dashboard Meyker → More → Telegram Bot* lalu klik tombol *"Hubungkan Telegram"* untuk pairing otomatis.`,
        { parse_mode: 'Markdown' }
      )
    }
  })

  // /saldo command with optional period sub-command & inline keyboard
  bot.command('saldo', async (ctx: Context) => {
    const user = await getLinkedUser(String(ctx.chat?.id || ''))
    if (!user) {
      await ctx.reply('⚠️ Akun belum terhubung. Hubungkan lewat Dashboard Meyker → More → Telegram Bot.')
      return
    }

    const rawArg = typeof ctx.match === 'string' ? ctx.match : ''
    const preset = parseSaldoPeriodArg(rawArg)
    const { transactions } = await fetchUserTransactionsAndCategories(user.id)
    const range = getDateRangeForPreset(preset)
    const stats = calculateDashboardStats(transactions, range)

    await ctx.reply(formatSaldoMessage(preset, stats), {
      parse_mode: 'Markdown',
      reply_markup: buildSaldoKeyboard(preset),
    })
  })

  // /budget command
  bot.command('budget', async (ctx: Context) => {
    const user = await getLinkedUser(String(ctx.chat?.id || ''))
    if (!user) {
      await ctx.reply('⚠️ Akun belum terhubung. Hubungkan lewat Dashboard Meyker → More → Telegram Bot.')
      return
    }

    const { transactions, categories } = await fetchUserTransactionsAndCategories(user.id)
    const range = getDateRangeForPreset('THIS_MONTH')
    const budgets = calculateCategoryBudgets(transactions, range, categories)

    if (budgets.length === 0) {
      await ctx.reply('📊 Anda belum mengatur batas anggaran kategori. Atur melalui Dashboard Meyker → More → Category Budgets.')
      return
    }

    const lines = [`📊 *Status Anggaran Kategori (Bulan Ini)*`, '']
    for (const b of budgets) {
      const icon = b.status === 'EXCEEDED' ? '🚨' : b.status === 'CAUTION' ? '⚠️' : '✅'
      lines.push(
        `${icon} *${b.categoryName}*: ${formatTelegramCurrency(b.spent)} / ${formatTelegramCurrency(b.limit)} (${Math.round(b.percentage)}%)`
      )
    }

    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown' })
  })

  // /rekap command
  bot.command('rekap', async (ctx: Context) => {
    const user = await getLinkedUser(String(ctx.chat?.id || ''))
    if (!user) {
      await ctx.reply('⚠️ Akun belum terhubung. Hubungkan lewat Dashboard Meyker → More → Telegram Bot.')
      return
    }

    const { transactions } = await fetchUserTransactionsAndCategories(user.id)
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000)
    const recent = transactions.filter((t) => new Date(t.transactionDate) >= sevenDaysAgo)

    const totalIn = recent.filter((t) => t.type === 'INCOME').reduce((sum, t) => sum + t.amount, 0)
    const totalOut = recent.filter((t) => t.type === 'EXPENSE').reduce((sum, t) => sum + t.amount, 0)

    const lines = [
      `📅 *Rekap 7 Hari Terakhir* (${recent.length} transaksi)`,
      '',
      `🟢 *Pemasukan:* ${formatTelegramCurrency(totalIn)}`,
      `🔴 *Pengeluaran:* ${formatTelegramCurrency(totalOut)}`,
    ]

    if (recent.length > 0) {
      lines.push('', '*Transaksi Terbaru:*')
      for (const tx of recent.slice(0, 5)) {
        const sign = tx.type === 'INCOME' ? '+' : '-'
        lines.push(`• ${sign}${formatTelegramCurrency(tx.amount)} — ${tx.note || tx.category?.name || 'Transaksi'}`)
      }
    }

    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown' })
  })

  // /batal command - undo last transaction
  bot.command('batal', async (ctx: Context) => {
    const user = await getLinkedUser(String(ctx.chat?.id || ''))
    if (!user) {
      await ctx.reply('⚠️ Akun belum terhubung. Hubungkan lewat Dashboard Meyker → More → Telegram Bot.')
      return
    }

    const { data: latestTx } = await serviceRoleSupabase
      .from('transactions')
      .select('id, amount, type, note')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!latestTx) {
      await ctx.reply('ℹ️ Tidak ada transaksi yang dapat dibatalkan.')
      return
    }

    const { error } = await serviceRoleSupabase.from('transactions').delete().eq('id', latestTx.id)
    if (error) {
      await ctx.reply('❌ Gagal membatalkan transaksi terakhir.')
      return
    }

    await ctx.reply(
      `🗑️ Transaksi terakhir berhasil dibatalkan:\n• *${latestTx.note || latestTx.type}* (${formatTelegramCurrency(Number(latestTx.amount))})`,
      { parse_mode: 'Markdown' }
    )
  })

  // /advisor command - on-demand AI Spending Advisor & Cashflow Forecast
  bot.command('advisor', async (ctx: Context) => {
    const user = await getLinkedUser(String(ctx.chat?.id || ''))
    if (!user) {
      await ctx.reply('⚠️ Akun belum terhubung. Hubungkan lewat Dashboard Meyker → More → Telegram Bot.')
      return
    }

    await ctx.reply('🧠 Menganalisis data keuangan Anda dengan AI Advisor...')

    const [{ transactions, categories }, { data: recData }, { data: goalData }] = await Promise.all([
      fetchUserTransactionsAndCategories(user.id),
      serviceRoleSupabase.from('recurring_transactions').select('*').eq('user_id', user.id),
      serviceRoleSupabase.from('savings_goals').select('*').eq('user_id', user.id),
    ])

    const recurringRules: RecurringTransaction[] = (recData || []).map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      title: r.title,
      amount: Number(r.amount),
      type: r.type,
      categoryId: r.category_id,
      paymentMethod: r.payment_method,
      frequency: r.frequency,
      startDate: r.start_date,
      nextDueDate: r.next_due_date,
      isActive: r.is_active,
    }))

    const savingsGoals: SavingsGoal[] = (goalData || []).map((g: any) => ({
      id: g.id,
      userId: g.user_id,
      name: g.name,
      targetAmount: Number(g.target_amount),
      currentAmount: Number(g.current_amount),
      color: g.color,
      icon: g.icon,
      targetDate: g.target_date,
    }))

    const advice = await generateAISpendingAdvice({
      transactions,
      categories,
      recurringRules,
      savingsGoals,
    })

    const scoreEmoji = advice.healthScore >= 80 ? '🟢' : advice.healthScore >= 55 ? '🟡' : '🔴'
    const forecastSign = advice.projectedEndMonthBalance >= 0 ? '+' : ''

    const lines = [
      `✨ *Meyker AI Financial Advisor*`,
      '',
      `${scoreEmoji} *Health Score:* ${advice.healthScore}/100 (${advice.healthLabel})`,
      `📌 *Ringkasan:* ${advice.headline}`,
      '',
      `📈 *Proyeksi 30 Hari:* ${forecastSign}${formatTelegramCurrency(advice.projectedEndMonthBalance)}`,
      advice.forecastSummary ? `_${advice.forecastSummary}_` : '',
    ]

    if (advice.anomalies.length > 0) {
      lines.push('', '⚠️ *Perhatian & Anomali:*')
      advice.anomalies.forEach((a) => lines.push(`• ${a}`))
    }

    if (advice.actionableTips.length > 0) {
      lines.push('', '💡 *Saran Penghematan:*')
      advice.actionableTips.forEach((t) => lines.push(`• ${t}`))
    }

    lines.push('', `_Engine: ${advice.engine === 'GEMINI' ? 'Google Gemini AI' : 'Local Analytics'}_`)

    await ctx.reply(lines.filter(Boolean).join('\n'), { parse_mode: 'Markdown' })
  })

  // Photo Receipt OCR with Inline Keyboard Confirmation
  bot.on('message:photo', async (ctx: Context) => {
    const chatId = String(ctx.chat?.id || '')
    const user = await getLinkedUser(chatId)
    if (!user) {
      await ctx.reply('⚠️ Akun belum terhubung. Silakan hubungkan lewat Dashboard Meyker → More → Telegram Bot.')
      return
    }

    const photos = ctx.message?.photo
    if (!photos || photos.length === 0) return

    try {
      await ctx.reply('🔍 Memindai struk dengan Gemini Vision OCR...')
      const largestPhoto = photos[photos.length - 1]
      const file = await ctx.api.getFile(largestPhoto.file_id)
      const fileUrl = `https://api.telegram.org/file/bot${token}/${file.file_path}`

      const imgRes = await fetch(fileUrl)
      const arrayBuffer = await imgRes.arrayBuffer()
      const imageBuffer = Buffer.from(arrayBuffer)
      const mimeType = imgRes.headers.get('content-type') || 'image/jpeg'

      const ocrResult = await processReceiptImageWithGemini(imageBuffer, mimeType)
      const matchedCat = await matchCategory(user.id, ocrResult.categoryHint, ocrResult.type)

      cleanupExpiredDrafts()
      const draftId = Math.random().toString(36).slice(2, 10)
      const draft: PendingReceiptDraft = {
        id: draftId,
        userId: user.id,
        amount: ocrResult.amount,
        type: ocrResult.type,
        categoryId: matchedCat.id,
        categoryName: matchedCat.name,
        paymentMethod: ocrResult.paymentMethod,
        note: ocrResult.note || (ocrResult.merchantName ? `Purchase at ${ocrResult.merchantName}` : 'Telegram Receipt'),
        tags: [],
        engineNotice: ocrResult.engineNotice,
        createdAt: Date.now(),
      }
      pendingReceipts.set(draftId, draft)

      await ctx.reply(formatReceiptPreview(draft), {
        parse_mode: 'Markdown',
        reply_markup: buildReceiptKeyboard(draftId),
      })
    } catch (err: any) {
      console.error('[Telegram Bot] Receipt OCR failed:', err)
      await ctx.reply(
        `⚠️ Gagal memindai struk: ${err?.message || 'Error OCR'}\n\n💡 Anda tetap bisa mencatat lewat teks, misal: \`50k belanja #shopping\``,
        { parse_mode: 'Markdown' }
      )
    }
  })

  // Inline Keyboard Callback Handlers
  bot.on('callback_query:data', async (ctx: Context) => {
    const data = ctx.callbackQuery?.data || ''
    const [action, param] = data.split(':')

    if (action === 'saldo_period') {
      const user = await getLinkedUser(String(ctx.chat?.id || ''))
      if (!user) {
        await ctx.answerCallbackQuery({ text: 'Akun Telegram belum terhubung.' })
        return
      }

      const validPresets: DatePreset[] = [
        'TODAY',
        'THIS_WEEK',
        'THIS_MONTH',
        'LAST_MONTH',
        'LAST_3_MONTHS',
        'THIS_YEAR',
        'LAST_YEAR',
        'ALL_TIME',
      ]
      const preset: DatePreset = validPresets.includes(param as DatePreset)
        ? (param as DatePreset)
        : 'THIS_MONTH'

      const { transactions } = await fetchUserTransactionsAndCategories(user.id)
      const range = getDateRangeForPreset(preset)
      const stats = calculateDashboardStats(transactions, range)

      await ctx.answerCallbackQuery({ text: `Periode: ${SALDO_PERIOD_LABELS[preset]}` })
      try {
        await ctx.editMessageText(formatSaldoMessage(preset, stats), {
          parse_mode: 'Markdown',
          reply_markup: buildSaldoKeyboard(preset),
        })
      } catch (err: any) {
        if (!String(err?.message || '').includes('message is not modified')) {
          throw err
        }
      }
      return
    }

    const draftId = param
    if (!draftId || !pendingReceipts.has(draftId)) {
      await ctx.answerCallbackQuery({ text: 'Sesi konfirmasi struk sudah kadaluwarsa.' })
      return
    }

    const draft = pendingReceipts.get(draftId)!

    if (action === 'receipt_cancel') {
      pendingReceipts.delete(draftId)
      await ctx.answerCallbackQuery({ text: 'Dibatalkan' })
      await ctx.editMessageText('❌ Pencatatan struk dibatalkan.')
      return
    }

    if (action === 'receipt_toggle') {
      draft.type = draft.type === 'EXPENSE' ? 'INCOME' : 'EXPENSE'
      const newCat = await matchCategory(draft.userId, undefined, draft.type)
      draft.categoryId = newCat.id
      draft.categoryName = newCat.name
      await ctx.answerCallbackQuery({ text: `Diubah menjadi ${draft.type}` })
      await ctx.editMessageText(formatReceiptPreview(draft), {
        parse_mode: 'Markdown',
        reply_markup: buildReceiptKeyboard(draftId),
      })
      return
    }

    if (action === 'receipt_save') {
      const { error } = await serviceRoleSupabase.from('transactions').insert({
        user_id: draft.userId,
        category_id: draft.categoryId,
        amount: draft.amount.toString(),
        type: draft.type,
        transaction_date: new Date().toISOString(),
        payment_method: draft.paymentMethod,
        note: draft.note,
        tags: draft.tags,
        source: 'TELEGRAM',
      })

      if (error) {
        console.error('[Telegram Bot] Error saving OCR receipt:', error)
        await ctx.answerCallbackQuery({ text: 'Gagal menyimpan ke database' })
        return
      }

      pendingReceipts.delete(draftId)
      await ctx.answerCallbackQuery({ text: 'Transaksi tersimpan!' })
      await ctx.editMessageText(
        formatTelegramTransactionReply({
          amount: draft.amount,
          type: draft.type,
          categoryName: draft.categoryName,
          paymentMethod: draft.paymentMethod,
          note: draft.note,
          tags: draft.tags,
          source: 'Telegram OCR',
          engineNotice: draft.engineNotice,
        }),
        { parse_mode: 'Markdown' }
      )
    }
  })

  // Natural Language Text Transaction Logging
  bot.on('message:text', async (ctx: Context) => {
    const text = ctx.message?.text || ''
    if (text.startsWith('/')) return

    const chatId = String(ctx.chat?.id || '')
    const user = await getLinkedUser(chatId)
    if (!user) {
      await ctx.reply(
        '⚠️ Akun Telegram Anda belum terhubung dengan Meyker.\n\nBuka *Dashboard Meyker → More → Telegram Bot* lalu klik *"Hubungkan Telegram"*.',
        { parse_mode: 'Markdown' }
      )
      return
    }

    try {
      const parsed = parseTelegramText(text)
      const matchedCat = await matchCategory(user.id, parsed.categoryHint, parsed.type)
      const paymentMethod: PaymentMethod = parsed.paymentMethod || 'CASH'

      const { error: insertErr } = await serviceRoleSupabase.from('transactions').insert({
        user_id: user.id,
        category_id: matchedCat.id,
        amount: parsed.amount.toString(),
        type: parsed.type,
        transaction_date: new Date().toISOString(),
        payment_method: paymentMethod,
        note: parsed.note,
        tags: parsed.tags,
        source: 'TELEGRAM',
      })

      if (insertErr) {
        console.error('[Telegram Bot] Insert transaction error:', insertErr)
        await ctx.reply('❌ Gagal menyimpan transaksi ke database. Silakan coba lagi.')
        return
      }

      const reply = formatTelegramTransactionReply({
        amount: parsed.amount,
        type: parsed.type,
        categoryName: matchedCat.name,
        paymentMethod,
        note: parsed.note,
        tags: parsed.tags,
        source: 'Telegram Bot',
      })
      await ctx.reply(reply, { parse_mode: 'Markdown' })
    } catch (err: any) {
      await ctx.reply(
        `⚠️ Format pesan tidak dikenali.\n\n💡 *Contoh pesan yang benar:*\n• \`50k makan siang #food\`\n• \`1.5jt gaji freelance #income #client\`\n\nAtau kirim foto struk untuk scan otomatis!`,
        { parse_mode: 'Markdown' }
      )
    }
  })

  return bot
}

let cachedBot: Bot | null = null
let isBotInitialized = false

export async function handleTelegramWebhook(
  update: any
): Promise<{ status: number; body: string; contentType: string }> {
  const token = getBotToken()
  if (!token) {
    return {
      status: 500,
      body: JSON.stringify({ error: 'TELEGRAM_BOT_TOKEN is not configured' }),
      contentType: 'application/json',
    }
  }

  if (!cachedBot) {
    cachedBot = createTelegramBot(token)
  }

  if (!isBotInitialized) {
    await cachedBot.init()
    isBotInitialized = true
  }

  await cachedBot.handleUpdate(update)

  return {
    status: 200,
    body: JSON.stringify({ ok: true }),
    contentType: 'application/json',
  }
}
