import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { getDashboard } from '../features/dashboard/dashboardApi'
import { AuthContext, type AuthContextValue } from '../features/auth/auth-context'
import { createSmsCampaign, getSmsAudience, getSmsCampaignRecipients, getSmsCampaigns, getSmsEvents, getSmsSettings, updateSmsSettings } from '../features/notifications/smsApi'
import { ApiError } from '../lib/api'
import type { CurrentUser, SmsAudienceCustomer, SmsCampaign, SmsCampaignRecipient, SmsEvent, SmsSettings } from '../types/api'
import { SmsSettingsPage } from './SmsSettingsPage'

vi.mock('../features/dashboard/dashboardApi', () => ({ getDashboard: vi.fn() }))

vi.mock('../features/notifications/smsApi', () => ({
  createSmsCampaign: vi.fn(),
  getSmsAudience: vi.fn(),
  getSmsCampaignRecipients: vi.fn(),
  getSmsCampaigns: vi.fn(),
  getSmsEvents: vi.fn(),
  getSmsSettings: vi.fn(),
  updateSmsSettings: vi.fn(),
}))

const settings: SmsSettings = {
  sale_followup_enabled: true,
  sale_followup_delay_minutes: 1440,
  sale_followup_message_template: '{customer_name} عزیز، از خرید شما از {store_name} متشکریم.',
  available_variables: ['customer_name', 'purchase_date', 'sale_number', 'store_name', 'total_amount'],
  preview: 'مشتری نمونه عزیز، از خرید شما از فروشگاه نمونه متشکریم.',
  updated_at: '2026-11-29T07:00:00Z',
}

const statuses: SmsEvent['status'][] = ['pending', 'sent', 'failed', 'cancelled']
const events: SmsEvent[] = statuses.map((status, index) => ({
  id: index + 1,
  sale: 25 + index,
  sale_number: 12 + index,
  customer_id: 8,
  customer_name: `مشتری ${index + 1}`,
  recipient_phone: '09121234567',
  message: 'از خرید شما متشکریم.',
  status,
  scheduled_for: '2026-11-30T08:00:00Z',
  sent_at: status === 'sent' ? '2026-11-30T08:01:00Z' : null,
  attempt_count: status === 'failed' ? 2 : 0,
  last_error: status === 'failed' ? 'خطای موقت پنل' : '',
  provider_message_id: '',
  created_at: '2026-11-29T08:00:00Z',
}))

const audience: SmsAudienceCustomer[] = [
  { id: 12, full_name: 'علی احمدی', phone_number: '09121234567', gender: 'male', age: 30, last_purchase_at: '2026-11-20T08:00:00Z' },
  { id: 18, full_name: 'مریم احمدی', phone_number: '09123334444', gender: 'female', age: 27, last_purchase_at: null },
]

const campaign: SmsCampaign = {
  id: 7,
  selection_mode: 'selected',
  filters: {},
  message_template: 'سلام {customer_name}',
  recipient_count: 2,
  pending_count: 1,
  sent_count: 1,
  failed_count: 0,
  cancelled_count: 0,
  status: 'processing',
  created_by_name: 'مدیر فروشگاه',
  created_at: '2026-11-29T08:00:00Z',
}

const recipient: SmsCampaignRecipient = {
  id: 1,
  customer: 12,
  customer_name: 'علی احمدی',
  phone_number: '09121234567',
  message: 'سلام علی احمدی',
  status: 'sent',
  attempt_count: 1,
  last_error: '',
  provider_message_id: 'provider-1',
  sent_at: '2026-11-29T08:01:00Z',
  created_at: '2026-11-29T08:00:00Z',
}

function user(role: 'manager' | 'seller', canManageSms: boolean): CurrentUser {
  return {
    id: 1,
    username: role,
    full_name: role === 'manager' ? 'مدیر' : 'فروشنده',
    phone_number: '09123456789',
    is_demo: false,
    membership: { id: 1, role, permissions: [...(role === 'manager' ? ['manage_members' as const] : ['view_sales' as const]), ...(canManageSms ? ['manage_sms' as const] : [])], store: { id: 1, name: 'فروشگاه تست' } },
  }
}

