export type UserRole = 'owner' | 'agency' | 'superadmin' | 'gestionnaire' | 'agent' | 'tenant';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface VerificationDocument {
  id: string;
  name: string;
  document_type: string;
  type_id?: string;
  type_label?: string;
  file_url: string;
  uploaded_at: string;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason?: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  role: UserRole;
  agency_name?: string;
  referral_code?: string;
  referred_by_code?: string;
  auto_email_reminders?: boolean;
  reminder_days_before?: number;
  country?: string;
  city?: string;
  is_suspended?: boolean;
  verification_status?: VerificationStatus;
  verification_documents?: VerificationDocument[];
  verified_at?: string;
  rejection_reason?: string;
  avatar_url?: string | null;
  neighborhood?: string | null;
  intervention_zone?: string | null;
  agent_property_types?: string[] | null;
  onboarding?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

export type UserProfile = Profile;

export type PropertyType =
  | 'Entrée coucher'
  | 'Entrée personnelle'
  | 'Chambre & Salon'
  | 'Studio'
  | 'Appartement'
  | 'Maison personnelle'
  | 'Villa'
  | 'Bureau'
  | 'Hall'
  | 'Boutique'
  | 'Magasin / Entrepôt'
  | 'Bar / Restaurant'
  | 'Immeuble'
  | 'Salle de fête'
  | 'Terrain'
  | 'Espace publicitaire'
  | 'Rooftop'
  | 'Autres';

export type PropertyCondition = 'new_build' | 'recent_build' | 'renovated' | 'good';

export type UsageCategory = 'residential' | 'professional' | 'commercial' | 'special';
export type RentalType = 'long_term' | 'seasonal';

export type PropertyStatus = 'available' | 'rented' | 'maintenance';
export type MeterAvailability = 'personal_meter' | 'submeter' | 'not_available' | 'not_applicable';
export type EquipmentAvailability = 'available' | 'planned' | 'unavailable' | 'not_applicable';
export type PropertyAccessibility = 'tarred_road' | 'paved_road' | 'main_road' | 'roadside' | 'very_accessible' | 'accessible';

export interface Property {
  id: string;
  user_id: string;
  title: string;
  slug: string;
  description?: string;
  type: PropertyType;
  country?: string;
  city: string;
  neighborhood?: string;
  address?: string;
  price: number;
  currency?: string;
  bedrooms: number;
  bathrooms: number;
  surface?: number;
  amenities: string[];
  conditions?: string;
  status: PropertyStatus;
  published: boolean;
  is_published?: boolean;
  photos: string[];
  videos?: string[];
  rooms?: number;
  charges_amount?: number;
  lease_duration_months?: number;
  rental_type?: RentalType;
  available_from?: string;
  usage_category?: UsageCategory;
  /** Un bien peut relever de plusieurs types et de plusieurs usages. `type` et `usage_category` gardent le premier. */
  types?: string[];
  usage_categories?: UsageCategory[];
  property_condition?: PropertyCondition;
  is_draft?: boolean;
  management_mode?: "pilot" | "managed";
  manager_id?: string | null;
  // Room-specific & tenant rental details
  deposit_months?: number | null; // caution en mois
  advance_months?: number | null; // avance en mois
  commission_months?: number | null; // commission en mois
  utilities_deposit?: number | null; // caution eau & électricité (montant)
  living_rooms?: number | null; // salons
  special_usage?: string | null; // précision de l'usage spécial (ex. église)
  household_count?: number | null;
  floor_number?: number | null;
  households_per_floor?: number | null;
  water_meter_type?: MeterAvailability | null;
  electricity_meter_type?: MeterAvailability | null;
  air_conditioning_status?: EquipmentAvailability | null;
  fan_status?: EquipmentAvailability | null;
  garage_capacity?: number | null;
  vehicle_access?: boolean | null;
  secure_motorcycle_access?: boolean | null;
  accessibility?: PropertyAccessibility | null;
  visit_fee_amount?: number | null;
  charges_included?: boolean;
  utilities_included?: string[]; // e.g. ['Eau', 'Électricité', 'Wi-Fi haut débit', 'Ménage', 'Gardiennage']
  bathroom_type?: 'private' | 'shared';
  kitchen_type?: 'private' | 'shared' | 'none';
  owner_verified?: boolean;
  created_at?: string;
  updated_at?: string;
  // optional joined owner info for public view
  owner?: {
    full_name: string;
    agency_name?: string;
    phone: string;
    email?: string;
    role: UserRole;
    is_verified?: boolean;
    verification_status?: VerificationStatus;
  };
  profiles?: {
    full_name: string;
    agency_name?: string;
    phone: string;
    email?: string;
    role: UserRole;
    is_verified?: boolean;
    verification_status?: VerificationStatus;
  };
}

export interface Tenant {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  email?: string;
  address?: string;
  profession?: string;
  id_card_number?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  notes?: string;
  status?: 'active' | 'inactive';
  created_at?: string;
  pay_online?: boolean;
  move_in_date?: string | null;
  access_token?: string;
}

export type ContractStatus = 'active' | 'ended' | 'terminated';

export interface Contract {
  id: string;
  user_id: string;
  property_id: string;
  tenant_id: string;
  start_date: string;
  end_date?: string;
  rent_amount: number;
  deposit_amount: number;
  payment_day?: number;
  payment_due_day?: number;
  commission_rate?: number;
  commission_amount?: number;
  commission_status?: 'none' | 'due' | 'paid' | 'waived';
  terms?: string;
  status: ContractStatus;
  created_at?: string;
  property?: Property;
  tenant?: Tenant;
}

export type PaymentMethod = 'MTN Mobile Money' | 'Moov Money' | 'momo' | 'flooz' | 'virement' | 'Virement bancaire' | 'especes' | 'Espèces' | 'cheque' | 'Chèque' | string;
export type PaymentStatus = 'completed' | 'received' | 'pending' | 'unpaid' | 'late' | string;

export interface Payment {
  id: string;
  user_id: string;
  contract_id?: string;
  property_id?: string;
  tenant_id?: string;
  amount: number;
  payment_date: string;
  month: string;
  period_month?: string; // "YYYY-MM"
  payment_method: PaymentMethod;
  reference?: string;
  status: PaymentStatus;
  notes?: string;
  created_at?: string;
  property?: Property;
  tenant?: Tenant;
}

export type ExpenseCategory = 
  | 'Travaux & Réparations' 
  | 'Électricité & Eau' 
  | 'Impôts & Foncier' 
  | 'Frais d\'agence' 
  | 'Entretien courant' 
  | 'Autre'
  | 'reparation' 
  | 'entretien' 
  | 'eau' 
  | 'electricite' 
  | 'travaux' 
  | 'autre'
  | string;

export interface Expense {
  id: string;
  user_id: string;
  property_id?: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  description: string;
  provider_name?: string;
  created_at?: string;
  property?: Property;
}

export type VisitStatus = 'pending' | 'accepted' | 'rejected' | 'rescheduled' | 'confirmed' | 'completed' | 'cancelled';

export interface VisitRequest {
  id: string;
  property_id: string;
  owner_id: string;
  visitor_name: string;
  visitor_phone: string;
  visitor_email?: string;
  preferred_date: string;
  preferred_time: string;
  message?: string;
  status: VisitStatus;
  counter_proposal?: string;
  created_at?: string;
  property?: Property;
}

export type InquiryStatus = 'new' | 'in_progress' | 'resolved';

export interface Inquiry {
  id: string;
  property_id: string;
  owner_id: string;
  visitor_name: string;
  visitor_phone: string;
  visitor_email?: string;
  message: string;
  status: InquiryStatus;
  is_replied?: boolean;
  created_at: string;
  property?: Property;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number; // in FCFA
  currency: string;
  interval: 'month' | 'year';
  max_properties: number;
  max_tenants?: number;
  description: string;
  features: string[];
  popular?: boolean;
  is_featured?: boolean;
  is_active?: boolean;
  sort_order?: number;
  trial_days?: number;
  created_at?: string;
  updated_at?: string;
}

export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'past_due';

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  start_date: string;
  end_date?: string;
  amount: number;
  transaction_id?: string;
  payment_gateway: string;
  created_at?: string;
  plan?: SubscriptionPlan;
}

