export type TabType = 'profiles' | 'bank' | 'upi' | 'store' | 'admin'

export const INITIAL_PROFILE_FORM = {
  id: '',
  business_name: '',
  trade_name: '',
  gstin: '',
  pan: '',
  phone: '',
  email: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state_code: '36',
  pincode: '',
  bank_account_id: '',
  active_upi_id: '',
  is_default: false
}

export const INITIAL_BANK_FORM = {
  id: '',
  bank_name: '',
  account_number: '',
  ifsc_code: '',
  branch_name: '',
  account_holder: '',
  is_default: false
}