function renderWithAuth(content: React.ReactNode, role: 'manager' | 'seller' = 'manager', canManageSms = role === 'manager', path = '/') {
  const auth: AuthContextValue = {
    status: 'authenticated',
    user: user(role, canManageSms),
    login: vi.fn(),
    loginDemo: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>{content}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
}

function renderPage() {
  return renderWithAuth(<SmsSettingsPage />)
}

describe('SmsSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getDashboard).mockRejectedValue(new Error('Dashboard is not needed for SMS'))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(getSmsSettings).mockResolvedValue(settings)
    vi.mocked(getSmsEvents).mockResolvedValue({ count: 21, next: '/page=2', previous: null, results: events })
    vi.mocked(getSmsAudience).mockResolvedValue({ count: 2, next: null, previous: null, results: audience })
    vi.mocked(getSmsCampaigns).mockResolvedValue({ count: 21, next: '/page=2', previous: null, results: [campaign] })
    vi.mocked(getSmsCampaignRecipients).mockResolvedValue({ count: 1, next: null, previous: null, results: [recipient] })
    vi.mocked(createSmsCampaign).mockResolvedValue(campaign)
    vi.mocked(updateSmsSettings).mockResolvedValue({ ...settings, updated_at: '2026-11-29T09:00:00Z' })
  })

  it('shows automatic settings and preview for a manager', async () => {
    renderPage()

    expect(await screen.findByDisplayValue('1')).toBeInTheDocument()
    expect(screen.getByLabelText('واحد زمان ارسال')).toHaveValue('days')
    expect(screen.getByText(settings.preview)).toBeInTheDocument()
  })

  it('inserts a variable and submits delay converted to minutes', async () => {
    renderPage()
    await screen.findByText(settings.preview)
    fireEvent.change(screen.getByLabelText('مقدار زمان ارسال'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('واحد زمان ارسال'), { target: { value: 'hours' } })
    const textarea = screen.getByLabelText('متن پیامک') as HTMLTextAreaElement
    textarea.focus()
    textarea.setSelectionRange(settings.sale_followup_message_template.length, settings.sale_followup_message_template.length)
    fireEvent.click(screen.getByRole('button', { name: /تاریخ خرید/ }))
    fireEvent.click(screen.getByRole('button', { name: /ذخیره تنظیمات پیامک/ }))

    await waitFor(() => expect(updateSmsSettings).toHaveBeenCalledWith({
      sale_followup_enabled: true,
      sale_followup_delay_minutes: 120,
      sale_followup_message_template: `${settings.sale_followup_message_template}{purchase_date}`,
    }))
    expect(await screen.findByText('تنظیمات پیامک با موفقیت ذخیره شد.')).toBeInTheDocument()
  })

  it('shows a delay that is not divisible by an hour in minutes', async () => {
    vi.mocked(getSmsSettings).mockResolvedValueOnce({ ...settings, sale_followup_delay_minutes: 90 })
    renderPage()

    expect(await screen.findByDisplayValue('90')).toBeInTheDocument()
    expect(screen.getByLabelText('واحد زمان ارسال')).toHaveValue('minutes')
  })

  it('shows backend field errors', async () => {
    vi.mocked(updateSmsSettings).mockRejectedValue(new ApiError(400, { sale_followup_message_template: ['متغیر واردشده معتبر نیست.'] }))
    renderPage()
    await screen.findByText(settings.preview)
    fireEvent.click(screen.getByRole('button', { name: /ذخیره تنظیمات پیامک/ }))

    expect(await screen.findByText('متغیر واردشده معتبر نیست.')).toBeInTheDocument()
  })

  it('creates a personalized campaign for selected customers', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'کمپین جدید' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'انتخاب علی احمدی' }))
    fireEvent.change(screen.getByLabelText('متن پیامک'), { target: { value: 'سلام {customer_name}' } })
    expect(screen.getByText('سلام علی احمدی')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /ساخت کمپین/ }))

    await waitFor(() => expect(createSmsCampaign).toHaveBeenCalled())
    expect(vi.mocked(createSmsCampaign).mock.calls[0][0]).toEqual({
      selection_mode: 'selected',
      customer_ids: [12],
      message_template: 'سلام {customer_name}',
    })
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('۱ مشتری انتخاب‌شده'))
    expect(await screen.findByText('کمپین ساخته شد و پیامک‌ها در صف ارسال قرار گرفتند.')).toBeInTheDocument()
  })

  it('debounces audience search before requesting matching customers', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'کمپین جدید' }))
    await screen.findByText('علی احمدی')
    vi.mocked(getSmsAudience).mockClear()
    fireEvent.change(screen.getByLabelText('جست‌وجوی نام یا شماره موبایل'), { target: { value: 'علی' } })

    expect(getSmsAudience).not.toHaveBeenCalled()
    await waitFor(() => expect(getSmsAudience).toHaveBeenCalledWith({ search: 'علی' }, 1))
  })

  it('shows campaign field errors returned by the backend', async () => {
    vi.mocked(createSmsCampaign).mockRejectedValueOnce(new ApiError(400, { message_template: ['فقط متغیرهای مجاز را وارد کنید.'] }))
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'کمپین جدید' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'انتخاب علی احمدی' }))
    fireEvent.change(screen.getByLabelText('متن پیامک'), { target: { value: 'سلام {unknown}' } })
    fireEvent.click(screen.getByRole('button', { name: /ساخت کمپین/ }))

    expect(await screen.findByText('فقط متغیرهای مجاز را وارد کنید.')).toBeInTheDocument()
  })

  it('sends only populated filters for all matching customers', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'کمپین جدید' }))
    await screen.findByText('علی احمدی')
    fireEvent.change(screen.getByLabelText('جنسیت'), { target: { value: 'female' } })
    fireEvent.change(screen.getByLabelText('حداقل سن'), { target: { value: '20' } })
    await waitFor(() => expect(getSmsAudience).toHaveBeenCalledWith({ gender: 'female', age_min: 20 }, 1))
    await waitFor(() => expect(screen.queryByText('در حال دریافت مشتریان...')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('radio', { name: /تمام نتایج فیلترشده/ }))
    fireEvent.change(screen.getByLabelText('متن پیامک'), { target: { value: 'پیشنهاد {store_name}' } })
    fireEvent.click(screen.getByRole('button', { name: /ساخت کمپین/ }))

    await waitFor(() => expect(createSmsCampaign).toHaveBeenCalled())
    expect(vi.mocked(createSmsCampaign).mock.calls[0][0]).toEqual({
      selection_mode: 'all_matching',
      filters: { gender: 'female', age_min: 20 },
      message_template: 'پیشنهاد {store_name}',
    })
  })

  it('shows campaign statuses, pagination, and recipient details', async () => {
    const campaignStatuses: SmsCampaign['status'][] = ['processing', 'completed', 'partially_failed', 'failed', 'cancelled']
    vi.mocked(getSmsCampaigns).mockResolvedValue({ count: 21, next: '/page=2', previous: null, results: campaignStatuses.map((status, index) => ({ ...campaign, id: index + 1, status })) })
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'تاریخچه ارسال‌ها' }))

    expect(await screen.findByText('در حال ارسال')).toBeInTheDocument()
    expect(screen.getByText('تکمیل‌شده')).toBeInTheDocument()
    expect(screen.getByText('بخشی ناموفق')).toBeInTheDocument()
    expect(screen.getAllByText('ناموفق').length).toBeGreaterThan(0)
    expect(screen.getAllByText('لغوشده').length).toBeGreaterThan(0)
    const pagination = screen.getByRole('navigation', { name: 'صفحه‌بندی' })
    fireEvent.click(within(pagination).getAllByRole('button')[1])
    await waitFor(() => expect(getSmsCampaigns).toHaveBeenCalledWith(2))

    const detailButtons = await screen.findAllByRole('button', { name: /مشاهده جزئیات گیرندگان/ })
    fireEvent.click(detailButtons[0])
    expect(await screen.findByText('provider-1')).toBeInTheDocument()
    expect(getSmsCampaignRecipients).toHaveBeenCalledWith(1, 1)
  })

  it('shows automatic history statuses and pagination', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'تاریخچه ارسال‌ها' }))
    fireEvent.click(screen.getByRole('tab', { name: 'پیامک‌های خودکار خرید' }))

    expect(await screen.findByText('در صف ارسال')).toBeInTheDocument()
    expect(screen.getByText('دلیل خطا: خطای موقت پنل')).toBeInTheDocument()
    const pagination = screen.getByRole('navigation', { name: 'صفحه‌بندی' })
    fireEvent.click(within(pagination).getAllByRole('button')[1])
    await waitFor(() => expect(getSmsEvents).toHaveBeenCalledWith(2))
  })

  it('shows empty and error campaign history states', async () => {
    vi.mocked(getSmsCampaigns).mockResolvedValueOnce({ count: 0, next: null, previous: null, results: [] })
    const { unmount } = renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'تاریخچه ارسال‌ها' }))
    expect(await screen.findByText('هنوز کمپین پیامکی ساخته نشده است.')).toBeInTheDocument()
    unmount()

    vi.mocked(getSmsCampaigns).mockRejectedValueOnce(new Error('خطای تاریخچه'))
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'تاریخچه ارسال‌ها' }))
    expect(await screen.findByText('تاریخچه کمپین‌ها دریافت نشد')).toBeInTheDocument()
    expect(screen.getByText('خطای تاریخچه')).toBeInTheDocument()
  })

  it.each(['manager', 'seller'] as const)('shows both SMS links and opens the page for a permitted %s', async (role) => {
    renderWithAuth(<App />, role, true, '/more')
    const moreLink = within(screen.getByRole('main')).getByRole('link', { name: /پیامک‌ها/ })
    expect(moreLink).toHaveAttribute('href', '/settings/sms')
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن منو' }))
    const sidebarLink = within(screen.getByRole('complementary', { name: 'منو' })).getByRole('link', { name: 'پیامک‌ها' })
    expect(sidebarLink).toHaveAttribute('href', '/settings/sms')
    fireEvent.click(sidebarLink)
    expect(await screen.findByText(settings.preview)).toBeInTheDocument()
  })

  it('hides both SMS links and blocks direct navigation without manage_sms', () => {
    const { unmount } = renderWithAuth(<App />, 'seller', false, '/more')
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن منو' }))
    expect(screen.queryByRole('link', { name: /پیامک‌ها/ })).not.toBeInTheDocument()
    unmount()

    renderWithAuth(<App />, 'seller', false, '/settings/sms')
    expect(screen.getByText('به این بخش دسترسی ندارید')).toBeInTheDocument()
    expect(getSmsSettings).not.toHaveBeenCalled()
  })
})
