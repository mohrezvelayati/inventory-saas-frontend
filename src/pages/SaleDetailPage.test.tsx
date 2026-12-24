import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelSale, getSale, recordCreditRepayment } from '../features/sales/salesApi'
import { AuthContext } from '../features/auth/auth-context'
import type { Sale } from '../types/api'
import { SaleDetailPage } from './DetailPages'

vi.mock('../features/sales/salesApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('../features/sales/salesApi')>(),
  getSale: vi.fn(),
  cancelSale: vi.fn(),
  recordCreditRepayment: vi.fn(),
}))

const completedSale: Sale = {
  id: 12,
  sale_number: 3,
  customer: 42,
  customer_name: 'نیلوفر مرادی',
  channel: 'store',
  payment_method: 'card',
  status: 'completed',
  items_amount: '5800000',
  digipay_markup_percent: '0.00',
  digipay_markup_amount: '0',
  total_amount: '5800000',
  credit_amount: '0',
  repaid_amount: '0',
  paid_amount: '5800000',
  outstanding_amount: '0',
  payments: [{ id: 1, method: 'card', amount: '5800000' }],
  items: [],
  created_at: '2026-09-24T08:00:00Z',
  completed_at: '2026-09-24T08:15:00Z',
}

function renderPage(sale: Sale, canCreateSale = true) {
  vi.mocked(getSale).mockResolvedValue(sale)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{
        status: 'authenticated',
        user: { id: 1, username: 'seller', full_name: 'فروشنده', phone_number: '', is_demo: false, membership: { id: 1, role: 'seller', store: { id: 1, name: 'فروشگاه' }, permissions: canCreateSale ? ['create_sale'] : ['view_sales'] } },
        login: vi.fn(), loginDemo: vi.fn(), logout: vi.fn(), refreshUser: vi.fn(),
      }}><MemoryRouter initialEntries={['/sales/12']}>
        <Routes><Route path="/sales/:saleId" element={<SaleDetailPage />} /></Routes>
      </MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return queryClient
}

