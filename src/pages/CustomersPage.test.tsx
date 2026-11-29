import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCustomer, deleteCustomer, getCustomers, updateCustomer } from '../features/customers/customersApi'
import type { Customer } from '../types/api'
import { CustomersPage } from './OperationsPages'

vi.mock('../features/customers/customersApi', () => ({
  createCustomer: vi.fn(),
  deleteCustomer: vi.fn(),
  getCustomers: vi.fn(),
  updateCustomer: vi.fn(),
}))

const customer: Customer = {
  id: 7,
  full_name: 'علی احمدی',
  phone_number: '09121234567',
  gender: 'male',
  age: null,
  sms_consent: true,
  total_items_purchased: 2,
  created_at: '2026-11-29T08:00:00Z',
  updated_at: '2026-11-29T08:00:00Z',
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <MemoryRouter><CustomersPage /></MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CustomersPage read-only SMS consent compatibility', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCustomers).mockResolvedValue({ count: 1, next: null, previous: null, results: [customer] })
    vi.mocked(createCustomer).mockResolvedValue({ ...customer, sms_consent: true })
    vi.mocked(updateCustomer).mockResolvedValue({ ...customer, sms_consent: true })
    vi.mocked(deleteCustomer).mockResolvedValue(undefined)
  })

  it('does not show or submit the read-only consent field when creating a customer', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /افزودن مشتری/ }))
    expect(screen.queryByText('مشتری با دریافت پیامک‌های پیگیری موافق است')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('نام و نام خانوادگی *'), { target: { value: 'مریم احمدی' } })
    fireEvent.change(screen.getByLabelText('شماره تلفن *'), { target: { value: '09123334444' } })
    fireEvent.click(screen.getByRole('button', { name: /ثبت مشتری/ }))

    await waitFor(() => expect(createCustomer).toHaveBeenCalled())
    expect(vi.mocked(createCustomer).mock.calls[0][0]).toEqual({
      full_name: 'مریم احمدی',
      phone_number: '09123334444',
      gender: 'male',
      age: null,
    })
  })

  it('does not show or submit the read-only consent field when editing a customer', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'ویرایش مشتری' }))
    expect(screen.queryByText('مشتری با دریافت پیامک‌های پیگیری موافق است')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /ذخیره تغییرات/ }))

    await waitFor(() => expect(updateCustomer).toHaveBeenCalledWith(7, {
      full_name: 'علی احمدی',
      phone_number: '09121234567',
      gender: 'male',
      age: null,
    }))
  })
})
