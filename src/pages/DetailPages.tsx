import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Ban, Box, Camera, CheckCircle2, LoaderCircle, PackagePlus, Save, ShoppingBag, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { MoneyInWords, StatusBadge } from '../components/UI'
import { createVariant, deleteProduct, deleteVariant, getProduct, updateProduct, updateProductSalePrice } from '../features/products/productApi'
import { useAuth } from '../features/auth/useAuth'
import { ApiError } from '../lib/api'
import { createImagePreviewUrl, resolveImageUrl } from '../lib/image'
import { variantSizeLabel } from '../lib/variant'
import { cancelSale, deleteDraftSale, getSale, recordCreditRepayment } from '../features/sales/salesApi'
import type { CreditRepaymentInput, Product, Sale, UpdateProductSalePriceInput } from '../types/api'

const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024

function DetailLoading() { return <div className="loading-state home-loading"><LoaderCircle className="spin" /></div> }

export function ProductDetailPage() {
  const id = Number(useParams().productId)
  const [priceMessage, setPriceMessage] = useState('')
  const { data, isPending, isError } = useQuery({ queryKey: ['product', id], queryFn: () => getProduct(id), enabled: Number.isFinite(id) })
  if (isPending) return <DetailLoading />
  if (isError || !data) return <div className="error-state home-loading"><Box /><strong>محصول پیدا نشد</strong></div>
  return <ProductEditor key={data.updated_at} product={data} priceMessage={priceMessage} onPriceUpdated={() => setPriceMessage(data.variants.some((variant) => variant.without_size) ? 'قیمت فروش محصول با موفقیت تغییر کرد.' : 'قیمت فروش تمام سایزها با موفقیت تغییر کرد.')} />
}

