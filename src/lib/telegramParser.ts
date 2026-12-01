export interface ParsedTelegramMessage {
  amount: number
  type: 'INCOME' | 'EXPENSE'
  categoryHint?: string
  tags: string[]
  paymentMethod?: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'E_WALLET'
  note: string
  rawText: string
}

const INCOME_KEYWORDS = [
  'income',
  'salary',
  'gaji',
  'terima',
  'dapat',
  'invoice',
  'masuk',
  'bonus',
  'freelance',
  'investasi',
  'dividend',
  'omset',
  'penjualan',
]

const PAYMENT_METHOD_MAP: Array<{
  keywords: string[]
  method: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'E_WALLET'
}> = [
  { keywords: ['gopay', 'ovo', 'dana', 'shopeepay', 'linkaja', 'ewallet', 'e-wallet', 'qris'], method: 'E_WALLET' },
  { keywords: ['transfer', 'bank', 'bca', 'mandiri', 'bri', 'bni', 'cimb', 'rek', 'rekening'], method: 'BANK_TRANSFER' },
  { keywords: ['cc', 'credit', 'kartu kredit', 'credit card'], method: 'CREDIT_CARD' },
  { keywords: ['cash', 'tunai'], method: 'CASH' },
]

/**
 * Parse natural language Telegram messages such as:
 * - "50k lunch #food #hangout"
 * - "1.5jt gaji freelance #income #client-a via transfer"
 */
export function parseTelegramText(text: string): ParsedTelegramMessage {
  const cleanText = text.trim()
  if (!cleanText) {
    throw new Error('Empty Telegram message text')
  }

  let amount = 0
  let matchedAmountString = ''

  const multiplierRegex = /(\b\d+(?:[.,]\d+)?)\s*(k|rb|ribu|m|jt|juta)\b/i
  const currencyPrefixRegex = /(?:rp|idr)\.?\s*([\d.,]+)/i
  const standaloneNumberRegex = /\b(\d{1,3}(?:[.,]\d{3})+|\d{1,10})\b/

  const multMatch = cleanText.match(multiplierRegex)
  if (multMatch) {
    matchedAmountString = multMatch[0]
    const rawVal = parseFloat(multMatch[1].replace(',', '.'))
    const unit = multMatch[2].toLowerCase()
    if (['k', 'rb', 'ribu'].includes(unit)) {
      amount = rawVal * 1000
    } else if (['m', 'jt', 'juta'].includes(unit)) {
      amount = rawVal * 1000000
    }
  } else {
    const currMatch = cleanText.match(currencyPrefixRegex)
    if (currMatch) {
      matchedAmountString = currMatch[0]
      const numStr = currMatch[1].replace(/\./g, '').replace(',', '.')
      amount = parseFloat(numStr)
    } else {
      const standMatch = cleanText.match(standaloneNumberRegex)
      if (standMatch) {
        matchedAmountString = standMatch[0]
        const numStr = standMatch[1].replace(/\./g, '').replace(',', '.')
        amount = parseFloat(numStr)
      }
    }
  }

  if (!amount || isNaN(amount) || amount <= 0) {
    throw new Error(`Unable to extract valid transaction amount from message: "${text}"`)
  }

  // Extract all hashtags (#tag or #my-tag)
  const hashtagMatches = Array.from(cleanText.matchAll(/#([\w-]+)/g))
  const tags = Array.from(
    new Set(hashtagMatches.map((m) => m[1].trim().toLowerCase()).filter(Boolean))
  )
  const categoryHint = tags.length > 0 ? tags[0] : undefined

  // Determine Type (INCOME vs EXPENSE)
  const lowerText = cleanText.toLowerCase()
  let type: 'INCOME' | 'EXPENSE' = 'EXPENSE'
  if (
    INCOME_KEYWORDS.some((kw) => lowerText.includes(kw)) ||
    tags.some((t) => INCOME_KEYWORDS.some((kw) => t.includes(kw)))
  ) {
    type = 'INCOME'
  }

  // Payment Method Hint
  let paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'E_WALLET' | undefined
  for (const item of PAYMENT_METHOD_MAP) {
    if (item.keywords.some((kw) => lowerText.includes(kw))) {
      paymentMethod = item.method
      break
    }
  }

  // Clean Note extraction (remove matched amount string and hashtags)
  let note = cleanText
  if (matchedAmountString) {
    note = note.replace(matchedAmountString, '')
  }
  note = note.replace(/#[\w-]+/g, '').replace(/^(rp|idr)\.?\s*/i, '').trim()
  note = note.replace(/\s+/g, ' ').replace(/^[-:\s]+|[-:\s]+$/g, '').trim()

  if (!note) {
    note = type === 'INCOME' ? 'Telegram Income Entry' : 'Telegram Expense Entry'
  }

  return {
    amount,
    type,
    categoryHint,
    tags,
    paymentMethod,
    note,
    rawText: text,
  }
}

export function formatTelegramCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatTelegramTransactionReply(tx: {
  amount: number
  type: 'INCOME' | 'EXPENSE'
  categoryName: string
  paymentMethod: string
  note: string
  tags?: string[]
  source: string
  engineNotice?: string
}): string {
  const emoji = tx.type === 'INCOME' ? '🟢' : '🔴'
  const sign = tx.type === 'INCOME' ? '+' : '-'
  const formattedAmt = formatTelegramCurrency(tx.amount)

  const lines = [
    `${emoji} *Meyker Transaction Logged!*`,
    '',
    `*Amount:* ${sign} ${formattedAmt}`,
    `*Type:* ${tx.type}`,
    `*Category:* ${tx.categoryName}`,
    `*Payment:* ${tx.paymentMethod.replace('_', ' ')}`,
    `*Note:* ${tx.note}`,
  ]

  if (tx.tags && tx.tags.length > 0) {
    lines.push(`*Tags:* ${tx.tags.map((t) => `#${t}`).join(' ')}`)
  }

  lines.push(`*Source:* ${tx.source}`)

  if (tx.engineNotice) {
    lines.push('', `⚠️ _${tx.engineNotice}_`)
  }

  return lines.join('\n')
}