describe('SaleDetailPage completion time', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows completed_at for a completed sale', async () => {
    renderPage(completedSale)

    expect(await screen.findByRole('heading', { name: 'فروش #۳' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'فروش #۱۲' })).not.toBeInTheDocument()
    expect(await screen.findByText('زمان تکمیل فروش')).toBeInTheDocument()
    expect(screen.getByText(new Date(completedSale.completed_at!).toLocaleString('fa-IR'))).toBeInTheDocument()
    expect(screen.getByText('نیلوفر مرادی')).toBeInTheDocument()
    expect(screen.queryByText('#۴۲')).not.toBeInTheDocument()
  })

  it('does not show completion time for a draft sale', async () => {
    renderPage({ ...completedSale, sale_number: null, customer: null, customer_name: null, status: 'draft', completed_at: null })

    expect(await screen.findByRole('heading', { name: 'پیش‌نویس فروش' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'فروش #۱۲' })).not.toBeInTheDocument()
    expect(screen.queryByText('زمان تکمیل فروش')).not.toBeInTheDocument()
    expect(screen.getByText('بدون مشتری')).toBeInTheDocument()
  })

  it('shows Digipay markup and split-payment details', async () => {
    renderPage({
      ...completedSale,
      payment_method: 'mixed',
      items_amount: '12000000',
      digipay_markup_percent: '5.00',
      digipay_markup_amount: '600000',
      total_amount: '12600000',
      payments: [
        { id: 11, method: 'digipay', amount: '10000000' },
        { id: 12, method: 'cash', amount: '2600000' },
      ],
    })

    expect(await screen.findByText('خلاصه پرداخت')).toBeInTheDocument()
    expect(screen.getByText('مبلغ اقلام').parentElement).toHaveTextContent('۱۲٬۰۰۰٬۰۰۰ تومان')
    expect(screen.getByText('درصد کارمزد پرداخت اقساطی').parentElement).toHaveTextContent('۵٪')
    expect(screen.getByText('مبلغ کارمزد پرداخت اقساطی').parentElement).toHaveTextContent('۶۰۰٬۰۰۰ تومان')
    expect(screen.getByText('پرداخت اقساطی').parentElement).toHaveTextContent('۱۰٬۰۰۰٬۰۰۰ تومان')
    expect(screen.getByText('نقد').parentElement).toHaveTextContent('۲٬۶۰۰٬۰۰۰ تومان')
    expect(screen.getByText('ترکیبی')).toBeInTheDocument()
  })

  it('renders a legacy sale with no payment rows without crashing', async () => {
    renderPage({ ...completedSale, payments: [] })

    expect(await screen.findByText('خلاصه پرداخت')).toBeInTheDocument()
    expect(screen.getByText('کارت پوز')).toBeInTheDocument()
    expect(screen.queryByText('تفکیک پرداخت')).not.toBeInTheDocument()
  })

  it.each(['settled', 'cancelled', 'read-only'] as const)('does not offer repayment for a %s invoice', async (variant) => {
    renderPage({ ...completedSale, outstanding_amount: variant === 'settled' ? '0' : '2000000', status: variant === 'cancelled' ? 'cancelled' : 'completed' }, variant !== 'read-only')
    await screen.findByText('مانده نسیه')
    expect(screen.queryByRole('button', { name: 'ثبت دریافت' })).not.toBeInTheDocument()
  })

  it('reuses the UUID when retrying the same receipt and refreshes the balance', async () => {
    const sale = { ...completedSale, credit_amount: '2000000', paid_amount: '3800000', outstanding_amount: '2000000' }
    const queryClient = renderPage(sale)
    queryClient.setQueryData(['sales', 'debtors', 1], [])
    queryClient.setQueryData(['sales', 'debtor-invoices', sale.customer, 1], [])
    vi.mocked(recordCreditRepayment)
      .mockRejectedValueOnce(new Error('پاسخ دریافت نشد'))
      .mockImplementationOnce(async (_id, input) => {
        vi.mocked(getSale).mockResolvedValue({ ...sale, paid_amount: '5800000', repaid_amount: '2000000', outstanding_amount: '0' })
        return { ...input, id: 1, created_at: '' }
      })
    fireEvent.click(await screen.findByRole('button', { name: 'ثبت دریافت' }))
    expect(screen.getByText('مبلغ دریافت‌شده').parentElement).toHaveTextContent('۳٬۸۰۰٬۰۰۰ تومان')
    fireEvent.change(screen.getByLabelText('مبلغ دریافت'), { target: { value: '2000000' } })
    fireEvent.change(screen.getByLabelText('روش دریافت'), { target: { value: 'card' } })
    fireEvent.click(screen.getByRole('button', { name: 'تأیید دریافت' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('پاسخ دریافت نشد')
    const request = vi.mocked(recordCreditRepayment).mock.calls[0][1]
    expect(request).toMatchObject({ method: 'card', amount: '2000000', request_id: expect.stringMatching(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i) })
    fireEvent.click(screen.getByRole('button', { name: 'تأیید دریافت' }))
    await waitFor(() => expect(screen.getByText('مانده نسیه').parentElement).toHaveTextContent(/^مانده نسیه۰ تومان$/))
    expect(recordCreditRepayment).toHaveBeenNthCalledWith(2, 12, request)
    expect(screen.queryByRole('button', { name: 'ثبت دریافت' })).not.toBeInTheDocument()
    expect(queryClient.getQueryState(['sales', 'debtors', 1])?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(['sales', 'debtor-invoices', sale.customer, 1])?.isInvalidated).toBe(true)
  })

  it('invalidates cached debtors when cancelling a completed sale', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(cancelSale).mockResolvedValue({ message: 'ok' })
    const queryClient = renderPage(completedSale)
    queryClient.setQueryData(['sales', 'debtors', 1], [])
    try {
      fireEvent.click(await screen.findByRole('button', { name: /لغو فروش و بازگردانی موجودی/ }))
      await waitFor(() => expect(queryClient.getQueryState(['sales', 'debtors', 1])?.isInvalidated).toBe(true))
      expect(cancelSale).toHaveBeenCalledWith(12)
    } finally {
      confirm.mockRestore()
    }
  })
})
