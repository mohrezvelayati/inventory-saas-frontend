import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../features/auth/auth-context'
import { getDashboard, getReports } from '../features/dashboard/dashboardApi'
import { getAllCustomers } from '../features/customers/customersApi'
import { getAllProducts } from '../features/products/productApi'
import { addSaleItem, completeSale, createDraftSale, deleteDraftSale, getSales } from '../features/sales/salesApi'
import type { Sale } from '../types/api'
import { HomePage } from './HomePage'
import { ReportsPage } from './ReportsPage'
import { SaleCreatePage } from './SaleCreatePage'
import { SalesPage } from './SalesPage'

vi.mock('../features/dashboard/dashboardApi', () => ({ getDashboard: vi.fn(), getReports: vi.fn() }))
vi.mock('../features/customers/customersApi', async (importOriginal) => ({ ...await importOriginal<typeof import('../features/customers/customersApi')>(), getAllCustomers: vi.fn() }))
vi.mock('../features/products/productApi', async (importOriginal) => ({ ...await importOriginal<typeof import('../features/products/productApi')>(), getAllProducts: vi.fn() }))
vi.mock('../features/sales/salesApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('../features/sales/salesApi')>(),
  addSaleItem: vi.fn(),
  completeSale: vi.fn(),
  createDraftSale: vi.fn(),
  deleteDraftSale: vi.fn(),
  getSales: vi.fn(),
}))

const dashboard = {
  sales: { orders_count: 2, revenue: '5000', discount: '200' },
  inventory: { total_variants: 3, total_stock: 9 },
  low_stock: [],
  products: [],
  wanted: [],
}

const report = {
  period: { date_from: '2026-08-27', date_to: '2026-08-27' },
  sales: { orders_count: 2, revenue: '5000', discount: '200', cost: '3000', gross_profit: '2000', average_order: '2500' },
  daily: [{ date: '2026-08-27', orders_count: 2, revenue: '5000' }],
  channels: [],
  products: [],
  inventory: { total_variants: 3, total_stock: 9, low_stock_count: 0, out_of_stock_count: 0, purchase_value: '3000', retail_value: '5000' },
}

const completedSale: Sale = {
  id: 12,
  sale_number: 3,
  customer: null,
  customer_name: null,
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

const draftSale: Sale = {
  ...completedSale,
  id: 13,
  sale_number: null,
  status: 'draft',
  completed_at: null,
}

const checkoutProduct = {
  id: 1,
  name: 'Air Max',
  description: '',
  image: null,
  categories: [],
  created_at: '',
  updated_at: '',
  variants: [{ id: 4, size: '40', without_size: false, purchase_price: '8000000', sale_price: '12000000', current_stock: 2 }],
}

const checkoutCustomer = {
  id: 7,
  full_name: 'علی احمدی',
  phone_number: '09121234567',
  gender: 'male' as const,
  age: null,
  sms_consent: true as const,
  total_items_purchased: 0,
  created_at: '',
  updated_at: '',
}

function renderPage(page: React.ReactNode, withAuth = false) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const content = <QueryClientProvider client={queryClient}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>
  if (!withAuth) return render(content)
  const auth: AuthContextValue = {
    status: 'authenticated',
    user: {
      id: 1,
      username: 'manager',
      full_name: 'مدیر',
      phone_number: '09123456789',
      is_demo: false,
      membership: { id: 1, role: 'manager', permissions: ['view_dashboard'], store: { id: 1, name: 'فروشگاه تست' } },
    },
    login: vi.fn(),
    loginDemo: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }
  return render(<AuthContext.Provider value={auth}>{content}</AuthContext.Provider>)
}