function ProductEditor({ product, priceMessage, onPriceUpdated }: { product: Product; priceMessage: string; onPriceUpdated: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const [form, setForm] = useState({ name: product.name, description: product.description || '' })
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [imageViewerOpen, setImageViewerOpen] = useState(false)
  const [variant, setVariant] = useState({ size: '', without_size: false, purchase_price: '', sale_price: '' })
  const [priceModalOpen, setPriceModalOpen] = useState(false)
  const [error, setError] = useState('')
  const imageInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview) }, [imagePreview])
  const canManageCatalog = user?.membership?.permissions.includes('manage_catalog') ?? false
  const refresh = async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['product', product.id] }), queryClient.invalidateQueries({ queryKey: ['products'] })]) }
  const updateMutation = useMutation({
    mutationFn: () => updateProduct(product.id, {
      ...form,
      categories: product.categories,
      ...(imageFile ? { image: imageFile } : removeImage ? { image: null } : {}),
    }),
    onSuccess: async () => {
      await refresh()
      setImageFile(null)
      setImagePreview('')
      setRemoveImage(false)
    },
    onError: (mutationError) => setError((mutationError as Error).message),
  })
  const variantMutation = useMutation({ mutationFn: () => createVariant(product.id, variant.without_size ? { without_size: true, purchase_price: variant.purchase_price, sale_price: variant.sale_price } : variant), onSuccess: async () => { await refresh(); setVariant({ size: '', without_size: false, purchase_price: '', sale_price: '' }) }, onError: (mutationError) => setError((mutationError as Error).message) })
  const deleteVariantMutation = useMutation({ mutationFn: deleteVariant, onSuccess: refresh, onError: (mutationError) => setError((mutationError as Error).message) })
  const deleteMutation = useMutation({ mutationFn: () => deleteProduct(product.id), onSuccess: () => navigate('/products', { replace: true }), onError: (mutationError) => setError((mutationError as Error).message) })

  const hasSizelessVariant = product.variants.some((item) => item.without_size)
  const displayedImage = imagePreview || (removeImage ? null : resolveImageUrl(product.image))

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
    if (file.size > MAX_PRODUCT_IMAGE_SIZE) {
      setImageFile(null)
      setImagePreview('')
      event.target.value = ''
      setError('حجم تصویر نباید بیشتر از ۵ مگابایت باشد.')
      return
    }
    setError('')
    setRemoveImage(false)
    const previewUrl = createImagePreviewUrl(file)
    if (!previewUrl) { setError('پیش‌نمایش این تصویر قابل نمایش نیست.'); return }
    setImageFile(file)
    setImagePreview(previewUrl)
  }

  const resetImageInput = () => {
    setImageFile(null)
    setImagePreview('')
    if (imageInputRef.current) imageInputRef.current.value = ''
    if (cameraInputRef.current) cameraInputRef.current.value = ''
  }

  const markImageForRemoval = () => {
    resetImageInput()
    setRemoveImage(true)
  }

  return <div className="page detail-page">
    <div className="subpage-heading"><Link to="/products"><ArrowRight /></Link><div><h2>جزئیات محصول</h2><p>ویرایش اطلاعات و مدیریت سایزها</p></div></div>
    <section className="detail-hero card">{displayedImage ? <button type="button" className="detail-product-image-button" onClick={() => setImageViewerOpen(true)} aria-label={`نمایش بزرگ تصویر ${product.name}`}><img className="product-visual large product-image detail-product-image" src={displayedImage} alt={`تصویر ${product.name}`} /></button> : <span className="product-visual large" role="img" aria-label={`تصویر پیش‌فرض ${product.name}`}><Box aria-hidden="true" /></span>}<div><h2>{product.name}</h2><p>{hasSizelessVariant ? 'بدون سایز' : `${product.variants.length.toLocaleString('fa-IR')} سایز`} · موجودی {product.variants.reduce((sum, item) => sum + item.current_stock, 0).toLocaleString('fa-IR')}</p></div></section>
    {priceMessage && <p className="form-success"><CheckCircle2 />{priceMessage}</p>}
    <section className="detail-form card"><h3>اطلاعات محصول</h3><label>نام محصول<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label>توضیحات<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label>تصویر محصول<input ref={imageInputRef} type="file" accept="image/*" onChange={selectImage} disabled={updateMutation.isPending} /><small>حداکثر حجم: ۵ مگابایت</small></label><input ref={cameraInputRef} className="visually-hidden" type="file" accept="image/*" capture="environment" aria-label="ورودی دوربین محصول" onChange={selectImage} disabled={updateMutation.isPending} /><button type="button" className="image-action-button" onClick={() => cameraInputRef.current?.click()} disabled={updateMutation.isPending}><Camera /> گرفتن عکس با دوربین</button>{imageFile && <button type="button" className="image-action-button" onClick={resetImageInput} disabled={updateMutation.isPending}><X /> لغو انتخاب تصویر جدید</button>}{!imageFile && product.image && !removeImage && <button type="button" className="image-action-button danger" onClick={markImageForRemoval} disabled={updateMutation.isPending}><Trash2 /> حذف تصویر فعلی</button>}{removeImage && <div className="image-removal-notice"><span>تصویر پس از ذخیره حذف می‌شود.</span><button type="button" onClick={() => setRemoveImage(false)} disabled={updateMutation.isPending}>لغو حذف</button></div>}<button className="secondary-button" onClick={() => { setError(''); updateMutation.mutate() }} disabled={updateMutation.isPending}>{updateMutation.isPending ? <LoaderCircle className="spin" /> : <Save />} ذخیره تغییرات</button></section>
    <section className="variant-section"><h3>گونه‌های موجودی</h3>{canManageCatalog && product.variants.length > 0 && <button className="secondary-button" onClick={() => setPriceModalOpen(true)}><Save /> {hasSizelessVariant ? 'تغییر قیمت فروش' : 'تغییر قیمت همه سایزها'}</button>}{product.variants.map((item) => <article className="variant-row card" key={item.id}><span><strong>{variantSizeLabel(item.size)}</strong><small>موجودی {item.current_stock.toLocaleString('fa-IR')}</small></span><span><strong>{Number(item.sale_price).toLocaleString('fa-IR')}</strong><small>تومان</small></span><button onClick={() => window.confirm('این مورد حذف شود؟') && deleteVariantMutation.mutate(item.id)}><Trash2 /></button></article>)}</section>
    {!hasSizelessVariant && <section className="detail-form card"><h3>افزودن نوع موجودی</h3>{product.variants.length === 0 && <label className="inline-check"><input type="checkbox" checked={variant.without_size} onChange={(event) => setVariant({ ...variant, without_size: event.target.checked, size: '' })} />این محصول سایز ندارد</label>}<div className="form-row">{!variant.without_size && <label>سایز<input value={variant.size} onChange={(event) => setVariant({ ...variant, size: event.target.value })} /></label>}<label>قیمت خرید<input aria-label="قیمت خرید" type="number" value={variant.purchase_price} onChange={(event) => setVariant({ ...variant, purchase_price: event.target.value })} /><MoneyInWords value={variant.purchase_price} /></label></div><label>قیمت فروش<input aria-label="قیمت فروش" type="number" value={variant.sale_price} onChange={(event) => setVariant({ ...variant, sale_price: event.target.value })} /><MoneyInWords value={variant.sale_price} /></label><button className="secondary-button" onClick={() => { if ((!variant.without_size && !variant.size.trim()) || !variant.purchase_price || !variant.sale_price) { setError('نوع موجودی و قیمت‌ها را کامل کنید.'); return } variantMutation.mutate() }}><PackagePlus /> {variant.without_size ? 'افزودن محصول بدون سایز' : 'افزودن سایز'}</button></section>}
    {error && <p className="form-alert">{error}</p>}
    <button className="danger-button" onClick={() => window.confirm('محصول و تمام سایزهای آن حذف شوند؟') && deleteMutation.mutate()}><Trash2 /> حذف محصول</button>
    {priceModalOpen && <BulkSalePriceModal product={product} onClose={() => setPriceModalOpen(false)} onSuccess={onPriceUpdated} />}
    {imageViewerOpen && displayedImage && <div className="product-image-lightbox" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setImageViewerOpen(false)}><section role="dialog" aria-modal="true" aria-label={`تصویر بزرگ ${product.name}`}><button type="button" onClick={() => setImageViewerOpen(false)} aria-label="بستن تصویر"><X /></button><img src={displayedImage} alt={`تصویر بزرگ ${product.name}`} /></section></div>}
  </div>
}

