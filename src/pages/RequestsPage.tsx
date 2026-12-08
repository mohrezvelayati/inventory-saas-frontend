import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Box, Clock3, History, LoaderCircle, MessageCircleMore, Pencil, Plus, RotateCcw, SlidersHorizontal, Trash2, TrendingUp, UserRound, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EmptyState, FilterButton, Pagination, SearchBox, StatusBadge } from '../components/UI'
import { getAllCustomers } from '../features/customers/customersApi'
import { getAllProducts } from '../features/products/productApi'
import { createWantedProduct, deleteWantedProduct, getWantedCustomerRequests, getWantedProducts, updateWantedProduct } from '../features/wanted/wantedApi'
import { ApiError } from '../lib/api'
import { createImagePreviewUrl, resolveImageUrl } from '../lib/image'
import type { WantedProduct } from '../types/api'

const MAX_WANTED_IMAGE_SIZE = 5 * 1024 * 1024

export function RequestsPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [minCount, setMinCount] = useState('')
  const [productId, setProductId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [isCreateOpen, setCreateOpen] = useState(false)
  const [editingRequest, setEditingRequest] = useState<WantedProduct | null>(null)
  const [historyRequest, setHistoryRequest] = useState<WantedProduct | null>(null)
  const [page, setPage] = useState(1)
  const { data: products } = useQuery({ queryKey: ['products', 'wanted-picker'], queryFn: getAllProducts })
  const { data, isPending, isError, error } = useQuery({ queryKey: ['wanted', search, page, minCount, productId, dateFrom, dateTo], queryFn: () => getWantedProducts({ search, page, minCount, productId, dateFrom, dateTo }) })
  const requests = data?.results ?? []
  const total = data?.results.reduce((sum, item) => sum + item.wanted_count, 0) ?? 0
  const popular = data?.results.filter((item) => item.wanted_count >= 5).length ?? 0
  const deleteMutation = useMutation({ mutationFn: deleteWantedProduct, onSuccess: async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['wanted'] }), queryClient.invalidateQueries({ queryKey: ['dashboard'] })]) } })

  return (
    <div className="page list-page">
      <SearchBox placeholder="جستجو در درخواست‌ها..." value={search} onChange={(value) => { setSearch(value); setPage(1) }} />
      <div className="filters filters--wide"><FilterButton icon={SlidersHorizontal} active={Boolean(minCount || productId || dateFrom || dateTo)} onClick={() => setFiltersOpen((value) => !value)}>فیلتر درخواست‌ها</FilterButton></div>
      {filtersOpen && <section className="filter-panel card"><label>حداقل تعداد درخواست<select value={minCount} onChange={(event) => { setMinCount(event.target.value); setPage(1) }}><option value="">بدون محدودیت</option><option value="2">۲ درخواست و بیشتر</option><option value="3">۳ درخواست و بیشتر</option><option value="5">۵ درخواست و بیشتر</option><option value="10">۱۰ درخواست و بیشتر</option></select></label><label>محصول<select value={productId} onChange={(event) => { setProductId(event.target.value); setPage(1) }}><option value="">همه محصولات</option>{products?.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label><div className="filter-date-row"><label>از تاریخ<input type="date" value={dateFrom} onChange={(event) => { const value = event.target.value; setDateFrom(value); if (dateTo && dateTo < value) setDateTo(''); setPage(1) }} /></label><label>تا تاریخ<input type="date" min={dateFrom} value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1) }} /></label></div><button className="filter-reset" type="button" onClick={() => { setMinCount(''); setProductId(''); setDateFrom(''); setDateTo(''); setPage(1) }}><RotateCcw /> پاک‌کردن فیلترها</button></section>}
      <button className="primary-button" onClick={() => setCreateOpen(true)}><Plus /> ثبت درخواست جدید</button>
      <div className="summary-card card three-columns">
        <div><Box /><strong>{data?.count ?? '—'}</strong><span>کالاهای درخواستی</span></div>
        <div><Clock3 className="orange" /><strong>{total.toLocaleString('fa-IR')}</strong><span>مجموع تقاضا</span></div>
        <div><TrendingUp /><strong>{popular.toLocaleString('fa-IR')}</strong><span>محبوب‌ترین‌ها</span></div>
      </div>
      <div className="entity-list">
        {isPending && <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت درخواست‌ها...</span></div>}
        {isError && <div className="error-state"><MessageCircleMore /><strong>دریافت درخواست‌ها ناموفق بود</strong><span>{(error as Error).message}</span></div>}
        {!isPending && !isError && (requests.length ? requests.map((request) => {
          const isPopular = request.wanted_count >= 5
          const productImage = resolveImageUrl(
            request.cover_image || products?.find((product) => product.id === request.product)?.image || null,
          )
          return (
            <article className={`entity-card request-card card ${isPopular ? 'featured' : ''}`} key={request.id}>
              {productImage ? <img className="product-visual product-image" src={productImage} alt={`تصویر ${request.product_name_display || request.product_name}`} loading="lazy" /> : <span className="product-visual" role="img" aria-label={`تصویر پیش‌فرض ${request.product_name_display || request.product_name}`}><Box aria-hidden="true" /></span>}
              <div className="entity-main"><strong>{request.product_name_display || request.product_name}</strong><span>{request.brand || 'بدون برند'} · سایز {request.size}</span><small>{new Date(request.created_at).toLocaleDateString('fa-IR')}</small></div>
              <div className="entity-side"><StatusBadge tone={isPopular ? 'purple' : 'info'}>{isPopular ? 'محبوب' : 'ثبت‌شده'}</StatusBadge><b>{request.wanted_count.toLocaleString('fa-IR')} درخواست</b><div className="request-actions"><button className="row-history" onClick={() => setHistoryRequest(request)} aria-label="تاریخچه مشتریان"><History /></button><button className="row-edit" onClick={() => setEditingRequest(request)} aria-label="ویرایش درخواست"><Pencil /></button><button className="row-delete" onClick={() => window.confirm('این درخواست کالا حذف شود؟') && deleteMutation.mutate(request.id)} aria-label="حذف درخواست"><Trash2 /></button></div></div>
              <ArrowLeft className="chevron" />
            </article>
          )
        }) : <EmptyState search={search || 'درخواست‌ها'} />)}
      </div>
      <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
      {isCreateOpen && <CreateWantedModal onClose={() => setCreateOpen(false)} />}
      {editingRequest && <EditWantedModal request={editingRequest} onClose={() => setEditingRequest(null)} />}
      {historyRequest && <WantedHistoryModal request={historyRequest} onClose={() => setHistoryRequest(null)} />}
    </div>
  )
}

