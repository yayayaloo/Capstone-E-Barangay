'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle, Clock, FileText, LockKeyhole, Send, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useToast } from '@/components/Toast'
import { supabase } from '@/lib/supabase'
import { PrivacyConsent, PrivacyNotice, PrivacyRequest } from '@/lib/types'
import styles from './privacy.module.css'

export default function ResidentPrivacyPanel() {
    const { profile } = useAuth()
    const { showToast } = useToast()
    const [notice, setNotice] = useState<PrivacyNotice | null>(null)
    const [consents, setConsents] = useState<PrivacyConsent[]>([])
    const [requests, setRequests] = useState<PrivacyRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [noticeAcknowledged, setNoticeAcknowledged] = useState(false)
    const [consentGiven, setConsentGiven] = useState(false)
    const [requestType, setRequestType] = useState<'access' | 'correction'>('access')
    const [requestDescription, setRequestDescription] = useState('')

    const loadPrivacyData = useCallback(async () => {
        if (!profile?.id) return
        setLoading(true)
        setError('')

        const [noticeResult, consentResult, requestResult] = await Promise.all([
            supabase
                .from('privacy_notices')
                .select('*')
                .eq('is_current', true)
                .eq('is_published', true)
                .maybeSingle(),
            supabase
                .from('privacy_consents')
                .select('*')
                .eq('user_id', profile.id)
                .order('consent_date', { ascending: false }),
            supabase
                .from('privacy_requests')
                .select('*')
                .eq('user_id', profile.id)
                .order('created_at', { ascending: false }),
        ])

        const failedResult = [noticeResult, consentResult, requestResult].find(result => result.error)
        if (failedResult?.error) {
            console.error('Failed to load resident privacy information:', failedResult.error)
            setError('Privacy information could not be loaded. Please try again.')
            setLoading(false)
            return
        }

        setNotice(noticeResult.data as PrivacyNotice | null)
        setConsents((consentResult.data || []) as PrivacyConsent[])
        setRequests((requestResult.data || []) as PrivacyRequest[])
        setLoading(false)
    }, [profile?.id])

    useEffect(() => {
        void loadPrivacyData()
    }, [loadPrivacyData])

    const currentConsent = notice
        ? consents.find(record => record.notice_version === notice.version && record.notice_acknowledged)
        : undefined

    const acknowledgeNotice = async () => {
        if (!notice || !noticeAcknowledged) {
            setError('Please acknowledge that you have read and understood the current notice.')
            return
        }
        if (notice.consent_required && !consentGiven) {
            setError('Please provide the required consent to continue.')
            return
        }

        setSubmitting(true)
        setError('')
        const { error: saveError } = await supabase.rpc('acknowledge_current_privacy_notice', {
            p_notice_version: notice.version,
            p_consent_given: notice.consent_applicable ? consentGiven : null,
        })
        if (saveError) {
            setError(saveError.message)
            setSubmitting(false)
            return
        }

        showToast('Privacy notice acknowledgment saved.', 'success')
        setNoticeAcknowledged(false)
        setConsentGiven(false)
        setSubmitting(false)
        await loadPrivacyData()
    }

    const submitPrivacyRequest = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!profile?.id || requestDescription.trim().length < 10) {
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
        await loadPrivacyData()
    }

    const withdrawConsent = async (consent: PrivacyConsent) => {
        setSubmitting(true)
        setError('')
        const { error: withdrawError } = await supabase.rpc('withdraw_privacy_consent', {
            p_consent_id: consent.id,
        })
        if (withdrawError) {
            setError(withdrawError.message)
            setSubmitting(false)
            return
        }

        showToast('Your consent withdrawal has been recorded.', 'success')
        setSubmitting(false)
        await loadPrivacyData()
    }

    return (
        <section className={styles.privacyPage} aria-labelledby="residentPrivacyHeading">
            <header className={styles.privacyPageHeader}>
                <div className={styles.privacyIcon}><ShieldCheck size={24} aria-hidden="true" /></div>
                <div>
                    <h1 id="residentPrivacyHeading">Data Privacy</h1>
                    <p>Review your privacy information, acknowledgments, and rights requests.</p>
                </div>
            </header>

            {error && (
                <div className={styles.privacyAlertError} role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            {loading ? (
                <div className={styles.privacyCard} role="status">Loading your privacy information…</div>
            ) : (
                <>
                    <section className={styles.privacyCard} aria-labelledby="currentNoticeHeading">
                        <div className={styles.sectionHeading}>
                            <LockKeyhole size={19} aria-hidden="true" />
                            <h2 id="currentNoticeHeading">Current Data Privacy Notice</h2>
                        </div>
                        {notice ? (
                            <>
                                <div className={styles.noticeMeta}>Version {notice.version}</div>
                                <details className={styles.noticeDetails}>
                                    <summary>Read the full notice</summary>
                                    <div className={styles.noticeContent}>{notice.content}</div>
                                </details>

                                {currentConsent ? (
                                    <div className={styles.acknowledgedMessage}>
                                        <CheckCircle size={18} aria-hidden="true" />
                                        <span>You acknowledged this notice on {new Date(currentConsent.consent_date).toLocaleString()}.</span>
                                    </div>
                                ) : (
                                    <div className={styles.acknowledgeBox}>
                                        <p>A newer notice is available. Please review and acknowledge it to keep your privacy record current.</p>
                                        <label className={styles.checkboxRow}>
                                            <input
                                                type="checkbox"
                                                checked={noticeAcknowledged}
                                                onChange={event => setNoticeAcknowledged(event.target.checked)}
                                                disabled={submitting}
                                            />
                                            <span>I have read and understood the Data Privacy Notice.</span>
                                        </label>
                                        {notice.consent_applicable && (
                                            <label className={styles.checkboxRow}>
                                                <input
                                                    type="checkbox"
                                                    checked={consentGiven}
                                                    onChange={event => setConsentGiven(event.target.checked)}
                                                    required={notice.consent_required}
                                                    disabled={submitting}
                                                />
                                                <span>
                                                    I voluntarily consent to the processing of my personal information for the purposes where consent is the applicable lawful basis.
                                                    {!notice.consent_required && <strong> Optional — declining will not affect core services.</strong>}
                                                </span>
                                            </label>
                                        )}
                                        <button
                                            type="button"
                                            className={styles.primaryButton}
                                            onClick={acknowledgeNotice}
                                            disabled={submitting || !noticeAcknowledged}
                                        >
                                            {submitting ? 'Saving…' : 'Acknowledge current notice'}
                                        </button>
                                    </div>
                                )}
                            </>
                        ) : (
                            <p className={styles.mutedText}>No current privacy notice is available.</p>
                        )}
                    </section>

                    <section className={styles.privacyCard} aria-labelledby="privacyHistoryHeading">
                        <div className={styles.sectionHeading}>
                            <Clock size={19} aria-hidden="true" />
                            <h2 id="privacyHistoryHeading">Acknowledgment &amp; Consent History</h2>
                        </div>
                        {consents.length ? (
                            <div className={styles.historyList}>
                                {consents.map(consent => (
                                    <article className={styles.historyItem} key={consent.id}>
                                        <div>
                                            <strong>Notice version {consent.notice_version}</strong>
                                            <p>Acknowledged {new Date(consent.consent_date).toLocaleString()}</p>
                                            <span className={styles.statusBadge}>
                                                {consent.consent_given === null ? 'Consent not applicable' : consent.consent_given ? 'Consent given' : 'Optional consent declined'}
                                            </span>
                                            {consent.withdrawn_at && (
                                                <p className={styles.withdrawnText}>Consent withdrawn {new Date(consent.withdrawn_at).toLocaleString()}</p>
                                            )}
                                        </div>
                                        {consent.consent_given && !consent.withdrawn_at && (
                                            <button
                                                type="button"
                                                className={styles.secondaryButton}
                                                onClick={() => void withdrawConsent(consent)}
                                                disabled={submitting}
                                            >
                                                Withdraw consent
                                            </button>
                                        )}
                                    </article>
                                ))}
                            </div>
                        ) : (
                            <p className={styles.mutedText}>No privacy acknowledgment records were found for this account.</p>
                        )}
                        <p className={styles.retentionNote}>Withdrawal applies only to processing based on consent. It does not erase records the barangay is legally required to retain.</p>
                    </section>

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
                                disabled={submitting}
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
                                disabled={submitting}
                                required
                            />
                            <button type="submit" className={styles.primaryButton} disabled={submitting || requestDescription.trim().length < 10}>
                                <Send size={16} aria-hidden="true" />
                                {submitting ? 'Submitting…' : 'Submit request'}
                            </button>
                        </form>

                        <h3 className={styles.requestHistoryTitle}>Your requests</h3>
                        {requests.length ? (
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
                </>
            )}
        </section>
    )
}
