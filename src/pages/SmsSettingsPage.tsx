import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, Eye, History, LoaderCircle, MessageSquareText, RefreshCw, RotateCcw, Save, Send, UsersRound, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pagination, StatusBadge } from '../components/UI'
import { createSmsCampaign, getSmsAudience, getSmsCampaignRecipients, getSmsCampaigns, getSmsEvents, getSmsSettings, updateSmsSettings } from '../features/notifications/smsApi'
import { ApiError } from '../lib/api'
import type { CreateSmsCampaignInput, SmsAudienceCustomer, SmsAudienceFilters, SmsCampaign, SmsCampaignRecipient, SmsCampaignSelectionMode, SmsEvent, SmsSettings, SmsTemplateVariable, UpdateSmsSettingsInput } from '../types/api'

type DelayUnit = 'minutes' | 'hours' | 'days'
type SmsTab = 'automatic' | 'campaign' | 'history'
type HistoryTab = 'campaigns' | 'automatic'
type AudienceFilterForm = { search: string; gender: '' | 'male' | 'female'; age_min: string; age_max: string; purchased_from: string; purchased_to: string }

const emptyAudienceFilters: AudienceFilterForm = { search: '', gender: '', age_min: '', age_max: '', purchased_from: '', purchased_to: '' }

const variableLabels: Record<SmsTemplateVariable, string> = {
  customer_name: 'نام مشتری',
  store_name: 'نام فروشگاه',
  sale_number: 'شماره فروش',
  total_amount: 'مبلغ خرید',
  purchase_date: 'تاریخ خرید',
}

const statusMeta: Record<SmsEvent['status'], { label: string; tone: string }> = {
  pending: { label: 'در صف ارسال', tone: 'warning' },
  sent: { label: 'ارسال‌شده', tone: 'success' },
  failed: { label: 'ناموفق', tone: 'danger' },
  cancelled: { label: 'لغوشده', tone: 'neutral' },
}

const campaignStatusMeta: Record<SmsCampaign['status'], { label: string; tone: string }> = {
  processing: { label: 'در حال ارسال', tone: 'warning' },
  completed: { label: 'تکمیل‌شده', tone: 'success' },
  partially_failed: { label: 'بخشی ناموفق', tone: 'warning' },
  failed: { label: 'ناموفق', tone: 'danger' },
  cancelled: { label: 'لغوشده', tone: 'neutral' },
}

function splitSmsDelay(minutes: number): { value: number; unit: DelayUnit } {
  if (minutes % 1440 === 0) return { value: minutes / 1440, unit: 'days' }
  if (minutes % 60 === 0) return { value: minutes / 60, unit: 'hours' }
  return { value: minutes, unit: 'minutes' }
}

function combineSmsDelay(value: number, unit: DelayUnit) {
  if (unit === 'days') return value * 1440
  if (unit === 'hours') return value * 60
  return value
}

function fieldErrors(error: unknown) {
  if (!(error instanceof ApiError) || !error.data) return {}
  return Object.fromEntries(Object.entries(error.data).flatMap(([field, value]) => {
    if (field === 'detail' || field === 'code') return []
    const message = Array.isArray(value) ? value[0] : value
    return typeof message === 'string' ? [[field, message]] : []
  })) as Record<string, string>
}

function formatDateTime(value: string | null) {
  return value ? new Date(value).toLocaleString('fa-IR') : '—'
}

function insertAtCursor(ref: React.RefObject<HTMLTextAreaElement | null>, token: string, setValue: React.Dispatch<React.SetStateAction<string>>) {
  const textarea = ref.current
  setValue((current) => {
    const start = textarea?.selectionStart ?? current.length
    const end = textarea?.selectionEnd ?? current.length
    const next = `${current.slice(0, start)}${token}${current.slice(end)}`
    window.setTimeout(() => {
      textarea?.focus()
      textarea?.setSelectionRange(start + token.length, start + token.length)
    }, 0)
    return next
  })
}

