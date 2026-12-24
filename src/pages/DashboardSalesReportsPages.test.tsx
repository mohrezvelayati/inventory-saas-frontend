import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../features/auth/auth-context'
import App from '../App'
import { getDashboard, getReports } from '../features/dashboard/dashboardApi'
import { getCustomers } from '../features/customers/customersApi'
import { getProducts, updateVariant } from '../features/products/productApi'
import { addSaleItem, completeSale, createDraftSale, deleteDraftSale, getSaleDebtors, getSaleDebtSummary, getSales } from '../features/sales/salesApi'
import type { Customer, PermissionCode, Product, Sale } from '../types/api'
import { HomePage } from './HomePage'
import { ReportsPage } from './ReportsPage'
import { SaleCreatePage } from './SaleCreatePage'
import { SalesPage } from './SalesPage'

vi.mock('../features/dashboard/dashboardApi', () => ({ getDashboard: vi.fn(), getReports: vi.fn() }))
vi.mock('../features/customers/customersApi', async (importOriginal) => ({ ...await importOriginal<typeof import('../features/customers/customersApi')>(), getCustomers: vi.fn() }))
vi.mock('../features/products/productApi', async (importOriginal) => ({ ...await importOriginal<typeof import('../features/products/productApi')>(), getProducts: vi.fn(), updateVariant: vi.fn() }))
vi.mock('../features/sales/salesApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('../features/sales/salesApi')>(),
  addSaleItem: vi.fn(),
  completeSale: vi.fn(),
  createDraftSale: vi.fn(),
  deleteDraftSale: vi.fn(),
  getSaleDebtors: vi.fn(),
  getSaleDebtSummary: vi.fn(),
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

const resultPage = <T,>(results: T[]) => ({ results, count: results.length, next: null, previous: null })
const mockProducts = (products: Product[]) => vi.mocked(getProducts).mockResolvedValueOnce(resultPage(products))
const mockCustomers = (customers: Customer[]) => vi.mocked(getCustomers).mockResolvedValueOnce(resultPage(customers))

async function selectProduct() {
  fireEvent.click(screen.getByRole('button', { name: 'انتخاب محصول' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Air Max' }))
}

async function selectCustomer() {
  fireEvent.click(screen.getByRole('button', { name: /انتخاب مشتری/ }))
  fireEvent.click(await screen.findByRole('button', { name: /علی احمدی/ }))
}

function renderPage(page: React.ReactNode, withAuth = false, permissions: PermissionCode[] = ['view_dashboard', 'view_sales'], path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const content = <QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[path]}>{page}</MemoryRouter></QueryClientProvider>
  if (!withAuth) { render(content); return queryClient }
  const auth: AuthContextValue = {
    status: 'authenticated',
    user: {
      id: 1,
      username: 'manager',
      full_name: 'مدیر',
      phone_number: '09123456789',
      is_demo: false,
      membership: { id: 1, role: 'manager', permissions, store: { id: 1, name: 'فروشگاه تست' } },
    },
    login: vi.fn(),
    loginDemo: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }
  render(<AuthContext.Provider value={auth}>{content}</AuthContext.Provider>)
  return queryClient
}

describe('dashboard, sales, and reports UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getDashboard).mockResolvedValue(dashboard)
    vi.mocked(getReports).mockResolvedValue(report)
    vi.mocked(getSales).mockResolvedValue({ count: 0, next: null, previous: null, results: [] })
    vi.mocked(getSaleDebtors).mockResolvedValue(resultPage([]))
    vi.mocked(getSaleDebtSummary).mockResolvedValue({ outstanding_amount: '0', debtor_count: 0, open_invoice_count: 0 })
    vi.mocked(getProducts).mockResolvedValue(resultPage([]))
    vi.mocked(getCustomers).mockResolvedValue(resultPage([]))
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
    expect(screen.queryByRole('region', { name: 'بدهی‌های باز مشتریان' })).not.toBeInTheDocument()
    expect(getSaleDebtors).not.toHaveBeenCalled()
    expect(getSaleDebtSummary).not.toHaveBeenCalled()
  })

  it('removes the floating plus button from the sales list', async () => {
    renderPage(<SalesPage />, true)

    await screen.findByText(/فروش‌ها/)
    expect(screen.queryByLabelText('ثبت فروش')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ثبت فروش جدید/ })).toBeInTheDocument()
  })

  it('shows store sale numbers while keeping internal ids in links', async () => {
    vi.mocked(getSales).mockResolvedValueOnce({ count: 2, next: null, previous: null, results: [completedSale, draftSale] })
    renderPage(<SalesPage />, true)

    const completedLink = await screen.findByRole('link', { name: /فروش #۳/ })
    expect(completedLink).toHaveAttribute('href', '/sales/12')
    expect(screen.queryByText('فروش #۱۲')).not.toBeInTheDocument()
    expect(screen.getByText('پیش‌نویس فروش')).toBeInTheDocument()
  })

  it('shows Digipay and mixed payment labels in the sales list', async () => {
    vi.mocked(getSales).mockResolvedValueOnce({ count: 2, next: null, previous: null, results: [{ ...completedSale, payment_method: 'mixed' }, { ...draftSale, payment_method: 'digipay' }] })
    renderPage(<SalesPage />, true)

    expect(await screen.findByText('پرداخت: ترکیبی')).toBeInTheDocument()
    expect(screen.getByText('پرداخت: پرداخت اقساطی')).toBeInTheDocument()
  })

  it('keeps the normal sales list without the open-debt toggle', async () => {
    vi.mocked(getSales).mockResolvedValueOnce(resultPage([completedSale]))
    renderPage(<SalesPage />, true)
    await screen.findByRole('link', { name: /فروش #۳/ })
    expect(screen.queryByRole('button', { name: /بدهی‌های باز|نمایش همه فروش‌ها/ })).not.toBeInTheDocument()
    expect(getSales).not.toHaveBeenCalledWith(expect.objectContaining({ outstanding: true }))
  })

  it('preserves the server order and totals, paginates debtors, and opens only the selected customer’s open invoices', async () => {
    const first = { customer_id: 7, customer_name: 'علی احمدی', outstanding_amount: '9007199254740993', open_invoice_count: 2 }
    const second = { customer_id: 8, customer_name: 'مریم حسینی', outstanding_amount: '2000000', open_invoice_count: 1 }
    vi.mocked(getSaleDebtors).mockImplementation(async (page) => ({ ...resultPage(page === 1 ? [first, second] : [second]), count: 21 }))
    vi.mocked(getSales).mockImplementation(async (filters) => resultPage(filters?.customerId === 8 ? [{ ...completedSale, customer_name: second.customer_name, outstanding_amount: '2000000' }] : []))
    renderPage(<SalesPage />, true, ['view_sales', 'manage_customers'])
    expect(getSaleDebtors).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'مشتریان بدهکار' }))
    const region = within(await screen.findByRole('region', { name: 'مشتریان بدهکار' }))
    const rows = await region.findAllByRole('link')
    expect(rows[0]).toHaveTextContent('علی احمدی')
    expect(rows[0]).toHaveTextContent('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳')
    expect(rows[0]).toHaveTextContent('۲ فاکتور باز')
    expect(rows[1]).toHaveTextContent('مریم حسینی')
    fireEvent.click(region.getByRole('navigation', { name: 'صفحه‌بندی' }).querySelector('button:last-child')!)
    await waitFor(() => expect(getSaleDebtors).toHaveBeenLastCalledWith(2))
    fireEvent.click(await screen.findByRole('link', { name: /مریم حسینی/ }))
    expect(await screen.findByRole('link', { name: /فاکتور #۳/ })).toHaveAttribute('href', '/sales/12')
    expect(getSales).toHaveBeenLastCalledWith({ customerId: 8, outstanding: true, page: 1 })
    expect(screen.getByRole('link', { name: 'پرونده مشتری' })).toHaveAttribute('href', '/customers/8')
  })

  it('does not request debtors or invoices through a direct URL without view_sales', () => {
    renderPage(<SalesPage />, true, ['create_sale', 'manage_customers'], '/sales?view=debtors&customer_id=7')
    expect(screen.getByText('به فهرست مشتریان بدهکار دسترسی ندارید.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'مشتریان بدهکار' })).not.toBeInTheDocument()
    expect(getSaleDebtors).not.toHaveBeenCalled()
    expect(getSales).not.toHaveBeenCalled()
  })

  it('shows no customer-file link to a sales viewer without manage_customers', async () => {
    renderPage(<SalesPage />, true, ['view_sales'], '/sales?view=debtors&customer_id=7')
    expect(await screen.findByText('این مشتری فاکتور بازی ندارد.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'پرونده مشتری' })).not.toBeInTheDocument()
  })

  it('shows an empty state when there are no debtors', async () => {
    renderPage(<SalesPage />, true, ['view_sales'], '/sales?view=debtors')
    expect(await screen.findByText('هیچ مشتری بدهکاری وجود ندارد')).toBeInTheDocument()
  })

  it('links separately to debtors from More and shows the outstanding overview in reports', async () => {
    vi.mocked(getSaleDebtors).mockResolvedValue(resultPage([{ customer_id: 7, customer_name: 'علی احمدی', outstanding_amount: '2000000', open_invoice_count: 1 }]))
    vi.mocked(getSaleDebtSummary).mockResolvedValue({ outstanding_amount: '9007199254740993', debtor_count: 21, open_invoice_count: 37 })
    renderPage(<App />, true, ['view_dashboard', 'view_sales'], '/more')
    const main = within(screen.getByRole('main'))
    const debtorsLink = main.getByRole('link', { name: /بدهی مشتریان/ })
    expect(debtorsLink).toHaveAttribute('href', '/sales/debtors')
    fireEvent.click(debtorsLink)
    const debtor = await main.findByRole('link', { name: /علی احمدی/ })
    expect(debtor).toHaveAttribute('href', '/sales/debtors?customer_id=7')
    fireEvent.click(debtor)
    expect(await main.findByText('این مشتری فاکتور بازی ندارد.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'بیشتر' }))
    fireEvent.click(main.getByRole('link', { name: 'گزارش‌ها' }))
    const overview = within(await main.findByRole('region', { name: 'بدهی‌های باز مشتریان' }))
    expect(await overview.findByText('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳ تومان')).toBeInTheDocument()
    expect(overview.getByText('۲۱')).toBeInTheDocument()
    expect(overview.getByText('۳۷')).toBeInTheDocument()
    expect(overview.getByRole('link', { name: 'مشاهده مشتریان بدهکار' })).toHaveAttribute('href', '/sales/debtors')
  })

  it('does not request debt totals for report viewers without view_sales', async () => {
    renderPage(<ReportsPage />, true, ['view_dashboard'], '/reports')
    await screen.findByRole('heading', { name: 'گزارش‌ها' })
    expect(screen.queryByRole('region', { name: 'بدهی‌های باز مشتریان' })).not.toBeInTheDocument()
    expect(getSaleDebtSummary).not.toHaveBeenCalled()
  })

  it('lets a catalog manager find a product and save both current variant prices', async () => {
    mockProducts([checkoutProduct])
    vi.mocked(updateVariant).mockResolvedValueOnce({ ...checkoutProduct.variants[0], purchase_price: '9000000', sale_price: '13000000' })
    renderPage(<App />, true, ['manage_catalog'], '/more')
    fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: /مدیریت قیمت‌ها/ }))
    await selectProduct()
    expect(screen.getByText('قیمت خرید: ۸٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument()
    expect(screen.getByText('قیمت فروش: ۱۲٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'ویرایش قیمت' }))
    fireEvent.change(screen.getByLabelText('قیمت خرید (تومان)'), { target: { value: '9000000' } })
    fireEvent.change(screen.getByLabelText('قیمت فروش (تومان)'), { target: { value: '13000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره قیمت‌ها' }))
    expect(await screen.findByText('قیمت‌ها ذخیره شدند.')).toBeInTheDocument()
    expect(updateVariant).toHaveBeenCalledWith(4, { purchase_price: '9000000', sale_price: '13000000' })
    expect(screen.getByText('قیمت خرید: ۹٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument()
  })

  it('blocks direct access to pricing without manage_catalog', () => {
    renderPage(<App />, true, ['create_sale'], '/settings/prices')
    expect(screen.getByText('به این بخش دسترسی ندارید')).toBeInTheDocument()
    expect(getProducts).not.toHaveBeenCalled()
    expect(updateVariant).not.toHaveBeenCalled()
  })

  it.each([
    ['2000000', 'mixed', [{ method: 'card', amount: '10000000' }]],
    ['12000000', 'credit', []],
  ])('requires a customer for credit %s and submits only received payments', async (credit, paymentMethod, payments) => {
    mockProducts([checkoutProduct])
    mockCustomers([checkoutCustomer])
    renderPage(<SaleCreatePage />)
    await selectProduct()
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.change(screen.getByLabelText('مانده نسیه'), { target: { value: credit } })
    const submit = screen.getByRole('button', { name: /تکمیل فروش/ })
    fireEvent.click(submit)
    expect(await screen.findByText('برای فروش نسیه، انتخاب مشتری الزامی است.')).toBeInTheDocument()
    expect(createDraftSale).not.toHaveBeenCalled()
    await selectCustomer()
    fireEvent.click(submit)
    await waitFor(() => expect(completeSale).toHaveBeenCalledWith(13, { payments, credit_amount: credit, digipay_markup_percent: '0' }))
    expect(createDraftSale).toHaveBeenCalledWith({ customer: 7, channel: 'store', payment_method: paymentMethod })
  })

  it('adds a today report preset and labels gross profit as profit', async () => {
    renderPage(<ReportsPage />, true)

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

  it('searches and browses products and customers without fetching either full list', async () => {
    vi.mocked(getProducts).mockImplementation(async ({ search, page } = {}) => {
      if (search === 'Air') return resultPage([checkoutProduct])
      if (page === 2) return { ...resultPage([checkoutProduct]), count: 21, previous: '?page=1' }
      return { ...resultPage([{ ...checkoutProduct, id: 2, name: 'Other product' }]), count: 21, next: '?page=2' }
    })
    vi.mocked(getCustomers).mockImplementation(async ({ search } = {}) => resultPage(search === '0912' ? [checkoutCustomer] : []))
    renderPage(<SaleCreatePage />)
    expect(getProducts).not.toHaveBeenCalled()
    expect(getCustomers).not.toHaveBeenCalled()
    const productTrigger = screen.getByRole('button', { name: 'انتخاب محصول' })
    fireEvent.click(productTrigger)
    expect(await screen.findByRole('button', { name: 'Other product' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'صفحه بعد' }))
    expect(await screen.findByRole('button', { name: 'Air Max' })).toBeInTheDocument()
    const search = screen.getByPlaceholderText('جستجوی نام محصول…')
    fireEvent.change(search, { target: { value: 'Air' } })
    await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith({ search: 'Air', page: 1 }))
    fireEvent.click(await screen.findByRole('button', { name: 'Air Max' }))
    expect(productTrigger).toHaveTextContent('Air Max')
    expect(productTrigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByLabelText('سایز / نوع')).toContainElement(screen.getByRole('option', { name: /سایز 40/ }))

    fireEvent.click(screen.getByRole('button', { name: /انتخاب مشتری/ }))
    fireEvent.change(screen.getByPlaceholderText('جستجوی نام یا شماره مشتری…'), { target: { value: '0912' } })
    fireEvent.click(await screen.findByRole('button', { name: /علی احمدی/ }))
    expect(getCustomers).toHaveBeenLastCalledWith({ search: '0912', page: 1 })
    fireEvent.click(screen.getByRole('button', { name: /انتخاب مشتری.*علی احمدی/ }))
    fireEvent.click(screen.getByRole('button', { name: 'بدون مشتری' }))
    expect(screen.getByRole('button', { name: 'انتخاب مشتری (اختیاری)' })).toBeInTheDocument()
  })

  it('shows the entered discount in Persian words', async () => {
    mockProducts([{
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

    await selectProduct()
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.change(screen.getByLabelText('تخفیف'), { target: { value: '1000000' } })

    expect(screen.getByText('یک میلیون تومان')).toBeInTheDocument()
  })

  it('shows the product image for an invoice item while creating a sale', async () => {
    mockProducts([{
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

    await selectProduct()
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))

    expect(screen.getByRole('img', { name: 'تصویر Air Max' })).toHaveAttribute('src', 'https://api.example.com/media/products/air-max.png')
  })

  it('sends one full-amount payment for a normal sale', async () => {
    mockProducts([checkoutProduct])
    renderPage(<SaleCreatePage />)

    await selectProduct()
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
    mockProducts([checkoutProduct])
    renderPage(<SaleCreatePage />)

    await selectProduct()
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
    mockProducts([checkoutProduct])
    mockCustomers([checkoutCustomer])
    renderPage(<SaleCreatePage />)

    await selectProduct()
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: 'پرداخت اقساطی' }))
    await selectCustomer()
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
    mockProducts([checkoutProduct])
    mockCustomers([checkoutCustomer])
    renderPage(<SaleCreatePage />)

    await selectProduct()
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: 'پرداخت اقساطی' }))
    await selectCustomer()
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
    mockProducts([checkoutProduct])
    vi.mocked(completeSale).mockRejectedValueOnce(new Error('پرداخت نامعتبر است.'))
    renderPage(<SaleCreatePage />)

    await selectProduct()
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))

    expect(await screen.findByText('پرداخت نامعتبر است.')).toBeInTheDocument()
    expect(deleteDraftSale).toHaveBeenCalledWith(13)
  })

  it('keeps Digipay and cash receipts separate from credit', async () => {
    mockProducts([checkoutProduct])
    mockCustomers([checkoutCustomer])
    const queryClient = renderPage(<SaleCreatePage />)
    queryClient.setQueryData(['sales', 'debtors', 1], resultPage([]))
    await selectProduct()
    fireEvent.change(screen.getByLabelText('سایز / نوع'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن به فاکتور/ }))
    fireEvent.click(screen.getByRole('button', { name: 'پرداخت اقساطی' }))
    await selectCustomer()
    fireEvent.change(screen.getByLabelText('درصد کارمزد پرداخت اقساطی'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('مبلغ پرداخت اقساطی'), { target: { value: '10000000' } })
    fireEvent.change(screen.getByLabelText('مانده نسیه'), { target: { value: '2000000' } })
    fireEvent.click(screen.getByRole('button', { name: /تکمیل فروش/ }))
    await waitFor(() => expect(completeSale).toHaveBeenCalledWith(13, {
      digipay_markup_percent: '5',
      credit_amount: '2000000',
      payments: [{ method: 'digipay', amount: '10000000' }, { method: 'cash', amount: '600000' }],
    }))
    await waitFor(() => expect(queryClient.getQueryState(['sales', 'debtors', 1])?.isInvalidated).toBe(true))
  })
})
