// Database types matching Supabase schema

export type UserRole = 'resident' | 'admin'

export type RequestStatus = 'pending' | 'processing' | 'ready' | 'completed' | 'rejected'

export interface PrivacyNotice {
    id: string
    version: string
    title: string
    content: string
    consent_applicable: boolean
    consent_required: boolean
    is_published: boolean
    is_current: boolean
    created_at: string
    published_at: string | null
}

export interface PrivacyConsent {
    id: string
    user_id: string
    notice_version: string
    notice_acknowledged: boolean
    consent_given: boolean | null
    consent_date: string
    withdrawn_at: string | null
    created_at: string
}

export interface PrivacyRequest {
    id: string
    user_id: string
    request_type: 'access' | 'correction'
    description: string
    status: 'pending' | 'in_review' | 'completed'
    admin_response: string | null
    created_at: string
    updated_at: string
}

export type AnnouncementCategory = 'community_event' | 'important' | 'emergency_alert' | 'emergency_announcement' | 'emergency' | 'general'

export interface Profile {
    id: string
    full_name: string
    first_name: string | null
    middle_name: string | null
    last_name: string | null
    suffix: string | null
    gender: 'Male' | 'Female' | null
    relationship_status: string | null
    id_document_url: string | null
    selfie_with_id_url: string | null
    email: string
    address: string | null
    phone: string | null
    role: UserRole
    resident_qr_id: string | null
    is_verified: boolean
    is_rejected: boolean
    resident_id_number: string | null
    birthdate: string | null
    profile_picture_url: string | null

    sectors: string[]
    resident_since?: string | null
    created_at: string
    updated_at: string
}

export interface ServiceRequest {
    id: string
    resident_id: string
    document_type: string
    purpose: string | null
    status: RequestStatus
    notes: string | null
    qr_code_ref: string | null
    attachment_url: string | null
    created_at: string
    updated_at: string
    issued_at?: string | null
    expires_at?: string | null
    form_data?: Record<string, any> | null
    // Joined fields
    resident_name?: string
}

export interface Announcement {
    id: string
    title: string
    content: string
    category: AnnouncementCategory
    author_id: string
    published_at: string
    updated_at: string
    // Joined fields
    author_name?: string
}

export interface QRVerification {
    id: string
    document_ref: string
    document_type: string
    holder_name: string
    is_valid: boolean
    verified_by: string | null
    verified_at: string
}

export interface AuditLog {
    id: string
    action: string
    description: string
    performed_by: string
    created_at: string
    // Joined fields
    actor_name?: string
    actor_role?: string
}

export type BlotterStatus = 'Pending' | 'Ongoing' | 'Resolved' | 'Referred'

export interface BlotterReport {
    id: string
    complainant: string
    respondent: string
    incident_details: string
    incident_date: string
    location: string
    status: BlotterStatus
    created_at: string
    updated_at: string
    created_by: string | null
}

export type ComplaintType = 'Noise Disturbance' | 'Property Dispute' | 'Public Disturbance' | 'Vandalism' | 'Illegal Structures' | 'Waste Disposal' | 'Others'

export type ComplaintStatus = 'Received' | 'Under Investigation' | 'Resolved' | 'Dismissed'

export interface Complaint {
    id: string
    resident_id: string
    complaint_type: ComplaintType
    subject: string
    description: string
    respondent_name: string
    location: string
    status: ComplaintStatus
    admin_notes: string | null
    attachment_url?: string | null
    created_at: string
    updated_at: string
    // Joined fields
    resident_name?: string
}

export interface ComplaintComment {
    id: string
    complaint_id: string
    sender_id: string
    comment: string
    created_at: string
    sender_name?: string
    sender_role?: 'resident' | 'admin'
}