function toAudienceFilters(form: AudienceFilterForm, search = form.search): SmsAudienceFilters {
  const filters: SmsAudienceFilters = {}
  if (search.trim()) filters.search = search.trim()
  if (form.gender) filters.gender = form.gender
  if (form.age_min !== '') filters.age_min = Number(form.age_min)
  if (form.age_max !== '') filters.age_max = Number(form.age_max)
  if (form.purchased_from) filters.purchased_from = form.purchased_from
  if (form.purchased_to) filters.purchased_to = form.purchased_to
  return filters
}

export function SmsSettingsPage() {
  const [tab, setTab] = useState<SmsTab>('automatic')

  return <div className="page settings-page sms-settings-page">
    <div className="subpage-heading"><Link to="/more" aria-label="بازگشت"><ArrowRight /></Link><div><h2>پیامک‌ها</h2><p>پیگیری خرید و ارسال هدفمند به مشتریان</p></div></div>
    <div className="sms-main-tabs" role="tablist" aria-label="بخش‌های پیامک">
      <button role="tab" aria-selected={tab === 'automatic'} className={tab === 'automatic' ? 'active' : ''} onClick={() => setTab('automatic')}>پیامک خودکار</button>
      <button role="tab" aria-selected={tab === 'campaign'} className={tab === 'campaign' ? 'active' : ''} onClick={() => setTab('campaign')}>کمپین جدید</button>
      <button role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>تاریخچه ارسال‌ها</button>
    </div>
    {tab === 'automatic' && <AutomaticSmsSection />}
    {tab === 'campaign' && <SmsCampaignBuilder />}
    {tab === 'history' && <SmsHistory />}
  </div>
}

function AutomaticSmsSection() {
  const { data: settings, isPending, isError, error } = useQuery({
    queryKey: ['sms-settings'],
    queryFn: getSmsSettings,
  })

  if (isPending) return <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت تنظیمات پیامک...</span></div>
  if (isError || !settings) return <div className="error-state"><MessageSquareText /><strong>تنظیمات پیامک دریافت نشد</strong><span>{(error as Error)?.message}</span></div>
  return <SmsSettingsForm settings={settings} />
}

