import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ReceiptText, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Pagination } from '../components/UI'
import { getSaleDebtors, getSales } from '../features/sales/salesApi'

export function SaleDebtors({ customerId, canManageCustomers }: { customerId: number | null; canManageCustomers: boolean }) {
  if (customerId !== null) return <DebtorInvoices key={customerId} customerId={customerId} canManageCustomers={canManageCustomers} />
  return <DebtorList />
}

function DebtorList() {
  const [page, setPage] = useState(1)
  const debtors = useQuery({ queryKey: ['sales', 'debtors', page], queryFn: () => getSaleDebtors(page), retry: false })

  return <section className="invoice-items" aria-label="مشتریان بدهکار">
    <h3>مشتریان بدهکار</h3>
    {debtors.isPending ? <p className="loading-state" role="status">در حال دریافت مشتریان بدهکار…</p> :
      debtors.isError ? <p className="form-alert" role="alert">دریافت مشتریان بدهکار ناموفق بود.</p> :
      !debtors.data.results.length ? <p className="empty-state">هیچ مشتری بدهکاری وجود ندارد</p> :
      debtors.data.results.map((debtor) => <Link className="invoice-row card entity-link" key={debtor.customer_id} to={`/sales?view=debtors&customer_id=${debtor.customer_id}`}>
        <span className="soft-icon"><UserRound aria-hidden="true" /></span>
        <div><strong>{debtor.customer_name}</strong><small>{debtor.open_invoice_count.toLocaleString('fa-IR')} فاکتور باز</small></div>
        <span><strong>{BigInt(debtor.outstanding_amount).toLocaleString('fa-IR')}</strong><small>تومان</small></span>
      </Link>)}
    <Pagination page={page} count={debtors.data?.count ?? 0} onChange={setPage} />
    {page > 1 && (debtors.isError || debtors.data?.results.length === 0) &&
      <button type="button" className="secondary-button" onClick={() => setPage(1)}>بازگشت به صفحه اول</button>}
  </section>
}

function DebtorInvoices({ customerId, canManageCustomers }: { customerId: number; canManageCustomers: boolean }) {
  const [page, setPage] = useState(1)
  const invoices = useQuery({
    queryKey: ['sales', 'debtor-invoices', customerId, page],
    queryFn: () => getSales({ customerId, outstanding: true, page }),
    retry: false,
  })

  return <section className="invoice-items" aria-label="فاکتورهای باز مشتری">
    <Link to="/sales?view=debtors" className="secondary-button">بازگشت به مشتریان بدهکار</Link>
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
