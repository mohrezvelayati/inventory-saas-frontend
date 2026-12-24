import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, CheckCircle2, LoaderCircle, Plus, RotateCcw, ShoppingBag, Store } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, FilterButton, Pagination, SearchBox, StatusBadge } from '../components/UI'
import { getSales } from '../features/sales/salesApi'
import { useAuth } from '../features/auth/useAuth'
import type { Sale } from '../types/api'
import { SaleDebtors } from './SaleDebtors'

const statusMeta: Record<Sale['status'], { label: string; tone: string }> = {
  completed: { label: 'تکمیل‌شده', tone: 'success' },
  draft: { label: 'پیش‌نویس', tone: 'neutral' },
  cancelled: { label: 'لغو شده', tone: 'danger' },
}
const channelLabels: Record<Sale['channel'], string> = { store: 'حضوری', instagram: 'اینستاگرام', website: 'وب‌سایت', referral: 'معرفی', other: 'سایر' }
const paymentLabels: Record<Sale['payment_method'], string> = { cash: 'نقد', card: 'کارت پوز', online: 'کارت به کارت', digipay: 'پرداخت اقساطی', mixed: 'ترکیبی', credit: 'نسیه' }

export function SalesPage() {
  const { user } = useAuth()
  const permissions = user?.membership?.permissions ?? []
  const canViewSales = permissions.includes('view_sales')
  const [params, setParams] = useSearchParams()
  const showDebtors = params.get('view') === 'debtors'
  const rawCustomerId = params.get('customer_id') ?? ''
  const customerId = Number(rawCustomerId)
  const selectedDebtorId = /^\d+$/.test(rawCustomerId) && Number.isSafeInteger(customerId) && customerId > 0 ? customerId : null
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [channel, setChannel] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [outstanding, setOutstanding] = useState(false)
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['sales', status, search, page, channel, dateFrom, dateTo, outstanding],
    queryFn: () => getSales({ status, search, page, channel, dateFrom, dateTo, outstanding: outstanding || undefined }),
    enabled: !showDebtors,
  })
  const sales = data?.results ?? []
  const completed = data?.results.filter((item) => item.status === 'completed') ?? []
  const drafts = data?.results.filter((item) => item.status === 'draft') ?? []
  const revenue = completed.reduce((sum, item) => sum + Number(item.total_amount), 0)
  const debtControls = <div className="form-row">
    <button type="button" className="secondary-button" aria-pressed={!showDebtors && outstanding} onClick={() => {
      if (showDebtors) setParams({})
      setOutstanding(showDebtors || !outstanding)
      setStatus('')
      setPage(1)
    }}>{!showDebtors && outstanding ? 'نمایش همه فروش‌ها' : 'بدهی‌های باز'}</button>
    {canViewSales && <button type="button" className="secondary-button" aria-pressed={showDebtors} onClick={() => setParams(showDebtors ? {} : { view: 'debtors' })}>مشتریان بدهکار</button>}
  </div>

  if (showDebtors) return <div className="page list-page">
    {debtControls}
    {canViewSales ? <SaleDebtors customerId={selectedDebtorId} canManageCustomers={permissions.includes('manage_customers')} /> :
      <p className="empty-state">به فهرست مشتریان بدهکار دسترسی ندارید.</p>}
  </div>

  return (
    <div className="page list-page">
      <SearchBox placeholder="جستجو با شماره فروش یا مشتری..." value={search} onChange={(value) => { setSearch(value); setPage(1) }} />
      {debtControls}
      <div className="filters"><FilterButton icon={CheckCircle2} active={Boolean(status)} onClick={() => setFiltersOpen((value) => !value)}>وضعیت</FilterButton><FilterButton icon={CalendarDays} active={Boolean(dateFrom || dateTo)} onClick={() => setFiltersOpen((value) => !value)}>بازه زمانی</FilterButton><FilterButton icon={Store} active={Boolean(channel)} onClick={() => setFiltersOpen((value) => !value)}>کانال فروش</FilterButton></div>
      <div className="status-tabs">
        {[{ value: '', label: 'همه' }, { value: 'completed', label: 'تکمیل‌شده' }, { value: 'draft', label: 'پیش‌نویس' }, { value: 'cancelled', label: 'لغوشده' }].map((item) => <button key={item.value} className={status === item.value ? 'active' : ''} onClick={() => { setStatus(item.value); setPage(1) }}>{item.label}</button>)}
      </div>
      {filtersOpen && <section className="filter-panel card"><label>وضعیت<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">همه وضعیت‌ها</option><option value="completed">تکمیل‌شده</option><option value="draft">پیش‌نویس</option><option value="cancelled">لغوشده</option></select></label><label>کانال فروش<select value={channel} onChange={(event) => { setChannel(event.target.value); setPage(1) }}><option value="">همه کانال‌ها</option>{Object.entries(channelLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><div className="filter-date-row"><label>از تاریخ<input type="date" value={dateFrom} onChange={(event) => { const value = event.target.value; setDateFrom(value); if (dateTo && dateTo < value) setDateTo(''); setPage(1) }} /></label><label>تا تاریخ<input type="date" min={dateFrom} value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1) }} /></label></div><button className="filter-reset" type="button" onClick={() => { setStatus(''); setChannel(''); setDateFrom(''); setDateTo(''); setPage(1) }}><RotateCcw /> پاک‌کردن فیلترها</button></section>}
      <Link className="primary-button primary-link" to="/sales/new"><Plus /> ثبت فروش جدید</Link>
      <div className="summary-card card three-columns">
        <div><ShoppingBag /><strong>{revenue.toLocaleString('fa-IR')}</strong><span>فروش این صفحه</span></div>
        <div><CheckCircle2 className="green" /><strong>{completed.length.toLocaleString('fa-IR')}</strong><span>تکمیل‌شده</span></div>
        <div><CalendarDays className="orange" /><strong>{drafts.length.toLocaleString('fa-IR')}</strong><span>پیش‌نویس‌ها</span></div>
      </div>
      <div className="entity-list">
        {isPending && <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت فروش‌ها...</span></div>}
        {isError && <div className="error-state"><ShoppingBag /><strong>دریافت فروش‌ها ناموفق بود</strong><span>{(error as Error).message}</span></div>}
        {!isPending && !isError && (sales.length ? sales.map((sale) => {
          const meta = statusMeta[sale.status]
          const title = sale.sale_number === null ? 'پیش‌نویس فروش' : `فروش #${sale.sale_number.toLocaleString('fa-IR')}`
          return (
            <Link className="entity-card sale-card card entity-link" to={`/sales/${sale.id}`} key={sale.id}>
              <span className="soft-icon"><ShoppingBag /></span>
              <div className="entity-main"><strong>{title}</strong><span>{new Date(sale.created_at).toLocaleString('fa-IR')}</span><small>کانال: {channelLabels[sale.channel]}</small><small>پرداخت: {paymentLabels[sale.payment_method]}</small>{outstanding && <small>{sale.customer_name} · مانده: {Number(sale.outstanding_amount).toLocaleString('fa-IR')} تومان</small>}</div>
              <div className="entity-side"><b>{Number(sale.total_amount).toLocaleString('fa-IR')}</b><span>تومان</span><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge><small>{sale.items.length.toLocaleString('fa-IR')} قلم کالا</small></div>
              <ArrowLeft className="chevron" />
            </Link>
          )
        }) : <EmptyState search={search || 'فروش‌ها'} />)}
      </div>
      <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
    </div>
  )
}