function SmsSettingsForm({ settings }: { settings: SmsSettings }) {
  const queryClient = useQueryClient()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const initialDelay = splitSmsDelay(settings.sale_followup_delay_minutes)
  const [enabled, setEnabled] = useState(settings.sale_followup_enabled)
  const [delayValue, setDelayValue] = useState(String(initialDelay.value))
  const [delayUnit, setDelayUnit] = useState<DelayUnit>(initialDelay.unit)
  const [template, setTemplate] = useState(settings.sale_followup_message_template)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const mutation = useMutation({
    mutationFn: (input: UpdateSmsSettingsInput) => updateSmsSettings(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(['sms-settings'], updated)
      const nextDelay = splitSmsDelay(updated.sale_followup_delay_minutes)
      setEnabled(updated.sale_followup_enabled)
      setDelayValue(String(nextDelay.value))
      setDelayUnit(nextDelay.unit)
      setTemplate(updated.sale_followup_message_template)
      setErrors({})
      setMessage('تنظیمات پیامک با موفقیت ذخیره شد.')
    },
    onError: (mutationError) => {
      const nextErrors = fieldErrors(mutationError)
      setMessage('')
      setErrors(Object.keys(nextErrors).length ? nextErrors : { form: (mutationError as Error).message })
    },
  })

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setErrors({})
    setMessage('')
    const numericDelay = Number(delayValue)
    if (!Number.isInteger(numericDelay) || numericDelay <= 0) {
      setErrors({ sale_followup_delay_minutes: 'زمان ارسال باید یک عدد صحیح مثبت باشد.' })
      return
    }
    const delayMinutes = combineSmsDelay(numericDelay, delayUnit)
    if (delayMinutes < 5 || delayMinutes > 43200) {
      setErrors({ sale_followup_delay_minutes: 'زمان ارسال باید بین ۵ دقیقه تا ۳۰ روز باشد.' })
      return
    }
    if (!template.trim()) {
      setErrors({ sale_followup_message_template: 'متن پیامک نمی‌تواند خالی باشد.' })
      return
    }
    if (template.length > 500) {
      setErrors({ sale_followup_message_template: 'متن پیامک حداکثر می‌تواند ۵۰۰ کاراکتر باشد.' })
      return
    }
    mutation.mutate({
      sale_followup_enabled: enabled,
      sale_followup_delay_minutes: delayMinutes,
      sale_followup_message_template: template,
    })
  }

  return <>
    <form className="detail-form card sms-settings-form" noValidate onSubmit={submit}>
      <div className="sms-toggle-row"><span><strong>پیامک پیگیری بعد از خرید</strong><small>تغییرات فقط روی فروش‌های آینده اثر می‌گذارد.</small></span><label className="sms-switch"><input aria-label="فعال‌بودن پیامک پیگیری" type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /><span aria-hidden="true" /></label></div>
      <div className="sms-delay-field"><span>زمان ارسال بعد از خرید</span><div><input aria-label="مقدار زمان ارسال" type="number" min="1" step="1" inputMode="numeric" value={delayValue} onChange={(event) => setDelayValue(event.target.value)} /><select aria-label="واحد زمان ارسال" value={delayUnit} onChange={(event) => setDelayUnit(event.target.value as DelayUnit)}><option value="minutes">دقیقه</option><option value="hours">ساعت</option><option value="days">روز</option></select></div>{errors.sale_followup_delay_minutes && <small className="field-error">{errors.sale_followup_delay_minutes}</small>}</div>
      <label>متن پیامک<textarea ref={textareaRef} maxLength={500} value={template} onChange={(event) => setTemplate(event.target.value)} /></label>
      <div className="template-counter"><span>متغیرهای قابل استفاده</span><small>{template.length.toLocaleString('fa-IR')} از ۵۰۰ کاراکتر</small></div>
      <div className="sms-variable-list">{settings.available_variables.map((variable) => <button key={variable} type="button" onClick={() => insertAtCursor(textareaRef, `{${variable}}`, setTemplate)}><span>{variableLabels[variable]}</span><code>{`{${variable}}`}</code></button>)}</div>
      {errors.sale_followup_message_template && <small className="field-error">{errors.sale_followup_message_template}</small>}
      {errors.form && <p className="form-alert">{errors.form}</p>}
      {message && <p className="form-success"><CheckCircle2 />{message}</p>}
      <button className="primary-button" disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="spin" /> : <Save />} ذخیره تنظیمات پیامک</button>
    </form>
    <section className="sms-preview card"><MessageSquareText /><div><strong>پیش‌نمایش پیام ذخیره‌شده</strong><p>{settings.preview}</p></div></section>
  </>
}

