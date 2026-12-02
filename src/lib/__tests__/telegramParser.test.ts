import { describe, it, expect } from 'vitest'
import { parseTelegramText, formatTelegramTransactionReply } from '../telegramParser'

describe('parseTelegramText', () => {
  it('parses shorthand k/rb expense with multiple hashtags', () => {
    const result = parseTelegramText('45k kopi susu #food #nongkrong')
    expect(result.amount).toBe(45000)
    expect(result.type).toBe('EXPENSE')
    expect(result.categoryHint).toBe('food')
    expect(result.tags).toEqual(['food', 'nongkrong'])
    expect(result.note).toBe('kopi susu')
  })

  it('parses payment method hint (gopay / e-wallet)', () => {
    const result = parseTelegramText('25rb kopi janji jiwa via gopay')
    expect(result.amount).toBe(25000)
    expect(result.type).toBe('EXPENSE')
    expect(result.paymentMethod).toBe('E_WALLET')
    expect(result.tags).toEqual([])
    expect(result.note).toBe('kopi janji jiwa via gopay')
  })

  it('parses million (jt/m) income with hashtags', () => {
    const result = parseTelegramText('1.5jt gaji bulanan #income #client-a via transfer')
    expect(result.amount).toBe(1500000)
    expect(result.type).toBe('INCOME')
    expect(result.categoryHint).toBe('income')
    expect(result.tags).toEqual(['income', 'client-a'])
    expect(result.paymentMethod).toBe('BANK_TRANSFER')
    expect(result.note).toBe('gaji bulanan via transfer')
  })

  it('parses Rp formatted Indonesian currency', () => {
    const result = parseTelegramText('Rp 75.000 makan malam bersama keluarga')
    expect(result.amount).toBe(75000)
    expect(result.type).toBe('EXPENSE')
    expect(result.note).toBe('makan malam bersama keluarga')
  })

  it('parses standalone raw numbers', () => {
    const result = parseTelegramText('15000 bensin motor')
    expect(result.amount).toBe(15000)
    expect(result.note).toBe('bensin motor')
  })

  it('throws error when message has no valid amount', () => {
    expect(() => parseTelegramText('hello world text without numbers')).toThrow(
      /Unable to extract valid transaction amount/
    )
  })

  it('formats transaction confirmation reply with tags', () => {
    const reply = formatTelegramTransactionReply({
      amount: 45000,
      type: 'EXPENSE',
      categoryName: 'Food & Dining',
      paymentMethod: 'CASH',
      note: 'kopi susu',
      tags: ['food', 'nongkrong'],
      source: 'Telegram Bot',
    })
    expect(reply).toContain('Meyker Transaction Logged!')
    expect(reply).toContain('#food #nongkrong')
    expect(reply).toContain('Food & Dining')
  })
})
