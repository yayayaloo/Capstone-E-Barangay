'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import dynamic from 'next/dynamic'
const ChatBot = dynamic(() => import('@/components/ChatBot'), { ssr: false })
import ProtectedRoute from '@/components/ProtectedRoute'

const Scanner = dynamic(
    () => import('@yudiel/react-qr-scanner').then(m => ({ default: m.Scanner })),
    { ssr: false }
)
import Header from '@/components/Header'
import LoadingSpinner from '@/components/LoadingSpinner'
import RequestModal from '@/components/RequestModal'
import ProfileModal from '@/components/ProfileModal'
import { useAuth } from '@/components/AuthProvider'
import { useToast } from '@/components/Toast'
import { supabase } from '@/lib/supabase'
import { ServiceRequest, Announcement, Profile, Complaint, ComplaintType, ComplaintComment } from '@/lib/types'
import { QRCodeSVG } from 'qrcode.react'
import { 
    FileCheck, FileBadge, IdCard, Store, Home, Briefcase, HeartHandshake, MessageSquare, Send, FileText, X, CalendarDays,
    ClipboardList, Bot, ShieldCheck, ShieldAlert, CheckCircle, Clock, Copy, ArrowRight, UserCheck, Upload, Download, LogOut, AlertCircle, Check, Paperclip 
} from 'lucide-react'
import styles from './resident.module.css'
import { saveOfflineSubmission, getOfflineSubmissions, deleteOfflineSubmission, OfflineSubmission } from '@/lib/offlineQueue'
import { submitDocumentRequest } from '@/app/actions/requestActions'

function cleanDocType(type: string | undefined | null) {
    if (!type) return ''
    const trimmed = type.trim()
    if (trimmed.toLowerCase() === 'indigency') return 'Certificate of Indigency'
    return trimmed
}

function formatDigitalIdAddress(address: string | null | undefined) {
    const locationParts = ['Olongapo City', 'Zambales', 'Philippines']
    const addressParts = (address || '')
        .split(',')
        .map(part => part.trim())
        .filter(part => part && !locationParts.some(location => part.toLowerCase() === location.toLowerCase()))

    return addressParts.length
        ? [...addressParts, ...locationParts].join(', ')
        : 'Not specified'
}