function SmsCampaignBuilder() {
  const queryClient = useQueryClient()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [filters, setFilters] = useState<AudienceFilterForm>(emptyAudienceFilters)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [selectionMode, setSelectionMode] = useState<SmsCampaignSelectionMode>('selected')
  const [template, setTemplate] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(filters.search)
      setPage(1)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [filters.search])

  const apiFilters = useMemo(() => toAudienceFilters(filters, debouncedSearch), [debouncedSearch, filters])
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['sms-audience', apiFilters, page],
    queryFn: () => getSmsAudience(apiFilters, page),
  })
  const isSearchSettling = filters.search !== debouncedSearch
  const recipientCount = selectionMode === 'selected' ? selectedIds.size : (data?.count ?? 0)
  const previewName = data?.results.find((customer) => selectedIds.has(customer.id))?.full_name ?? data?.results[0]?.full_name ?? 'مشتری نمونه'
  const preview = template.replaceAll('{customer_name}', previewName).replaceAll('{store_name}', 'فروشگاه شما')

  const mutation = useMutation({
    mutationFn: createSmsCampaign,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sms-campaigns'] })
      setErrors({})
      setSuccess('کمپین ساخته شد و پیامک‌ها در صف ارسال قرار گرفتند.')
      setSelectedIds(new Set())
    },
    onError: (mutationError) => {
      const nextErrors = fieldErrors(mutationError)
      setSuccess('')
      setErrors(Object.keys(nextErrors).length ? nextErrors : { form: (mutationError as Error).message })
    },
  })

  const setFilter = (key: keyof AudienceFilterForm, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }))
    if (key !== 'search') setPage(1)
  }

  const validateFilters = () => {
    if (filters.age_min !== '' && filters.age_max !== '' && Number(filters.age_min) > Number(filters.age_max)) return 'حداکثر سن باید از حداقل سن بیشتر یا مساوی باشد.'
    if (filters.purchased_from && filters.purchased_to && filters.purchased_from > filters.purchased_to) return 'تاریخ پایان خرید باید بعد از تاریخ شروع باشد.'
    return ''
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setErrors({})
    setSuccess('')
    const filterError = validateFilters()
    if (filterError) { setErrors({ filters: filterError }); return }
    if (!template.trim()) { setErrors({ message_template: 'متن کمپین نمی‌تواند خالی باشد.' }); return }
    if (template.length > 500) { setErrors({ message_template: 'متن کمپین حداکثر می‌تواند ۵۰۰ کاراکتر باشد.' }); return }
    if (recipientCount === 0) { setErrors({ recipients: selectionMode === 'selected' ? 'حداقل یک مشتری را انتخاب کنید.' : 'هیچ مشتری مطابق این فیلترها پیدا نشد.' }); return }
    if (recipientCount > 500) { setErrors({ recipients: 'حداکثر ۵۰۰ مشتری را می‌توان در یک کمپین قرار داد.' }); return }
    const modeDescription = selectionMode === 'selected' ? 'مشتری انتخاب‌شده' : 'نتیجه منطبق با فیلترها'
    if (!window.confirm(`کمپین برای ${recipientCount.toLocaleString('fa-IR')} ${modeDescription} ساخته شود؟`)) return

    const input: CreateSmsCampaignInput = selectionMode === 'selected'
      ? { selection_mode: 'selected', customer_ids: [...selectedIds], message_template: template.trim() }
      : { selection_mode: 'all_matching', filters: apiFilters, message_template: template.trim() }
    mutation.mutate(input)
  }

  return <form className="sms-campaign-builder" noValidate onSubmit={submit}>
    <section className="card sms-campaign-section">
      <header><UsersRound /><div><strong>انتخاب مخاطبان</strong><small>مشتریان را فیلتر و به‌صورت تکی یا گروهی انتخاب کنید.</small></div></header>
      <label className="sms-audience-search">جست‌وجوی نام یا شماره موبایل<input value={filters.search} onChange={(event) => setFilter('search', event.target.value)} placeholder="مثلاً علی یا 0912..." /></label>
      <div className="sms-filter-grid">
        <label>جنسیت<select value={filters.gender} onChange={(event) => setFilter('gender', event.target.value)}><option value="">همه</option><option value="male">آقا</option><option value="female">خانم</option></select></label>
        <label>حداقل سن<input type="number" min="0" value={filters.age_min} onChange={(event) => setFilter('age_min', event.target.value)} placeholder="بدون محدودیت" /></label>
        <label>حداکثر سن<input type="number" min="0" value={filters.age_max} onChange={(event) => setFilter('age_max', event.target.value)} placeholder="بدون محدودیت" /></label>
        <label>خرید از تاریخ<input type="date" value={filters.purchased_from} onChange={(event) => setFilter('purchased_from', event.target.value)} /></label>
        <label>خرید تا تاریخ<input type="date" value={filters.purchased_to} onChange={(event) => setFilter('purchased_to', event.target.value)} /></label>
      </div>
      <button className="filter-reset" type="button" onClick={() => { setFilters(emptyAudienceFilters); setDebouncedSearch(''); setPage(1) }}><RotateCcw /> پاک‌کردن همه فیلترها</button>
      {errors.filters && <small className="field-error">{errors.filters}</small>}
      <div className="sms-selection-modes" role="radiogroup" aria-label="روش انتخاب مخاطبان">
        <button type="button" role="radio" aria-checked={selectionMode === 'selected'} className={selectionMode === 'selected' ? 'active' : ''} onClick={() => setSelectionMode('selected')}><strong>مشتری‌های انتخاب‌شده</strong><small>{selectedIds.size.toLocaleString('fa-IR')} نفر انتخاب شده</small></button>
        <button type="button" role="radio" aria-checked={selectionMode === 'all_matching'} className={selectionMode === 'all_matching' ? 'active' : ''} onClick={() => setSelectionMode('all_matching')}><strong>تمام نتایج فیلترشده</strong><small>{(data?.count ?? 0).toLocaleString('fa-IR')} مشتری منطبق</small></button>
      </div>
      {selectedIds.size > 0 && <button className="sms-clear-selection" type="button" onClick={() => setSelectedIds(new Set())}>پاک‌کردن {selectedIds.size.toLocaleString('fa-IR')} انتخاب</button>}
      {isPending && <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت مشتریان...</span></div>}
      {isError && <div className="error-state"><UsersRound /><strong>مشتریان دریافت نشدند</strong><span>{(error as Error).message}</span></div>}
      {!isPending && !isError && data?.results.length === 0 && <p className="muted-empty">مشتری مطابق این فیلترها پیدا نشد.</p>}
      {!isPending && !isError && <div className="sms-audience-list">{data?.results.map((customer) => <AudienceCustomerRow key={customer.id} customer={customer} checked={selectedIds.has(customer.id)} onToggle={() => setSelectedIds((current) => { const next = new Set(current); if (next.has(customer.id)) next.delete(customer.id); else next.add(customer.id); return next })} />)}</div>}
      <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
    </section>

    <section className="card sms-campaign-section">
      <header><MessageSquareText /><div><strong>متن کمپین</strong><small>نام هر مشتری هنگام ارسال به‌صورت خودکار جایگزین می‌شود.</small></div></header>
      <label>متن پیامک<textarea ref={textareaRef} maxLength={500} value={template} onChange={(event) => setTemplate(event.target.value)} placeholder="مثلاً {customer_name} عزیز، پیشنهاد جدید {store_name} را ببینید." /></label>
      <div className="template-counter"><span>متغیرهای قابل استفاده</span><small>{template.length.toLocaleString('fa-IR')} از ۵۰۰ کاراکتر</small></div>
      <div className="sms-variable-list"><button type="button" onClick={() => insertAtCursor(textareaRef, '{customer_name}', setTemplate)}><span>نام مشتری</span><code>{'{customer_name}'}</code></button><button type="button" onClick={() => insertAtCursor(textareaRef, '{store_name}', setTemplate)}><span>نام فروشگاه</span><code>{'{store_name}'}</code></button></div>
      {errors.message_template && <small className="field-error">{errors.message_template}</small>}
      <div className="sms-preview"><Eye /><div><strong>پیش‌نمایش نمونه</strong><p>{preview || 'متن پیامک اینجا نمایش داده می‌شود.'}</p></div></div>
      <div className="sms-campaign-summary"><span>مخاطبان این کمپین</span><strong>{recipientCount.toLocaleString('fa-IR')} نفر</strong><small>{selectionMode === 'selected' ? 'فقط مشتری‌هایی که تیک زده‌اید' : 'تمام مشتریان منطبق با فیلترهای فعلی'}</small></div>
      {errors.recipients && <small className="field-error">{errors.recipients}</small>}
      {errors.customer_ids && <small className="field-error">{errors.customer_ids}</small>}
      {errors.form && <p className="form-alert">{errors.form}</p>}
      {success && <p className="form-success"><CheckCircle2 />{success}</p>}
      <button className="primary-button" disabled={mutation.isPending || isPending || isSearchSettling}>{mutation.isPending ? <LoaderCircle className="spin" /> : <Send />} ساخت کمپین و قرار دادن در صف</button>
    </section>
  </form>
}

