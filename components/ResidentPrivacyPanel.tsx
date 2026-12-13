'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { AlertCircle, FileText, Send, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useToast } from '@/components/Toast'
import { supabase } from '@/lib/supabase'
import { PrivacyRequest } from '@/lib/types'
import styles from './privacy.module.css'

export default function ResidentPrivacyPanel() {
    const { profile } = useAuth()
    const { showToast } = useToast()
    const [requests, setRequests] = useState<PrivacyRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [requestServiceReady, setRequestServiceReady] = useState(false)
    const [error, setError] = useState('')
    const [requestType, setRequestType] = useState<'access' | 'correction'>('access')
    const [requestDescription, setRequestDescription] = useState('')

    const loadRequests = useCallback(async () => {
        if (!profile?.id) {
            setLoading(false)
            return
        }

        setLoading(true)
        setError('')
        setRequestServiceReady(false)
        const { data, error: requestError } = await supabase
            .from('privacy_requests')
            .select('*')
            .eq('user_id', profile.id)
            .order('created_at', { ascending: false })

        if (requestError) {
            console.error('Failed to load privacy rights requests:', requestError)
            const schemaMissing = requestError.code === 'PGRST205' || requestError.code === '42P01'
            setError(schemaMissing
                ? 'Privacy request service is not configured yet. Please contact the barangay administrator.'
                : 'Privacy rights requests could not be loaded. Please try again.')
            setRequests([])
        } else {
            setRequests((data || []) as PrivacyRequest[])
            setRequestServiceReady(true)
        }
        setLoading(false)
    }, [profile?.id])

    useEffect(() => {
        void loadRequests()
    }, [loadRequests])

    const submitPrivacyRequest = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!profile?.id || !requestServiceReady || requestDescription.trim().length < 10) {
            setError('Please provide at least 10 characters describing your request.')
            return
        }

        setSubmitting(true)
        setError('')
        const { error: requestError } = await supabase
            .from('privacy_requests')
            .insert({
                user_id: profile.id,
                request_type: requestType,
                description: requestDescription.trim(),
            })

        if (requestError) {
            setError(requestError.message)
            setSubmitting(false)
            return
        }

        showToast('Your privacy rights request has been submitted.', 'success')
        setRequestDescription('')
        setSubmitting(false)
        await loadRequests()
    }

    return (
        <section className={styles.privacyPage} aria-labelledby="residentPrivacyHeading">
            <header className={styles.privacyPageHeader}>
                <div className={styles.privacyIcon}><ShieldCheck size={24} aria-hidden="true" /></div>
                <div>
                    <h1 id="residentPrivacyHeading">Privacy Rights</h1>
                    <p>Request access to your personal information or ask for a correction.</p>
                </div>
            </header>

            {error && (
                <div className={styles.privacyAlertError} role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            <section className={styles.privacyCard} aria-labelledby="privacyRequestHeading">
                <div className={styles.sectionHeading}>
                    <FileText size={19} aria-hidden="true" />
                    <h2 id="privacyRequestHeading">Exercise Your Privacy Rights</h2>
                </div>
                <p className={styles.mutedText}>
                    Under RA 10173, you may request access to your personal information or ask for correction of inaccurate records. Requests are reviewed by authorized barangay personnel.
                </p>
                <form className={styles.requestForm} onSubmit={submitPrivacyRequest}>
                    <label htmlFor="privacyRequestType">Request type</label>
                    <select
                        id="privacyRequestType"
                        value={requestType}
                        onChange={event => setRequestType(event.target.value as 'access' | 'correction')}
                        disabled={submitting || !requestServiceReady}
                    >
                        <option value="access">Access my personal information</option>
                        <option value="correction">Request a correction</option>
                    </select>
                    <label htmlFor="privacyRequestDescription">Details</label>
                    <textarea
                        id="privacyRequestDescription"
                        value={requestDescription}
                        onChange={event => setRequestDescription(event.target.value)}
                        minLength={10}
                        maxLength={5000}
                        rows={4}
                        placeholder={requestType === 'access'
                            ? 'Describe the information or date range you would like to access.'
                            : 'Identify the information you believe is inaccurate and the correction requested.'}
                        disabled={submitting || !requestServiceReady}
                        required
                    />
                    <button type="submit" className={styles.primaryButton} disabled={submitting || !requestServiceReady || requestDescription.trim().length < 10}>
                        <Send size={16} aria-hidden="true" />
                        {submitting ? 'Submitting…' : 'Submit request'}
                    </button>
                </form>

                <h3 className={styles.requestHistoryTitle}>Your requests</h3>
                {loading ? (
                    <p className={styles.mutedText} role="status">Loading your requests…</p>
                ) : requests.length ? (
                    <div className={styles.historyList}>
                        {requests.map(request => (
                            <article className={styles.requestItem} key={request.id}>
                                <div>
                                    <strong>{request.request_type === 'access' ? 'Access request' : 'Correction request'}</strong>
                                    <p>{request.description}</p>
                                    <span className={styles.statusBadge}>{request.status.replace('_', ' ')}</span>
                                    {request.admin_response && <p className={styles.adminResponse}>Response: {request.admin_response}</p>}
                                </div>
                                <time dateTime={request.created_at}>{new Date(request.created_at).toLocaleDateString()}</time>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className={styles.mutedText}>You have not submitted any privacy rights requests.</p>
                )}
            </section>
        </section>
    )
}