function getSalePriceError(error: unknown) {
  if (error instanceof ApiError && error.data && 'sale_price' in error.data) {
    const fieldError = error.data.sale_price
    if (Array.isArray(fieldError)) return fieldError[0]
    if (typeof fieldError === 'string') return fieldError
  }
  return error instanceof Error ? error.message : 'تغییر قیمت ناموفق بود.'
}

function BulkSalePriceModal({ product, onClose, onSuccess }: { product: Product; onClose: () => void; onSuccess: () => void }) {
  const queryClient = useQueryClient()
  const [salePrice, setSalePrice] = useState('')
  const [error, setError] = useState('')
  const mutation = useMutation({
    mutationFn: (input: UpdateProductSalePriceInput) => updateProductSalePrice(product.id, input),
    onSuccess: async (updatedProduct) => {
      onClose()
      onSuccess()
      queryClient.setQueryData(['product', product.id], updatedProduct)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['product', product.id] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      ])
    },
    onError: (mutationError) => setError(getSalePriceError(mutationError)),
  })

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!salePrice.trim()) {
      setError('قیمت فروش جدید را وارد کنید.')
      return
    }
    const numericPrice = Number(salePrice)
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setError('قیمت فروش نمی‌تواند منفی باشد.')
      return
    }
    mutation.mutate({ sale_price: numericPrice })
  }

  const close = () => {
    if (!mutation.isPending) onClose()
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
    <section className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="bulk-price-title">
      <header><div><h2 id="bulk-price-title">{product.variants.some((variant) => variant.without_size) ? 'تغییر قیمت فروش' : 'تغییر قیمت همه سایزها'}</h2><p>{product.variants.some((variant) => variant.without_size) ? `قیمت فروش «${product.name}» تغییر می‌کند` : `قیمت فروش تمام ${product.variants.length.toLocaleString('fa-IR')} سایز «${product.name}» تغییر می‌کند`}؛ قیمت خرید بدون تغییر می‌ماند.</p></div><button type="button" onClick={close} disabled={mutation.isPending} aria-label="بستن"><X /></button></header>
      <form className="modal-form" onSubmit={submit} noValidate>
        <label>قیمت فروش جدید (تومان) *<input aria-label="قیمت فروش جدید (تومان) *" type="number" min="0" step="1" inputMode="numeric" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} autoFocus /><MoneyInWords value={salePrice} /></label>
        {error && <p className="form-alert">{error}</p>}
        <button className="primary-button" disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="spin" /> : <Save />} {product.variants.some((variant) => variant.without_size) ? 'اعمال قیمت' : 'اعمال قیمت برای همه سایزها'}</button>
      </form>
    </section>
  </div>
}