function AudienceCustomerRow({ customer, checked, onToggle }: { customer: SmsAudienceCustomer; checked: boolean; onToggle: () => void }) {
  return <label className="sms-audience-row">
    <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`انتخاب ${customer.full_name}`} />
    <span className="initial-avatar">{customer.full_name.charAt(0)}</span>
    <span><strong>{customer.full_name}</strong><small dir="ltr">{customer.phone_number}</small><small>{customer.gender === 'female' ? 'خانم' : 'آقا'}{customer.age !== null ? ` · ${customer.age.toLocaleString('fa-IR')} سال` : ''}</small></span>
    <small>{customer.last_purchase_at ? `آخرین خرید ${new Date(customer.last_purchase_at).toLocaleDateString('fa-IR')}` : 'بدون خرید تکمیل‌شده'}</small>
  </label>
}

function SmsHistory() {
  const [tab, setTab] = useState<HistoryTab>('campaigns')
  return <>
    <div className="sms-history-tabs" role="tablist" aria-label="نوع تاریخچه پیامک">
      <button role="tab" aria-selected={tab === 'campaigns'} className={tab === 'campaigns' ? 'active' : ''} onClick={() => setTab('campaigns')}>کمپین‌ها</button>
      <button role="tab" aria-selected={tab === 'automatic'} className={tab === 'automatic' ? 'active' : ''} onClick={() => setTab('automatic')}>پیامک‌های خودکار خرید</button>
    </div>
    {tab === 'campaigns' ? <SmsCampaignHistory /> : <SmsEventHistory />}
  </>
}

