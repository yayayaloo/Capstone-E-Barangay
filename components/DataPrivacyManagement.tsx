'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { AlertCircle, Download, FileText, History, Plus, Save, ShieldCheck, X } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useToast } from '@/components/Toast'
import { supabase } from '@/lib/supabase'
import { PrivacyConsent, PrivacyNotice, PrivacyRequest } from '@/lib/types'
import styles from './privacy.module.css'

const PAGE_SIZE = 10
const EXPORT_BATCH_SIZE = 500

interface PrivacyAdminSummary {
    total_residents: number
    acknowledged_notices: number
    pending_acknowledgments: number
    consent_records: number
    withdrawals: number
}

interface ResidentSummary {
    id: string
    full_name: string
    email: string
}

interface ConsentRecordRow extends PrivacyConsent {
    resident?: ResidentSummary
}

interface PrivacyRequestRow extends PrivacyRequest {
    resident?: ResidentSummary
}

interface PrivacyAuditRow {
    id: string
    actor_id: string | null
    action: string
    details: Record<string, unknown>
    occurred_at: string
}

function isPrivacySchemaMissing(error: { code?: string }) {
    return ['PGRST205', 'PGRST202', '42P01', '42883'].includes(error.code || '')
}

export default function DataPrivacyManagement() {
    const { profile } = useAuth()
    const { showToast } = useToast()
    const [notices, setNotices] = useState<PrivacyNotice[]>([])
    const [summary, setSummary] = useState<PrivacyAdminSummary | null>(null)
    const [consentRows, setConsentRows] = useState<ConsentRecordRow[]>([])
    const [totalRecords, setTotalRecords] = useState(0)
    const [page, setPage] = useState(0)
    const [search, setSearch] = useState('')
    const [searchTerm, setSearchTerm] = useState('')
    const [noticeFilter, setNoticeFilter] = useState('all')
    const [consentFilter, setConsentFilter] = useState('all')
    const [loading, setLoading] = useState(true)
    const [recordsLoading, setRecordsLoading] = useState(false)
    const [exporting, setExporting] = useState(false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [databaseSetupRequired, setDatabaseSetupRequired] = useState(false)
    const [noticeCounts, setNoticeCounts] = useState<Record<string, number>>({})
    const [requests, setRequests] = useState<PrivacyRequestRow[]>([])
    const [requestStatuses, setRequestStatuses] = useState<Record<string, PrivacyRequest['status']>>({})
    const [requestResponses, setRequestResponses] = useState<Record<string, string>>({})
    const [auditRows, setAuditRows] = useState<PrivacyAuditRow[]>([])
    const [editingDraftId, setEditingDraftId] = useState<string | null>(null)
    const [draftVersion, setDraftVersion] = useState('')
    const [draftTitle, setDraftTitle] = useState('Data Privacy Notice')
    const [draftContent, setDraftContent] = useState('')
    const [consentApplicable, setConsentApplicable] = useState(false)
    const [consentRequired, setConsentRequired] = useState(false)

    const findResidentIds = useCallback(async (query: string) => {
        const searchTerm = query.trim()
        if (!searchTerm) return null

        const [nameResult, emailResult] = await Promise.all([
            supabase.from('profiles').select('id').eq('role', 'resident').ilike('full_name', `%${searchTerm}%`),
            supabase.from('profiles').select('id').eq('role', 'resident').ilike('email', `%${searchTerm}%`),
        ])
        const failed = [nameResult, emailResult].find(result => result.error)
        if (failed?.error) throw new Error(failed.error.message)

        return Array.from(new Set([
            ...(nameResult.data || []).map((resident: { id: string }) => resident.id),
            ...(emailResult.data || []).map((resident: { id: string }) => resident.id),
        ]))
    }, [])

    const makeConsentQuery = useCallback((residentIds: string[] | null) => {
        let query = supabase
            .from('privacy_consents')
            .select('*', { count: 'exact' })
            .order('consent_date', { ascending: false })

        if (noticeFilter !== 'all') query = query.eq('notice_version', noticeFilter)
        if (consentFilter === 'given') query = query.eq('consent_given', true)
        if (consentFilter === 'declined') query = query.eq('consent_given', false)
        if (consentFilter === 'not_applicable') query = query.is('consent_given', null)
        if (consentFilter === 'withdrawn') query = query.not('withdrawn_at', 'is', null)
        if (residentIds) query = query.in('user_id', residentIds)
        return query
    }, [consentFilter, noticeFilter])

    const loadNoticesAndSummary = useCallback(async () => {
        if (profile?.role !== 'admin') return
        setLoading(true)
        setError('')

        const [noticeResult, summaryResult, requestResult, auditResult] = await Promise.all([
            supabase.from('privacy_notices').select('*').order('created_at', { ascending: false }),
            supabase.rpc('privacy_management_summary'),
            supabase.from('privacy_requests').select('*').order('created_at', { ascending: false }).limit(50),
            supabase.from('privacy_audit_logs').select('*').order('occurred_at', { ascending: false }).limit(20),
        ])

        const failed = [noticeResult, summaryResult, requestResult, auditResult].find(result => result.error)
        if (failed?.error) {
            console.error('Failed to load privacy management data:', failed.error)
            if (isPrivacySchemaMissing(failed.error)) {
                setDatabaseSetupRequired(true)
                setError('')
            } else {
                setError(failed.error.message)
            }
            setLoading(false)
            return
        }

        const noticeData = (noticeResult.data || []) as PrivacyNotice[]
        setNotices(noticeData)
        setSummary((summaryResult.data?.[0] || null) as PrivacyAdminSummary | null)
        setAuditRows((auditResult.data || []) as PrivacyAuditRow[])

        const requestData = (requestResult.data || []) as PrivacyRequest[]
        if (requestData.length) {
            const residentIds = Array.from(new Set(requestData.map(request => request.user_id)))
            const { data: residentData, error: residentsError } = await supabase
                .from('profiles')
                .select('id, full_name, email')
                .in('id', residentIds)
            if (residentsError) {
                setError(residentsError.message)
                setLoading(false)
                return
            }
            const residents = new Map<string, ResidentSummary>(
                (residentData || []).map((resident: ResidentSummary): [string, ResidentSummary] => [resident.id, resident])
            )
            setRequests(requestData.map(request => ({ ...request, resident: residents.get(request.user_id) })))
        } else {
            setRequests([])
        }

        try {
            const counts = await Promise.all(noticeData.filter(notice => notice.is_published).map(async notice => {
                const { count, error: countError } = await supabase
                    .from('privacy_consents')
                    .select('id', { count: 'exact', head: true })
                    .eq('notice_version', notice.version)
                    .eq('notice_acknowledged', true)
                if (countError) throw new Error(countError.message)
                return [notice.version, count || 0] as const
            }))
            setNoticeCounts(Object.fromEntries(counts))
        } catch (countError) {
            console.error('Failed to load privacy notice acknowledgment counts:', countError)
            setError(countError instanceof Error ? countError.message : 'Privacy notice counts could not be loaded.')
        } finally {
            setLoading(false)
        }
    }, [profile?.role])

    const loadConsentRecords = useCallback(async () => {
        if (profile?.role !== 'admin') return
        setRecordsLoading(true)
        setError('')

        try {
            const residentIds = await findResidentIds(searchTerm)
            if (residentIds && residentIds.length === 0) {
                setConsentRows([])
                setTotalRecords(0)
                setRecordsLoading(false)
                return
            }
            const { data, count, error: recordsError } = await makeConsentQuery(residentIds)
                .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)
            if (recordsError) {
                if (isPrivacySchemaMissing(recordsError)) {
                    setDatabaseSetupRequired(true)
                    setError('')
                    return
                }
                throw new Error(recordsError.message)
            }

            const rows = (data || []) as PrivacyConsent[]
            const ids = Array.from(new Set(rows.map(row => row.user_id)))
            let residentMap = new Map<string, ResidentSummary>()
            if (ids.length) {
                const { data: residents, error: residentError } = await supabase
                    .from('profiles')
                    .select('id, full_name, email')
                    .in('id', ids)
                if (residentError) throw new Error(residentError.message)
                residentMap = new Map<string, ResidentSummary>(
                    (residents || []).map((resident: ResidentSummary): [string, ResidentSummary] => [resident.id, resident])
                )
            }

            setConsentRows(rows.map(row => ({ ...row, resident: residentMap.get(row.user_id) })))
            setTotalRecords(count || 0)
            const { error: auditError } = await supabase.rpc('log_privacy_admin_activity', {
                p_action: 'privacy_records_viewed',
                p_details: { page: page + 1, record_count: rows.length },
            })
            if (auditError) {
                console.error('Failed to audit privacy record access:', auditError)
                setError(`Records loaded, but the access could not be audited: ${auditError.message}`)
            }
        } catch (loadError) {
            const message = loadError instanceof Error ? loadError.message : 'Privacy consent records could not be loaded.'
            console.error('Failed to load privacy consent records:', loadError)
            setError(message)
            setConsentRows([])
            setTotalRecords(0)
        } finally {
            setRecordsLoading(false)
        }
    }, [findResidentIds, makeConsentQuery, page, profile?.role, searchTerm])

    useEffect(() => {
        void loadNoticesAndSummary()
    }, [loadNoticesAndSummary])

    useEffect(() => {
        void loadConsentRecords()
    }, [loadConsentRecords])

    useEffect(() => {
        const timer = window.setTimeout(() => setSearchTerm(search.trim()), 250)
        return () => window.clearTimeout(timer)
    }, [search])

    const clearDraftForm = () => {
        setEditingDraftId(null)
        setDraftVersion('')
        setDraftTitle('Data Privacy Notice')
        setDraftContent('')
        setConsentApplicable(false)
        setConsentRequired(false)
    }

    const saveDraft = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (profile?.role !== 'admin') {
            setError('Only authorized administrators can manage privacy notice versions.')
            return
        }
        if (consentRequired && !consentApplicable) {
            setError('Consent cannot be required unless consent is an applicable lawful basis.')
            return
        }

        setSaving(true)
        setError('')
        const draft = {
            version: draftVersion.trim(),
            title: draftTitle.trim(),
            content: draftContent.trim(),
            consent_applicable: consentApplicable,
            consent_required: consentRequired,
        }

        const result = editingDraftId
            ? await supabase.from('privacy_notices').update(draft).eq('id', editingDraftId).eq('is_published', false)
            : await supabase.from('privacy_notices').insert({ ...draft, created_by: profile.id })

        if (result.error) {
            setError(result.error.message)
            setSaving(false)
            return
        }

        showToast(editingDraftId ? 'Privacy notice draft updated.' : 'Privacy notice draft created.', 'success')
        clearDraftForm()
        setSaving(false)
        await loadNoticesAndSummary()
    }

    const editDraft = (notice: PrivacyNotice) => {
        if (notice.is_published) return
        setEditingDraftId(notice.id)
        setDraftVersion(notice.version)
        setDraftTitle(notice.title)
        setDraftContent(notice.content)
        setConsentApplicable(notice.consent_applicable)
        setConsentRequired(notice.consent_required)
    }

    const publishDraft = async (notice: PrivacyNotice) => {
        setSaving(true)
        setError('')
        const { error: publishError } = await supabase.rpc('publish_privacy_notice', {
            p_notice_id: notice.id,
        })
        if (publishError) {
            setError(publishError.message)
            setSaving(false)
            return
        }

        showToast(`Privacy notice version ${notice.version} published.`, 'success')
        setSaving(false)
        await loadNoticesAndSummary()
        setPage(0)
    }

    const downloadReport = async () => {
        if (profile?.role !== 'admin') {
            setError('Only authorized administrators can export privacy reports.')
            return
        }

        setExporting(true)
        setError('')
        try {
            const residentIds = await findResidentIds(search)
            if (residentIds && residentIds.length === 0) {
                showToast('No matching privacy records to export.', 'info')
                setExporting(false)
                return
            }

            const exportRows: PrivacyConsent[] = []
            let offset = 0
            while (true) {
                const { data, error: exportError } = await makeConsentQuery(residentIds)
                    .range(offset, offset + EXPORT_BATCH_SIZE - 1)
                if (exportError) throw new Error(exportError.message)
                const batch = (data || []) as PrivacyConsent[]
                exportRows.push(...batch)
                if (batch.length < EXPORT_BATCH_SIZE) break
                offset += EXPORT_BATCH_SIZE
            }

            if (!exportRows.length) {
                showToast('No matching privacy records to export.', 'info')
                setExporting(false)
                return
            }

            const residentIdsToLoad = Array.from(new Set(exportRows.map(row => row.user_id)))
            const residentMap = new Map<string, ResidentSummary>()
            for (let index = 0; index < residentIdsToLoad.length; index += EXPORT_BATCH_SIZE) {
                const idBatch = residentIdsToLoad.slice(index, index + EXPORT_BATCH_SIZE)
                const { data: residentData, error: residentError } = await supabase
                    .from('profiles')
                    .select('id, full_name, email')
                    .in('id', idBatch)
                if (residentError) throw new Error(residentError.message)
                for (const resident of residentData || []) residentMap.set(resident.id, resident as ResidentSummary)
            }

            const { error: auditError } = await supabase.rpc('log_privacy_admin_activity', {
                p_action: 'privacy_report_exported',
                p_details: {
                    filters: { notice_version: noticeFilter, consent_status: consentFilter, search: search.trim() },
                    record_count: exportRows.length,
                },
            })
            if (auditError) throw new Error(`The report could not be audited, so it was not downloaded: ${auditError.message}`)

            const csvCell = (value: string | null | undefined) => {
                const safeValue = String(value ?? '').replace(/^[=+\-@]/, "'$&")
                return `"${safeValue.replace(/"/g, '""')}"`
            }
            const header = ['Resident name', 'Email', 'Notice version', 'Notice acknowledged', 'Consent decision', 'Acknowledged at', 'Withdrawn at']
            const lines = [
                header.map(csvCell).join(','),
                ...exportRows.map(row => {
                    const resident = residentMap.get(row.user_id)
                    const consentLabel = row.consent_given === null ? 'Not applicable' : row.consent_given ? 'Given' : 'Declined'
                    return [
                        resident?.full_name,
                        resident?.email,
                        row.notice_version,
                        row.notice_acknowledged ? 'Yes' : 'No',
                        consentLabel,
                        new Date(row.consent_date).toLocaleString(),
                        row.withdrawn_at ? new Date(row.withdrawn_at).toLocaleString() : '',
                    ].map(csvCell).join(',')
                }),
            ]
            const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = `privacy-consent-report-${new Date().toISOString().slice(0, 10)}.csv`
            document.body.appendChild(link)
            link.click()
            link.remove()
            URL.revokeObjectURL(url)
            showToast('Privacy report downloaded.', 'success')
        } catch (exportError) {
            const message = exportError instanceof Error ? exportError.message : 'Privacy report could not be downloaded.'
            console.error('Failed to export privacy report:', exportError)
            setError(message)
        } finally {
            setExporting(false)
        }
    }

    const updateRequest = async (request: PrivacyRequestRow) => {
        const status = requestStatuses[request.id] || request.status
        setSaving(true)
        setError('')
        const { error: updateError } = await supabase.rpc('update_privacy_request_status', {
            p_request_id: request.id,
            p_status: status,
            p_admin_response: requestResponses[request.id] ?? request.admin_response ?? null,
        })
        if (updateError) {
            setError(updateError.message)
            setSaving(false)
            return
        }

        showToast('Privacy rights request updated.', 'success')
        setSaving(false)
        await loadNoticesAndSummary()
    }

    if (profile?.role !== 'admin') {
        return <div className={styles.privacyAlertError} role="alert">You are not authorized to access Data Privacy Management.</div>
    }

    const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))

    return (
        <section className={styles.privacyPage} aria-labelledby="adminPrivacyHeading">
            <header className={styles.privacyPageHeader}>
                <div className={styles.privacyIcon}><ShieldCheck size={24} aria-hidden="true" /></div>
                <div>
                    <h1 id="adminPrivacyHeading">Data Privacy Management</h1>
                    <p>Manage notice versions, resident acknowledgments, consent decisions, and privacy rights requests.</p>
                </div>
            </header>

            {error && (
                <div className={styles.privacyAlertError} role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{error}</span>
                    <button type="button" className={styles.closeAlert} onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button>
                </div>
            )}

            {databaseSetupRequired ? (
                <section className={styles.databaseSetupNotice} role="alert" aria-labelledby="privacySetupHeading">
                    <h2 id="privacySetupHeading">Privacy database setup required</h2>
                    <p>The privacy tables or database functions are not installed in this Supabase project. This admin page cannot create database objects safely from the browser.</p>
                    <ol>
                        <li>Open the project&apos;s Supabase SQL Editor using an authorized database administrator account.</li>
                        <li>Run <code>supabase/data_privacy_consent.sql</code>. For a new project, run <code>supabase/schema.sql</code> first.</li>
                        <li>Return here and reload after Supabase updates its schema cache.</li>
                    </ol>
                </section>
            ) : (
                <>
            <section className={styles.privacyMetricGrid} aria-label="Privacy acknowledgment metrics">
                <article className={styles.privacyMetricCard}>
                    <span>Total acknowledged notices</span>
                    <strong>{summary?.acknowledged_notices ?? '—'}</strong>
                    <small>For the current published version</small>
                </article>
                <article className={styles.privacyMetricCard}>
                    <span>Pending acknowledgments</span>
                    <strong>{summary?.pending_acknowledgments ?? '—'}</strong>
                    <small>Residents missing the current version</small>
                </article>
                <article className={styles.privacyMetricCard}>
                    <span>Consent decisions</span>
                    <strong>{summary?.consent_records ?? '—'}</strong>
                    <small>Granted or declined where applicable</small>
                </article>
                <article className={styles.privacyMetricCard}>
                    <span>Consent withdrawals</span>
                    <strong>{summary?.withdrawals ?? '—'}</strong>
                    <small>Historical records retained</small>
                </article>
            </section>

            <section className={styles.privacyCard} aria-labelledby="privacyNoticesHeading">
                <div className={styles.sectionHeading}>
                    <FileText size={19} aria-hidden="true" />
                    <h2 id="privacyNoticesHeading">Privacy Notice Versions</h2>
                </div>
                <p className={styles.mutedText}>Published versions are immutable. Create and publish a new version when the notice changes; residents will be asked to acknowledge the current version.</p>
                {loading ? <p className={styles.mutedText}>Loading notice versions…</p> : (
                    <div className={styles.privacyTableWrap}>
                        <table className={styles.privacyTable}>
                            <thead>
                                <tr><th>Version</th><th>Status</th><th>Consent basis</th><th>Acknowledged</th><th>Published</th><th>Actions</th></tr>
                            </thead>
                            <tbody>
                                {notices.map(notice => (
                                    <tr key={notice.id}>
                                        <td>
                                            <strong>{notice.version}</strong>
                                            <small>{notice.title}</small>
                                            {notice.is_published && (
                                                <details className={styles.adminNoticeDetails}>
                                                    <summary>View notice</summary>
                                                    <div>{notice.content}</div>
                                                </details>
                                            )}
                                        </td>
                                        <td>{notice.is_current ? 'Current' : notice.is_published ? 'Previous' : 'Draft'}</td>
                                        <td>{notice.consent_applicable ? notice.consent_required ? 'Required' : 'Optional' : 'Not applicable'}</td>
                                        <td>{notice.is_published ? noticeCounts[notice.version] ?? 0 : '—'}</td>
                                        <td>{notice.published_at ? new Date(notice.published_at).toLocaleString() : '—'}</td>
                                        <td>
                                            {!notice.is_published && (
                                                <div className={styles.privacyActionRow}>
                                                    <button type="button" className={styles.secondaryButton} onClick={() => editDraft(notice)} disabled={saving}>Edit draft</button>
                                                    <button type="button" className={styles.primaryButton} onClick={() => void publishDraft(notice)} disabled={saving}>Publish</button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                {!notices.length && <tr><td colSpan={6}>No privacy notice versions are available.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                )}

                <form className={styles.privacyDraftForm} onSubmit={saveDraft}>
                    <h3>{editingDraftId ? 'Update notice draft' : 'Create a new notice version'}</h3>
                    <div className={styles.privacyFormGrid}>
                        <label>
                            Version
                            <input value={draftVersion} onChange={event => setDraftVersion(event.target.value)} maxLength={40} placeholder="Example: 1.1" required disabled={saving} />
                        </label>
                        <label>
                            Notice title
                            <input value={draftTitle} onChange={event => setDraftTitle(event.target.value)} maxLength={160} required disabled={saving} />
                        </label>
                    </div>
                    <label className={styles.privacyTextLabel}>
                        Notice content
                        <textarea value={draftContent} onChange={event => setDraftContent(event.target.value)} rows={10} required disabled={saving} />
                    </label>
                    <label className={styles.adminCheckboxRow}>
                        <input
                            type="checkbox"
                            checked={consentApplicable}
                            onChange={event => {
                                setConsentApplicable(event.target.checked)
                                if (!event.target.checked) setConsentRequired(false)
                            }}
                            disabled={saving}
                        />
                        Consent is an applicable lawful basis for an identified purpose in this version.
                    </label>
                    <label className={styles.adminCheckboxRow}>
                        <input type="checkbox" checked={consentRequired} onChange={event => setConsentRequired(event.target.checked)} disabled={saving || !consentApplicable} />
                        Consent is required before registration for this identified purpose.
                    </label>
                    <p className={styles.retentionNote}>Select consent applicability and requirement only after review by the barangay's designated privacy contact. Core processing must rely on its appropriate lawful basis.</p>
                    <div className={styles.privacyActionRow}>
                        <button type="submit" className={styles.primaryButton} disabled={saving}>
                            {editingDraftId ? <Save size={16} /> : <Plus size={16} />}
                            {saving ? 'Saving…' : editingDraftId ? 'Save draft' : 'Create draft'}
                        </button>
                        {editingDraftId && <button type="button" className={styles.secondaryButton} onClick={clearDraftForm} disabled={saving}>Cancel editing</button>}
                    </div>
                </form>
            </section>

            <section className={styles.privacyCard} aria-labelledby="privacyRecordsHeading">
                <div className={styles.privacyRecordsHeader}>
                    <div className={styles.sectionHeading}>
                        <History size={19} aria-hidden="true" />
                        <h2 id="privacyRecordsHeading">Resident Acknowledgments &amp; Consent Records</h2>
                    </div>
                    <button type="button" className={styles.primaryButton} onClick={() => void downloadReport()} disabled={exporting || recordsLoading}>
                        <Download size={16} aria-hidden="true" />
                        {exporting ? 'Preparing…' : 'Download CSV report'}
                    </button>
                </div>
                <div className={styles.privacyFilters}>
                    <label>
                        Search resident
                        <input value={search} onChange={event => { setSearch(event.target.value); setPage(0) }} placeholder="Name or email" />
                    </label>
                    <label>
                        Notice version
                        <select value={noticeFilter} onChange={event => { setNoticeFilter(event.target.value); setPage(0) }}>
                            <option value="all">All versions</option>
                            {notices.filter(notice => notice.is_published).map(notice => <option value={notice.version} key={notice.id}>{notice.version}</option>)}
                        </select>
                    </label>
                    <label>
                        Consent status
                        <select value={consentFilter} onChange={event => { setConsentFilter(event.target.value); setPage(0) }}>
                            <option value="all">All decisions</option>
                            <option value="given">Consent given</option>
                            <option value="declined">Consent declined</option>
                            <option value="not_applicable">Not applicable</option>
                            <option value="withdrawn">Withdrawn</option>
                        </select>
                    </label>
                </div>
                <div className={styles.privacyTableWrap}>
                    <table className={styles.privacyTable}>
                        <thead>
                            <tr><th>Resident</th><th>Notice version</th><th>Acknowledged</th><th>Consent decision</th><th>Withdrawal</th></tr>
                        </thead>
                        <tbody>
                            {recordsLoading ? (
                                <tr><td colSpan={5}>Loading records…</td></tr>
                            ) : consentRows.length ? consentRows.map(record => (
                                <tr key={record.id}>
                                    <td><strong>{record.resident?.full_name || 'Resident'}</strong><small>{record.resident?.email || record.user_id}</small></td>
                                    <td>{record.notice_version}</td>
                                    <td>{new Date(record.consent_date).toLocaleString()}</td>
                                    <td>{record.consent_given === null ? 'Not applicable' : record.consent_given ? 'Given' : 'Declined'}</td>
                                    <td>{record.withdrawn_at ? new Date(record.withdrawn_at).toLocaleString() : '—'}</td>
                                </tr>
                            )) : (
                                <tr><td colSpan={5}>No matching privacy records found.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <div className={styles.paginationRow}>
                    <span>{totalRecords} record{totalRecords === 1 ? '' : 's'} · Page {page + 1} of {totalPages}</span>
                    <div className={styles.privacyActionRow}>
                        <button type="button" className={styles.secondaryButton} onClick={() => setPage(current => Math.max(0, current - 1))} disabled={page === 0 || recordsLoading}>Previous</button>
                        <button type="button" className={styles.secondaryButton} onClick={() => setPage(current => Math.min(totalPages - 1, current + 1))} disabled={page >= totalPages - 1 || recordsLoading}>Next</button>
                    </div>
                </div>
            </section>

            <section className={styles.privacyCard} aria-labelledby="privacyRequestsHeading">
                <div className={styles.sectionHeading}>
                    <FileText size={19} aria-hidden="true" />
                    <h2 id="privacyRequestsHeading">Resident Rights Requests</h2>
                </div>
                {requests.length ? (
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
                                <button type="button" className={styles.secondaryButton} onClick={() => void updateRequest(request)} disabled={saving}>Save request update</button>
                            </article>
                        ))}
                    </div>
                ) : <p className={styles.mutedText}>No resident access or correction requests have been submitted.</p>}
            </section>

            <section className={styles.privacyCard} aria-labelledby="privacyAuditHeading">
                <div className={styles.sectionHeading}>
                    <History size={19} aria-hidden="true" />
                    <h2 id="privacyAuditHeading">Privacy Activity Audit</h2>
                </div>
                {auditRows.length ? (
                    <div className={styles.privacyAuditList}>
                        {auditRows.map(row => (
                            <div className={styles.privacyAuditItem} key={row.id}>
                                <div><strong>{row.action.replace(/_/g, ' ')}</strong><small>Actor: {row.actor_id || 'System'}</small></div>
                                <time dateTime={row.occurred_at}>{new Date(row.occurred_at).toLocaleString()}</time>
                            </div>
                        ))}
                    </div>
                ) : <p className={styles.mutedText}>No privacy audit events have been recorded.</p>}
            </section>
                </>
            )}
        </section>
    )
}