describe('dashboard, sales, and reports UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getDashboard).mockResolvedValue(dashboard)
    vi.mocked(getReports).mockResolvedValue(report)
    vi.mocked(getSales).mockResolvedValue({ count: 0, next: null, previous: null, results: [] })
    vi.mocked(getAllProducts).mockResolvedValue([])
    vi.mocked(getAllCustomers).mockResolvedValue([])
    vi.mocked(createDraftSale).mockResolvedValue(draftSale)
    vi.mocked(addSaleItem).mockResolvedValue({ id: 1, variant: 4, product_name: 'Air Max', size: '40', quantity: 1, unit_price: '12000000', discount: '0', final_price: '12000000' })
    vi.mocked(completeSale).mockResolvedValue({ message: 'ok' })
    vi.mocked(deleteDraftSale).mockResolvedValue(undefined)
  })

  it('puts customer first in quick access, removes inventory, and shows today profit', async () => {
    renderPage(<HomePage />, true)

    expect(await screen.findByText('سود امروز')).toBeInTheDocument()
    expect(screen.getByText('۲٬۰۰۰')).toBeInTheDocument()
    const quickActions = screen.getByText('دسترسی سریع').nextElementSibling as HTMLElement
    const links = within(quickActions).getAllByRole('link')
    expect(links[0]).toHaveTextContent('افزودن مشتری')
    expect(links[0]).toHaveAttribute('href', '/customers')
    expect(within(quickActions).queryByText('افزودن موجودی')).not.toBeInTheDocument()
    expect(within(quickActions).getByRole('link', { name: /ثبت فروش/ })).not.toHaveClass('quick-action--primary')
  })

  it('removes the floating plus button from the sales list', async () => {
    renderPage(<SalesPage />)

    await screen.findByText(/فروش‌ها/)
    expect(screen.queryByLabelText('ثبت فروش')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ثبت فروش جدید/ })).toBeInTheDocument()
  })

  it('shows store sale numbers while keeping internal ids in links', async () => {
    vi.mocked(getSales).mockResolvedValueOnce({ count: 2, next: null, previous: null, results: [completedSale, draftSale] })
    renderPage(<SalesPage />)

    const completedLink = await screen.findByRole('link', { name: /فروش #۳/ })
    expect(completedLink).toHaveAttribute('href', '/sales/12')
    expect(screen.queryByText('فروش #۱۲')).not.toBeInTheDocument()
    expect(screen.getByText('پیش‌نویس فروش')).toBeInTheDocument()
  })

  it('shows Digipay and mixed payment labels in the sales list', async () => {
    vi.mocked(getSales).mockResolvedValueOnce({ count: 2, next: null, previous: null, results: [{ ...completedSale, payment_method: 'mixed' }, { ...draftSale, payment_method: 'digipay' }] })
    renderPage(<SalesPage />)

    expect(await screen.findByText('پرداخت: ترکیبی')).toBeInTheDocument()
    expect(screen.getByText('پرداخت: پرداخت اقساطی')).toBeInTheDocument()
  })

  it('filters open debts on the server and displays the outstanding amount', async () => {
    vi.mocked(getSales).mockImplementation(async ({ outstanding } = {}) => ({
      count: outstanding ? 1 : 0, next: null, previous: null,
      results: outstanding ? [{ ...completedSale, customer_name: 'علی احمدی', outstanding_amount: '2000000' }] : [],
    }))
    renderPage(<SalesPage />)
    fireEvent.click(screen.getByRole('button', { name: 'بدهی‌های باز' }))
    expect(await screen.findByText('علی احمدی · مانده: ۲٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument()
    expect(getSales).toHaveBeenLastCalledWith(expect.objectContaining({ outstanding: true, page: 1 }))
  })

  it.each([
    ['2000000', 'mixed', [{ method: 'card', amount: '10000000' }]],
    ['12000000', 'credit', []],
  ])('requires a customer for credit %s and submits only received payments', async (credit, paymentMethod, payments) => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([checkoutProduct])
    vi.mocked(getAllCustomers).mockResolvedValueOnce([checkoutCustomer])
    renderPage(<SaleCreatePage />)
    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.change(screen.getByLabelText('مانده نسیه'), { target: { value: credit } })
    const submit = screen.getByRole('button', { name: /تکمیل فروش/ })
    fireEvent.click(submit)
    expect(await screen.findByText('برای فروش نسیه، انتخاب مشتری الزامی است.')).toBeInTheDocument()
    expect(createDraftSale).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('مشتری *'), { target: { value: '7' } })
    fireEvent.click(submit)
    await waitFor(() => expect(completeSale).toHaveBeenCalledWith(13, { payments, credit_amount: credit, digipay_markup_percent: '0' }))
    expect(createDraftSale).toHaveBeenCalledWith({ customer: 7, channel: 'store', payment_method: paymentMethod })
  })

  it('adds a today report preset and labels gross profit as profit', async () => {
    renderPage(<ReportsPage />)

    const todayButton = await screen.findByRole('button', { name: 'امروز' })
    todayButton.click()

    await waitFor(() => {
      const [dateFrom, dateTo] = vi.mocked(getReports).mock.calls.at(-1) ?? []
      expect(dateFrom).toBe(dateTo)
    })
    expect(await screen.findByText('سود')).toBeInTheDocument()
    expect(screen.queryByText('سود ناخالص')).not.toBeInTheDocument()
  })

  it('places add-to-invoice after customer information and before invoice items', async () => {
    renderPage(<SaleCreatePage />)

    const customerDetails = await screen.findByText('اطلاعات مشتری')
    const addToInvoice = await screen.findByRole('button', { name: /افزودن به فاکتور/ })
    const invoiceItems = screen.getByText(/اقلام فاکتور/)
    expect(customerDetails.compareDocumentPosition(addToInvoice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(addToInvoice.compareDocumentPosition(invoiceItems) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText('اطلاعات فروش')).not.toBeInTheDocument()
  })

  it('shows the entered discount in Persian words', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([{
      id: 1,
      name: 'Air Max',
      description: '',
      image: null,
      categories: [],
      created_at: '',
      updated_at: '',
      variants: [{ id: 4, size: '40', without_size: false, purchase_price: '4000000', sale_price: '5800000', current_stock: 2 }],
    }])
    renderPage(<SaleCreatePage />)

    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.change(screen.getByLabelText('تخفیف'), { target: { value: '1000000' } })

    expect(screen.getByText('یک میلیون تومان')).toBeInTheDocument()
  })

  it('shows the product image for an invoice item while creating a sale', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([{
      id: 1,
      name: 'Air Max',
      description: '',
      image: 'https://api.example.com/media/products/air-max.png',
      categories: [],
      created_at: '',
      updated_at: '',
      variants: [{ id: 4, size: '40', without_size: false, purchase_price: '4000000', sale_price: '5800000', current_stock: 2 }],
    }])
    renderPage(<SaleCreatePage />)

    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))

    expect(screen.getByRole('img', { name: 'تصویر Air Max' })).toHaveAttribute('src', 'https://api.example.com/media/products/air-max.png')
  })

  it('sends one full-amount payment for a normal sale', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([checkoutProduct])
    renderPage(<SaleCreatePage />)

    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))

    await waitFor(() => expect(createDraftSale).toHaveBeenCalledWith({ customer: null, channel: 'store', payment_method: 'card' }))
    expect(completeSale).toHaveBeenCalledWith(13, {
      digipay_markup_percent: '0',
      payments: [{ method: 'card', amount: '12000000' }],
    })
  })

  it('requires a customer before creating a Digipay draft', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([checkoutProduct])
    renderPage(<SaleCreatePage />)

    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: 'پرداخت اقساطی' }))
    fireEvent.change(screen.getByLabelText('درصد کارمزد پرداخت اقساطی'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('مبلغ پرداخت اقساطی'), { target: { value: '10000000' } })
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))

    expect(await screen.findByText('برای پرداخت اقساطی، انتخاب مشتری الزامی است.')).toBeInTheDocument()
    expect(createDraftSale).not.toHaveBeenCalled()
  })

  it('calculates and submits the Digipay split-payment payload', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([checkoutProduct])
    vi.mocked(getAllCustomers).mockResolvedValueOnce([checkoutCustomer])
    renderPage(<SaleCreatePage />)

    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: 'پرداخت اقساطی' }))
    fireEvent.change(screen.getByLabelText('مشتری *'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('درصد کارمزد پرداخت اقساطی'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('مبلغ پرداخت اقساطی'), { target: { value: '10000000' } })

    expect(screen.getByText('۶۰۰٬۰۰۰ تومان')).toBeInTheDocument()
    expect(screen.getByText('مبلغ نهایی').parentElement).toHaveTextContent('۱۲٬۶۰۰٬۰۰۰ تومان')
    const paymentSummary = screen.getByText('مبلغ کارمزد پرداخت اقساطی').closest('.digipay-summary') as HTMLElement
    expect(within(paymentSummary).getByText('مبلغ پرداخت اقساطی').parentElement).toHaveTextContent('۱۰٬۰۰۰٬۰۰۰ تومان')
    expect(within(paymentSummary).getByText('مبلغ پرداخت نقدی').parentElement).toHaveTextContent('۲٬۶۰۰٬۰۰۰ تومان')
    expect(screen.queryByLabelText('روش پرداخت باقی‌مانده')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))
    await waitFor(() => expect(createDraftSale).toHaveBeenCalledWith({ customer: 7, channel: 'store', payment_method: 'mixed' }))
    expect(completeSale).toHaveBeenCalledWith(13, {
      digipay_markup_percent: '5',
      payments: [
        { method: 'digipay', amount: '10000000' },
        { method: 'cash', amount: '2600000' },
      ],
    })
  })

  it('sends only Digipay when it covers the final amount and rejects overpayment', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([checkoutProduct])
    vi.mocked(getAllCustomers).mockResolvedValueOnce([checkoutCustomer])
    renderPage(<SaleCreatePage />)

    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: 'پرداخت اقساطی' }))
    fireEvent.change(screen.getByLabelText('مشتری *'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('درصد کارمزد پرداخت اقساطی'), { target: { value: '5' } })
    const amountInput = screen.getByLabelText('مبلغ پرداخت اقساطی')
    fireEvent.change(amountInput, { target: { value: '12600001' } })
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))
    expect(await screen.findByText('مبلغ پرداخت اقساطی نمی‌تواند بیشتر از مبلغ نهایی باشد.')).toBeInTheDocument()
    expect(createDraftSale).not.toHaveBeenCalled()

    fireEvent.change(amountInput, { target: { value: '12600000' } })
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))
    await waitFor(() => expect(createDraftSale).toHaveBeenCalledWith({ customer: 7, channel: 'store', payment_method: 'digipay' }))
    expect(completeSale).toHaveBeenCalledWith(13, {
      digipay_markup_percent: '5',
      payments: [{ method: 'digipay', amount: '12600000' }],
    })
  })

  it('deletes the temporary draft when checkout fails', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([checkoutProduct])
    vi.mocked(completeSale).mockRejectedValueOnce(new Error('پرداخت نامعتبر است.'))
    renderPage(<SaleCreatePage />)

    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))

    expect(await screen.findByText('پرداخت نامعتبر است.')).toBeInTheDocument()
    expect(deleteDraftSale).toHaveBeenCalledWith(13)
  })

  it('keeps Digipay and cash receipts separate from credit', async () => {
    vi.mocked(getAllProducts).mockResolvedValueOnce([checkoutProduct])
    vi.mocked(getAllCustomers).mockResolvedValueOnce([checkoutCustomer])
    renderPage(<SaleCreatePage />)
    fireEvent.change(await screen.findByLabelText('محصول'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: 'پرداخت اقساطی' }))
    fireEvent.change(screen.getByLabelText('مشتری *'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('درصد کارمزد پرداخت اقساطی'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('مبلغ پرداخت اقساطی'), { target: { value: '10000000' } })
    fireEvent.change(screen.getByLabelText('مانده نسیه'), { target: { value: '2000000' } })
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))
    await waitFor(() => expect(completeSale).toHaveBeenCalledWith(13, {
      digipay_markup_percent: '5',
      credit_amount: '2000000',
      payments: [{ method: 'digipay', amount: '10000000' }, { method: 'cash', amount: '600000' }],
    }))
  })
})
