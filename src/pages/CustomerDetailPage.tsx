import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ReceiptText } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Pagination } from '../components/UI'
import { useAuth } from '../features/auth/useAuth'
import { getCustomer } from '../features/customers/customersApi'
import { getSales } from '../features/sales/salesApi'
import { ApiError } from '../lib/api'

const noHistoryAccess = 'به تاریخچه خریدهای مشتری دسترسی ندارید.'

export function CustomerDetailPage() {
  const { customerId } = useParams()
  const id = Number(customerId)
  const validId = /^\d+$/.test(customerId ?? '') && Number.isSafeInteger(id) && id > 0
  const { user } = useAuth()
  const canViewSales = user?.membership?.permissions.includes('view_sales') ?? false
  const customer = useQuery({ queryKey: ['customers', 'detail', id], queryFn: () => getCustomer(id), enabled: validId, retry: false })

  return <div className="page detail-page">
    <div className="subpage-heading">
      <Link to="/customers" aria-label="بازگشت به مشتریان"><ArrowRight /></Link>
      <div>
        <h2>{customer.data?.full_name ?? 'اطلاعات مشتری'}</h2>
        {customer.data && <p dir="ltr">{customer.data.phone_number}</p>}
      </div>
    </div>
    {!validId ? <p className="form-alert" role="alert">شناسه مشتری نامعتبر است.</p> :
      customer.isPending ? <p className="loading-state" role="status">در حال دریافت اطلاعات مشتری…</p> :
      customer.isError ? <p className="form-alert" role="alert">دریافت اطلاعات مشتری ناموفق بود.</p> :
      <section className="invoice-items" aria-label="خریدهای مشتری">
        <h3>خریدهای مشتری</h3>
        {canViewSales ? <CustomerPurchases key={id} customerId={id} /> : <p className="empty-state">{noHistoryAccess}</p>}
      </section>}
  </div>
}

function CustomerPurchases({ customerId }: { customerId: number }) {
  const [page, setPage] = useState(1)
  const purchases = useQuery({
    queryKey: ['sales', 'customer-purchases', customerId, page],
    queryFn: () => getSales({ customerId, status: 'completed', page }),
    retry: false,
  })

  if (purchases.isPending) return <p className="loading-state" role="status">در حال دریافت خریدهای مشتری…</p>
  if (purchases.isError) {
    if (purchases.error instanceof ApiError && purchases.error.status === 403) return <p className="empty-state">{noHistoryAccess}</p>
    return <p className="form-alert" role="alert">دریافت خریدهای مشتری ناموفق بود.</p>
  }
  if (!purchases.data.results.length && page === 1) return <p className="empty-state">هنوز خریدی ثبت نشده</p>

  return <>
    {purchases.data.results.map((sale) => {
      const date = sale.completed_at ?? sale.created_at
      const balance = Number(sale.outstanding_amount ?? 0)
      return <Link key={sale.id} to={`/sales/${sale.id}`} className="invoice-row card entity-link">
        <span className="soft-icon"><ReceiptText aria-hidden="true" /></span>
        <div>
          <strong>{sale.sale_number === null ? 'فاکتور بدون شماره' : `فاکتور #${sale.sale_number.toLocaleString('fa-IR')}`}</strong>
          <small><time dateTime={date}>{new Date(date).toLocaleDateString('fa-IR')}</time></small>
          {balance > 0 && <small>مانده نسیه: {balance.toLocaleString('fa-IR')} تومان</small>}
        </div>
        <span><strong>{Number(sale.total_amount).toLocaleString('fa-IR')}</strong><small>تومان</small></span>
      </Link>
    })}
    {purchases.data.results.length ? <Pagination page={page} count={purchases.data.count} onChange={setPage} /> :
      <button type="button" className="secondary-button" onClick={() => setPage(1)}>بازگشت به صفحه اول خریدها</button>}
  </>
}
