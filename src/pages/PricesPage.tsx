import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, LoaderCircle, Pencil, Save } from 'lucide-react'
import { Link } from 'react-router-dom'
import { MoneyInWords } from '../components/UI'
import { getProducts, updateVariant } from '../features/products/productApi'
import { SalePicker } from '../features/sales/SalePicker'
import { variantSizeLabel } from '../lib/variant'
import type { Product, ProductVariant } from '../types/api'

export function PricesPage() {
  const [product, setProduct] = useState<Product | null>(null)

  return <div className="page detail-page">
    <div className="subpage-heading">
      <Link to="/more" aria-label="بازگشت به بیشتر"><ArrowRight /></Link>
      <div><h2>مدیریت قیمت‌ها</h2><p>قیمت خرید و فروش هر سایز یا نوع محصول</p></div>
    </div>
    <section className="detail-form card">
      <p>تغییر قیمت فقط روی اقلامی اثر دارد که از این بعد به فاکتور اضافه می‌شوند. سود فاکتورهای قبلی عوض نمی‌شود.</p>
      <SalePicker label="انتخاب محصول" placeholder="جستجوی نام محصول…" queryScope="products" fetchPage={getProducts} selected={product} getLabel={(item) => item.name} onSelect={setProduct} />
    </section>
    {product && <ProductPrices key={product.id} product={product} onSave={(updated) => setProduct((current) =>
      current?.id === product.id ? { ...current, variants: current.variants.map((item) => item.id === updated.id ? updated : item) } : current
    )} />}
  </div>
}

function ProductPrices({ product, onSave }: { product: Product; onSave: (variant: ProductVariant) => void }) {
  const [editing, setEditing] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)

  return <section className="invoice-items" aria-label="قیمت‌های محصول">
    <h3>{product.name}</h3>
    {saved && <p className="form-success" role="status">قیمت‌ها ذخیره شدند.</p>}
    {!product.variants.length && <p className="empty-state">برای این محصول هنوز سایز یا نوعی ثبت نشده است.</p>}
    {product.variants.map((item) => editing === item.id ?
      <VariantPricesForm key={item.id} productId={product.id} variant={item} onClose={() => setEditing(null)} onSave={(updated) => { onSave(updated); setEditing(null); setSaved(true) }} /> :
      <article key={item.id} className="detail-form card">
        <h3>{variantSizeLabel(item.size)}</h3>
        <div className="form-row">
          <span>قیمت خرید: {Number(item.purchase_price).toLocaleString('fa-IR')} تومان</span>
          <span>قیمت فروش: {Number(item.sale_price).toLocaleString('fa-IR')} تومان</span>
        </div>
        <button type="button" className="secondary-button" disabled={editing !== null} onClick={() => { setSaved(false); setEditing(item.id) }}><Pencil /> ویرایش قیمت</button>
      </article>
    )}
  </section>
}

function VariantPricesForm({ productId, variant, onClose, onSave }: { productId: number; variant: ProductVariant; onClose: () => void; onSave: (variant: ProductVariant) => void }) {
  const queryClient = useQueryClient()
  const [purchasePrice, setPurchasePrice] = useState(variant.purchase_price)
  const [salePrice, setSalePrice] = useState(variant.sale_price)
  const [error, setError] = useState('')
  const update = useMutation({
    mutationFn: () => updateVariant(variant.id, { purchase_price: purchasePrice, sale_price: salePrice }),
    onSuccess: (updated) => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['product', productId] }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
      onSave(updated)
    },
    onError: (cause) => setError(cause.message),
  })

  return <form className="detail-form card" onSubmit={(event) => {
    event.preventDefault()
    if (update.isPending) return
    if (![purchasePrice, salePrice].every((price) => /^\d+$/.test(price) && Number.isSafeInteger(Number(price)))) {
      setError('قیمت خرید و فروش را به تومان و به‌صورت عدد صحیح نامنفی وارد کنید.')
      return
    }
    setError('')
    update.mutate()
  }}>
    <h3>{variantSizeLabel(variant.size)}</h3>
    <label>قیمت خرید (تومان)<input aria-label="قیمت خرید (تومان)" type="number" min="0" step="1" inputMode="numeric" value={purchasePrice} disabled={update.isPending} onChange={(event) => setPurchasePrice(event.target.value)} /><MoneyInWords value={purchasePrice} /></label>
    <label>قیمت فروش (تومان)<input aria-label="قیمت فروش (تومان)" type="number" min="0" step="1" inputMode="numeric" value={salePrice} disabled={update.isPending} onChange={(event) => setSalePrice(event.target.value)} /><MoneyInWords value={salePrice} /></label>
    {error && <p className="form-alert" role="alert">{error}</p>}
    <div className="form-row">
      <button type="submit" className="primary-button" disabled={update.isPending}>{update.isPending ? <LoaderCircle className="spin" /> : <Save />} ذخیره قیمت‌ها</button>
      <button type="button" className="secondary-button" disabled={update.isPending} onClick={onClose}>انصراف</button>
    </div>
  </form>
}
