import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSale } from '../features/sales/salesApi'
import type { Sale } from '../types/api'
import { SaleDetailPage } from './DetailPages'

vi.mock('../features/sales/salesApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('../features/sales/salesApi')>(),
  getSale: vi.fn(),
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
  payments: [{ id: 1, method: 'card', amount: '5800000' }],
  items: [],
  created_at: '2026-09-24T08:00:00Z',
  completed_at: '2026-09-24T08:15:00Z',
}

function renderPage(sale: Sale) {
  vi.mocked(getSale).mockResolvedValue(sale)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/sales/12']}>
        <Routes><Route path="/sales/:saleId" element={<SaleDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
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
})
