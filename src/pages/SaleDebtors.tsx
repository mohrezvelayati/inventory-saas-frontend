import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ReceiptText, UserRound } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Pagination } from '../components/UI'
import { getSaleDebtors, getSaleDebtSummary, getSales } from '../features/sales/salesApi'
import { useAuth } from '../features/auth/useAuth'

const debtorsPath = '/sales/debtors'
const debtorKey = (page: number) => ['sales', 'debtors', page]
const money = (amount: string) => BigInt(amount).toLocaleString('fa-IR')
const invoicePath = (base: string, id: number) => `${base}${base.includes('?') ? '&' : '?'}customer_id=${id}`

export function SaleDebtorsPage() {
  return <div className="page list-page"><SaleDebtors /></div>
}

export function SaleDebtors({ basePath = debtorsPath }: { basePath?: string }) {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const rawId = params.get('customer_id') ?? ''
  const id = Number(rawId)
  if (!user?.membership?.permissions.includes('view_sales')) return <p className="empty-state">به فهرست مشتریان بدهکار دسترسی ندارید.</p>
  if (/^\d+$/.test(rawId) && Number.isSafeInteger(id) && id > 0) {
    return <DebtorInvoices key={id} customerId={id} basePath={basePath} canManageCustomers={user.membership.permissions.includes('manage_customers')} />
  }
  return <DebtorList basePath={basePath} />
}

export function DebtorsOverview() {
  const { user } = useAuth()
  const allowed = user?.membership?.permissions.includes('view_sales') ?? false
  const summary = useQuery({ queryKey: ['sales', 'debtors', 'summary', user?.membership?.store.id], queryFn: getSaleDebtSummary, enabled: allowed, retry: false })
  if (!allowed) return null
  return <section className="report-section card" aria-label="بدهی‌های باز مشتریان">
    <header><div><ReceiptText aria-hidden="true" /><span><strong>بدهی‌های باز مشتریان</strong><small>مانده فعلی فروشگاه، مستقل از بازه گزارش</small></span></div></header>
    {summary.isPending ? <p role="status">در حال دریافت بدهی‌ها…</p> :
      summary.isError ? <p role="alert">دریافت وضعیت بدهی‌ها ناموفق بود.</p> :
      <div className="inventory-report-grid">
        <div><span>جمع مانده بدهی</span><strong>{money(summary.data.outstanding_amount)} تومان</strong></div>
        <div><span>مشتریان بدهکار</span><strong>{summary.data.debtor_count.toLocaleString('fa-IR')}</strong></div>
        <div><span>فاکتورهای باز</span><strong>{summary.data.open_invoice_count.toLocaleString('fa-IR')}</strong></div>
      </div>}
    <Link className="secondary-button" to={debtorsPath}>مشاهده مشتریان بدهکار</Link>
  </section>
}

function DebtorList({ basePath }: { basePath: string }) {
  const [page, setPage] = useState(1)
  const debtors = useQuery({ queryKey: debtorKey(page), queryFn: () => getSaleDebtors(page), retry: false })

  return <section className="invoice-items" aria-label="مشتریان بدهکار">
    <h3>مشتریان بدهکار</h3>
    {debtors.isPending ? <p className="loading-state" role="status">در حال دریافت مشتریان بدهکار…</p> :
      debtors.isError ? <p className="form-alert" role="alert">دریافت مشتریان بدهکار ناموفق بود.</p> :
      !debtors.data.results.length ? <p className="empty-state">هیچ مشتری بدهکاری وجود ندارد</p> :
      debtors.data.results.map((debtor) => <Link className="invoice-row card entity-link" key={debtor.customer_id} to={invoicePath(basePath, debtor.customer_id)}>
        <span className="soft-icon"><UserRound aria-hidden="true" /></span>
        <div><strong>{debtor.customer_name}</strong><small>{debtor.open_invoice_count.toLocaleString('fa-IR')} فاکتور باز</small></div>
        <span><strong>{money(debtor.outstanding_amount)}</strong><small>تومان</small></span>
      </Link>)}
    <Pagination page={page} count={debtors.data?.count ?? 0} onChange={setPage} />
    {page > 1 && (debtors.isError || debtors.data?.results.length === 0) &&
      <button type="button" className="secondary-button" onClick={() => setPage(1)}>بازگشت به صفحه اول</button>}
  </section>
}

function DebtorInvoices({ customerId, basePath, canManageCustomers }: { customerId: number; basePath: string; canManageCustomers: boolean }) {
  const [page, setPage] = useState(1)
  const invoices = useQuery({
    queryKey: ['sales', 'debtor-invoices', customerId, page],
    queryFn: () => getSales({ customerId, outstanding: true, page }),
    retry: false,
  })

  return <section className="invoice-items" aria-label="فاکتورهای باز مشتری">
    <Link to={basePath} className="secondary-button">بازگشت به مشتریان بدهکار</Link>
    <h3>فاکتورهای باز مشتری{invoices.data?.results[0]?.customer_name ? ` · ${invoices.data.results[0].customer_name}` : ''}</h3>
    {canManageCustomers && <Link to={`/customers/${customerId}`} className="secondary-button">پرونده مشتری</Link>}
    {invoices.isPending ? <p className="loading-state" role="status">در حال دریافت فاکتورهای باز…</p> :
      invoices.isError ? <p className="form-alert" role="alert">دریافت فاکتورهای باز ناموفق بود.</p> :
      !invoices.data.results.length ? <p className="empty-state">این مشتری فاکتور بازی ندارد.</p> :
      invoices.data.results.map((sale) => <Link key={sale.id} to={`/sales/${sale.id}`} className="invoice-row card entity-link">
        <span className="soft-icon"><ReceiptText aria-hidden="true" /></span>
        <div><strong>{sale.sale_number === null ? 'فاکتور بدون شماره' : `فاکتور #${sale.sale_number.toLocaleString('fa-IR')}`}</strong><small>{new Date(sale.completed_at ?? sale.created_at).toLocaleDateString('fa-IR')}</small></div>
        <span><strong>{Number(sale.outstanding_amount).toLocaleString('fa-IR')}</strong><small>مانده نسیه (تومان)</small></span>
      </Link>)}
    <Pagination page={page} count={invoices.data?.count ?? 0} onChange={setPage} />
    {page > 1 && (invoices.isError || invoices.data?.results.length === 0) &&
      <button type="button" className="secondary-button" onClick={() => setPage(1)}>بازگشت به صفحه اول</button>}
  </section>
}
