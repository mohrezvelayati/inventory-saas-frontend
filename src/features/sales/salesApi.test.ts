import { beforeEach, describe, expect, it, vi } from 'vitest'
import { completeSale, getSaleDebtors, getSaleDebtSummary, getSales, recordCreditRepayment } from './salesApi'

describe('sales checkout API', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('requests debtor pages and customer-scoped open invoices', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{}'))
    await getSaleDebtors(2)
    await getSaleDebtSummary()
    await getSales({ customerId: 7, outstanding: true })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/sales/debtors/?page=2',
      '/api/v1/sales/debtors/summary/',
      '/api/v1/sales/?page=1&outstanding=true&customer_id=7',
    ])
  })

  it('uses the outstanding filter and sends the receipt UUID unchanged', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{}'))
    const input = { method: 'cash' as const, amount: '2000', request_id: 'a2345678-1234-4234-8234-123456789abc' }
    await getSales({ outstanding: true })
    await recordCreditRepayment(25, input)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/sales/?page=1&outstanding=true')
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/sales/25/credit-repayments/', expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }))
  })

  it('posts the Digipay payment breakdown to the complete endpoint', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ message: 'فروش تکمیل شد.' }), { status: 200 }))

    await completeSale(25, {
      digipay_markup_percent: '5.00',
      payments: [
        { method: 'digipay', amount: '10000000' },
        { method: 'cash', amount: '2600000' },
      ],
    })

    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/sales/25/complete/')
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      digipay_markup_percent: '5.00',
      payments: [
        { method: 'digipay', amount: '10000000' },
        { method: 'cash', amount: '2600000' },
      ],
    })
  })
})
