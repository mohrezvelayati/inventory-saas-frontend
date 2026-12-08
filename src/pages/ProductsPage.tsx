import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Box, Grid2X2, LoaderCircle, PackageX, Plus, RotateCcw, Ruler, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, FilterButton, Pagination, SearchBox, StatusBadge } from '../components/UI'
import { createProduct, getAllCategories, getProducts } from '../features/products/productApi'
import { getAllInventory } from '../features/inventory/inventoryApi'
import { ApiError } from '../lib/api'
import { createImagePreviewUrl, resolveImageUrl } from '../lib/image'
import type { Product } from '../types/api'

const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024

function formatPrice(value?: string) {
  if (!value) return 'بدون قیمت'
  return `${Number(value).toLocaleString('fa-IR')} تومان`
}

function getProductStatus(product: Product) {
  const stock = product.variants.reduce((sum, variant) => sum + variant.current_stock, 0)
  if (stock === 0) return { label: 'ناموجود', tone: 'danger' }
  if (stock <= 2) return { label: 'کم‌موجود', tone: 'warning' }
  return { label: 'موجود', tone: 'success' }
}

export function ProductsPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [openFilter, setOpenFilter] = useState<'category' | 'size' | 'stock' | 'ordering' | ''>('')
  const [categoryId, setCategoryId] = useState('')
  const [size, setSize] = useState('')
  const [stockStatus, setStockStatus] = useState('')
  const [ordering, setOrdering] = useState('')
  const [isCreateOpen, setCreateOpen] = useState(false)
  const { data: categories } = useQuery({ queryKey: ['categories', 'product-filters'], queryFn: getAllCategories })
  const { data: inventory } = useQuery({ queryKey: ['inventory', 'product-filters'], queryFn: getAllInventory })
  const sizes = useMemo(() => {
    const unique = new Set(inventory?.flatMap((item) => item.size === null ? [] : [item.size.trim()]).filter(Boolean) ?? [])
    return [...unique].sort((a, b) => a.localeCompare(b, 'fa'))
  }, [inventory])
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['products', search, page, categoryId, size, stockStatus, ordering],
    queryFn: () => getProducts({ search, page, categoryId, size, stockStatus, ordering }),
  })
  const products = useMemo(() => data?.results ?? [], [data?.results])
  const totals = useMemo(() => products.reduce((result, product) => {
    const stock = product.variants.reduce((sum, variant) => sum + variant.current_stock, 0)
    if (stock === 0) result.out += 1
    else if (stock <= 2) result.low += 1
    return result
  }, { low: 0, out: 0 }), [products])

  return (
    <div className="page list-page">
      <SearchBox placeholder="جستجو در محصولات..." value={search} onChange={(value) => { setSearch(value); setPage(1) }} />
      <div className="filters filters--four"><FilterButton icon={Grid2X2} active={Boolean(categoryId) || openFilter === 'category'} onClick={() => setOpenFilter((value) => value === 'category' ? '' : 'category')}>دسته‌بندی</FilterButton><FilterButton icon={Ruler} active={Boolean(size) || openFilter === 'size'} onClick={() => setOpenFilter((value) => value === 'size' ? '' : 'size')}>سایز</FilterButton><FilterButton icon={SlidersHorizontal} active={Boolean(stockStatus) || openFilter === 'stock'} onClick={() => setOpenFilter((value) => value === 'stock' ? '' : 'stock')}>وضعیت موجودی</FilterButton><FilterButton icon={SlidersHorizontal} active={Boolean(ordering) || openFilter === 'ordering'} onClick={() => setOpenFilter((value) => value === 'ordering' ? '' : 'ordering')}>مرتب‌سازی</FilterButton></div>
      {openFilter && <section className="filter-panel card">{openFilter === 'category' && <label className="filter-full">دسته‌بندی<select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setPage(1) }}><option value="">همه دسته‌بندی‌ها</option>{categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}{openFilter === 'size' && <label className="filter-full">سایز<select value={size} onChange={(event) => { setSize(event.target.value); setPage(1) }}><option value="">همه سایزها</option>{sizes.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>}{openFilter === 'stock' && <label className="filter-full">وضعیت موجودی<select value={stockStatus} onChange={(event) => { setStockStatus(event.target.value); setPage(1) }}><option value="">همه وضعیت‌ها</option><option value="in_stock">موجود</option><option value="low_stock">کم‌موجود</option><option value="out_of_stock">ناموجود</option></select></label>}{openFilter === 'ordering' && <label className="filter-full">مرتب‌سازی<select value={ordering} onChange={(event) => { setOrdering(event.target.value); setPage(1) }}><option value="">قدیمی‌ترین</option><option value="-created">جدیدترین</option><option value="name">نام: الف تا ی</option><option value="-name">نام: ی تا الف</option></select></label>}<button className="filter-reset" type="button" onClick={() => { setCategoryId(''); setSize(''); setStockStatus(''); setOrdering(''); setPage(1) }}><RotateCcw /> پاک‌کردن فیلترها</button></section>}
      <button className="primary-button" onClick={() => setCreateOpen(true)}><Plus /> افزودن محصول جدید</button>
      <div className="summary-card card three-columns">
        <div><Box /><strong>{data?.count ?? '—'}</strong><span>کل محصولات</span></div>
        <div><SlidersHorizontal className="orange" /><strong>{totals.low}</strong><span>کم‌موجود این صفحه</span></div>
        <div><PackageX className="red" /><strong>{totals.out}</strong><span>ناموجود این صفحه</span></div>
      </div>
      <div className="entity-list">
        {isPending && <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت محصولات...</span></div>}
        {isError && <div className="error-state"><PackageX /><strong>دریافت محصولات ناموفق بود</strong><span>{(error as Error).message}</span></div>}
        {!isPending && !isError && (products.length ? products.map((product) => {
          const status = getProductStatus(product)
          const productImage = resolveImageUrl(product.image)
          return (
            <Link className="entity-card card entity-link" to={`/products/${product.id}`} key={product.id}>
              {productImage
                ? <img className="product-visual product-image" src={productImage} alt={`تصویر ${product.name}`} />
                : <span className="product-visual" role="img" aria-label={`تصویر پیش‌فرض ${product.name}`}><Box aria-hidden="true" /></span>}
              <div className="entity-main"><strong>{product.name}</strong><span>{product.description || 'بدون توضیحات'}</span><b>{formatPrice(product.variants[0]?.sale_price)}</b></div>
              <div className="entity-side"><StatusBadge tone={status.tone}>{status.label}</StatusBadge><span>{product.variants.some((variant) => variant.without_size) ? 'بدون سایز' : `${product.variants.length.toLocaleString('fa-IR')} سایز`}</span></div>
              <ArrowLeft className="chevron" />
            </Link>
          )
        }) : <EmptyState search={search || 'محصولات'} />)}
      </div>
      <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
      {isCreateOpen && <CreateProductModal onClose={() => setCreateOpen(false)} />}
    </div>
  )
}

function CreateProductModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: categories } = useQuery({ queryKey: ['categories', 'product-picker'], queryFn: getAllCategories })
  const [form, setForm] = useState({ name: '', description: '', category: '' })
  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState('')
  const [error, setError] = useState('')
  const imageInputRef = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview) }, [imagePreview])
  const mutation = useMutation({
    mutationFn: createProduct,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products'] })
      onClose()
    },
    onError: (mutationError) => setError(mutationError instanceof ApiError ? mutationError.message : 'ثبت محصول ناموفق بود.'),
  })

  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }))
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!form.name.trim()) { setError('نام محصول را وارد کنید.'); return }
    mutation.mutate({
      name: form.name.trim(),
      description: form.description,
      categories: form.category ? [Number(form.category)] : [],
      image: image ?? undefined,
    })
  }

  const selectImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type || !file.type.startsWith('image/')) {
      setImage(null)
      setImagePreview('')
      event.target.value = ''
      setError('فقط فایل تصویری معتبر قابل انتخاب است.')
      return
    }
    if (file.size > MAX_PRODUCT_IMAGE_SIZE) {
      setImage(null)
      setImagePreview('')
      event.target.value = ''
      setError('حجم تصویر نباید بیشتر از ۵ مگابایت باشد.')
      return
    }
    setError('')
    const previewUrl = createImagePreviewUrl(file)
    if (!previewUrl) { setError('پیش‌نمایش این تصویر قابل نمایش نیست.'); return }
    setImage(file)
    setImagePreview(previewUrl)
  }

  const clearImage = () => {
    setImage(null)
    setImagePreview('')
    if (imageInputRef.current) imageInputRef.current.value = ''
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="create-product-title">
        <header><div><h2 id="create-product-title">افزودن محصول</h2><p>مشخصات پایه محصول را ثبت کنید؛ سایز و موجودی بعداً اضافه می‌شوند.</p></div><button onClick={onClose} aria-label="بستن"><X /></button></header>
        <form className="modal-form" onSubmit={submit}>
          <label>نام محصول *<input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="مثلاً Nike Air Force 1" autoFocus /></label>
          <label>توضیحات<input value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="توضیح کوتاه محصول" /></label>
          <label>دسته‌بندی<select value={form.category} onChange={(event) => update('category', event.target.value)}><option value="">بدون دسته‌بندی</option>{categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label>تصویر محصول (اختیاری)<input ref={imageInputRef} type="file" accept="image/*" onChange={selectImage} /><small>حداکثر حجم: ۵ مگابایت</small></label>
          {imagePreview && <div className="product-image-preview"><img src={imagePreview} alt="پیش‌نمایش تصویر محصول" /><button type="button" onClick={clearImage}><Trash2 /> پاک‌کردن تصویر</button></div>}
          {error && <p className="form-alert">{error}</p>}
          <button className="primary-button" disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="spin" /> : <Plus />} ثبت محصول</button>
        </form>
      </section>
    </div>
  )
}