export interface Transaction {
  id: string;
  user_id: string;
  subscription_id?: string;
  fedapay_transaction_id?: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'declined' | 'canceled';
  payment_method?: string;
  created_at?: string;
}

// ---------------------------------------------------------------------------
// Fonctionnalités Daheemo (migration 0007)
// ---------------------------------------------------------------------------
export interface PropertyInspection {
  id: string;
  user_id: string;
  property_id: string;
  contract_id?: string | null;
  kind: 'entry' | 'exit';
  inspected_on: string;
  overall_condition: 'excellent' | 'good' | 'fair' | 'poor';
  rooms: { name: string; condition: 'excellent' | 'good' | 'fair' | 'poor'; note?: string }[];
  photos: string[];
  notes?: string;
  created_at: string;
}

export type InterventionStatus = 'open' | 'in_progress' | 'done' | 'cancelled';
export interface Intervention {
  id: string;
  user_id: string;
  property_id: string;
  title: string;
  description?: string;
  category: 'plumbing' | 'electricity' | 'cleaning' | 'painting' | 'security' | 'other';
  priority: 'low' | 'normal' | 'urgent';
  status: InterventionStatus;
  cost?: number | null;
  reported_by?: string;
  created_at: string;
  resolved_at?: string | null;
}

export interface Meter {
  id: string;
  user_id: string;
  property_id: string;
  kind: 'water' | 'electricity';
  provider?: string;
  meter_number?: string;
  created_at: string;
}

export interface MeterReading {
  id: string;
  user_id: string;
  meter_id: string;
  reading_date: string;
  value: number;
  note?: string;
  created_at: string;
}

export interface PropertyApplication {
  id: string;
  property_id: string;
  owner_id: string;
  applicant_name: string;
  applicant_phone: string;
  applicant_email?: string;
  occupation?: string;
  monthly_income?: number | null;
  household_size?: number | null;
  desired_move_in?: string | null;
  message?: string;
  status: 'new' | 'shortlisted' | 'accepted' | 'rejected';
  created_at: string;
}

export interface ManagementRequest {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  city?: string;
  property_types: string[];
  usages: string[];
  occupancy?: 'vacant' | 'occupied' | 'soon_vacant';
  motivations: string[];
  message?: string;
  referral_code?: string;
  status: 'new' | 'contacted' | 'signed' | 'declined';
  created_at: string;
}

export interface Referral {
  id: string;
  referrer_id: string;
  referred_user_id?: string | null;
  code: string;
  source: 'signup' | 'management_request';
  status: 'pending' | 'converted' | 'rejected';
  created_at: string;
}

export interface PaymentReminder {
  id: string;
  user_id: string;
  contract_id?: string | null;
  tenant_id?: string | null;
  channel: 'whatsapp' | 'sms' | 'email';
  kind: 'upcoming' | 'due' | 'late';
  period_month: string;
  automatic: boolean;
  created_at: string;
}
