import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Box,
  MessageCircleMore,
  PackagePlus,
  ShoppingCart,
  Store,
  LoaderCircle,
  TrendingUp,
  UserPlus,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/useAuth'
import { getDashboard, getReports } from '../features/dashboard/dashboardApi'
import { DebtorsOverview } from './SaleDebtors'
import { variantSizeLabel } from '../lib/variant'

const money = (value?: string) => value ? Number(value).toLocaleString('fa-IR') : '۰'
const localIsoDate = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function HomePage() {
  const { user } = useAuth()
  const storeName = user?.membership?.store.name ?? 'فروشگاه شما'
  const today = localIsoDate(new Date())
  const { data: dashboard, isPending, isError } = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard })
  const { data: todayReport, isPending: reportPending, isError: reportError } = useQuery({ queryKey: ['reports', 'home', today], queryFn: () => getReports(today, today) })

  if (isPending || reportPending) return <div className="loading-state home-loading"><LoaderCircle className="spin" /><span>در حال آماده‌سازی داشبورد...</span></div>
  if (isError || reportError || !dashboard || !todayReport) return <div className="error-state home-loading"><AlertTriangle /><strong>داشبورد دریافت نشد</strong><span>اتصال بک‌اند و دسترسی view_dashboard را بررسی کنید.</span></div>
  return (
    <div className="page home-page">
      <section className="store-hero card">
        <div className="store-identity">
          <span className="soft-icon"><Store /></span>
          <div><h2>{storeName}</h2></div>
        </div>
        <div className="store-illustration" aria-hidden="true">🏪</div>
        <div className="hero-metrics">
          <div><BarChart3 /><span>فروش امروز</span><strong>{money(dashboard.sales.revenue)}</strong><small>{dashboard.sales.orders_count.toLocaleString('fa-IR')} سفارش</small></div>
          <div><TrendingUp /><span>سود امروز</span><strong>{money(todayReport.sales.gross_profit)}</strong><small>تومان</small></div>
        </div>
      </section>

      <section>
        <h3 className="section-title">دسترسی سریع</h3>
        <div className="quick-actions">
          <Link to="/customers" className="quick-action"><UserPlus /><span>افزودن مشتری</span></Link>
          <Link to="/sales" className="quick-action"><ShoppingCart /><span>ثبت فروش</span></Link>
          <Link to="/products" className="quick-action"><PackagePlus /><span>افزودن محصول</span></Link>
          <Link to="/requests" className="quick-action"><MessageCircleMore /><span>ثبت درخواست</span></Link>
        </div>
      </section>

      <DebtorsOverview />

      <section>
        <h3 className="section-title">وضعیت امروز</h3>
        <div className="today-grid">
          <article className="stat-card"><ShoppingCart className="purple" /><span>سفارش امروز</span><strong>{dashboard.sales.orders_count.toLocaleString('fa-IR')}</strong><small>{money(dashboard.sales.discount)} تخفیف</small></article>
          <article className="stat-card"><AlertTriangle className="orange" /><span>کم‌موجود</span><strong>{dashboard.low_stock.length.toLocaleString('fa-IR')}</strong><small>محصول</small></article>
          <article className="stat-card"><MessageCircleMore className="orange" /><span>درخواست‌ها</span><strong>{dashboard.wanted.reduce((sum,item) => sum + item.wanted_count, 0).toLocaleString('fa-IR')}</strong><small>تقاضای ثبت‌شده</small></article>
          <article className="stat-card"><Box className="green" /><span>موجودی کل</span><strong>{dashboard.inventory.total_stock.toLocaleString('fa-IR')}</strong><small>{dashboard.inventory.total_variants.toLocaleString('fa-IR')} مورد</small></article>
        </div>
      </section>

      <section>
        <h3 className="section-title">هشدارها و فعالیت‌های اخیر</h3>
        <div className="activity-list card">
          {dashboard.low_stock.slice(0, 2).map((item) => <div key={`${item.product_name}-${item.size}`}><span className="activity-icon danger"><AlertTriangle /></span><p><strong>محصول کم‌موجود</strong><small>{item.product_name}، {variantSizeLabel(item.size)}؛ فقط {item.current_stock.toLocaleString('fa-IR')} عدد موجود است.</small></p><time>اکنون</time></div>)}
          {dashboard.wanted.slice(0, 1).map((item) => <div key={`${item.product_name}-${item.size}`}><span className="activity-icon purple"><MessageCircleMore /></span><p><strong>تقاضای پرتکرار</strong><small>{item.product_name} سایز {item.size}، {item.wanted_count.toLocaleString('fa-IR')} درخواست دارد.</small></p><time>اکنون</time></div>)}
          <Link to="/sales" className="all-link">مشاهده همه فعالیت‌ها <ArrowLeft size={16} /></Link>
        </div>
      </section>

      <section>
        <div className="section-heading"><h3 className="section-title">پرفروش‌ها</h3><Link to="/products">مشاهده همه</Link></div>
        <div className="top-products">
          {dashboard.products.slice(0, 4).map((product) => (
            <article key={product.product_name}><span className="product-visual" role="img" aria-label={`تصویر پیش‌فرض ${product.product_name}`}><Box aria-hidden="true" /></span><b>{product.product_name}</b><small>{product.sold_count.toLocaleString('fa-IR')} فروش</small><strong>محصول پرفروش</strong></article>
          ))}
        </div>
      </section>
    </div>
  )
}