function EditWantedModal({ request, onClose }: { request: WantedProduct; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: products } = useQuery({ queryKey: ['products', 'wanted-picker'], queryFn: getAllProducts })
  const [form, setForm] = useState({ product: request.product?.toString() ?? '', product_name: request.product_name, brand: request.brand, size: request.size })
  const [error, setError] = useState('')
  const mutation = useMutation({
    mutationFn: () => updateWantedProduct(request.id, { product: form.product ? Number(form.product) : null, product_name: form.product_name, brand: form.brand, size: form.size }),
    onSuccess: async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['wanted'] }), queryClient.invalidateQueries({ queryKey: ['dashboard'] })]); onClose() },
    onError: (mutationError) => setError((mutationError as Error).message),
  })
  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }))
  const selectProduct = (value: string) => { const selected = products?.find((item) => item.id === Number(value)); setForm((current) => ({ ...current, product: value, product_name: selected?.name ?? current.product_name })) }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="edit-wanted-title"><header><div><h2 id="edit-wanted-title">ویرایش درخواست</h2><p>اطلاعات کالای درخواستی را اصلاح کنید.</p></div><button onClick={onClose} aria-label="بستن"><X /></button></header><form className="modal-form" onSubmit={(event) => { event.preventDefault(); setError(''); if (!form.product_name.trim() || !form.size.trim()) { setError('نام محصول و سایز ضروری هستند.'); return } mutation.mutate() }}><label>محصول موجود در کاتالوگ (اختیاری)<select value={form.product} onChange={(event) => selectProduct(event.target.value)}><option value="">محصول خارج از کاتالوگ</option>{products?.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label><label>نام محصول *<input value={form.product_name} onChange={(event) => update('product_name', event.target.value)} /></label><div className="form-row"><label>برند<input value={form.brand} onChange={(event) => update('brand', event.target.value)} /></label><label>سایز *<input value={form.size} onChange={(event) => update('size', event.target.value)} /></label></div>{error && <p className="form-alert">{error}</p>}<button className="primary-button" disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="spin" /> : <Pencil />} ذخیره تغییرات</button></form></section></div>
}

function CreateWantedModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: products } = useQuery({ queryKey: ['products', 'wanted-picker'], queryFn: getAllProducts })
  const { data: customers, isPending: customersPending } = useQuery({ queryKey: ['customers', 'wanted-picker'], queryFn: getAllCustomers })
  const [form, setForm] = useState({ customer: '', product: '', product_name: '', brand: '', size: '' })
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState('')
  const [error, setError] = useState('')
  const imageInputRef = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview) }, [imagePreview])
  const mutation = useMutation({
    mutationFn: createWantedProduct,
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['wanted'] }), queryClient.invalidateQueries({ queryKey: ['dashboard'] })])
      onClose()
    },
    onError: (mutationError) => setError(mutationError instanceof ApiError ? mutationError.message : 'ثبت درخواست ناموفق بود.'),
  })
  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }))
  const selectProduct = (value: string) => {
    const selected = products?.find((item) => item.id === Number(value))
    setForm((current) => ({ ...current, product: value, product_name: selected?.name ?? current.product_name }))
  }
  const selectImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type || !file.type.startsWith('image/')) {
      setImageFile(null)
      setImagePreview('')
      event.target.value = ''
      setError('فقط فایل تصویری معتبر قابل انتخاب است.')
      return
    }
    if (file.size > MAX_WANTED_IMAGE_SIZE) {
      setImageFile(null)
      setImagePreview('')
      event.target.value = ''
      setError('حجم تصویر نباید بیشتر از ۵ مگابایت باشد.')
      return
    }
    setError('')
    const previewUrl = createImagePreviewUrl(file)
    if (!previewUrl) { event.target.value = ''; setError('پیش‌نمایش این تصویر قابل نمایش نیست.'); return }
    setImageFile(file)
    setImagePreview(previewUrl)
  }
  const clearImage = () => {
    setImageFile(null)
    setImagePreview('')
    if (imageInputRef.current) imageInputRef.current.value = ''
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!form.customer) { setError('انتخاب مشتری ضروری است.'); return }
    if (!form.product_name.trim() || !form.size.trim()) { setError('نام محصول و سایز ضروری هستند.'); return }
    mutation.mutate({ customer: Number(form.customer), product: form.product ? Number(form.product) : null, product_name: form.product_name.trim(), brand: form.brand.trim(), size: form.size.trim(), ...(imageFile ? { image: imageFile } : {}) })
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="create-wanted-title">
        <header><div><h2 id="create-wanted-title">ثبت درخواست جدید</h2><p>تقاضای مشتری برای کالای ناموجود را ثبت کنید.</p></div><button onClick={onClose} aria-label="بستن"><X /></button></header>
        <form className="modal-form" onSubmit={submit}>
          <label>مشتری *<select value={form.customer} onChange={(event) => update('customer', event.target.value)} disabled={customersPending}><option value="">{customersPending ? 'در حال دریافت مشتریان...' : 'انتخاب مشتری'}</option>{customers?.map((customer) => <option key={customer.id} value={customer.id}>{customer.full_name} — {customer.phone_number}</option>)}</select></label>
          {!customersPending && customers?.length === 0 && <p className="modal-empty-note">برای ثبت درخواست، ابتدا باید مشتری در فروشگاه ثبت شده باشد؛ در صورت نیاز از مدیر فروشگاه بخواهید مشتری را اضافه کند.</p>}
          <label>محصول موجود در کاتالوگ (اختیاری)<select value={form.product} onChange={(event) => selectProduct(event.target.value)}><option value="">محصول خارج از کاتالوگ</option>{products?.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
          <label>نام محصول *<input value={form.product_name} onChange={(event) => update('product_name', event.target.value)} placeholder="مثلاً Nike Dunk Low" /></label>
          <div className="form-row"><label>برند<input value={form.brand} onChange={(event) => update('brand', event.target.value)} placeholder="Nike" /></label><label>سایز *<input value={form.size} onChange={(event) => update('size', event.target.value)} placeholder="۴۲" /></label></div>
          <label>عکس مرجع کالا (اختیاری)<input ref={imageInputRef} type="file" accept="image/*" onChange={selectImage} disabled={mutation.isPending} /><small>حداکثر حجم: ۵ مگابایت</small></label>
          {imagePreview && <div className="product-image-preview"><img src={imagePreview} alt="پیش‌نمایش عکس مرجع کالا" /><button type="button" onClick={clearImage}><X /> حذف عکس انتخاب‌شده</button></div>}
          {error && <p className="form-alert">{error}</p>}
          <button className="primary-button" disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="spin" /> : <Plus />} ثبت درخواست</button>
        </form>
      </section>
    </div>
  )
}

function WantedHistoryModal({ request, onClose }: { request: WantedProduct; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['wanted', request.id, 'requests', page],
    queryFn: () => getWantedCustomerRequests(request.id, page),
  })

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="wanted-history-title">
        <header><div><h2 id="wanted-history-title">تاریخچه مشتریان</h2><p>{request.product_name_display || request.product_name} · سایز {request.size}</p></div><button type="button" onClick={onClose} aria-label="بستن"><X /></button></header>
        {isPending && <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت تاریخچه...</span></div>}
        {isError && <div className="error-state"><History /><strong>دریافت تاریخچه ناموفق بود</strong><span>{(error as Error).message}</span></div>}
        {!isPending && !isError && (data?.results.length ? <div className="wanted-history-list">{data.results.map((item) => {
          const imageUrl = resolveImageUrl(item.image)
          return <article className="wanted-history-row" key={item.id}>{imageUrl ? <a className="wanted-history-image" href={imageUrl} target="_blank" rel="noreferrer" aria-label={`مشاهده عکس مرجع ${request.product_name_display || request.product_name}`}><img src={imageUrl} alt={`عکس مرجع ${request.product_name_display || request.product_name}`} loading="lazy" /></a> : <span aria-label="بدون عکس مرجع"><UserRound /></span>}<div><strong>{item.customer_name || 'مشتری حذف‌شده یا نامشخص'}</strong><small>{item.customer_phone_number || 'شماره تماس در دسترس نیست'}</small><small>ثبت‌کننده: {item.created_by_name || 'کاربر حذف‌شده یا سیستم'}</small><time>{new Date(item.created_at).toLocaleString('fa-IR')}</time></div></article>
        })}</div> : <p className="muted-empty">هنوز سابقه مشتری برای این درخواست ثبت نشده است.</p>)}
        <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
      </section>
    </div>
  )
}