function ResidentPortalContent() {
    const { user, profile, signOut, refreshProfile } = useAuth()
    const { showToast, updateToast } = useToast()
    const [activeTab, setActiveTab] = useState('overview')
    const [showDigitalIdBack, setShowDigitalIdBack] = useState(false)
    const [today, setToday] = useState<Date | null>(null)
    const [copiedId, setCopiedId] = useState(false)

    useEffect(() => {
        setToday(new Date())
    }, [])

    const copyUserId = () => {
        const idToCopy = profile?.id || user?.id
        if (idToCopy) {
            navigator.clipboard.writeText(idToCopy)
            setCopiedId(true)
            showToast('User ID copied to clipboard!', 'success')
            setTimeout(() => setCopiedId(false), 2500)
        }
    }
    const [isOnline, setIsOnline] = useState(true)
    const [isSyncingOfflineQueue, setIsSyncingOfflineQueue] = useState(false)
    const [showChatBot, setShowChatBot] = useState(false)
    const [showRequestModal, setShowRequestModal] = useState(false)
    const [selectedServiceType, setSelectedServiceType] = useState('')
    const [showProfileModal, setShowProfileModal] = useState(false)
    const [showScanner, setShowScanner] = useState(false)
    const [scanning, setScanning] = useState(false)
    // M4+H2 FIX: Ref-based debounce to prevent duplicate scans across React re-renders
    const lastScanTimeRef = useRef<number>(0)
    const SCAN_COOLDOWN_MS = 3000
    const [scanResult, setScanResult] = useState<{
        isValid: boolean;
        type?: string;
        details?: any;
        message?: string;
    } | null>(null)
    const [requests, setRequests] = useState<ServiceRequest[]>([])
    const [announcements, setAnnouncements] = useState<Announcement[]>([])
    const [loadingRequests, setLoadingRequests] = useState(true)
    const [loadingAnnouncements, setLoadingAnnouncements] = useState(true)
    const [selectedQR, setSelectedQR] = useState<{ ref: string, title: string } | null>(null)
    const residentNavItems = [
        { id: 'overview', label: 'Overview', icon: <Home size={19} /> },
        { id: 'requests', label: 'My Requests', icon: <FileText size={19} /> },
        { id: 'complaints', label: 'My Complaints', icon: <MessageSquare size={19} /> },
        { id: 'profile', label: 'My Profile', icon: <UserCheck size={19} /> },
        { id: 'digitalId', label: 'Digital ID', icon: <IdCard size={19} /> },
    ]

    const downloadQRCode = (svgId: string, fileName: string, title: string) => {
        const svg = document.getElementById(svgId)
        if (!(svg instanceof SVGSVGElement)) {
            showToast('Could not find the QR code to download. Please try again.', 'error')
            return
        }

        const serializer = new XMLSerializer()
        const qrMarkup = Array.from(svg.childNodes)
            .map(node => serializer.serializeToString(node))
            .join('')
        const viewBox = svg.getAttribute('viewBox') || '0 0 144 144'
        const escapeXml = (value: string) => value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;')
        const escapedTitle = escapeXml(title)
        const imageMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="100vw" height="100vh" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet" style="background:radial-gradient(circle at 67% 17%, rgba(180,35,58,0.06), transparent 18%),radial-gradient(circle at 8% 82%, rgba(59,130,246,0.08), transparent 20%),linear-gradient(315deg, #e8f2ff 0%, #f8fbff 65%, #fff0f2 100%)">
            <defs>
                <linearGradient id="brand-accent" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stop-color="#b4233a"/>
                    <stop offset="100%" stop-color="#30365f"/>
                </linearGradient>
            </defs>
            <rect x="100" y="70" width="800" height="860" rx="36" fill="#ffffff"/>
            <path d="M136 70h728a36 36 0 0 1 36 36v8H100v-8a36 36 0 0 1 36-36z" fill="url(#brand-accent)"/>
            <text x="500" y="195" text-anchor="middle" fill="#08234b" font-family="Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="3">E-BARANGAY</text>
            <text x="500" y="245" text-anchor="middle" fill="#263d5e" font-family="Arial, sans-serif" font-size="27" font-weight="600">${escapedTitle}</text>
            <text x="500" y="286" text-anchor="middle" fill="#65758b" font-family="Arial, sans-serif" font-size="17">Scan to verify securely</text>
            <rect x="220" y="320" width="560" height="560" rx="30" fill="#f8fbff" stroke="#dbe7f6" stroke-width="2"/>
            <svg x="280" y="380" width="440" height="440" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges">${qrMarkup}</svg>
            <text x="500" y="910" text-anchor="middle" fill="#8090a5" font-family="Arial, sans-serif" font-size="16">Barangay Gordon Heights • Official Digital Pass</text>
        </svg>`
        const downloadUrl = URL.createObjectURL(new Blob([imageMarkup], {
            type: 'image/svg+xml;charset=utf-8'
        }))
        const link = document.createElement('a')
        const safeFileName = fileName.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '') || 'qr-code'

        link.href = downloadUrl
        link.download = `${safeFileName}.svg`
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
        showToast('QR code downloaded as an SVG image.', 'success')
    }

    // Complaint State
    const [complaints, setComplaints] = useState<Complaint[]>([])
    const [loadingComplaints, setLoadingComplaints] = useState(false)
    const [showComplaintModal, setShowComplaintModal] = useState(false)
    const [submittingComplaint, setSubmittingComplaint] = useState(false)
    const [complaintForm, setComplaintForm] = useState<{
        type: ComplaintType | '', customType: string, subject: string, description: string, respondent: string, location: string, attachment: File | null
    }>({
        type: '',
        customType: '',
        subject: '',
        description: '',
        respondent: '',
        location: '',
        attachment: null
    })

    const [complaintModal, setComplaintModal] = useState<{ isOpen: boolean, complaint: Complaint | null }>({ isOpen: false, complaint: null })
    const [complaintComments, setComplaintComments] = useState<ComplaintComment[]>([])
    const [loadingComplaintComments, setLoadingComplaintComments] = useState(false)
    const [newComplaintComment, setNewComplaintComment] = useState('')
    const commentTimelineEndRef = useRef<HTMLDivElement | null>(null)

    // Offline status detection & Auto-Sync
    useEffect(() => {
        if (typeof window !== 'undefined') {
            setIsOnline(navigator.onLine)
            
            const handleOnline = () => {
                setIsOnline(true)
                showToast('Back online! Syncing your changes...', 'success')
                runOfflineSync()
            }
            const handleOffline = () => {
                setIsOnline(false)
                showToast('You are offline. Showing cached information.', 'info')
            }

            window.addEventListener('online', handleOnline)
            window.addEventListener('offline', handleOffline)
            
            // Initial run of offline sync if online
            if (navigator.onLine) {
                runOfflineSync()
            }

            // Notification permissions request
            if ('Notification' in window && Notification.permission === 'default') {
                Notification.requestPermission()
            }

            return () => {
                window.removeEventListener('online', handleOnline)
                window.removeEventListener('offline', handleOffline)
            }
        }
    }, [profile?.id])

    const runOfflineSync = async () => {
        if (!navigator.onLine || !profile?.id || isSyncingOfflineQueue) return
        
        try {
            const queue = await getOfflineSubmissions()
            if (queue.length === 0) return

            setIsSyncingOfflineQueue(true)
            const syncToastId = showToast(`Syncing ${queue.length} offline submission(s)...`, 'loading')

            for (const item of queue) {
                try {
                    if (item.type === 'document_request') {
                        const uploadedPaths: string[] = []

                        for (const file of item.files) {
                            const fileObj = new File([file.data], file.name, { type: file.type })
                            const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`
                            const filePath = `${profile.id}/${fileName}`

                            const { error: uploadError } = await supabase.storage
                                .from('resident-requirements')
                                .upload(filePath, fileObj, {
                                    cacheControl: '3600',
                                    upsert: false,
                                    contentType: file.type
                                })

                            if (uploadError) throw uploadError
                            uploadedPaths.push(filePath)
                        }

                        const attachmentUrl = uploadedPaths.length > 0 ? uploadedPaths.join(',') : null

                        await submitDocumentRequest({
                            resident_id: profile.id,
                            document_type: item.payload.documentType!,
                            purpose: item.payload.purpose!,
                            attachment_url: attachmentUrl,
                            status: 'pending',
                            form_data: item.payload.formData || {}
                        })

                    } else if (item.type === 'complaint') {
                        let attachmentUrl = null
                        if (item.files.length > 0) {
                            const file = item.files[0]
                            const fileObj = new File([file.data], file.name, { type: file.type })
                            const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`
                            const filePath = `${profile.id}/complaints/${fileName}`

                            const { error: uploadError } = await supabase.storage
                                .from('resident-requirements')
                                .upload(filePath, fileObj, {
                                    cacheControl: '3600',
                                    upsert: false,
                                    contentType: file.type
                                })

                            if (uploadError) throw uploadError
                            attachmentUrl = filePath
                        }

                        const { error } = await supabase
                            .from('complaints')
                            .insert({
                                resident_id: profile.id,
                                complaint_type: item.payload.complaintType! as any,
                                subject: item.payload.subject!,
                                description: item.payload.description!,
                                respondent_name: item.payload.respondentName!,
                                location: item.payload.location!,
                                attachment_url: attachmentUrl
                            })

                        if (error) throw error
                    }

                    // Remove from queue on successful sync
                    await deleteOfflineSubmission(item.id)
                } catch (err: any) {
                    console.error(`Error syncing queue item ${item.id}:`, err)
                    const currentRetries = (item.retry_count || 0) + 1
                    if (currentRetries >= 3) {
                        await deleteOfflineSubmission(item.id)
                        showToast(`Removed un-syncable offline submission after 3 failed attempts: ${err.message || err}`, 'error')
                    } else {
                        await saveOfflineSubmission({ ...item, retry_count: currentRetries })
                        showToast(`Failed to sync offline submission (attempt ${currentRetries}/3): ${err.message || err}`, 'error')
                    }
                }
            }

            // Reload data
            await fetchRequests()
            await fetchComplaints()

            updateToast(syncToastId, 'Offline submissions synced successfully!', 'success')
        } catch (syncErr: any) {
            console.error('Offline sync error:', syncErr)
        } finally {
            setIsSyncingOfflineQueue(false)
        }
    }

    const triggerStatusChangeNotifications = (newRequests: ServiceRequest[]) => {
        if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted' || !profile?.id) {
            return
        }

        const cacheKey = `e_brgy_requests_${profile.id}`
        const cachedStr = localStorage.getItem(cacheKey)
        if (!cachedStr) return;

        try {
            const oldRequests = JSON.parse(cachedStr) as ServiceRequest[]
            newRequests.forEach(newReq => {
                const oldReq = oldRequests.find(r => r.id === newReq.id)
                if (oldReq && oldReq.status !== newReq.status && (newReq.status === 'ready' || newReq.status === 'completed')) {
                    const statusText = newReq.status === 'ready' ? 'Ready for Pickup' : 'Completed'
                    new Notification("E-Barangay Document Update", {
                        body: `Your request for ${cleanDocType(newReq.document_type)} is now ${statusText}!`,
                        icon: '/logo.png',
                        tag: newReq.id
                    })
                }
            })
        } catch (err) {
            console.error('Notification trigger error:', err)
        }
    }

    useEffect(() => {
        if (profile?.id) {
            if (activeTab === 'overview') {
                fetchAnnouncements()
            } else if (activeTab === 'requests') {
                fetchRequests()
            } else if (activeTab === 'complaints') {
                fetchComplaints()
            }
        }
    }, [profile?.id, activeTab])

    const fetchRequests = async () => {
        if (!profile?.id) return
        setLoadingRequests(true)

        // Read from local cache first for instant layout loading
        const cacheKey = `e_brgy_requests_${profile.id}`
        if (typeof window !== 'undefined') {
            const cached = localStorage.getItem(cacheKey)
            if (cached) {
                try {
                    setRequests(JSON.parse(cached))
                } catch (e) {
                    console.error('Failed to parse cached requests', e)
                }
            }
        }

        try {
            const { data, error } = await supabase
                .from('service_requests')
                .select('*')
                .eq('resident_id', profile.id)
                .order('created_at', { ascending: false })

            if (error) throw error
            const fetched = data as ServiceRequest[]
            
            // Check if status changed for notifications
            triggerStatusChangeNotifications(fetched)

            setRequests(fetched)

            if (typeof window !== 'undefined') {
                localStorage.setItem(cacheKey, JSON.stringify(fetched))
            }
        } catch (error: any) {
            console.error('Error fetching requests:', error)
            if (navigator.onLine) {
                showToast(error.message || 'Failed to load your requests', 'error')
            }
        } finally {
            setLoadingRequests(false)
        }
    }

    const fetchAnnouncements = async () => {
        setLoadingAnnouncements(true)

        // Read from local cache first
        const cacheKey = 'e_brgy_announcements'
        if (typeof window !== 'undefined') {
            const cached = localStorage.getItem(cacheKey)
            if (cached) {
                try {
                    setAnnouncements(JSON.parse(cached))
                } catch {}
            }
        }

        try {
            const { data, error } = await supabase
                .from('announcements')
                .select('*')
                .order('published_at', { ascending: false })
                .limit(5)

            if (error) throw error
            const fetched = data as Announcement[]
            setAnnouncements(fetched)

            if (typeof window !== 'undefined') {
                localStorage.setItem(cacheKey, JSON.stringify(fetched))
            }
        } catch (error: any) {
            console.error('Error fetching announcements:', error)
            if (navigator.onLine) {
                showToast(error.message || 'Failed to load announcements', 'error')
            }
        } finally {
            setLoadingAnnouncements(false)
        }
    }

    const fetchComplaints = async () => {
        if (!profile?.id) return
        setLoadingComplaints(true)

        // Read from local cache first
        const cacheKey = `e_brgy_complaints_${profile.id}`
        if (typeof window !== 'undefined') {
            const cached = localStorage.getItem(cacheKey)
            if (cached) {
                try {
                    setComplaints(JSON.parse(cached))
                } catch {}
            }
        }

        try {
            const { data, error } = await supabase
                .from('complaints')
                .select('*')
                .eq('resident_id', profile.id)
                .order('created_at', { ascending: false })

            if (error) throw error
            const fetched = data as Complaint[]
            setComplaints(fetched)

            if (typeof window !== 'undefined') {
                localStorage.setItem(cacheKey, JSON.stringify(fetched))
            }
        } catch (error: any) {
            console.error('Error fetching complaints:', error)
            if (navigator.onLine) {
                showToast(error.message || 'Failed to load your complaints', 'error')
            }
        } finally {
            setLoadingComplaints(false)
        }
    }

    useEffect(() => {
        let channel: any = null

        if (complaintModal.isOpen && complaintModal.complaint?.id) {
            fetchComplaintComments(complaintModal.complaint.id)

            channel = supabase
                .channel(`complaint_comments_${complaintModal.complaint.id}`)
                .on(
                    'postgres_changes',
                    {
                        event: 'INSERT',
                        schema: 'public',
                        table: 'complaint_comments',
                        filter: `complaint_id=eq.${complaintModal.complaint.id}`
                    },
                    () => {
                        if (complaintModal.complaint?.id) {
                            fetchComplaintComments(complaintModal.complaint.id)
                        }
                    }
                )
                .subscribe()
        } else {
            setComplaintComments([])
            setNewComplaintComment('')
        }

        return () => {
            if (channel) {
                supabase.removeChannel(channel)
            }
        }
    }, [complaintModal.isOpen, complaintModal.complaint?.id])

    useEffect(() => {
        if (commentTimelineEndRef.current) {
            commentTimelineEndRef.current.scrollIntoView({ behavior: 'smooth' })
        }
    }, [complaintComments])

    const fetchComplaintComments = async (complaintId: string) => {
        setLoadingComplaintComments(true)
        try {
            const { data, error } = await supabase
                .from('complaint_comments')
                .select(`
                    id,
                    complaint_id,
                    sender_id,
                    comment,
                    created_at,
                    profiles:sender_id (full_name, role)
                `)
                .eq('complaint_id', complaintId)
                .order('created_at', { ascending: true })

            if (error) throw error

            const formatted = (data || []).map((c: any) => ({
                id: c.id,
                complaint_id: c.complaint_id,
                sender_id: c.sender_id,
                comment: c.comment,
                created_at: c.created_at,
                sender_name: c.profiles?.full_name || 'Resident',
                sender_role: c.profiles?.role || 'resident'
            }))
            setComplaintComments(formatted)
        } catch (err: any) {
            console.error('Error fetching comments:', err)
            showToast(err.message || 'Failed to load comments', 'error')
        } finally {
            setLoadingComplaintComments(false)
        }
    }

    const postComplaintComment = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!complaintModal.complaint?.id || !newComplaintComment.trim() || !profile?.id) return

        const commentText = newComplaintComment.trim()
        try {
            const { data, error } = await supabase
                .from('complaint_comments')
                .insert({
                    complaint_id: complaintModal.complaint.id,
                    sender_id: profile.id,
                    comment: commentText
                })
                .select(`
                    id,
                    complaint_id,
                    sender_id,
                    comment,
                    created_at,
                    profiles:sender_id (full_name, role)
                `)
                .single()

            if (error) throw error

            const formatted = {
                id: data.id,
                complaint_id: data.complaint_id,
                sender_id: data.sender_id,
                comment: data.comment,
                created_at: data.created_at,
                sender_name: data.profiles?.full_name || profile.full_name,
                sender_role: data.profiles?.role || 'resident'
            }

            setComplaintComments(prev => [...prev, formatted])
            setNewComplaintComment('')
        } catch (err: any) {
            console.error('Error posting comment:', err)
            showToast(err.message || 'Failed to send message', 'error')
        }
    }

    const viewAttachment = async (path: string) => {
        if (!path) return
        try {
            const { data, error } = await supabase.storage
                .from('resident-requirements')
                .createSignedUrl(path, 3600, { download: false })

            if (error) {
                console.error('Supabase Signed URL Error:', error)
                throw new Error(`Storage access error: ${error.message}`)
            }

            if (data?.signedUrl) {
                window.open(data.signedUrl, '_blank')
            } else {
                throw new Error('No signed URL returned from storage.')
            }
        } catch (error: any) {
            console.error('Error opening attachment:', error)
            showToast(`Failed to open file: ${error.message}`, 'error')
        }
    }


    const handleComplaintSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!profile?.id || !profile.is_verified) return

        if (!complaintForm.type || !complaintForm.subject || !complaintForm.description || !complaintForm.respondent || !complaintForm.location) {
            showToast('Please fill out all required fields', 'error')
            return
        }

        if (complaintForm.type === 'Others' && !complaintForm.customType.trim()) {
            showToast('Please specify the complaint type', 'error')
            return
        }

        const finalComplaintType = complaintForm.type === 'Others' ? complaintForm.customType.trim() : complaintForm.type;

        // Offline write queue logic
        if (!navigator.onLine) {
            try {
                const offlineFiles = []
                if (complaintForm.attachment) {
                    offlineFiles.push({
                        name: complaintForm.attachment.name,
                        type: complaintForm.attachment.type,
                        data: complaintForm.attachment as Blob
                    })
                }

                const tempId = `offline-comp-${Date.now()}`
                const offlineComp: OfflineSubmission = {
                    id: tempId,
                    type: 'complaint',
                    payload: {
                        complaintType: finalComplaintType,
                        subject: complaintForm.subject,
                        description: complaintForm.description,
                        respondentName: complaintForm.respondent,
                        location: complaintForm.location
                    },
                    files: offlineFiles,
                    created_at: new Date().toISOString()
                }

                await saveOfflineSubmission(offlineComp)

                const tempComplaintItem: Complaint = {
                    id: tempId,
                    resident_id: profile.id,
                    complaint_type: finalComplaintType as any,
                    subject: complaintForm.subject,
                    description: complaintForm.description,
                    respondent_name: complaintForm.respondent,
                    location: complaintForm.location,
                    status: 'Received',
                    admin_notes: 'Offline Pending Sync',
                    attachment_url: complaintForm.attachment ? 'Offline Files' : null,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                }

                setComplaints(prev => [tempComplaintItem, ...prev])
                showToast('Offline Mode: Complaint saved locally and queued for upload.', 'success')
                setShowComplaintModal(false)
                setComplaintForm({ type: '', customType: '', subject: '', description: '', respondent: '', location: '', attachment: null })
                setActiveTab('complaints')
            } catch (err: any) {
                console.error('Failed to queue complaint offline:', err)
                showToast(`Queue Error: ${err.message}`, 'error')
            }
            return
        }

        setSubmittingComplaint(true)
        try {
            let attachmentUrl = null
            if (complaintForm.attachment) {
                const fileName = `${Date.now()}_${complaintForm.attachment.name.replace(/\s+/g, '_')}`
                const filePath = `${profile.id}/complaints/${fileName}`

                const { error: uploadError } = await supabase.storage
                    .from('resident-requirements')
                    .upload(filePath, complaintForm.attachment, {
                        cacheControl: '3600',
                        upsert: false,
                        contentType: complaintForm.attachment.type
                    })

                if (uploadError) {
                    console.error('Complaint upload error:', uploadError)
                    throw new Error(`Failed to upload evidence file: ${uploadError.message}`)
                }
                attachmentUrl = filePath
            }

            const { data, error } = await supabase
                .from('complaints')
                .insert({
                    resident_id: profile.id,
                    complaint_type: finalComplaintType as any,
                    subject: complaintForm.subject,
                    description: complaintForm.description,
                    respondent_name: complaintForm.respondent,
                    location: complaintForm.location,
                    attachment_url: attachmentUrl
                })
                .select()
                .single()

            if (error) throw error

            setComplaints([data as Complaint, ...complaints])
            showToast('Complaint submitted successfully. It will be reviewed by barangay officials.', 'success')
            setShowComplaintModal(false)
            setComplaintForm({ type: '', customType: '', subject: '', description: '', respondent: '', location: '', attachment: null })
            setActiveTab('complaints')
        } catch (error: any) {
            console.error('Error submitting complaint:', error)
            showToast(error.message || 'Failed to submit complaint', 'error')
        } finally {
            setSubmittingComplaint(false)
        }
    }

    const handleRequestSubmit = async (documentType: string, purpose: string, attachments: File[], formData?: Record<string, any>) => {
        if (!profile?.id) return

        // Offline write queue logic
        if (!navigator.onLine) {
            try {
                const offlineFiles = await Promise.all(attachments.map(async (file) => {
                    return {
                        name: file.name,
                        type: file.type,
                        data: file as Blob
                    }
                }))

                const tempId = `offline-req-${Date.now()}`
                const offlineReq: OfflineSubmission = {
                    id: tempId,
                    type: 'document_request',
                    payload: {
                        documentType,
                        purpose,
                        formData: formData || {}
                    },
                    files: offlineFiles,
                    created_at: new Date().toISOString()
                }

                await saveOfflineSubmission(offlineReq)

                const tempRequestItem: ServiceRequest = {
                    id: tempId,
                    resident_id: profile.id,
                    document_type: documentType,
                    purpose: purpose,
                    status: 'pending',
                    notes: 'Offline Pending Sync',
                    qr_code_ref: null,
                    attachment_url: offlineFiles.length > 0 ? 'Offline Files' : null,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    form_data: formData || {}
                }

                setRequests(prev => [tempRequestItem, ...prev])
                showToast('Offline Mode: Request saved locally and queued for upload.', 'success')
                setShowRequestModal(false)
                setActiveTab('requests')
            } catch (err: any) {
                console.error('Failed to queue request offline:', err)
                showToast(`Queue Error: ${err.message}`, 'error')
            }
            return
        }

        try {
            const uploadedPaths: string[] = []

            for (const file of attachments) {
                const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`
                const filePath = `${profile.id}/${fileName}`

                const { error: uploadError } = await supabase.storage
                    .from('resident-requirements')
                    .upload(filePath, file, {
                        cacheControl: '3600',
                        upsert: false,
                        contentType: file.type
                    })

                if (uploadError) {
                    console.error('Upload error:', uploadError)
                    throw new Error(`Failed to upload ${file.name}: ${uploadError.message}`)
                }

                uploadedPaths.push(filePath)
            }

            const attachmentUrl = uploadedPaths.length > 0 ? uploadedPaths.join(',') : null

            const data = await submitDocumentRequest({
                resident_id: profile.id,
                document_type: documentType,
                purpose: purpose,
                attachment_url: attachmentUrl,
                status: 'pending',
                form_data: formData || {}
            })

            setRequests([data as ServiceRequest, ...requests])
            showToast(`${documentType} request submitted successfully! ${attachments.length} file(s) uploaded.`, 'success')
            setShowRequestModal(false)
            setActiveTab('requests')
        } catch (error: any) {
            console.error('Error submitting request:', error)
            showToast(error.message || `Failed to submit request for ${documentType}`, 'error')
        }
    }

    const handleProfileUpdate = async (updates: Partial<Profile>) => {
        if (!profile?.id) return

        try {
            const { error } = await supabase
                .from('profiles')
                .update(updates)
                .eq('id', profile.id)

            if (error) throw error

            await refreshProfile()
            showToast('Profile updated successfully!', 'success')
            setShowProfileModal(false)
        } catch (error: any) {
            console.error('Error updating profile:', error)
            showToast(error.message || 'Failed to update profile', 'error')
        }
    }

    const handleScan = async (result: any) => {
        if (!result || !result[0] || !result[0].rawValue || scanning) return;

        // M4+H2 FIX: Ref-based debounce — reject scans within cooldown window
        const now = Date.now();
        if (now - lastScanTimeRef.current < SCAN_COOLDOWN_MS) return;
        lastScanTimeRef.current = now;

        setScanning(true);
        const qrData = result[0].rawValue;

        try {
            // Securely verify QR Code via Postgres Function (bypasses RLS read-restrictions for known QRs)
            const { data: verificationResult, error: verificationError } = await supabase
                .rpc('verify_document_qr', { qr_code_string: qrData });

            if (verificationError) {
                console.error('RPC Error:', verificationError);
                throw new Error('Database verification failed.');
            }

            if (verificationResult && verificationResult.isValid !== undefined) {
                setScanResult({
                    isValid: verificationResult.isValid,
                    type: verificationResult.type,
                    details: verificationResult.details,
                    message: verificationResult.message
                });

                // Log scan to qr_verifications for audit trail
                try {
                    await supabase.rpc('log_qr_verification', {
                        p_document_ref: qrData,
                        p_document_type: verificationResult.type || 'Unknown',
                        p_holder_name: verificationResult.details?.['Holder Name'] || 'Unknown',
                        p_is_valid: verificationResult.isValid,
                    });
                } catch (logError) {
                    // Non-critical: don't block the UI if logging fails
                    console.warn('Could not log verification:', logError);
                }
            } else {
                setScanResult({
                    isValid: false,
                    message: 'QR Code format not recognized by the E-Barangay system.'
                });
            }

        } catch (error) {
            console.error('QR Scan error:', error);
            lastScanTimeRef.current = 0;
            setScanResult({
                isValid: false,
                message: 'Error verifying QR code. It may be invalid or the system is offline.'
            });
        }
        setScanning(false);
    };

    const renderOverview = () => (
        <div className="animate-fadeIn">
            <section className={styles.welcome}>
                <div className={styles.welcomeCopy}>
                    <span className={styles.welcomeEyebrow}>RESIDENT PORTAL</span>
                    <h1>Welcome back!</h1>
                    <p>Access barangay services, track your requests, and stay updated</p>
                </div>
                {today && (
                    <div className={styles.welcomeDate}>
                        <CalendarDays size={17} aria-hidden="true" />
                        <time>
                            {today.toLocaleDateString('en-US', {
                                weekday: 'long',
                                month: 'long',
                                day: 'numeric',
                                year: 'numeric'
                            })}
                        </time>
                    </div>
                )}
            </section>

            {/* Account Verification Step-by-Step Prompt */}
            {!profile?.is_verified && (
                <div className={`glass-card ${styles.verificationGuideCard}`}>
                    <div className={styles.verificationGuideHeader}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                            <div className={styles.verificationIconBadge}>
                                <ShieldAlert size={24} />
                            </div>
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                                    <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#30365f' }}>Account Verification Required</h3>
                                    {profile?.is_rejected ? (
                                        <span className={styles.statusBadgeRejected}>Rejected</span>
                                    ) : (
                                        <span className={styles.statusBadgeNotVerified}>Not Verified</span>
                                    )}
                                </div>
                                <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: '#334155' }}>
                                    {profile?.is_rejected 
                                        ? 'Your registration was declined by Barangay Administrators. Please review the requirements below or visit the Barangay Hall.'
                                        : 'To request official barangay documents, clearances, and certificates, please complete the account verification steps below.'}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className={styles.stepsRoadmapGrid}>
                        {/* Step 1 */}
                        <div className={styles.stepRoadmapCard}>
                            <div className={styles.stepNumberBadge}>1</div>
                            <div className={styles.stepContent}>
                                <h4>Complete Your Profile</h4>
                                <p>Ensure your Full Name, Gordon Heights Address, Contact Number, and Birthdate are accurate.</p>
                                <div className={styles.stepFooter}>
                                    <span className={profile?.address && profile?.phone && profile?.birthdate ? styles.pillDone : styles.pillPending}>
                                        {profile?.address && profile?.phone && profile?.birthdate ? (
                                            <>
                                                <Check size={12} strokeWidth={2.5} />
                                                <span>Profile Details Ready</span>
                                            </>
                                        ) : (
                                            <>
                                                <AlertCircle size={12} strokeWidth={2.5} />
                                                <span>Missing Details</span>
                                            </>
                                        )}
                                    </span>
                                    <button 
                                        type="button" 
                                        className="btn btn-outline" 
                                        style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem', background: '#ffffff' }}
                                        onClick={() => setShowProfileModal(true)}
                                    >
                                        Edit Profile
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Step 2 */}
                        <div className={styles.stepRoadmapCard}>
                            <div className={styles.stepNumberBadge}>2</div>
                            <div className={styles.stepContent}>
                                <h4>Submit Valid ID &amp; Photo Verification</h4>
                                <p>Upload a government-issued photo ID (National ID, Driver&apos;s License, Voter&apos;s ID) <strong>and</strong> a clear photo of yourself holding the ID beside your face.</p>
                                <div className={styles.stepFooter}>
                                    <span className={profile?.id_document_url && profile?.selfie_with_id_url ? styles.pillDone : styles.pillPending}>
                                        {profile?.id_document_url && profile?.selfie_with_id_url ? (
                                            <>
                                                <Check size={12} strokeWidth={2.5} />
                                                <span>Both Photos Uploaded</span>
                                            </>
                                        ) : profile?.id_document_url ? (
                                            <>
                                                <AlertCircle size={12} strokeWidth={2.5} />
                                                <span>Selfie with ID Required</span>
                                            </>
                                        ) : (
                                            <>
                                                <AlertCircle size={12} strokeWidth={2.5} />
                                                <span>Valid ID &amp; Selfie Required</span>
                                            </>
                                        )}
                                    </span>
                                    <button 
                                        type="button" 
                                        className="btn btn-outline" 
                                        style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem', background: '#ffffff' }}
                                        onClick={() => setShowProfileModal(true)}
                                    >
                                        {profile?.id_document_url && profile?.selfie_with_id_url ? 'Update Documents' : 'Upload Documents'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Step 3 */}
                        <div className={styles.stepRoadmapCard}>
                            <div className={styles.stepNumberBadge}>3</div>
                            <div className={styles.stepContent}>
                                <h4>Barangay Admin Approval</h4>
                                <p>Administrators will review your credentials and issue your official <strong>Resident ID Number</strong> and Verified Digital QR Pass.</p>
                                <div className={styles.stepFooter}>
                                    <span className={profile?.is_rejected ? styles.pillPending : styles.pillInfo}>
                                        {profile?.is_rejected ? (
                                            <>
                                                <X size={12} strokeWidth={2.5} />
                                                <span>Declined</span>
                                            </>
                                        ) : (
                                            <>
                                                <Clock size={12} strokeWidth={2.5} />
                                                <span>Awaiting Review</span>
                                            </>
                                        )}
                                    </span>
                                    <button 
                                        type="button" 
                                        className="btn btn-outline" 
                                        style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem', background: '#ffffff' }}
                                        onClick={() => setActiveTab('profile')}
                                    >
                                        Check Status
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className={styles.verificationGuideActions}>
                        <button 
                            type="button" 
                            className="btn btn-primary" 
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem' }}
                            onClick={() => setShowProfileModal(true)}
                        >
                            <Upload size={16} /> Complete Verification & Upload ID
                        </button>
                        <button 
                            type="button" 
                            className="btn btn-outline" 
                            style={{ fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#ffffff' }}
                            onClick={() => setActiveTab('profile')}
                        >
                            <span>Go to Profile & Verification Status</span>
                            <ArrowRight size={15} />
                        </button>
                    </div>
                </div>
            )}

            {/* Quick Actions */}
            <section className={styles.quickActions}>
                <h2>Quick Actions</h2>
                <div className="grid grid-3">
                    <button
                        className={`glass-card ${styles.actionCard} ${!profile?.is_verified ? styles.actionDisabled : ''}`}
                        onClick={() => profile?.is_verified ? setShowRequestModal(true) : showToast('Verification Required: Please wait for admin approval to request documents.', 'info')}
                    >
                        <span className={styles.actionIcon}><FileText /></span>
                        <div>
                            <h3>Request Document</h3>
                            <p>Apply for clearances, permits, and certificates</p>
                        </div>
                    </button>

                    <button className={`glass-card ${styles.actionCard}`} onClick={() => {
            setActiveTab('requests'); }}>
                        <span className={styles.actionIcon}><ClipboardList /></span>
                        <div>
                            <h3>Track Status</h3>
                            <p>Monitor your pending applications</p>
                        </div>
                    </button>

                    <button
                        className={`glass-card ${styles.actionCard}`}
                        onClick={() => setShowChatBot(true)}
                    >
                        <span className={styles.actionIcon}><Bot /></span>
                        <div>
                            <h3>Ask AI Assistant</h3>
                            <p>Get instant answers 24/7</p>
                        </div>
                    </button>

                </div>
            </section>

            {/* Emergency Hotlines */}
            <section style={{ marginBottom: '3rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                    <h2 style={{ margin: 0 }}>Emergency Hotlines</h2>
                    <span className="badge badge-error animate-pulse" style={{ fontSize: '0.7rem' }}>24/7 SUPPORT</span>
                </div>

                <div className="grid grid-2" style={{ gap: '1.5rem' }}>
                    {/* Barangay Gordon Heights Group */}
                    <div className="glass-card" style={{ padding: '1.5rem' }}>
                        <h3 style={{ fontSize: '1rem', marginBottom: '1.25rem', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            Barangay Gordon Heights
                        </h3>
                        <div className={styles.hotlineList}>
                            <a href="tel:2235497" className={styles.hotlineItem}>

                                <div className={styles.hotlineContent}>
                                    <strong>Barangay Hall</strong>
                                    <span>223-5497</span>
                                </div>
                            </a>
                            <a href="tel:09664632688" className={styles.hotlineItem}>

                                <div className={styles.hotlineContent}>
                                    <strong>Brgy. Mobile (Globe)</strong>
                                    <span>0966-463-2688</span>
                                </div>
                            </a>
                            <a href="tel:09208278618" className={styles.hotlineItem}>

                                <div className={styles.hotlineContent}>
                                    <strong>Brgy. Mobile (Smart)</strong>
                                    <span>0920-827-86-18</span>
                                </div>
                            </a>
                            <a href="tel:2220402" className={styles.hotlineItem}>

                                <div className={styles.hotlineContent}>
                                    <strong>Police Station 5</strong>
                                    <span>222-0402</span>
                                </div>
                            </a>
                            <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" className={styles.hotlineItem}>
                                <div className={styles.hotlineContent}>
                                    <strong>Official Facebook</strong>
                                    <span style={{ fontSize: '0.75rem', fontFamily: 'inherit' }}>Bago at progresibong Gordon Heights</span>
                                </div>
                            </a>
                            <a href="mailto:barangaygordonheights2018@gmail.com" className={styles.hotlineItem}>
                                <div className={styles.hotlineContent}>
                                    <strong>Email Address</strong>
                                    <span style={{ fontSize: '0.75rem', wordBreak: 'break-all' }}>barangaygordonheights2018@gmail.com</span>
                                </div>
                            </a>
                        </div>
                    </div>

                    {/* Olongapo City Group */}
                    <div className="glass-card" style={{ padding: '1.5rem' }}>
                        <h3 style={{ fontSize: '1rem', marginBottom: '1.25rem', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            Olongapo City
                        </h3>
                        <div className={styles.hotlineList}>
                            <a href="tel:09985937446" className={styles.hotlineItem}>
                                <div className={styles.hotlineContent}>
                                    <strong>City Rescue (DRRMO)</strong>
                                    <span>0998-593-7446 / 0917-306-5966</span>
                                </div>
                            </a>
                            <a href="tel:2235731" className={styles.hotlineItem}>

                                <div className={styles.hotlineContent}>
                                    <strong>City Police Office</strong>
                                    <span>223-5731</span>
                                </div>
                            </a>
                            <a href="tel:2231415" className={styles.hotlineItem}>

                                <div className={styles.hotlineContent}>
                                    <strong>BFP Fire Station</strong>
                                    <span>223-1415</span>
                                </div>
                            </a>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <a href="tel:6114818" className={styles.hotlineItem} style={{ padding: '0.5rem 0.75rem' }}>

                                    <div className={styles.hotlineContent}>
                                        <strong style={{ fontSize: '0.75rem' }}>Traffic</strong>
                                        <span style={{ fontSize: '0.7rem' }}>611-4818</span>
                                    </div>
                                </a>
                                <a href="tel:2222565" className={styles.hotlineItem} style={{ padding: '0.5rem 0.75rem' }}>

                                    <div className={styles.hotlineContent}>
                                        <strong style={{ fontSize: '0.75rem' }}>Mayor</strong>
                                        <span style={{ fontSize: '0.7rem' }}>222-2565</span>
                                    </div>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Announcements */}
            <section className={styles.announcements}>
                <h2>Latest Announcements</h2>
                {loadingAnnouncements ? (
                    <LoadingSpinner text="Loading announcements..." size="sm" />
                ) : (
                    <div className="grid grid-2">
                        {announcements.length === 0 ? (
                            <div className="glass-card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2rem' }}>
                                <p className={styles.emptyMessage}>No announcements yet.</p>
                            </div>
                        ) : (
                            announcements.map((ann) => (
                                <div className={`glass-card ${styles.announcementCard}`} key={ann.id}>
                                    <div className={styles.announcementHeader}>
                                        <span className={getCategoryBadge(ann.category)}>
                                            {getCategoryLabel(ann.category)}
                                        </span>
                                        <span className={styles.announcementDate}>
                                            {new Date(ann.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                        </span>
                                    </div>
                                    <h3>{ann.title}</h3>
                                    <p>{ann.content}</p>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </section>
        </div>
    )

    const renderDigitalId = () => (
        <section className={`${styles.profileSection} ${styles.digitalIdPage}`}>
            <section
                className={`${styles.digitalIdCard} ${showDigitalIdBack ? styles.digitalIdCardBack : ''}`}
                aria-label={showDigitalIdBack ? 'Back of Digital Resident ID' : 'Front of Digital Resident ID'}
            >
                {!showDigitalIdBack ? (
                    <>
                        <header className={styles.digitalIdHeader}>
                            <Image src="/logo.png" alt="Barangay Gordon Heights logo" width={58} height={58} />
                            <div>
                                <p>Republic of the Philippines</p>
                                <h2>Barangay Gordon Heights</h2>
                                <span>Resident Identification Card</span>
                            </div>
                            <span className={styles.digitalIdHeaderSpacer} aria-hidden="true" />
                        </header>
                        <div className={styles.digitalIdBody}>
                            <div className={styles.digitalIdPhoto}>
                                <div aria-hidden="true">{profile?.full_name?.trim().charAt(0).toUpperCase() || '?'}</div>
                                {profile?.profile_picture_url && (
                                    <img
                                        src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/resident-profile-pictures/${profile.profile_picture_url}`}
                                        alt={`${profile.full_name || 'Resident'} profile`}
                                        onError={(event) => {
                                            event.currentTarget.style.display = 'none'
                                        }}
                                    />
                                )}
                            </div>
                            <div className={styles.digitalIdDetails}>
                                <div className={styles.digitalIdColumn}>
                                    <div className={styles.digitalIdField}>
                                        <span>Last Name</span>
                                        <strong>{[profile?.last_name, profile?.suffix].filter(Boolean).join(' ') || 'Not specified'}</strong>
                                    </div>
                                    <div className={styles.digitalIdField}>
                                        <span>Given Name</span>
                                        <strong>{profile?.first_name || 'Not specified'}</strong>
                                    </div>
                                    <div className={styles.digitalIdField}>
                                        <span>Middle Name</span>
                                        <strong>{profile?.middle_name || 'Not specified'}</strong>
                                    </div>
                                </div>
                                <div className={styles.digitalIdColumn}>
                                    <div className={styles.digitalIdField}>
                                        <span>Date of Birth</span>
                                        <strong>
                                            {profile?.birthdate
                                                ? new Date(`${profile.birthdate}T00:00:00`).toLocaleDateString('en-US', {
                                                    month: 'long',
                                                    day: 'numeric',
                                                    year: 'numeric',
                                                })
                                                : 'Not specified'}
                                        </strong>
                                    </div>
                                    <div className={styles.digitalIdField}>
                                        <span>Resident ID No.</span>
                                        <strong>{profile?.resident_id_number || 'Pending issuance'}</strong>
                                    </div>
                                    <div className={styles.digitalIdField}>
                                        <span>Address</span>
                                        <strong>{formatDigitalIdAddress(profile?.address)}</strong>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <footer className={`${styles.digitalIdFooter} ${styles.digitalIdFrontFooter}`}>
                            <button type="button" className={styles.digitalIdFlipButton} onClick={() => setShowDigitalIdBack(true)}>
                                View ID Back
                            </button>
                        </footer>
                    </>
                ) : (
                    <>
                        <header className={styles.digitalIdBackHeader}>
                            <Image src="/logo.png" alt="" width={48} height={48} />
                            <div>
                                <span>Barangay Gordon Heights</span>
                                <strong>Resident ID & Emergency Information</strong>
                            </div>
                        </header>
                        <div className={styles.digitalIdBackBody}>
                            <div className={styles.digitalIdBackQr}>
                                {profile?.resident_qr_id ? (
                                    <QRCodeSVG
                                        id="resident-digital-id-qr"
                                        value={profile.resident_qr_id}
                                        size={140}
                                        level="H"
                                        includeMargin
                                        aria-label="Resident verification QR code"
                                    />
                                ) : (
                                    <p>QR available after verification.</p>
                                )}
                            </div>
                            <div className={styles.digitalIdBackInfo}>
                                <span>Scan to verify this resident ID</span>
                                <div className={styles.digitalIdBackDetails}>
                                    <div className={styles.digitalIdBackField}>
                                        <span>Resident ID</span>
                                        <strong>{profile?.resident_id_number || 'Pending issuance'}</strong>
                                    </div>
                                    <div className={styles.digitalIdBackField}>
                                        <span>Contact No.</span>
                                        <strong>{profile?.phone || 'Not specified'}</strong>
                                    </div>
                                    <div className={styles.digitalIdBackField}>
                                        <span>Marital Status</span>
                                        <strong>{profile?.relationship_status || 'Not specified'}</strong>
                                    </div>
                                    <div className={styles.digitalIdBackField}>
                                        <span>Sex</span>
                                        <strong>{profile?.gender || 'Not specified'}</strong>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <section className={styles.digitalIdHotlines} aria-label="Emergency hotlines">
                            <h3>Emergency Hotlines</h3>
                            <div className={styles.digitalIdHotlineGroups}>
                                <div className={styles.digitalIdHotlineGroup}>
                                    <h4>Barangay Gordon Heights</h4>
                                    <ul>
                                        <li><span>Barangay Hall</span><span>223-5497</span></li>
                                        <li><span>Brgy. Mobile (Globe)</span><span>0966-463-2688</span></li>
                                        <li><span>Brgy. Mobile (Smart)</span><span>0920-827-86-18</span></li>
                                        <li><span>Police Station 5</span><span>222-0402</span></li>
                                    </ul>
                                </div>
                                <div className={styles.digitalIdHotlineGroup}>
                                    <h4>Olongapo City</h4>
                                    <ul>
                                        <li><span>City Rescue</span><span>0998-593-7446 / 0917-306-5966</span></li>
                                        <li><span>City Police</span><span>223-5731</span></li>
                                        <li><span>BFP Fire Station</span><span>223-1415</span></li>
                                        <li><span>Traffic</span><span>611-4818</span></li>
                                        <li><span>Mayor</span><span>222-2565</span></li>
                                    </ul>
                                </div>
                            </div>
                        </section>
                        <footer className={styles.digitalIdFooter}>
                            <span>{profile?.is_verified ? 'Verified Resident' : 'Pending Verification'}</span>
                            <button type="button" className={styles.digitalIdFlipButton} onClick={() => setShowDigitalIdBack(false)}>
                                Show ID Front
                            </button>
                        </footer>
                    </>
                )}
            </section>
        </section>
    )

    const renderProfile = () => (
        <section className={styles.profileSection}>
            <div className="grid grid-2" style={{ gap: '2rem' }}>
                <div className={`glass-card ${styles.profileCard}`}>
                    <div className={styles.profileImageContainer}>
                        {profile?.profile_picture_url ? (
                            <img
                                src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/resident-profile-pictures/${profile.profile_picture_url}`}
                                alt="Profile"
                                className={styles.profileImage}
                                onError={(e) => {
                                    const target = e.target as HTMLImageElement;
                                    target.onerror = null;
                                    target.src = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100%" height="100%" fill="%236366f1"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="50" font-family="sans-serif" font-weight="bold" fill="white">${profile?.full_name?.charAt(0)?.toUpperCase() || '?'}</text></svg>`;
                                }}
                            />
                        ) : (
                            <div className={styles.placeholderImage} style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                color: '#ffffff',
                                fontSize: '3rem',
                                fontWeight: 800,
                                letterSpacing: '-1px',
                            }}>
                                {profile?.full_name?.charAt(0)?.toUpperCase() || '?'}
                            </div>
                        )}
                    </div>
                    <h2 style={{ marginBottom: '0.4rem', textAlign: 'center' }}>{profile?.full_name || 'Barangay Resident'}</h2>
                    
                    {/* Prominent Verification Status Banner */}
                    {profile?.is_verified ? (
                        <div className={styles.profileStatusBannerVerified}>
                            <ShieldCheck size={16} /> Verified Resident
                        </div>
                    ) : profile?.is_rejected ? (
                        <div className={styles.profileStatusBannerRejected}>
                            <X size={16} /> Registration Rejected
                        </div>
                    ) : (
                        <div className={styles.profileStatusBannerUnverified}>
                            <ShieldAlert size={16} /> Not Verified
                        </div>
                    )}

                    <p style={{ color: 'var(--text-muted)', fontFamily: 'monospace', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                        RESIDENT PASS | {profile?.resident_id_number || 'Pending Official ID'}
                    </p>

                    <div style={{ width: '100%', borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem' }}>
                        {/* User ID / Account ID with Copy Button */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginBottom: '1rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>User ID</span>
                                <button 
                                    type="button" 
                                    onClick={copyUserId}
                                    style={{ 
                                        background: 'transparent', 
                                        border: 'none', 
                                        color: copiedId ? '#c53045' : 'var(--primary-500, #b4233a)', 
                                        cursor: 'pointer', 
                                        fontSize: '0.75rem', 
                                        display: 'inline-flex', 
                                        alignItems: 'center', 
                                        gap: '4px', 
                                        padding: 0,
                                        fontWeight: 600
                                    }}
                                >
                                    {copiedId ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy ID</>}
                                </button>
                            </div>
                            <code style={{ 
                                fontSize: '0.74rem', 
                                padding: '0.45rem 0.65rem', 
                                background: 'var(--bg-tertiary, rgba(255,255,255,0.04))', 
                                borderRadius: '8px', 
                                wordBreak: 'break-all', 
                                display: 'block', 
                                color: 'var(--text-primary)', 
                                border: '1px solid var(--border-color)' 
                            }}>
                                {profile?.id || user?.id || '—'}
                            </code>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Resident Since</span>
                            <strong>{new Date(profile?.created_at || '').toLocaleDateString()}</strong>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Official Resident ID</span>
                            <strong style={{ fontSize: '0.85rem', color: profile?.resident_id_number ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                                {profile?.resident_id_number || 'Pending Verification'}
                            </strong>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Verification Status</span>
                            <strong style={{ 
                                color: profile?.is_verified ? '#c53045' : profile?.is_rejected ? '#ef4444' : '#f59e0b',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.88rem'
                            }}>
                                {profile?.is_verified ? (
                                    <><ShieldCheck size={15} /> Verified</>
                                ) : profile?.is_rejected ? (
                                    <><X size={15} /> Rejected</>
                                ) : (
                                    <><ShieldAlert size={15} /> Not Verified</>
                                )}
                            </strong>
                        </div>
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '2rem' }}>
                    <h3 style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>Profile Information</h3>
                    <div className={styles.infoGrid}>
                        {/* Verification Status Block */}
                        <div className={styles.infoGroup} style={{ gridColumn: '1 / -1', minWidth: 0 }}>
                            <label className={styles.infoLabel}>Verification Status</label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.15rem' }}>
                                {profile?.is_verified ? (
                                    <span className={styles.statusBadgeVerified}>
                                        <ShieldCheck size={14} /> Verified Resident
                                    </span>
                                ) : profile?.is_rejected ? (
                                    <span className={styles.statusBadgeRejected}>
                                        <X size={14} /> Rejected
                                    </span>
                                ) : (
                                    <span className={styles.statusBadgeNotVerified}>
                                        <ShieldAlert size={14} /> Not Verified
                                    </span>
                                )}
                                {!profile?.is_verified && !profile?.is_rejected && (
                                    <button 
                                        type="button" 
                                        className="btn btn-outline" 
                                        style={{ fontSize: '0.75rem', padding: '0.25rem 0.65rem' }}
                                        onClick={() => setShowProfileModal(true)}
                                    >
                                        Verify Account / Upload ID
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className={styles.infoGroup}>
                            <label className={styles.infoLabel}>Full Name</label>
                            <p className={styles.infoValue}>{profile?.full_name}</p>
                        </div>
                        <div className={styles.infoGroup}>
                            <label className={styles.infoLabel}>Gender</label>
                            <p className={styles.infoValue}>{profile?.gender || 'Not specified'}</p>
                        </div>
                        <div className={styles.infoGroup}>
                            <label className={styles.infoLabel}>Relationship Status</label>
                            <p className={styles.infoValue}>{profile?.relationship_status || 'Not specified'}</p>
                        </div>
                        <div className={styles.infoGroup}>
                            <label className={styles.infoLabel}>Birthdate</label>
                            <p className={styles.infoValue}>
                                {profile?.birthdate
                                    ? (() => {
                                        const today = new Date();
                                        const birth = new Date(profile.birthdate);
                                        let age = today.getFullYear() - birth.getFullYear();
                                        const m = today.getMonth() - birth.getMonth();
                                        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
                                        return `${birth.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} (${age} yrs old)`;
                                    })()
                                    : 'Not specified'}
                            </p>
                        </div>
                        <div className={styles.infoGroup}>
                            <label className={styles.infoLabel}>Phone Number</label>
                            <p className={styles.infoValue}>{profile?.phone || 'Not specified'}</p>
                        </div>
                        <div className={styles.infoGroup}>
                            <label className={styles.infoLabel}>Home Address</label>
                            <p className={styles.infoValue}>{profile?.address || 'Not specified'}</p>
                        </div>

                        {/* Email Address - Non-overlapping and responsive */}
                        <div className={`${styles.infoGroup} ${styles.emailInfoGroup}`}>
                            <label className={styles.infoLabel}>Email Address</label>
                            <p className={styles.infoValue} style={{ wordBreak: 'break-all', overflowWrap: 'anywhere' }}>
                                {profile?.email || user?.email || 'Not specified'}
                            </p>
                        </div>

                        <div className={styles.infoGroup} style={{ gridColumn: '1 / -1' }}>
                            <label className={styles.infoLabel}>Sectoral Classification</label>
                            {profile?.sectors && profile.sectors.length > 0 ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.35rem' }}>
                                    {profile.sectors.map(s => (
                                        <span key={s} style={{
                                            padding: '0.3rem 0.7rem',
                                            borderRadius: '99px',
                                            fontSize: '0.72rem',
                                            fontWeight: 600,
                                            background: '#eff6ff',
                                            color: '#30365f',
                                            border: '1px solid #bfdbfe',
                                        }}>
                                            {s}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className={styles.infoValue} style={{ opacity: 0.5 }}>Not specified — update your profile to add</p>
                            )}
                        </div>
                    </div>

                    {/* How to get verified helper notice if unverified */}
                    {!profile?.is_verified && (
                        <div style={{
                            marginTop: '1.5rem',
                            padding: '1rem 1.25rem',
                            borderRadius: '12px',
                            border: profile?.is_rejected ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
                            background: profile?.is_rejected ? 'rgba(239, 68, 68, 0.05)' : 'rgba(245, 158, 11, 0.05)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.35rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: profile?.is_rejected ? '#ef4444' : '#f59e0b', fontWeight: 700, fontSize: '0.9rem' }}>
                                <ShieldAlert size={17} />
                                {profile?.is_rejected ? 'Registration Notice' : 'How to become a Verified Resident:'}
                            </div>
                            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                                {profile?.is_rejected 
                                    ? 'Your registration was declined. Click below to review your information and upload your valid ID and a selfie holding your ID, or visit the Barangay Gordon Heights Hall.'
                                    : 'Click the button below to upload your government-issued ID and a photo of you holding your ID beside your face (or submit proof of residency at the Barangay Hall). Once approved by an Administrator, your official Resident ID and Verified Digital Pass will be issued.'}
                            </p>
                        </div>
                    )}

                    <button 
                        className="btn btn-primary" 
                        style={{ marginTop: '1.75rem', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }} 
                        onClick={() => setShowProfileModal(true)}
                    >
                        <Upload size={16} />
                        {profile?.is_verified ? 'Edit Information' : 'Edit Information & Upload Documents'}
                    </button>
                </div>
            </div>
        </section>
    )

    const renderRequests = () => (
        <section className={`${styles.requestsSection} animate-fadeIn`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h2>My Service Requests</h2>
                <button className="btn btn-primary" onClick={() => profile?.is_verified ? setShowRequestModal(true) : showToast('Verification Required: Please wait for admin approval to request documents.', 'info')}>New Request</button>
            </div>

            <div className={`glass-card ${styles.applicationsCard}`}>
                {loadingRequests ? (
                    <LoadingSpinner text="Loading your requests..." size="sm" />
                ) : requests.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
                        <h3>No requests yet</h3>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>Apply for documents using the button above.</p>
                        <button className="btn btn-primary" onClick={() => profile?.is_verified ? setShowRequestModal(true) : showToast('Verification Required: Please wait for admin approval to request documents.', 'info')}>Request Now</button>
                    </div>
                ) : (
                    requests.map((req) => (
                        <div className={styles.applicationItem} key={req.id}>
                            <div className={styles.appInfo}>
                                <div>
                                    <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                        {cleanDocType(req.document_type)}
                                        {req.qr_code_ref && (
                                            <button
                                                className="btn btn-outline"
                                                style={{ padding: '0.15rem 0.6rem', fontSize: '0.75rem', borderRadius: '4px' }}
                                                onClick={() => setSelectedQR({ ref: req.qr_code_ref as string, title: cleanDocType(req.document_type) })}
                                            >
                                                View QR
                                            </button>
                                        )}
                                    </h4>
                                    <p className={styles.appDate}>
                                        Applied: {new Date(req.created_at).toLocaleDateString()}
                                    </p>
                                    {req.status === 'completed' && req.expires_at && (() => {
                                        const isExpired = new Date(req.expires_at).getTime() < Date.now();
                                        return (
                                            <p className={styles.appDate} style={{ color: isExpired ? '#ef4444' : '#b4233a', fontWeight: isExpired ? 600 : 500, marginTop: '0.2rem' }}>
                                                {isExpired ? 'Expired: ' : 'Valid until: '}{new Date(req.expires_at).toLocaleDateString()}
                                            </p>
                                        );
                                    })()}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '0.5rem', width: '100%' }}>
                                        {req.purpose && (
                                            <p className={styles.appPurpose}>Purpose: {req.purpose}</p>
                                        )}
                                        {req.attachment_url && (
                                            <span style={{ fontSize: '0.75rem', color: 'var(--success-600)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                Requirement Attached
                                            </span>
                                        )}
                                    </div>
                                    {req.notes && renderAdminNote(req.notes)}
                                </div>
                            </div>
                            <div className={getStatusBadge(req.status)}>{getStatusLabel(req.status)}</div>
                        </div>
                    ))
                )}
            </div>

            <section className={styles.availableServices} style={{ marginTop: '4rem' }}>
                <h2 style={{ marginBottom: '1.5rem' }}>Available Services</h2>
                <div className="grid grid-3" style={{ gap: '1rem' }}>
                    {[
                        { type: 'Barangay Clearance', desc: 'Verification of residency & good moral character', fee: 'Php 50.00' },
                        { type: 'Certificate of Residency', desc: 'Residency, Loan, Good Moral Character', fee: 'Php 50.00' },
                        { type: 'Business Clearance', desc: 'Compliance for business permit within Gordon Heights', fee: 'Free' },
                        { type: 'Lot Certification', desc: 'Issued to lot occupants for government agencies', fee: 'Php 1.00/sqm' },
                        { type: 'First Time Job Seeker', desc: 'Waives pre-employment fees (Ages 18–30)', fee: 'Free' },
                        { type: 'Certificate of Indigency', desc: 'Certification of financial status for assistance', fee: 'Free' },
                    ].map(s => (
                        <div
                            className="glass-card"
                            key={s.type}
                            style={{ padding: '1.25rem', textAlign: 'center', cursor: 'pointer', transition: 'transform 0.15s', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}
                            onClick={() => {
                                if (!profile?.is_verified) {
                                    showToast('Verification Required: Please wait for admin approval to request documents.', 'info');
                                    return;
                                }
                                setSelectedServiceType(s.type);
                                setShowRequestModal(true);
                            }}
                        >
                            <div style={{ fontSize: '2rem' }}>{getDocIcon(s.type)}</div>
                            <h4 style={{ fontSize: '0.9rem', margin: 0 }}>{s.type}</h4>
                            <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: 0 }}>{s.desc}</p>
                            <span style={{ fontSize: '0.7rem', fontWeight: 'bold', color: s.fee === 'Free' ? '#c53045' : 'var(--primary-400)', background: s.fee === 'Free' ? '#c5304515' : 'var(--primary-50, #eff6ff)', padding: '0.15rem 0.6rem', borderRadius: '999px', marginTop: '0.25rem' }}>
                                {s.fee}
                            </span>
                        </div>
                    ))}
                </div>
            </section>
        </section>
    )

    const getStatusBadge = (status: string) => {
        const badgeMap: Record<string, string> = {
            pending: 'badge badge-warning',
            processing: 'badge badge-info',
            ready: 'badge badge-success',
            completed: 'badge badge-success',
            rejected: 'badge badge-error',
        }
        return badgeMap[status] || 'badge badge-info'
    }

    const getStatusLabel = (status: string) => {
        const labelMap: Record<string, string> = {
            pending: 'Pending',
            processing: 'Processing',
            ready: 'Ready for Pickup',
            completed: 'Completed',
            rejected: 'Rejected',
        }
        return labelMap[status] || status
    }

    const getDocIcon = (type: string) => {
        const iconMap: Record<string, React.ReactNode> = {
            'Barangay Clearance': <FileCheck />,
            'Certificate of Residency': <FileBadge />,
            'Business Clearance': <Store />,
            'Lot Certification': <Home />,
            'First Time Job Seeker': <Briefcase />,
            'Certificate of Indigency': <HeartHandshake />,
        }
        return iconMap[type] || <FileCheck />
    }

    const getCategoryBadge = (category: string) => {
        const badgeMap: Record<string, string> = {
            community_event: 'badge badge-info',
            important: 'badge badge-warning',
            emergency_alert: 'badge badge-error',
            emergency_announcement: 'badge badge-warning',
            emergency: 'badge badge-error',
            general: 'badge badge-info',
        }
        return badgeMap[category] || 'badge badge-info'
    }

    const getCategoryLabel = (category: string) => {
        const labelMap: Record<string, string> = {
            community_event: 'Community Event',
            important: 'Important',
            emergency_alert: 'Emergency Alert',
            emergency_announcement: 'Emergency Announcement',
            emergency: 'Emergency',
            general: 'General',
        }
        return labelMap[category] || category
    }

    const renderAdminNote = (note: string) => {
        if (!note) return null;

        const isAttachment = note.startsWith('ATTACHMENT:');
        const content = isAttachment ? note.replace('ATTACHMENT:', '') : note;

        return (
            <div className={styles.adminNote}>
                <div className={styles.adminNoteHeader}>
                    Official Admin Note
                </div>
                {isAttachment ? (
                    <a
                        href={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/resident-requirements/${content}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.adminNoteAttachment}
                    >
                        <span></span> View Attached File / Response
                    </a>
                ) : (
                    <p className={styles.adminNoteText}>{content}</p>
                )}
            </div>
        );
    }

    const renderComplaints = () => (
        <section className="animate-fadeIn">
            <div className={styles.pageHeader}>
                <div>
                    <h1>My Complaints</h1>
                    <p className={styles.pageSubtitle}>Track and manage your submitted complaints</p>
                </div>
                <button
                    className="btn btn-primary"
                    onClick={() => {
                        if (!profile?.is_verified) {
                            showToast('You must be a verified resident to submit a complaint.', 'error');
                            return;
                        }
                        setShowComplaintModal(true);
                    }}
                >
                    + File a Complaint
                </button>
            </div>

            <div className={`${styles.tableContainer} ${styles.glassTable}`}>
                {loadingComplaints ? <LoadingSpinner text="Loading complaints..." /> : (
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Incident Details</th>
                                <th>Respondent</th>
                                <th>Date</th>
                                <th>Status</th>
                                <th>Admin Notes</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {complaints.map((c) => (
                                <tr key={c.id}>
                                    <td style={{ color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '0.8rem' }}>{c.id.slice(0, 8).toUpperCase()}</td>
                                    <td>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                            <span className="badge badge-info" style={{ fontSize: '0.65rem', alignSelf: 'flex-start' }}>{c.complaint_type}</span>
                                            <span style={{ fontSize: '0.85rem' }}>{c.subject}</span>
                                            {c.attachment_url && (
                                                <span style={{ fontSize: '0.72rem', color: 'var(--success-600)', display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.1rem' }}>
                                                    <Paperclip size={12} /> Evidence Attached
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td>{c.respondent_name}</td>
                                    <td style={{ fontSize: '0.85rem' }}>{new Date(c.created_at).toLocaleDateString()}</td>
                                    <td>
                                        <span className={c.status === 'Resolved' ? 'badge badge-success' : c.status === 'Under Investigation' ? 'badge badge-info' : c.status === 'Dismissed' ? 'badge badge-error' : 'badge badge-warning'}>
                                            {c.status}
                                        </span>
                                    </td>
                                    <td style={{ maxWidth: '300px', whiteSpace: 'pre-wrap', fontSize: '0.85rem' }}>{c.admin_notes || <span style={{ color: 'var(--text-muted)' }}>None</span>}</td>
                                    <td>
                                        <button 
                                            className="btn btn-outline" 
                                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                                            onClick={() => setComplaintModal({ isOpen: true, complaint: c })}
                                        >
                                            Discuss
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {complaints.length === 0 && (
                                <tr>
                                    <td colSpan={7} className={styles.emptyMessage}>
                                        You haven't filed any complaints yet.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    )

    // Show a loading screen while the profile is being fetched to avoid the "Resident" flash
    if (!profile) {
        return (
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-secondary)' }}>
                <LoadingSpinner text="Loading your profile..." />
            </div>
        )
    }

    return (
        <div className={styles.portalContainer}>
            {!isOnline && (
                <div style={{
                    background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                    color: '#ffffff',
                    padding: '0.65rem 1rem',
                    textAlign: 'center',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                    position: 'sticky',
                    top: 0,
                    zIndex: 99999,
                    animation: 'fadeInDown 0.3s ease-out'
                }}>
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }}>
                        <line x1="1" y1="1" x2="23" y2="23"></line>
                        <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.5"></path>
                        <path d="M5 12.5a10.94 10.94 0 0 1 5.17-2.39"></path>
                        <path d="M10.71 5.05A16 16 0 0 1 22.5 8"></path>
                        <path d="M1.5 8a15.91 15.91 0 0 1 7.79-2.95"></path>
                        <path d="M12 20h.01"></path>
                    </svg>
                    <span>Offline Mode: Showing cached information. Unsent requests will be queued locally.</span>
                </div>
            )}
            <div className={styles.residentLayout}>
                <aside className={styles.residentSidebar} aria-label="Resident navigation">
                    <div className={styles.residentSidebarBrand}>
                        <div className={styles.residentBrandIcon}>
                            <Image src="/logo.png" alt="Barangay Gordon Heights" width={34} height={34} />
                        </div>
                        <div className={styles.residentBrandCopy}>
                            <strong>E-Barangay</strong>
                            <span>Resident Portal</span>
                        </div>
                    </div>

                    <div className={styles.residentSidebarProfile}>
                        <div className={styles.residentAvatar}>
                            <span>{profile.full_name?.trim().charAt(0).toUpperCase() || 'R'}</span>
                            {profile.profile_picture_url && (
                                <img
                                    src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/resident-profile-pictures/${profile.profile_picture_url}`}
                                    alt=""
                                    className={styles.residentAvatarImage}
                                    onError={event => {
                                        event.currentTarget.style.display = 'none'
                                    }}
                                />
                            )}
                        </div>
                        <div className={styles.residentSidebarUser}>
                            <strong>{profile.full_name || 'Resident'}</strong>
                            <span>{profile.is_verified ? 'Verified resident' : 'Resident account'}</span>
                        </div>
                    </div>

                    <nav className={styles.residentSidebarNav} aria-label="Resident sections">
                        {residentNavItems.map(item => (
                            <button
                                key={item.id}
                                type="button"
                                className={activeTab === item.id ? styles.residentNavActive : ''}
                                aria-label={item.label}
                                aria-current={activeTab === item.id ? 'page' : undefined}
                                title={item.label}
                                onClick={() => setActiveTab(item.id)}
                            >
                                <span className={styles.residentNavIcon}>{item.icon}</span>
                                <span className={styles.residentNavLabel}>{item.label}</span>
                            </button>
                        ))}
                    </nav>

                    <div className={styles.residentSidebarFooter}>
                        <button type="button" className={styles.residentSignOut} onClick={signOut} aria-label="Sign out" title="Sign out">
                            <LogOut size={17} aria-hidden="true" />
                            <span className={styles.residentNavLabel}>Sign Out</span>
                        </button>
                    </div>
                </aside>

                <div className={styles.residentContent}>
                    <Header
                        title="E-Barangay"
                        userName={profile.full_name || 'Resident'}
                        onSignOut={signOut}
                        variant="resident"
                    />

                    <nav className={styles.tabNav} aria-label="Resident sections">
                        <div className={styles.tabInner}>
                            {residentNavItems.map(item => (
                                <button
                                    key={item.id}
                                    type="button"
                                    className={`${styles.tabBtn} ${activeTab === item.id ? styles.activeTab : ''}`}
                                    onClick={() => setActiveTab(item.id)}
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </nav>

                    <main className={styles.main}>
                        <div className="container">
                            {activeTab === 'overview' && renderOverview()}
                            {activeTab === 'profile' && renderProfile()}
                            {activeTab === 'digitalId' && renderDigitalId()}
                            {activeTab === 'requests' && renderRequests()}
                            {activeTab === 'complaints' && renderComplaints()}
                        </div>
                    </main>
                </div>
            </div>

            {/* Floating AI Chat Button */}
            <button
                className={styles.chatButton}
                onClick={() => setShowChatBot(true)}
                aria-label="Open AI Assistant"
            >
                <img src="/logo.png" alt="Chat" style={{ width: '60%', height: '60%', objectFit: 'contain' }} />
            </button>

            {/* ChatBot Component */}
            {showChatBot && (
                <ChatBot
                    onClose={() => setShowChatBot(false)}
                    userProfile={profile}
                    userRequests={requests}
                />
            )}

            {/* Request Document Modal */}
            {showRequestModal && (
                <RequestModal
                    profile={profile}
                    existingRequests={requests}
                    initialType={selectedServiceType}
                    onClose={() => { setShowRequestModal(false); setSelectedServiceType(''); }}
                    onSubmit={handleRequestSubmit}
                />
            )}

            {/* Complaint Submission Modal */}
            {showComplaintModal && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', padding: '1rem' }} onClick={() => setShowComplaintModal(false)}>
                    <div className="glass-card animate-fadeIn" style={{ maxWidth: '500px', width: '100%', padding: '2rem', background: 'var(--bg-primary, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', boxShadow: 'var(--shadow-xl)', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
                            <h2 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.35rem' }}>File a Complaint</h2>
                            <button 
                                type="button" 
                                onClick={() => setShowComplaintModal(false)}
                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0.25rem' }}
                                aria-label="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleComplaintSubmit}>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Complaint Type *</label>
                                <select
                                    required
                                    className={styles.formInput}
                                    style={{ width: '100%' }}
                                    value={complaintForm.type}
                                    onChange={e => setComplaintForm({ ...complaintForm, type: e.target.value as ComplaintType })}
                                >
                                    <option value="" disabled>Select Type</option>
                                    <option value="Noise Disturbance">Noise Disturbance</option>
                                    <option value="Property Dispute">Property Dispute</option>
                                    <option value="Public Disturbance">Public Disturbance</option>
                                    <option value="Vandalism">Vandalism</option>
                                    <option value="Illegal Structures">Illegal Structures</option>
                                    <option value="Waste Disposal">Waste Disposal</option>
                                    <option value="Others">Others</option>
                                </select>
                            </div>
                            {complaintForm.type === 'Others' && (
                                <div style={{ marginBottom: '1rem', animation: 'fadeIn 0.2s ease-out' }}>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Specify Complaint Type *</label>
                                    <input
                                        type="text"
                                        required
                                        className={styles.formInput}
                                        style={{ width: '100%' }}
                                        placeholder="e.g. Stray Animals, Parking Issue"
                                        value={complaintForm.customType}
                                        onChange={e => setComplaintForm({ ...complaintForm, customType: e.target.value })}
                                    />
                                </div>
                            )}
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Subject *</label>
                                <input
                                    type="text"
                                    required
                                    className={styles.formInput}
                                    style={{ width: '100%' }}
                                    placeholder="Brief summary of the complaint"
                                    value={complaintForm.subject}
                                    onChange={e => setComplaintForm({ ...complaintForm, subject: e.target.value })}
                                />
                            </div>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Respondent / Person Complained Of *</label>
                                <input
                                    type="text"
                                    required
                                    className={styles.formInput}
                                    style={{ width: '100%' }}
                                    placeholder="Name of the person or entity"
                                    value={complaintForm.respondent}
                                    onChange={e => setComplaintForm({ ...complaintForm, respondent: e.target.value })}
                                />
                            </div>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Location of Incident *</label>
                                <input
                                    type="text"
                                    required
                                    className={styles.formInput}
                                    style={{ width: '100%' }}
                                    placeholder="Where did it happen?"
                                    value={complaintForm.location}
                                    onChange={e => setComplaintForm({ ...complaintForm, location: e.target.value })}
                                />
                            </div>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Full Description *</label>
                                <textarea
                                    required
                                    rows={4}
                                    className={styles.formInput}
                                    style={{ width: '100%', resize: 'vertical' }}
                                    placeholder="Provide complete details of the incident..."
                                    value={complaintForm.description}
                                    onChange={e => setComplaintForm({ ...complaintForm, description: e.target.value })}
                                />
                            </div>
                            
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Attach Evidence (Optional - Image or PDF)</label>
                                <input
                                    type="file"
                                    accept="image/*,application/pdf"
                                    className={styles.formInput}
                                    style={{ width: '100%', padding: '0.5rem' }}
                                    onChange={e => {
                                        const file = e.target.files?.[0] || null
                                        if (file && file.size > 5 * 1024 * 1024) {
                                            showToast('File size exceeds the 5MB limit. Please upload a smaller file.', 'error')
                                             e.target.value = ''
                                             setComplaintForm({ ...complaintForm, attachment: null })
                                             return
                                        }
                                        setComplaintForm({ ...complaintForm, attachment: file })
                                    }}
                                />
                                {complaintForm.attachment && (
                                    <p style={{ fontSize: '0.75rem', color: 'var(--success-600)', marginTop: '0.25rem' }}>
                                        Selected: {complaintForm.attachment.name} ({(complaintForm.attachment.size / 1024 / 1024).toFixed(2)} MB)
                                    </p>
                                )}
                            </div>
                            
                            <div style={{ display: 'flex', gap: '1rem' }}>
                                <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setShowComplaintModal(false)}>Cancel</button>
                                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={submittingComplaint}>
                                    {submittingComplaint ? 'Submitting...' : 'Submit Complaint'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Profile Edit Modal */}
            {showProfileModal && profile && (
                <ProfileModal
                    profile={profile}
                    onClose={() => setShowProfileModal(false)}
                    onSubmit={handleProfileUpdate}
                />
            )}

            {/* Complaint Detail & Discussion Modal */}
            {complaintModal.isOpen && complaintModal.complaint && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', padding: '1rem' }} onClick={() => setComplaintModal({ isOpen: false, complaint: null })}>
                    <div className="glass-card" style={{ maxWidth: '950px', width: '100%', padding: '2rem', background: 'var(--bg-primary, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', boxShadow: 'var(--shadow-xl)', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
                            <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>Complaint Details &amp; Discussion</h3>
                            <button 
                                type="button" 
                                onClick={() => setComplaintModal({ isOpen: false, complaint: null })}
                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className={styles.complaintModalGrid}>
                            {/* Left Column: Complaint details & Status */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <div>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Complaint ID</label>
                                        <strong style={{ fontFamily: 'monospace' }}>{complaintModal.complaint.id.slice(0, 8).toUpperCase()}</strong>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Status</label>
                                        <span className={`badge ${complaintModal.complaint.status === 'Resolved' ? 'badge-success' : complaintModal.complaint.status === 'Under Investigation' ? 'badge-info' : complaintModal.complaint.status === 'Dismissed' ? 'badge-error' : 'badge-warning'}`}>
                                            {complaintModal.complaint.status}
                                        </span>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Type</label>
                                        <span className="badge badge-info">{complaintModal.complaint.complaint_type}</span>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Date Filed</label>
                                        <span>{new Date(complaintModal.complaint.created_at).toLocaleString()}</span>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Respondent</label>
                                        <strong>{complaintModal.complaint.respondent_name}</strong>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Location</label>
                                        <span>{complaintModal.complaint.location}</span>
                                    </div>
                                </div>

                                <div>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Subject</label>
                                    <strong>{complaintModal.complaint.subject}</strong>
                                </div>

                                <div style={{ padding: '1rem', background: 'var(--bg-tertiary, #f8fafc)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>Description</label>
                                    <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.6, fontSize: '0.9rem' }}>{complaintModal.complaint.description}</p>
                                </div>

                                {complaintModal.complaint.attachment_url && (
                                    <div style={{ padding: '1rem', background: 'var(--bg-tertiary, #f8fafc)', borderRadius: '8px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Attached Evidence</label>
                                        <button
                                            type="button"
                                            className="btn btn-outline"
                                            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', padding: '0.5rem 1rem', fontSize: '0.85rem', alignSelf: 'flex-start' }}
                                            onClick={() => viewAttachment(complaintModal.complaint!.attachment_url!)}
                                        >
                                            <FileText size={16} />
                                            View Attached Evidence
                                        </button>
                                    </div>
                                )}

                                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem', marginTop: 'auto' }}>
                                    <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Official Admin Notes</label>
                                    <div style={{ padding: '1rem', background: 'var(--bg-tertiary, #f8fafc)', borderRadius: '8px', border: '1px solid var(--border-color)', minHeight: '60px', display: 'flex', alignItems: 'center' }}>
                                        <p style={{ margin: 0, fontSize: '0.9rem', color: complaintModal.complaint.admin_notes ? 'var(--text-primary)' : 'var(--text-muted)', fontStyle: complaintModal.complaint.admin_notes ? 'normal' : 'italic' }}>
                                            {complaintModal.complaint.admin_notes || 'No notes added by administrators yet.'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Right Column: Discussion / Chat interface */}
                            <div style={{ display: 'flex', flexDirection: 'column', borderLeft: '1px solid var(--border-color)', paddingLeft: '1.5rem', height: '100%', minHeight: '400px' }}>
                                <h4 style={{ margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.95rem', fontWeight: 600 }}>
                                    <MessageSquare size={18} style={{ color: 'var(--primary-600, #b4233a)' }} />
                                    Interactive Discussion
                                </h4>

                                <div style={{ flex: 1, overflowY: 'auto', padding: '0.75rem', background: 'var(--bg-secondary, #f8fafc)', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '420px' }}>
                                    {loadingComplaintComments ? (
                                        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-muted)' }}>
                                            <LoadingSpinner text="Loading discussion..." size="sm" />
                                        </div>
                                    ) : complaintComments.length === 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-muted)', padding: '1rem', textAlign: 'center' }}>
                                            <MessageSquare size={32} style={{ marginBottom: '0.5rem', opacity: 0.3 }} />
                                            <p style={{ margin: 0, fontSize: '0.85rem' }}>No messages in this discussion yet.</p>
                                            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', opacity: 0.7 }}>Send a message to update the admins or add detail.</p>
                                        </div>
                                    ) : (
                                        complaintComments.map(c => {
                                            const isMe = c.sender_id === profile.id
                                            const isAdmin = c.sender_role === 'admin'
                                            return (
                                                <div 
                                                    key={c.id} 
                                                    style={{ 
                                                        alignSelf: isMe ? 'flex-end' : 'flex-start',
                                                        maxWidth: '85%',
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: isMe ? 'flex-end' : 'flex-start'
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.15rem', padding: '0 0.2rem' }}>
                                                        <strong>{c.sender_name}</strong>
                                                        <span className={isAdmin ? 'badge badge-info' : 'badge-warning'} style={{ fontSize: '0.55rem', padding: '0.05rem 0.25rem', borderRadius: '4px' }}>
                                                            {isAdmin ? 'Admin' : 'Resident'}
                                                        </span>
                                                    </div>
                                                    <div 
                                                        style={{ 
                                                            padding: '0.6rem 0.85rem', 
                                                            borderRadius: '12px', 
                                                            borderBottomRightRadius: isMe ? '0' : '12px',
                                                            borderBottomLeftRadius: !isMe ? '0' : '12px',
                                                            background: isMe ? 'var(--primary-600, #b4233a)' : 'var(--bg-primary, #ffffff)',
                                                            color: isMe ? '#ffffff' : 'var(--text-primary)',
                                                            fontSize: '0.85rem',
                                                            lineHeight: 1.4,
                                                            wordBreak: 'break-word',
                                                            boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                                                            border: isMe ? 'none' : '1px solid var(--border-color)'
                                                        }}
                                                    >
                                                        {c.comment}
                                                    </div>
                                                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.15rem', padding: '0 0.2rem' }}>
                                                        {new Date(c.created_at).toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
                                                    </span>
                                                </div>
                                            )
                                        })
                                    )}
                                    <div ref={commentTimelineEndRef} />
                                </div>

                                <form onSubmit={postComplaintComment} style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                                    <input 
                                        type="text" 
                                        className={styles.formInput}
                                        style={{ flex: 1, padding: '0.65rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.85rem', background: 'var(--bg-primary, #ffffff)' }}
                                        placeholder="Type your message to the admins..."
                                        value={newComplaintComment}
                                        onChange={e => setNewComplaintComment(e.target.value)}
                                    />
                                    <button 
                                        type="submit" 
                                        className="btn btn-primary" 
                                        style={{ padding: '0.65rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem' }}
                                        disabled={!newComplaintComment.trim()}
                                    >
                                        Send
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
            )}


            {/* QR Code Modal Display */}
            {selectedQR && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', padding: '1rem' }} onClick={() => setSelectedQR(null)}>
                    <div className="glass-card" style={{ maxWidth: '400px', width: '100%', textAlign: 'center', padding: '2.5rem 1.5rem', background: 'var(--bg-primary, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', boxShadow: 'var(--shadow-xl)' }} onClick={e => e.stopPropagation()}>
                        <h2 style={{ marginBottom: '0.5rem', color: 'var(--text-primary)' }}>E-Barangay Pass</h2>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>{selectedQR.title}</p>

                        <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '12px', display: 'inline-block', marginBottom: '1.5rem', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-sm)' }}>
                            <QRCodeSVG id="selected-request-qr" value={selectedQR.ref} size={220} level="H" includeMargin={false} />
                        </div>

                        {/* M1 FIX: Show truncated QR ref instead of full UUID to reduce exposure */}
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontFamily: 'monospace', margin: '0 0 1.5rem 0', wordBreak: 'break-all' }}>
                            REF: {selectedQR.ref.slice(0, 8).toUpperCase()}…{selectedQR.ref.slice(-4).toUpperCase()}
                        </p>

                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                            <button
                                className="btn btn-outline"
                                style={{ flex: 1 }}
                                onClick={() => downloadQRCode('selected-request-qr', `${selectedQR.title}-qr`, selectedQR.title)}
                            >
                                <Download size={16} aria-hidden="true" />
                                Download QR
                            </button>
                            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setSelectedQR(null)}>
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Scanner Modal */}
            {showScanner && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.8)', padding: '1rem' }} onClick={() => !scanning && setShowScanner(false)}>
                    <div className="glass-card" style={{ maxWidth: '450px', width: '100%', padding: '2rem', background: 'var(--bg-primary, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', boxShadow: 'var(--shadow-xl)', position: 'relative' }} onClick={e => e.stopPropagation()}>
                        <h2 style={{ marginBottom: '1.5rem', textAlign: 'center', color: 'var(--text-primary)' }}>Scan QR Code</h2>

                        {!scanResult ? (
                            <>
                                <div className={styles.scannerFrame} style={{ borderRadius: '12px', overflow: 'hidden', marginBottom: '1rem', border: '2px solid var(--primary-500, #3b82f6)', position: 'relative' }}>
                                    <Scanner
                                        onScan={handleScan}
                                        onError={(error) => console.error(error)}
                                        styles={{ container: { width: '100%', paddingTop: '100%' } }}
                                    />
                                    
                                    <div className={styles.scannerOverlay} />
                                    <div className={styles.scannerLaser} />
                                    <div className={`${styles.scannerCorner} ${styles.cornerTL}`} />
                                    <div className={`${styles.scannerCorner} ${styles.cornerTR}`} />
                                    <div className={`${styles.scannerCorner} ${styles.cornerBL}`} />
                                    <div className={`${styles.scannerCorner} ${styles.cornerBR}`} />

                                    {scanning && (
                                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', color: 'white', zIndex: 10 }}>
                                            <LoadingSpinner />
                                        </div>
                                    )}
                                </div>
                                <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Position the QR code within the frame to verify document authenticity.</p>
                            </>
                        ) : (
                            <div style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
                                    {scanResult.isValid ? (
                                        <CheckCircle size={56} color="#c53045" />
                                    ) : (
                                        <AlertCircle size={56} color="#ef4444" />
                                    )}
                                </div>
                                <h3 style={{ color: scanResult.isValid ? 'var(--success-500)' : 'var(--error-500)', marginBottom: '0.5rem' }}>
                                    {scanResult.type || 'Unrecognized QR'}
                                </h3>
                                <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>{scanResult.message}</p>

                                {scanResult.details && (
                                    <div style={{ background: 'var(--bg-tertiary, #f8fafc)', borderRadius: '8px', padding: '1rem', textAlign: 'left', marginBottom: '1.5rem', border: '1px solid var(--border-color)' }}>
                                        {/* M3 FIX: Coerce all values to string to prevent unexpected React rendering behavior */}
                                        {Object.entries(scanResult.details).map(([key, value]) => (
                                            <div key={key} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
                                                <span style={{ color: 'var(--text-muted)' }}>{key}:</span>
                                                <strong style={{ color: 'var(--text-primary)', textAlign: 'right' }}>{String(value ?? '')}</strong>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <button className="btn btn-secondary" style={{ width: '100%', marginBottom: '0.5rem' }} onClick={() => setScanResult(null)}>
                                    Scan Another
                                </button>
                            </div>
                        )}

                        <button className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }} onClick={() => setShowScanner(false)}>
                            Close Scanner
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default function ResidentPortal() {
    return (
        <ProtectedRoute>
            <ResidentPortalContent />
        </ProtectedRoute>
    )
}