function SmsCampaignHistory() {
  const [page, setPage] = useState(1)
  const [selectedCampaign, setSelectedCampaign] = useState<SmsCampaign | null>(null)
  const { data, isPending, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['sms-campaigns', page],
    queryFn: () => getSmsCampaigns(page),
  })

  return <section className="sms-history-section">
    <header><div><History /><span><strong>تاریخچه کمپین‌ها</strong><small>وضعیت کلی و آمار گیرندگان هر ارسال را ببینید.</small></span></div><button type="button" className="sms-refresh-button" disabled={isFetching} onClick={() => refetch()}><RefreshCw className={isFetching ? 'spin' : ''} /> به‌روزرسانی</button></header>
    {isPending && <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت کمپین‌ها...</span></div>}
    {isError && <div className="error-state"><History /><strong>تاریخچه کمپین‌ها دریافت نشد</strong><span>{(error as Error).message}</span></div>}
    {!isPending && !isError && data?.results.length === 0 && <p className="muted-empty">هنوز کمپین پیامکی ساخته نشده است.</p>}
    {!isPending && !isError && <div className="sms-campaign-list">{data?.results.map((campaign) => <SmsCampaignCard key={campaign.id} campaign={campaign} onOpen={() => setSelectedCampaign(campaign)} />)}</div>}
    <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
    {selectedCampaign && <SmsCampaignRecipientsModal campaign={selectedCampaign} onClose={() => setSelectedCampaign(null)} />}
  </section>
}

function SmsCampaignCard({ campaign, onOpen }: { campaign: SmsCampaign; onOpen: () => void }) {
  const meta = campaignStatusMeta[campaign.status]
  return <article className="sms-campaign-card card">
    <header><div><strong>کمپین #{campaign.id.toLocaleString('fa-IR')}</strong><small>{formatDateTime(campaign.created_at)} · {campaign.created_by_name || 'مدیر فروشگاه'}</small></div><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></header>
    <div className="sms-campaign-counts"><span><small>کل</small><strong>{campaign.recipient_count.toLocaleString('fa-IR')}</strong></span><span><small>در صف</small><strong>{campaign.pending_count.toLocaleString('fa-IR')}</strong></span><span><small>ارسال‌شده</small><strong>{campaign.sent_count.toLocaleString('fa-IR')}</strong></span><span><small>ناموفق</small><strong>{campaign.failed_count.toLocaleString('fa-IR')}</strong></span><span><small>لغوشده</small><strong>{campaign.cancelled_count.toLocaleString('fa-IR')}</strong></span></div>
    <button type="button" className="secondary-button" onClick={onOpen}><Eye /> مشاهده جزئیات گیرندگان</button>
  </article>
}

