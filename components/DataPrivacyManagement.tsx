'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, FileText, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useToast } from '@/components/Toast'
import { supabase } from '@/lib/supabase'
import { PrivacyRequest } from '@/lib/types'
import styles from './privacy.module.css'

interface ResidentSummary {
    id: string
    full_name: string
    email: string
}

interface PrivacyRequestRow extends PrivacyRequest {
    resident?: ResidentSummary
}

export default function DataPrivacyManagement() {
    const { profile } = useAuth()
    const { showToast } = useToast()
    const [requests, setRequests] = useState<PrivacyRequestRow[]>([])
    const [requestStatuses, setRequestStatuses] = useState<Record<string, PrivacyRequest['status']>>({})
    const [requestResponses, setRequestResponses] = useState<Record<string, string>>({})
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')

    const loadRequests = useCallback(async () => {
        if (profile?.role !== 'admin') {
            setLoading(false)
            return
        }

        setLoading(true)
        setError('')
        const { data, error: requestError } = await supabase
            .from('privacy_requests')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100)

        if (requestError) {
            console.error('Failed to load privacy rights requests:', requestError)
            const schemaMissing = requestError.code === 'PGRST205' || requestError.code === '42P01'
            setError(schemaMissing
                ? 'Privacy request storage is not configured. Apply the privacy request database migration in Supabase.'
                : requestError.message)
            setRequests([])
            setLoading(false)
            return
        }

        const requestData = (data || []) as PrivacyRequest[]
        if (!requestData.length) {
            setRequests([])
            setLoading(false)
            return
        }

        const residentIds = Array.from(new Set(requestData.map(request => request.user_id)))
        const { data: residentData, error: residentsError } = await supabase
            .from('profiles')
            .select('id, full_name, email')
            .in('id', residentIds)

        if (residentsError) {
            console.error('Failed to load residents for privacy rights requests:', residentsError)
            setError(residentsError.message)
            setLoading(false)
            return
        }

        const residents = new Map<string, ResidentSummary>(
            (residentData || []).map((resident: ResidentSummary): [string, ResidentSummary] => [resident.id, resident])
        )
        setRequests(requestData.map(request => ({ ...request, resident: residents.get(request.user_id) })))

        const { error: auditError } = await supabase.rpc('log_privacy_admin_activity', {
            p_action: 'privacy_records_viewed',
            p_details: { request_count: requestData.length },
        })
        if (auditError) {
            console.error('Failed to audit privacy rights request access:', auditError)
            setError(`Requests loaded, but the access could not be audited: ${auditError.message}`)
        }
        setLoading(false)
    }, [profile?.role])

    useEffect(() => {
        void loadRequests()
    }, [loadRequests])

    const updateRequest = async (request: PrivacyRequestRow) => {
        setSaving(true)
        setError('')
        const { error: updateError } = await supabase.rpc('update_privacy_request_status', {
            p_request_id: request.id,
            p_status: requestStatuses[request.id] || request.status,
            p_admin_response: requestResponses[request.id] ?? request.admin_response ?? null,
        })
        if (updateError) {
            setError(updateError.message)
            setSaving(false)
            return
        }

        showToast('Privacy rights request updated.', 'success')
        setSaving(false)
        await loadRequests()
    }

    if (profile?.role !== 'admin') {
        return <div className={styles.privacyAlertError} role="alert">You are not authorized to access privacy rights requests.</div>
    }

    return (
        <section className={styles.privacyPage} aria-labelledby="adminPrivacyHeading">
            <header className={styles.privacyPageHeader}>
                <div className={styles.privacyIcon}><ShieldCheck size={24} aria-hidden="true" /></div>
                <div>
                    <h1 id="adminPrivacyHeading">Privacy Rights Requests</h1>
                    <p>Review and respond to resident requests to access or correct personal information.</p>
                </div>
            </header>

            {error && (
                <div className={styles.privacyAlertError} role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            <section className={styles.privacyCard} aria-labelledby="privacyRequestsHeading">
                <div className={styles.sectionHeading}>
                    <FileText size={19} aria-hidden="true" />
                    <h2 id="privacyRequestsHeading">Resident Requests</h2>
                </div>
                {loading ? (
                    <p className={styles.mutedText} role="status">Loading privacy rights requests…</p>
                ) : requests.length ? (
                    <div className={styles.privacyRequestList}>
                        {requests.map(request => (
                            <article className={styles.adminPrivacyRequest} key={request.id}>
                                <div className={styles.privacyRequestMeta}>
                                    <div>
                                        <strong>{request.resident?.full_name || 'Resident'}</strong>
                                        <small>{request.resident?.email || request.user_id}</small>
                                    </div>
                                    <span>{request.request_type === 'access' ? 'Access request' : 'Correction request'} · {new Date(request.created_at).toLocaleString()}</span>
                                </div>
                                <p>{request.description}</p>
                                <div className={styles.privacyFormGrid}>
                                    <label>
                                        Status
                                        <select
                                            value={requestStatuses[request.id] || request.status}
                                            onChange={event => setRequestStatuses(previous => ({ ...previous, [request.id]: event.target.value as PrivacyRequest['status'] }))}
                                            disabled={saving}
                                        >
                                            <option value="pending">Pending</option>
                                            <option value="in_review">In review</option>
                                            <option value="completed">Completed</option>
                                        </select>
                                    </label>
                                    <label>
                                        Response to resident
                                        <input
                                            value={requestResponses[request.id] ?? request.admin_response ?? ''}
                                            onChange={event => setRequestResponses(previous => ({ ...previous, [request.id]: event.target.value }))}
                                            maxLength={2000}
                                            disabled={saving}
                                        />
                                    </label>
                                </div>
                                <button type="button" className={styles.secondaryButton} onClick={() => void updateRequest(request)} disabled={saving}>
                                    Save request update
                                </button>
                            </article>
                        ))}
                    </div>
                ) : error ? (
                    <p className={styles.mutedText}>Requests could not be checked. Resolve the error above, then reload this page.</p>
                ) : (
                    <p className={styles.mutedText}>No resident access or correction requests have been submitted.</p>
                )}
            </section>
        </section>
    )
}
