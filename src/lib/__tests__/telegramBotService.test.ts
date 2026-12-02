import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createTelegramBot, parseSaldoPeriodArg } from '../telegramBotService'

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}))

vi.mock('../serviceRoleSupabase', () => ({
  serviceRoleSupabase: {
    from: mockFrom,
  },
}))

vi.mock('../geminiOcr', () => ({
  processReceiptImageWithGemini: vi.fn(),
}))

function createTestBot() {
  const bot = createTelegramBot('123456:TEST_TOKEN')
  bot.botInfo = {
    id: 123456,
    is_bot: true,
    first_name: 'MeykerBot',
    username: 'MeykerBot',
    can_join_groups: true,
    can_read_all_group_messages: false,
    supports_inline_queries: false,
  } as any
  const outgoing: Array<{ method: string; payload: any }> = []
  bot.api.config.use(async (_prev, method, payload) => {
    outgoing.push({ method, payload })
    return { ok: true, result: true as any }
  })
  return { bot, outgoing }
}

describe('telegramBotService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('pairs account on /start bind_<userId>', async () => {
    const { bot, outgoing } = createTestBot()

    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: 'user-uuid-123', full_name: 'Akbar', email: 'akbar@example.com' },
                  error: null,
                }),
              }),
            }),
          }),
        }
      }
      return {}
    })

    await bot.handleUpdate({
      update_id: 1,
      message: {
        message_id: 10,
        date: 1700000000,
        chat: { id: 999888, type: 'private', first_name: 'Akbar' },
        from: { id: 999888, is_bot: false, first_name: 'Akbar', username: 'akbar_dev' },
        text: '/start bind_user-uuid-123',
        entities: [{ offset: 0, length: 6, type: 'bot_command' }],
      },
    })

    expect(outgoing).toHaveLength(1)
    expect(outgoing[0].method).toBe('sendMessage')
    expect(outgoing[0].payload.text).toContain('Akun Telegram Berhasil Terhubung')
    expect(outgoing[0].payload.text).toContain('Akbar')
  })

  it('prompts unlinked user when sending transaction text', async () => {
    const { bot, outgoing } = createTestBot()

    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        }
      }
      return {}
    })

    await bot.handleUpdate({
      update_id: 2,
      message: {
        message_id: 11,
        date: 1700000001,
        chat: { id: 111222, type: 'private', first_name: 'Stranger' },
        from: { id: 111222, is_bot: false, first_name: 'Stranger' },
        text: '50k lunch #food',
      },
    })

    expect(outgoing).toHaveLength(1)
    expect(outgoing[0].payload.text).toContain('belum terhubung')
  })

  it('logs transaction with tags for linked user', async () => {
    const { bot, outgoing } = createTestBot()
    const insertMock = vi.fn().mockResolvedValue({ error: null })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: 'user-uuid-123', full_name: 'Akbar', email: 'akbar@example.com' },
                error: null,
              }),
            }),
          }),
        }
      }
      if (table === 'categories') {
        return {
          select: vi.fn().mockReturnValue({
            or: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [{ id: 'cat-food', name: 'Food & Dining', type: 'EXPENSE', is_default: true }],
                error: null,
              }),
            }),
          }),
        }
      }
      if (table === 'transactions') {
        return {
          insert: insertMock,
        }
      }
      return {}
    })

    await bot.handleUpdate({
      update_id: 3,
      message: {
        message_id: 12,
        date: 1700000002,
        chat: { id: 999888, type: 'private', first_name: 'Akbar' },
        from: { id: 999888, is_bot: false, first_name: 'Akbar' },
        text: '50k lunch #food #hangout',
      },
    })

    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-uuid-123',
        category_id: 'cat-food',
        amount: '50000',
        type: 'EXPENSE',
        note: 'lunch',
        tags: ['food', 'hangout'],
        source: 'TELEGRAM',
      })
    )
    expect(outgoing).toHaveLength(1)
    expect(outgoing[0].payload.text).toContain('Meyker Transaction Logged!')
    expect(outgoing[0].payload.text).toContain('#food #hangout')
  })

  it('parses /saldo period sub-commands and handles /saldo tahun + inline keyboard', async () => {
    expect(parseSaldoPeriodArg('')).toBe('THIS_MONTH')
    expect(parseSaldoPeriodArg('3bulan')).toBe('LAST_3_MONTHS')
    expect(parseSaldoPeriodArg('tahun')).toBe('THIS_YEAR')
    expect(parseSaldoPeriodArg('semua')).toBe('ALL_TIME')
    expect(parseSaldoPeriodArg('minggu')).toBe('THIS_WEEK')

    const { bot, outgoing } = createTestBot()
    const nowIso = new Date().toISOString()

    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: 'user-uuid-123', full_name: 'Akbar', email: 'akbar@example.com' },
                error: null,
              }),
            }),
          }),
        }
      }
      if (table === 'categories') {
        return {
          select: vi.fn().mockReturnValue({
            or: vi.fn().mockResolvedValue({
              data: [{ id: 'cat-1', name: 'Food', type: 'EXPENSE', icon: 'Tag', color: '#fff', is_default: true }],
              error: null,
            }),
          }),
        }
      }
      if (table === 'transactions') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: 'tx-1',
                    user_id: 'user-uuid-123',
                    category_id: 'cat-1',
                    amount: '100000',
                    type: 'EXPENSE',
                    transaction_date: nowIso,
                    payment_method: 'CASH',
                    note: 'Coffee',
                    tags: [],
                    source: 'TELEGRAM',
                  },
                ],
                error: null,
              }),
            }),
          }),
        }
      }
      return {}
    })

    await bot.handleUpdate({
      update_id: 4,
      message: {
        message_id: 13,
        date: 1700000003,
        chat: { id: 999888, type: 'private', first_name: 'Akbar' },
        from: { id: 999888, is_bot: false, first_name: 'Akbar' },
        text: '/saldo tahun',
        entities: [{ offset: 0, length: 6, type: 'bot_command' }],
      },
    })

    expect(outgoing).toHaveLength(1)
    expect(outgoing[0].payload.text).toContain('Ringkasan Saldo (Tahun Ini)')
    expect(outgoing[0].payload.reply_markup).toBeDefined()

    // Simulate inline keyboard button click for 3 Bulan
    await bot.handleUpdate({
      update_id: 5,
      callback_query: {
        id: 'cb-1',
        from: { id: 999888, is_bot: false, first_name: 'Akbar' },
        chat_instance: 'inst-1',
        data: 'saldo_period:LAST_3_MONTHS',
        message: {
          message_id: 14,
          date: 1700000004,
          chat: { id: 999888, type: 'private', first_name: 'Akbar' },
          text: 'Ringkasan Saldo',
        },
      },
    })

    expect(outgoing.some((o) => o.method === 'editMessageText' && o.payload.text.includes('3 Bulan Terakhir'))).toBe(true)
  })

  it('handles /advisor command and replies with AI Financial Advisor summary', async () => {
    const { bot, outgoing } = createTestBot()
    const nowIso = new Date().toISOString()

    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: 'user-uuid-123', full_name: 'Akbar', email: 'akbar@example.com' },
                error: null,
              }),
            }),
          }),
        }
      }
      if (table === 'categories') {
        return {
          select: vi.fn().mockReturnValue({
            or: vi.fn().mockResolvedValue({
              data: [{ id: 'cat-1', name: 'Food', type: 'EXPENSE', icon: 'Tag', color: '#fff', is_default: true }],
              error: null,
            }),
          }),
        }
      }
      if (table === 'transactions') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: 'tx-1',
                    user_id: 'user-uuid-123',
                    category_id: 'cat-1',
                    amount: '150000',
                    type: 'EXPENSE',
                    transaction_date: nowIso,
                    payment_method: 'CASH',
                    note: 'Lunch',
                    tags: ['food'],
                    source: 'TELEGRAM',
                  },
                ],
                error: null,
              }),
            }),
          }),
        }
      }
      if (table === 'recurring_transactions' || table === 'savings_goals') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }
      }
      return {}
    })

    await bot.handleUpdate({
      update_id: 6,
      message: {
        message_id: 15,
        date: 1700000005,
        chat: { id: 999888, type: 'private', first_name: 'Akbar' },
        from: { id: 999888, is_bot: false, first_name: 'Akbar' },
        text: '/advisor',
        entities: [{ offset: 0, length: 8, type: 'bot_command' }],
      },
    })

    expect(outgoing.some((o) => o.payload.text.includes('Meyker AI Financial Advisor'))).toBe(true)
    expect(outgoing.some((o) => o.payload.text.includes('Health Score:'))).toBe(true)
  })
})