function SmsCampaignRecipientsModal({ campaign, onClose }: { campaign: SmsCampaign; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['sms-campaign-recipients', campaign.id, page],
    queryFn: () => getSmsCampaignRecipients(campaign.id, page),
  })

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="modal-sheet sms-recipient-modal" role="dialog" aria-modal="true" aria-label={`گیرندگان کمپین ${campaign.id}`}>
      <header><div><h2>گیرندگان کمپین #{campaign.id.toLocaleString('fa-IR')}</h2><p>وضعیت ارسال و متن شخصی‌سازی‌شده هر مشتری</p></div><button type="button" onClick={onClose} aria-label="بستن"><X /></button></header>
      {isPending && <div className="loading-state"><LoaderCircle className="spin" /></div>}
      {isError && <div className="error-state"><History /><strong>جزئیات گیرندگان دریافت نشد</strong><span>{(error as Error).message}</span></div>}
      {!isPending && !isError && data?.results.length === 0 && <p className="muted-empty">گیرنده‌ای برای این کمپین ثبت نشده است.</p>}
      {!isPending && !isError && <div className="sms-recipient-list">{data?.results.map((recipient) => <SmsRecipientCard key={recipient.id} recipient={recipient} />)}</div>}
      <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
    </section>
  </div>
}

function SmsRecipientCard({ recipient }: { recipient: SmsCampaignRecipient }) {
  const meta = statusMeta[recipient.status]
  return <article className="sms-recipient-card">
    <header><span><strong>{recipient.customer_name || 'مشتری حذف‌شده'}</strong><small dir="ltr">{recipient.phone_number}</small></span><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></header>
    <p>{recipient.message}</p>
    <dl><div><dt>زمان ارسال</dt><dd>{formatDateTime(recipient.sent_at)}</dd></div>{recipient.attempt_count > 0 && <div><dt>تعداد تلاش</dt><dd>{recipient.attempt_count.toLocaleString('fa-IR')}</dd></div>}{recipient.provider_message_id && <div><dt>شناسه پنل</dt><dd dir="ltr">{recipient.provider_message_id}</dd></div>}</dl>
    {recipient.last_error && <p className="sms-event-error">دلیل خطا: {recipient.last_error}</p>}
  </article>
}

function SmsEventHistory() {
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['sms-events', page],
    queryFn: () => getSmsEvents(page),
  })

  return <section className="sms-history-section">
    <header><div><History /><span><strong>پیامک‌های خودکار خرید</strong><small>«ارسال‌شده» یعنی پیام توسط پنل پیامک پذیرفته شده است، نه تحویل قطعی به گوشی.</small></span></div></header>
    {isPending && <div className="loading-state"><LoaderCircle className="spin" /><span>در حال دریافت تاریخچه...</span></div>}
    {isError && <div className="error-state"><History /><strong>تاریخچه پیامک دریافت نشد</strong><span>{(error as Error).message}</span></div>}
    {!isPending && !isError && data?.results.length === 0 && <p className="muted-empty">هنوز پیامک خودکاری برای فروش‌های این فروشگاه ثبت نشده است.</p>}
    {!isPending && !isError && <div className="sms-event-list">{data?.results.map((event) => <SmsEventCard key={event.id} event={event} />)}</div>}
    <Pagination page={page} count={data?.count ?? 0} onChange={setPage} />
  </section>
}

function SmsEventCard({ event }: { event: SmsEvent }) {
  const meta = statusMeta[event.status]
  return <article className="sms-event-card card">
    <header><div><strong>{event.customer_name || 'مشتری نامشخص'}</strong><small dir="ltr">{event.recipient_phone || 'شماره در دسترس نیست'}</small></div><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></header>
    <p>{event.message || 'متن پیام در دسترس نیست.'}</p>
    <dl><div><dt>شماره فروش</dt><dd>{event.sale_number?.toLocaleString('fa-IR') ?? '—'}</dd></div><div><dt>زمان برنامه‌ریزی</dt><dd>{event.scheduled_for ? new Date(event.scheduled_for).toLocaleString('fa-IR') : '—'}</dd></div>{event.sent_at && <div><dt>ارسال به پنل پیامک</dt><dd>{new Date(event.sent_at).toLocaleString('fa-IR')}</dd></div>}{event.attempt_count > 0 && <div><dt>تعداد تلاش</dt><dd>{event.attempt_count.toLocaleString('fa-IR')}</dd></div>}</dl>
    {event.last_error.trim() && <p className="sms-event-error">دلیل خطا: {event.last_error}</p>}
  </article>
}
