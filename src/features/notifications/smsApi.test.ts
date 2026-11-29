import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSmsCampaign, getSmsAudience, getSmsCampaignRecipients, getSmsCampaigns, getSmsEvents, getSmsSettings, updateSmsSettings } from './smsApi'

describe('SMS notifications API contracts', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('loads and partially updates SMS settings', async () => {
    const response = {
      sale_followup_enabled: true,
      sale_followup_delay_minutes: 120,
      sale_followup_message_template: '{customer_name}',
      available_variables: ['customer_name'],
      preview: 'مشتری نمونه',
      updated_at: '2026-11-29T07:00:00Z',
    }
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(response), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(response), { status: 200 }))

    await getSmsSettings()
    await updateSmsSettings({ sale_followup_delay_minutes: 120 })

    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/notifications/sms-settings/')
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/notifications/sms-settings/')
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'PATCH' })
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ sale_followup_delay_minutes: 120 })
  })

  it('loads a requested SMS history page', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 }),
    )

    await getSmsEvents(3)

    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/notifications/sms-events/?page=3')
  })

  it('serializes only supplied audience filters', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 }),
    )

    await getSmsAudience({ search: 'ali', gender: 'female', age_min: 20, purchased_from: '2026-10-01' }, 2)

    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/notifications/sms-audience/?page=2&search=ali&gender=female&age_min=20&purchased_from=2026-10-01')
  })

  it('creates selected and all-matching campaigns with the expected body', async () => {
    const campaign = { id: 1, status: 'processing' }
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(campaign), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(campaign), { status: 201 }))

    await createSmsCampaign({ selection_mode: 'selected', customer_ids: [12, 18], message_template: 'سلام {customer_name}' })
    await createSmsCampaign({ selection_mode: 'all_matching', filters: { gender: 'female' }, message_template: 'سلام {customer_name}' })

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ selection_mode: 'selected', customer_ids: [12, 18], message_template: 'سلام {customer_name}' })
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ selection_mode: 'all_matching', filters: { gender: 'female' }, message_template: 'سلام {customer_name}' })
  })

  it('loads campaign and recipient pages', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 }))

    await getSmsCampaigns(2)
    await getSmsCampaignRecipients(7, 3)

    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/notifications/sms-campaigns/?page=2')
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/notifications/sms-campaigns/7/recipients/?page=3')
  })
})