const saleStatus: Record<Sale['status'], { label: string; tone: string }> = { completed: { label: 'تکمیل‌شده', tone: 'success' }, draft: { label: 'پیش‌نویس', tone: 'neutral' }, cancelled: { label: 'لغو شده', tone: 'danger' } }
const salePaymentLabels: Record<Sale['payment_method'], string> = { cash: 'نقد', card: 'کارت پوز', online: 'کارت به کارت', digipay: 'پرداخت اقساطی', mixed: 'ترکیبی', credit: 'نسیه' }

export function SaleDetailPage() {
  const id = Number(useParams().saleId)
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: sale, isPending, isError } = useQuery({ queryKey: ['sale', id], queryFn: () => getSale(id), enabled: Number.isFinite(id) })
  const refresh = async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['sale', id] }), queryClient.invalidateQueries({ queryKey: ['sales'] }), queryClient.invalidateQueries({ queryKey: ['dashboard'] }), queryClient.invalidateQueries({ queryKey: ['products'] })]) }
  const cancelMutation = useMutation({ mutationFn: () => cancelSale(id), onSuccess: refresh })
  const deleteMutation = useMutation({ mutationFn: () => deleteDraftSale(id), onSuccess: () => navigate('/sales', { replace: true }) })
  if (isPending) return <DetailLoading />
  if (isError || !sale) return <div className="error-state home-loading"><ShoppingBag /><strong>فروش پیدا نشد</strong></div>
  const meta = saleStatus[sale.status]
  const title = sale.sale_number === null ? 'پیش‌نویس فروش' : `فروش #${sale.sale_number.toLocaleString('fa-IR')}`
  const payments = sale.payments ?? []
  const itemsAmount = sale.items_amount ?? sale.total_amount
  const markupAmount = Number(sale.digipay_markup_amount ?? 0)
  const outstanding = Number(sale.outstanding_amount ?? 0)
  const paid = Number(sale.paid_amount ?? (sale.status === 'draft' ? 0 : sale.total_amount))

  return <div className="page detail-page">
    <div className="subpage-heading"><Link to="/sales"><ArrowRight /></Link><div><h2>{title}</h2><p>{new Date(sale.created_at).toLocaleString('fa-IR')}</p></div></div>
    <section className="sale-total card"><ShoppingBag /><div><span>مبلغ نهایی</span><strong>{Number(sale.total_amount).toLocaleString('fa-IR')} <small>تومان</small></strong></div><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></section>
    <section className="invoice-items"><h3>اقلام فاکتور</h3>{sale.items.map((item) => <article className="invoice-row card" key={item.id}><span className="product-visual compact" role="img" aria-label={`تصویر پیش‌فرض ${item.product_name}`}><Box aria-hidden="true" /></span><div><strong>{item.product_name}</strong><small>{variantSizeLabel(item.size)} · تعداد {item.quantity.toLocaleString('fa-IR')}</small></div><span><strong>{Number(item.final_price).toLocaleString('fa-IR')}</strong><small>تومان</small></span></article>)}</section>
    <section className="sale-payment-breakdown card"><h3>خلاصه پرداخت</h3><div><span>مبلغ اقلام</span><strong>{Number(itemsAmount).toLocaleString('fa-IR')} تومان</strong></div>{markupAmount > 0 && <><div><span>درصد کارمزد پرداخت اقساطی</span><strong>{Number(sale.digipay_markup_percent).toLocaleString('fa-IR')}٪</strong></div><div><span>مبلغ کارمزد پرداخت اقساطی</span><strong>{markupAmount.toLocaleString('fa-IR')} تومان</strong></div></>}<div className="payment-final"><span>مبلغ نهایی</span><strong>{Number(sale.total_amount).toLocaleString('fa-IR')} تومان</strong></div>{payments.length > 0 && <div className="payment-list"><span>تفکیک پرداخت</span>{payments.map((payment) => <p key={payment.id}><span>{salePaymentLabels[payment.method]}</span><strong>{Number(payment.amount).toLocaleString('fa-IR')} تومان</strong></p>)}</div>}</section>
    <section className="sale-payment-breakdown card">
      <div><span>مبلغ دریافت‌شده</span><strong>{paid.toLocaleString('fa-IR')} تومان</strong></div>
      <div><span>مانده نسیه</span><strong>{outstanding.toLocaleString('fa-IR')} تومان</strong></div>
    </section>
    {sale.status === 'completed' && outstanding > 0 && user?.membership?.permissions.includes('create_sale') &&
      <CreditRepaymentForm key={id} saleId={id} outstanding={outstanding} />}
    <section className="sale-meta card"><div><span>کانال فروش</span><strong>{sale.channel}</strong></div><div><span>روش پرداخت</span><strong>{salePaymentLabels[sale.payment_method]}</strong></div><div><span>مشتری</span><strong>{sale.customer_name ?? 'بدون مشتری'}</strong></div></section>
    {sale.status === 'completed' && sale.completed_at && <section className="sale-completed-at card"><CheckCircle2 /><span><small>زمان تکمیل فروش</small><strong>{new Date(sale.completed_at).toLocaleString('fa-IR')}</strong></span></section>}
    {sale.status === 'completed' && <button className="danger-button" onClick={() => window.confirm('فروش لغو و موجودی کالاها بازگردانده شود؟') && cancelMutation.mutate()}><Ban /> لغو فروش و بازگردانی موجودی</button>}
    {sale.status === 'draft' && <button className="danger-button" onClick={() => window.confirm('پیش‌نویس حذف شود؟') && deleteMutation.mutate()}><Trash2 /> حذف پیش‌نویس</button>}
  </div>
}

