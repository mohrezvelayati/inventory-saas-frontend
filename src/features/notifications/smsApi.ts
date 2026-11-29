import { apiRequest } from '../../lib/api'
import type {
  CreateSmsCampaignInput,
  PaginatedResponse,
  SmsAudienceCustomer,
  SmsAudienceFilters,
  SmsCampaign,
  SmsCampaignRecipient,
  SmsEvent,
  SmsSettings,
  UpdateSmsSettingsInput,
} from '../../types/api'

export function getSmsSettings() {
  return apiRequest<SmsSettings>('/notifications/sms-settings/')
}

export function updateSmsSettings(input: Partial<UpdateSmsSettingsInput>) {
  return apiRequest<SmsSettings>('/notifications/sms-settings/', {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function getSmsEvents(page = 1) {
  return apiRequest<PaginatedResponse<SmsEvent>>(`/notifications/sms-events/?page=${page}`)
}

function addAudienceFilters(params: URLSearchParams, filters: SmsAudienceFilters) {
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== undefined) params.set(key, String(value))
  })
}

export function getSmsAudience(filters: SmsAudienceFilters, page = 1) {
  const params = new URLSearchParams({ page: String(page) })
  addAudienceFilters(params, filters)
  return apiRequest<PaginatedResponse<SmsAudienceCustomer>>(`/notifications/sms-audience/?${params}`)
}

export function createSmsCampaign(input: CreateSmsCampaignInput) {
  return apiRequest<SmsCampaign>('/notifications/sms-campaigns/', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function getSmsCampaigns(page = 1) {
  return apiRequest<PaginatedResponse<SmsCampaign>>(`/notifications/sms-campaigns/?page=${page}`)
}

export function getSmsCampaignRecipients(campaignId: number, page = 1) {
  return apiRequest<PaginatedResponse<SmsCampaignRecipient>>(`/notifications/sms-campaigns/${campaignId}/recipients/?page=${page}`)
}
