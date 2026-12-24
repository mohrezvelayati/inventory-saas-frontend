import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Box, LoaderCircle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MoneyInWords } from '../components/UI'
import { getAllCustomers } from '../features/customers/customersApi'
import { getAllProducts } from '../features/products/productApi'
import { addSaleItem, completeSale, createDraftSale, deleteDraftSale } from '../features/sales/salesApi'
import { resolveImageUrl } from '../lib/image'
import { variantSizeLabel } from '../lib/variant'
import type { CompleteSaleInput, ProductVariant, Sale, SalePaymentMethod } from '../types/api'

type CartItem = { variant: ProductVariant; productName: string; productImage: string | null; quantity: number; discount: number }
type NormalPaymentMethod = Exclude<SalePaymentMethod, 'digipay'>

const normalPaymentLabels: Record<NormalPaymentMethod, string> = { cash: 'نقد', card: 'کارت پوز', online: 'کارت به کارت' }

export function SaleCreatePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: products, isPending: productsPending } = useQuery({ queryKey: ['products', 'sale-picker'], queryFn: getAllProducts })
  const { data: customers } = useQuery({ queryKey: ['customers', 'sale-picker'], queryFn: getAllCustomers, retry: false })
  const [cart, setCart] = useState<CartItem[]>([])
  const [selection, setSelection] = useState({ product: '', variant: '', quantity: 1 })
  const [customer, setCustomer] = useState('')
  const [channel, setChannel] = useState<Sale['channel']>('store')
  const [paymentMode, setPaymentMode] = useState<'normal' | 'digipay'>('normal')
  const [normalPayment, setNormalPayment] = useState<NormalPaymentMethod>('card')
  const [digipayMarkupPercent, setDigipayMarkupPercent] = useState('')
  const [digipayAmountInput, setDigipayAmountInput] = useState('')
  const [creditInput, setCreditInput] = useState('')
  const [error, setError] = useState('')
  const selectedProduct = products?.find((product) => product.id === Number(selection.product))
  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + Number(item.variant.sale_price) * item.quantity - item.discount, 0), [cart])
  const markupPercent = Number(digipayMarkupPercent)
  const markupAmount = paymentMode === 'digipay' && Number.isFinite(markupPercent) ? Math.round(subtotal * markupPercent / 100) : 0
  const finalAmount = subtotal + markupAmount
  const digipayAmount = Math.round(Number(digipayAmountInput) || 0)
  const creditAmount = Number(creditInput)
  const remainingAmount = finalAmount - creditAmount - (paymentMode === 'digipay' ? digipayAmount : 0)

  const addToCart = () => {
    const variant = selectedProduct?.variants.find((item) => item.id === Number(selection.variant))
    if (!selectedProduct || !variant) { setError('محصول و سایز را انتخاب کنید.'); return }
    if (selection.quantity > variant.current_stock) { setError('تعداد انتخاب‌شده بیشتر از موجودی است.'); return }
    setError('')
    setCart((current) => {
      const existing = current.find((item) => item.variant.id === variant.id)
      if (existing) return current.map((item) => item.variant.id === variant.id ? { ...item, quantity: item.quantity + selection.quantity } : item)
      return [...current, { variant, productName: selectedProduct.name, productImage: resolveImageUrl(selectedProduct.image), quantity: selection.quantity, discount: 0 }]
    })
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (!cart.length) throw new Error('حداقل یک کالا به فاکتور اضافه کنید.')
      if (!Number.isSafeInteger(creditAmount) || creditAmount < 0 || creditAmount > finalAmount) throw new Error('مانده نسیه باید مبلغ صحیح و بین صفر تا مبلغ نهایی باشد.')
      if (creditAmount > 0 && !customer) throw new Error('برای فروش نسیه، انتخاب مشتری الزامی است.')
      let paymentMethod: Sale['payment_method'] = normalPayment
      let completeInput: CompleteSaleInput = {
        digipay_markup_percent: '0',
        payments: remainingAmount > 0 ? [{ method: normalPayment, amount: String(remainingAmount) }] : [],
      }

      if (paymentMode === 'digipay') {
        if (!customer) throw new Error('برای پرداخت اقساطی، انتخاب مشتری الزامی است.')
        if (!digipayMarkupPercent.trim() || !Number.isFinite(markupPercent) || markupPercent < 0 || markupPercent > 100) throw new Error('درصد کارمزد پرداخت اقساطی باید بین ۰ تا ۱۰۰ باشد.')
        if (!digipayAmountInput.trim() || !Number.isFinite(Number(digipayAmountInput)) || digipayAmount <= 0) throw new Error('مبلغ پرداخت اقساطی باید بیشتر از صفر باشد.')
        if (digipayAmount > finalAmount) throw new Error('مبلغ پرداخت اقساطی نمی‌تواند بیشتر از مبلغ نهایی باشد.')
        if (remainingAmount < 0) throw new Error('مجموع مبلغ اقساطی و نسیه نمی‌تواند بیشتر از مبلغ نهایی باشد.')

        paymentMethod = remainingAmount > 0 ? 'mixed' : 'digipay'
        completeInput = {
          digipay_markup_percent: digipayMarkupPercent,
          payments: [
            { method: 'digipay', amount: String(digipayAmount) },
            ...(remainingAmount > 0 ? [{ method: 'cash', amount: String(remainingAmount) } as const] : []),
          ],
        }
      }

      if (creditAmount > 0) {
        completeInput.credit_amount = String(creditAmount)
        paymentMethod = completeInput.payments?.length ? 'mixed' : 'credit'
      }

      const draft = await createDraftSale({ customer: customer ? Number(customer) : null, channel, payment_method: paymentMethod })
      try {
        for (const item of cart) await addSaleItem(draft.id, { variant: item.variant.id, quantity: item.quantity, discount: item.discount })
        return await completeSale(draft.id, completeInput)
      } catch (submitError) {
        await deleteDraftSale(draft.id).catch(() => undefined)
        throw submitError
      }
    },
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['sales'] }), queryClient.invalidateQueries({ queryKey: ['dashboard'] }), queryClient.invalidateQueries({ queryKey: ['products'] })])
      navigate('/sales', { replace: true })
    },
    onError: (submitError) => setError((submitError as Error).message),
  })

  return (
    <div className="page sale-create-page">
      <div className="subpage-heading"><Link to="/sales" aria-label="بازگشت"><ArrowRight /></Link><div><h2>ثبت فروش جدید</h2><p>کالاهای فاکتور و اطلاعات پرداخت را وارد کنید.</p></div></div>
      <section className="sale-builder card">
        <h3>افزودن کالا</h3>
        {productsPending ? <div className="mini-loading"><LoaderCircle className="spin" /></div> : <>
          <label>محصول<select value={selection.product} onChange={(event) => setSelection({ product: event.target.value, variant: '', quantity: 1 })}><option value="">انتخاب محصول</option>{products?.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
          <div className="form-row"><label>سایز / نوع<select value={selection.variant} onChange={(event) => setSelection((current) => ({ ...current, variant: event.target.value }))}><option value="">انتخاب مورد</option>{selectedProduct?.variants.map((variant) => <option key={variant.id} value={variant.id}>{variantSizeLabel(variant.size)} — موجودی {variant.current_stock.toLocaleString('fa-IR')}</option>)}</select></label><label>تعداد<input type="number" min="1" value={selection.quantity} onChange={(event) => setSelection((current) => ({ ...current, quantity: Math.max(1, Number(event.target.value)) }))} /></label></div>
        </>}
      </section>

      <section className="sale-details card">
        <h3>اطلاعات مشتری</h3>
        <label>{paymentMode === 'digipay' || creditAmount > 0 ? 'مشتری *' : 'مشتری (اختیاری)'}<select value={customer} onChange={(event) => setCustomer(event.target.value)}><option value="">بدون مشتری</option>{customers?.map((item) => <option key={item.id} value={item.id}>{item.full_name} — {item.phone_number}</option>)}</select></label>
        <label>کانال فروش<select value={channel} onChange={(event) => setChannel(event.target.value as Sale['channel'])}><option value="store">حضوری</option><option value="instagram">اینستاگرام</option><option value="website">وب‌سایت</option><option value="referral">معرفی</option><option value="other">سایر</option></select></label>
      </section>

      <section className="sale-details sale-payment card">
        <h3>اطلاعات پرداخت</h3>
        <div className="payment-mode-tabs" role="group" aria-label="نوع پرداخت"><button type="button" className={paymentMode === 'normal' ? 'active' : ''} onClick={() => { setPaymentMode('normal'); setError('') }}>پرداخت عادی</button><button type="button" className={paymentMode === 'digipay' ? 'active' : ''} onClick={() => { setPaymentMode('digipay'); setError('') }}>پرداخت اقساطی</button></div>
        {paymentMode === 'normal' ? <label>روش پرداخت<select value={normalPayment} onChange={(event) => setNormalPayment(event.target.value as NormalPaymentMethod)}>{Object.entries(normalPaymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label> : <>
          <label>درصد کارمزد پرداخت اقساطی<input type="number" min="0" max="100" step="0.01" inputMode="decimal" value={digipayMarkupPercent} onChange={(event) => setDigipayMarkupPercent(event.target.value)} placeholder="مثلاً ۵" /></label>
          <label>مبلغ پرداخت اقساطی<input type="number" min="1" step="1" inputMode="numeric" value={digipayAmountInput} onChange={(event) => setDigipayAmountInput(event.target.value)} placeholder="مبلغ به تومان" /><MoneyInWords value={digipayAmountInput} /></label>
          <div className="digipay-summary"><div><span>مبلغ کارمزد پرداخت اقساطی</span><strong>{markupAmount.toLocaleString('fa-IR')} تومان</strong></div><div><span>مبلغ پرداخت اقساطی</span><strong>{digipayAmount.toLocaleString('fa-IR')} تومان</strong></div><div><span>مبلغ پرداخت نقدی</span><strong className={remainingAmount < 0 ? 'negative' : ''}>{remainingAmount.toLocaleString('fa-IR')} تومان</strong></div></div>
        </>}
        <label>مانده نسیه<input type="number" min="0" step="1" inputMode="numeric" value={creditInput} onChange={(event) => setCreditInput(event.target.value)} placeholder="مبلغ به تومان" /><MoneyInWords value={creditInput} /></label>
        {paymentMode === 'normal' && creditAmount > 0 && <p>مبلغ دریافتی با {normalPaymentLabels[normalPayment]}: {Math.max(0, remainingAmount).toLocaleString('fa-IR')} تومان</p>}
      </section>

      {!productsPending && <button type="button" className="secondary-button" onClick={addToCart}><Plus /> افزودن به فاکتور</button>}

      <section className="cart-section">
        <h3>اقلام فاکتور <span>{cart.length.toLocaleString('fa-IR')}</span></h3>
        {cart.length === 0 ? <div className="empty-cart card"><ShoppingBag /><span>هنوز کالایی اضافه نشده است.</span></div> : cart.map((item) => (
          <article className="cart-item card" key={item.variant.id}>
            {item.productImage ? <img className="product-visual product-image" src={item.productImage} alt={`تصویر ${item.productName}`} /> : <span className="product-visual" role="img" aria-label={`تصویر پیش‌فرض ${item.productName}`}><Box aria-hidden="true" /></span>}<div><strong>{item.productName}</strong><small>{variantSizeLabel(item.variant.size)} · {Number(item.variant.sale_price).toLocaleString('fa-IR')} تومان</small><label>تخفیف<input aria-label={`تخفیف ${item.productName}`} type="number" min="0" value={item.discount} onChange={(event) => setCart((current) => current.map((cartItem) => cartItem.variant.id === item.variant.id ? { ...cartItem, discount: Number(event.target.value) } : cartItem))} /><MoneyInWords value={item.discount || ''} /></label></div>
            <div className="quantity-control"><button onClick={() => setCart((current) => current.map((cartItem) => cartItem.variant.id === item.variant.id ? { ...cartItem, quantity: Math.max(1, cartItem.quantity - 1) } : cartItem))}><Minus /></button><b>{item.quantity.toLocaleString('fa-IR')}</b><button onClick={() => setCart((current) => current.map((cartItem) => cartItem.variant.id === item.variant.id ? { ...cartItem, quantity: cartItem.quantity + 1 } : cartItem))}><Plus /></button><button className="remove" onClick={() => setCart((current) => current.filter((cartItem) => cartItem.variant.id !== item.variant.id))}><Trash2 /></button></div>
          </article>
        ))}
      </section>
      {error && <p className="form-alert">{error}</p>}
      <div className="checkout-bar"><div><span>مبلغ نهایی</span><strong>{finalAmount.toLocaleString('fa-IR')} <small>تومان</small></strong></div><button onClick={() => mutation.mutate()} disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="spin" /> : <ShoppingBag />} تکمیل فروش</button></div>
    </div>
  )
}
