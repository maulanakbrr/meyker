import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createTelegramBot } from '../telegramBotService'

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
})
