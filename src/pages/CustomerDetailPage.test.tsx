import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthContext, type AuthContextValue } from '../features/auth/auth-context'
import { getCustomer, getCustomers } from '../features/customers/customersApi'
import { getDashboard } from '../features/dashboard/dashboardApi'
import { getSale, getSales } from '../features/sales/salesApi'
import type { Customer, Sale } from '../types/api'

vi.mock('../features/customers/customersApi', async (original) => ({
  ...await original<typeof import('../features/customers/customersApi')>(), getCustomer: vi.fn(), getCustomers: vi.fn(),
}))
vi.mock('../features/dashboard/dashboardApi', async (original) => ({
  ...await original<typeof import('../features/dashboard/dashboardApi')>(), getDashboard: vi.fn(),
}))
vi.mock('../features/sales/salesApi', async (original) => ({
  ...await original<typeof import('../features/sales/salesApi')>(), getSale: vi.fn(), getSales: vi.fn(),
}))

const first: Customer = {
  id: 7, full_name: 'علی احمدی', phone_number: '09121234567', gender: 'male', age: null,
  sms_consent: true, total_items_purchased: 1, created_at: '', updated_at: '',
}
const second: Customer = { ...first, id: 8, full_name: 'مریم حسینی', phone_number: '09121234568' }
const sale: Sale = {
  id: 25, customer: 7, customer_name: first.full_name, sale_number: 14, channel: 'store',
  status: 'completed', payment_method: 'mixed', items_amount: '7000000', digipay_markup_percent: '0',
  digipay_markup_amount: '0', total_amount: '7000000', credit_amount: '2000000', repaid_amount: '0',
  paid_amount: '5000000', outstanding_amount: '2000000', payments: [], items: [],
  created_at: '2026-12-20T08:00:00Z', completed_at: '2026-12-20T09:00:00Z',
}
const results = <T,>(entries: T[], count = entries.length) => ({ count, results: entries, next: null, previous: null })

function renderPage(path = '/customers', viewSales = true, manageCustomers = true) {
  const auth: AuthContextValue = {
    status: 'authenticated',
    user: {
      id: 1, username: 'seller', full_name: 'فروشنده', phone_number: '', is_demo: false,
      membership: { id: 1, role: 'seller', store: { id: 1, name: 'فروشگاه' }, permissions: [
        ...(manageCustomers ? ['manage_customers' as const] : []),
        ...(viewSales ? ['view_sales' as const] : []),
      ] },
    },
    login: vi.fn(), loginDemo: vi.fn(), logout: vi.fn(), refreshUser: vi.fn(),
  }
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AuthContext.Provider value={auth}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthContext.Provider>
  </QueryClientProvider>)
}

describe('customer purchase history', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(getDashboard).mockRejectedValue(new Error('Dashboard not needed'))
    vi.mocked(getCustomers).mockResolvedValue(results([first, second]))
    vi.mocked(getCustomer).mockImplementation(async (id) => id === first.id ? first : second)
    vi.mocked(getSales).mockResolvedValue(results([]))
  })

  it('opens the customer by name and links a purchase to the existing sale detail', async () => {
    vi.mocked(getSales).mockResolvedValue(results([sale]))
    vi.mocked(getSale).mockResolvedValue(sale)
    renderPage()
    const name = await screen.findByRole('link', { name: first.full_name })
    expect(name).toHaveAttribute('href', '/customers/7')
    const row = within(name.closest('article')!)
    expect(row.getByRole('button', { name: 'ویرایش مشتری' })).toBeInTheDocument()
    expect(row.getByRole('button', { name: 'حذف مشتری' })).toBeInTheDocument()
    fireEvent.click(name)
    expect(await screen.findByRole('heading', { name: first.full_name })).toBeInTheDocument()
    expect(screen.getByText(first.phone_number)).toBeInTheDocument()
    expect(getCustomer).toHaveBeenCalledWith(7)
    const invoice = await screen.findByRole('link', { name: /فاکتور #۱۴/ })
    expect(invoice).toHaveAttribute('href', '/sales/25')
    expect(invoice).toHaveTextContent('۷٬۰۰۰٬۰۰۰')
    expect(invoice).toHaveTextContent('مانده نسیه: ۲٬۰۰۰٬۰۰۰ تومان')
    expect(invoice.querySelector('time')).toHaveAttribute('datetime', sale.completed_at)
    fireEvent.click(invoice)
    expect(await screen.findByRole('heading', { name: 'فروش #۱۴' })).toBeInTheDocument()
  })

  it('resets to page one when selecting another customer without showing the previous purchases', async () => {
    let finishSecond!: (data: ReturnType<typeof results<Sale>>) => void
    const secondPurchases = new Promise<ReturnType<typeof results<Sale>>>((resolve) => { finishSecond = resolve })
    vi.mocked(getSales).mockImplementation(async ({ customerId, page } = {}) => {
      if (customerId === first.id) return results([{ ...sale, sale_number: page === 2 ? 15 : 14 }], 21)
      return secondPurchases
    })
    renderPage()
    fireEvent.click(await screen.findByRole('link', { name: first.full_name }))
    await screen.findByRole('link', { name: /فاکتور #۱۴/ })
    fireEvent.click(within(screen.getByRole('navigation', { name: 'صفحه‌بندی' })).getAllByRole('button')[1])
    expect(await screen.findByRole('link', { name: /فاکتور #۱۵/ })).toBeInTheDocument()
    expect(getSales).toHaveBeenLastCalledWith({ customerId: 7, status: 'completed', page: 2 })
    fireEvent.click(screen.getByRole('link', { name: 'بازگشت به مشتریان' }))
    fireEvent.click(await screen.findByRole('link', { name: second.full_name }))
    expect(await screen.findByText('در حال دریافت خریدهای مشتری…')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /فاکتور #۱[۴۵]/ })).not.toBeInTheDocument()
    finishSecond(results([{ ...sale, id: 26, sale_number: 16, customer: second.id, outstanding_amount: '0' }]))
    const invoice = await screen.findByRole('link', { name: /فاکتور #۱۶/ })
    expect(invoice).not.toHaveTextContent('مانده نسیه')
    expect(getSales).toHaveBeenLastCalledWith({ customerId: 8, status: 'completed', page: 1 })
  })

  it('does not request purchases without view_sales', async () => {
    renderPage('/customers/7', false)
    expect(await screen.findByText('به تاریخچه خریدهای مشتری دسترسی ندارید.')).toBeInTheDocument()
    expect(getSales).not.toHaveBeenCalled()
  })

  it('protects customer details with manage_customers', () => {
    renderPage('/customers/7', true, false)
    expect(screen.getByText('به این بخش دسترسی ندارید')).toBeInTheDocument()
    expect(getCustomer).not.toHaveBeenCalled()
    expect(getSales).not.toHaveBeenCalled()
  })

  it('shows an empty state for no purchases', async () => {
    renderPage('/customers/7')
    expect(await screen.findByText('هنوز خریدی ثبت نشده')).toBeInTheDocument()
  })

  it('shows a distinct error when loading purchases fails', async () => {
    vi.mocked(getSales).mockRejectedValueOnce(new Error('network error'))
    renderPage('/customers/7')
    expect(await screen.findByRole('alert')).toHaveTextContent('دریافت خریدهای مشتری ناموفق بود.')
    expect(screen.queryByText('هنوز خریدی ثبت نشده')).not.toBeInTheDocument()
  })
})
