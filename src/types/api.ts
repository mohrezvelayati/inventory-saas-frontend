export type PermissionCode =
  | 'manage_catalog'
  | 'view_inventory'
  | 'manage_inventory'
  | 'create_sale'
  | 'view_sales'
  | 'manage_customers'
  | 'manage_wanted'
  | 'view_dashboard'
  | 'manage_members'
  | 'manage_sms'

export type Store = {
  id: number
  name: string
  notification_email: string
}

export type StoreSummary = Pick<Store, 'id' | 'name'>

export type Membership = {
  id: number
  role: 'manager' | 'seller' | 'admin'
  store: StoreSummary
  permissions: PermissionCode[]
}

export type CurrentUser = {
  id: number
  username: string
  full_name: string
  phone_number: string
  is_demo: boolean
  membership: Membership | null
}

export type AuthTokens = { access: string; refresh: string }

export type PaginatedResponse<T> = {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type ProductVariant = {
  id: number
  size: string | null
  without_size: boolean
  purchase_price: string
  sale_price: string
  current_stock: number
}

export type Product = {
  id: number
  name: string
  description: string
  image: string | null
  categories: number[]
  variants: ProductVariant[]
  created_at: string
  updated_at: string
}

export type CreateProductInput = {
  name: string
  description: string
  categories: number[]
  image?: File | null
}

export type UpdateProductSalePriceInput = {
  sale_price: number
}

export type Category = {
  id: number
  name: string
  created_at: string
  updated_at: string
}

export type ApiValidationError = Record<string, string[] | string>

export type InvitationRole = 'seller' | 'admin'

export type StoreInvitation = {
  id: number
  phone_number: string
  role: InvitationRole
  status: 'pending' | 'accepted' | 'revoked'
  expires_at: string
  created_at: string
  token?: string
}

export type InvitationPreview = {
  store_name: string
  role: InvitationRole
  masked_phone_number: string
  expires_at: string
}

export type SaleItem = {
  id: number
  variant: number
  product_name: string
  size: string | null
  quantity: number
  unit_price: string
  discount: string
  final_price: string
}

export type SalePaymentMethod = 'cash' | 'card' | 'online' | 'digipay'

export type SaleDebtor = {
  customer_id: number
  customer_name: string
  outstanding_amount: string
  open_invoice_count: number
}

export type SaleDebtSummary = {
  outstanding_amount: string
  debtor_count: number
  open_invoice_count: number
}

export type SalePayment = {
  id: number
  method: SalePaymentMethod
  amount: string
}

export type CompleteSaleInput = {
  credit_amount?: string
  digipay_markup_percent?: string
  payments?: Array<{
    method: SalePaymentMethod
    amount: string
  }>
}

export type CreditRepaymentInput = {
  method: Exclude<SalePaymentMethod, 'digipay'>
  amount: string
  request_id: string
}

export type CreditRepayment = CreditRepaymentInput & { id: number; created_at: string }

export type Sale = {
  id: number
  sale_number: number | null
  customer: number | null
  customer_name: string | null
  channel: 'store' | 'instagram' | 'website' | 'referral' | 'other'
  payment_method: SalePaymentMethod | 'mixed' | 'credit'
  status: 'draft' | 'completed' | 'cancelled'
  items_amount: string
  digipay_markup_percent: string
  digipay_markup_amount: string
  total_amount: string
  credit_amount: string
  repaid_amount: string
  paid_amount: string
  outstanding_amount: string
  payments: SalePayment[]
  items: SaleItem[]
  created_at: string
  completed_at: string | null
}

export type WantedProduct = {
  id: number
  product: number | null
  product_name: string
  product_name_display: string | null
  brand: string
  size: string
  wanted_count: number
  cover_image: string | null
  created_at: string
}

export type CreateWantedInput = {
  customer: number
  product?: number | null
  product_name: string
  brand: string
  size: string
  image?: File | null
}

export type WantedCustomerRequest = {
  id: number
  customer: number | null
  customer_name: string | null
  customer_phone_number: string | null
  created_by: number | null
  created_by_name: string | null
  image: string | null
  created_at: string
}

export type Dashboard = {
  sales: { orders_count: number; revenue: string; discount: string }
  inventory: { total_variants: number; total_stock: number }
  low_stock: { product_name: string; size: string | null; current_stock: number }[]
  products: { product_name: string; sold_count: number }[]
  wanted: { product_name: string; size: string; wanted_count: number }[]
}

export type ReportData = {
  period: { date_from: string; date_to: string }
  sales: {
    orders_count: number
    revenue: string
    discount: string
    cost: string
    gross_profit: string
    average_order: string
  }
  daily: { date: string; orders_count: number; revenue: string }[]
  channels: { channel: Sale['channel']; orders_count: number; revenue: string }[]
  products: { product_name: string; sold_count: number; revenue: string }[]
  inventory: {
    total_variants: number
    total_stock: number
    low_stock_count: number
    out_of_stock_count: number
    purchase_value: string
    retail_value: string
  }
}

export type Customer = {
  id: number
  full_name: string
  phone_number: string
  gender: 'male' | 'female'
  age: number | null
  readonly sms_consent: true
  total_items_purchased: number
  created_at: string
  updated_at: string
}

export type SmsTemplateVariable =
  | 'customer_name'
  | 'purchase_date'
  | 'sale_number'
  | 'store_name'
  | 'total_amount'

export type SmsSettings = {
  sale_followup_enabled: boolean
  sale_followup_delay_minutes: number
  sale_followup_message_template: string
  available_variables: SmsTemplateVariable[]
  preview: string
  updated_at: string
}

export type UpdateSmsSettingsInput = Pick<
  SmsSettings,
  | 'sale_followup_enabled'
  | 'sale_followup_delay_minutes'
  | 'sale_followup_message_template'
>

export type SmsEventStatus = 'pending' | 'sent' | 'failed' | 'cancelled'

export type SmsEvent = {
  id: number
  sale: number
  sale_number: number | null
  customer_id: number | null
  customer_name: string | null
  recipient_phone: string | null
  message: string | null
  status: SmsEventStatus
  scheduled_for: string | null
  sent_at: string | null
  attempt_count: number
  last_error: string
  provider_message_id: string
  created_at: string
}

export type SmsAudienceFilters = {
  search?: string
  gender?: Customer['gender']
  age_min?: number
  age_max?: number
  purchased_from?: string
  purchased_to?: string
}

export type SmsAudienceCustomer = Pick<Customer, 'id' | 'full_name' | 'phone_number' | 'gender' | 'age'> & {
  last_purchase_at: string | null
}

export type SmsCampaignSelectionMode = 'selected' | 'all_matching'
export type SmsCampaignStatus = 'processing' | 'completed' | 'partially_failed' | 'failed' | 'cancelled'

export type SmsCampaign = {
  id: number
  selection_mode: SmsCampaignSelectionMode
  filters: SmsAudienceFilters
  message_template: string
  recipient_count: number
  pending_count: number
  sent_count: number
  failed_count: number
  cancelled_count: number
  status: SmsCampaignStatus
  created_by_name: string
  created_at: string
}

export type CreateSmsCampaignInput =
  | {
      selection_mode: 'selected'
      customer_ids: number[]
      message_template: string
    }
  | {
      selection_mode: 'all_matching'
      filters: SmsAudienceFilters
      message_template: string
    }

export type SmsCampaignRecipient = {
  id: number
  customer: number | null
  customer_name: string
  phone_number: string
  message: string
  status: SmsEventStatus
  attempt_count: number
  last_error: string
  provider_message_id: string
  sent_at: string | null
  created_at: string
}

export type InventoryItem = {
  id: number
  product_name: string
  size: string | null
  current_stock: number
}

export type InventoryMovement = {
  id: number
  variant: number
  quantity: number
  movement_type: 'purchase' | 'adjustment' | 'sale'
  note: string
  created_at: string
}

export type InventoryMovementHistory = InventoryMovement & {
  product_id: number
  product_name: string
  variant_size: string | null
  created_by: number | null
  created_by_username: string | null
}

export type BatchPurchaseItemInput =
  | { size: string; quantity: number; without_size?: false }
  | { size?: never; quantity: number; without_size: true }

export type BatchPurchaseInput = {
  product: number
  purchase_price?: number
  sale_price?: number
  note: string
  items: BatchPurchaseItemInput[]
}

export type BatchPurchaseResponse = {
  product: number
  items: {
    movement: number
    variant: number
    size: string | null
    without_size: boolean
    quantity: number
    current_stock: number
  }[]
}

export type StoreMember = {
  id: number
  store: number
  user: number
  username: string
  user_full_name: string
  role: 'manager' | 'seller' | 'admin'
  created_at: string
  updated_at: string
}

export type StorePermission = {
  id: number
  code: PermissionCode
  name: string
}

export type MemberPermission = {
  id: number
  permission: number
  permission_code: PermissionCode
  permission_name: string
  created_at: string
}