function CreditRepaymentForm({ saleId, outstanding }: { saleId: number; outstanding: number }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<CreditRepaymentInput['method']>('cash')
  const [error, setError] = useState('')
  const pendingRequests = useRef(new Map<string, CreditRepaymentInput>())
  const submitting = useRef(false)
  const mutation = useMutation({
    mutationFn: (input: CreditRepaymentInput) => recordCreditRepayment(saleId, input),
    onSuccess: async (_receipt, input) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sale', saleId] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
      ])
      pendingRequests.current.delete(`${input.method}:${input.amount}`)
      setAmount('')
      setOpen(false)
    },
    onError: (cause) => setError(cause.message),
    onSettled: () => { submitting.current = false },
  })

  if (!open) return <button type="button" className="secondary-button" onClick={() => setOpen(true)}>ثبت دریافت</button>

  return <form className="detail-form card" onSubmit={(event) => {
    event.preventDefault()
    if (submitting.current) return
    const value = Number(amount)
    const key = `${method}:${value}`
    const previous = pendingRequests.current.get(key)
    if (!Number.isSafeInteger(value) || value <= 0 || (!previous && value > outstanding)) {
      setError('مبلغ دریافت باید عدد صحیح، بیشتر از صفر و حداکثر برابر مانده نسیه باشد.')
      return
    }
    const input = previous ?? { method, amount: String(value), request_id: crypto.randomUUID() }
    pendingRequests.current.set(key, input)
    submitting.current = true
    setError('')
    mutation.mutate(input)
  }}>
    <h3>ثبت دریافت نسیه</h3>
    <label>مبلغ دریافت<input type="number" step="1" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={mutation.isPending} /><MoneyInWords value={amount} /></label>
    <label>روش دریافت<select value={method} onChange={(event) => setMethod(event.target.value as CreditRepaymentInput['method'])} disabled={mutation.isPending}>
      <option value="cash">نقد</option><option value="card">کارت پوز</option><option value="online">کارت به کارت</option>
    </select></label>
    {error && <p className="form-alert" role="alert">{error}</p>}
    <button type="submit" className="primary-button" disabled={mutation.isPending}>{mutation.isPending ? 'در حال ثبت…' : 'تأیید دریافت'}</button>
    <button type="button" className="secondary-button" disabled={mutation.isPending} onClick={() => { setOpen(false); setError('') }}>بستن</button>
  </form>
}
