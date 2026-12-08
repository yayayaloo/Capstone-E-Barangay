'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { 
    Eye, EyeOff, Check, ArrowLeft, AlertCircle, CheckCircle, ChevronDown, ChevronUp,
    User, Plane, Accessibility, UserPlus, Heart, Briefcase, UserMinus, HandHeart, Baby, Zap, Users, BookX,
    Mail, ShieldCheck, ArrowRight
} from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { supabase } from '@/lib/supabase'
import { PrivacyNotice } from '@/lib/types'
import styles from './register.module.css'

const SLIDES = [
    {
        id: 0,
        sectionTitle: "MANDATE",
        description: "Barangay Gordon Heights is responsible for delivering essential services, maintaining peace and order, implementing local governance and facilitating citizen's participation.",
        features: [
            "Delivering essential community services",
            "Maintaining peace and public order",
            "Implementing transparent local governance",
            "Facilitating citizen's active participation"
        ]
    },
    {
        id: 1,
        sectionTitle: "VISION",
        description: "Peaceful barangay, God fearing, productive with self-reliance and with law abiding citizens.",
        features: [
            "Peaceful, secure, and orderly barangay",
            "God fearing and values-driven community",
            "Productive citizens with self-reliance",
            "Law abiding and empowered residents"
        ]
    },
    {
        id: 2,
        sectionTitle: "MISSION",
        description: "To translate the convention on the rights of every Filipino into local policies, sustainable programs and services, and support the survival, protection, development and participation of the people in community building through the provision of good education, health and other institution with special protection, information, communication by legislating ordinances, formulating strategies, enforcing and implementing the same.",
        features: [
            "Translate Filipino rights into local policies",
            "Sustainable community programs & services",
            "Support education, health & special protection",
            "Legislate ordinances & enforce strategies"
        ]
    },
    {
        id: 3,
        sectionTitle: "SERVICE PLEDGE",
        description: "Barangay Gordon Heights pledge and commit to deliver efficient and quality public service:",
        features: [
            "Serve with honesty and integrity",
            "Be polite and courteous at all times",
            "Demonstrate appropriate behavior and professionalism",
            "Be prompt and timely",
            "Provide adequate and reliable information",
            "Be available during office hours",
            "Provide feedback mechanism and respond to complaints",
            "Equal treatment to all"
        ]
    }
]

const SECTOR_OPTIONS = [
    { value: 'Solo Parent', icon: <User size={14} /> },
    { value: 'OFW', icon: <Plane size={14} /> },
    { value: 'PWD', icon: <Accessibility size={14} /> },
    { value: 'Senior Citizen', icon: <UserPlus size={14} /> },
    { value: 'LGBTQ+', icon: <Heart size={14} /> },
    { value: 'Employed', icon: <Briefcase size={14} /> },
    { value: 'Unemployed', icon: <UserMinus size={14} /> },
    { value: '4Ps Beneficiary', icon: <HandHeart size={14} /> },
    { value: 'Pregnant/Lactating', icon: <Baby size={14} /> },
    { value: 'Youth (15-30)', icon: <Zap size={14} /> },
    { value: 'Indigenous People', icon: <Users size={14} /> },
    { value: 'OSC', label: 'OSC (Out-of-School Children)', icon: <BookX size={14} /> },
    { value: 'OSY', label: 'OSY (Out-of-School Youth)', icon: <BookX size={14} /> },
    { value: 'OSA', label: 'OSA (Out-of-School Adult)', icon: <BookX size={14} /> },
]

function RegisterContent() {
    const [firstName, setFirstName] = useState('')
    const [middleName, setMiddleName] = useState('')
    const [lastName, setLastName] = useState('')
    const [suffix, setSuffix] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirmPassword, setShowConfirmPassword] = useState(false)
    const [address, setAddress] = useState('')
    const [phone, setPhone] = useState('')
    const [birthdate, setBirthdate] = useState('')
    const [gender, setGender] = useState<'Male' | 'Female' | ''>('')
    const [relationshipStatus, setRelationshipStatus] = useState('')
    const [sectors, setSectors] = useState<string[]>([])
    const [showSectors, setShowSectors] = useState(false)
    const [agreedToTerms, setAgreedToTerms] = useState(false)
    const [showTermsModal, setShowTermsModal] = useState(false)
    const [showPrivacyModal, setShowPrivacyModal] = useState(false)
    const [privacyNotice, setPrivacyNotice] = useState<PrivacyNotice | null>(null)
    const [privacyNoticeLoading, setPrivacyNoticeLoading] = useState(true)
    const [privacyNoticeError, setPrivacyNoticeError] = useState('')
    const [privacyNoticeAcknowledged, setPrivacyNoticeAcknowledged] = useState(false)
    const [privacyConsentGiven, setPrivacyConsentGiven] = useState(false)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const [success, setSuccess] = useState(false)

    // Left Carousel state
    const [activeSlide, setActiveSlide] = useState(0)
    const [isPaused, setIsPaused] = useState(false)

    const { signUp } = useAuth()
    const router = useRouter()
    const searchParams = useSearchParams()
    const rawRedirect = searchParams ? searchParams.get('redirect') : null
    const safeRedirect = (rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')) ? rawRedirect : null
    const redirectUrl = safeRedirect

    // Auto-advance slides
    useEffect(() => {
        if (isPaused) return
        const timer = setInterval(() => {
            setActiveSlide((prev) => (prev + 1) % SLIDES.length)
        }, 6000)
        return () => clearInterval(timer)
    }, [isPaused])

    useEffect(() => {
        let cancelled = false

        const loadPrivacyNotice = async () => {
            const { data, error: noticeError } = await supabase
                .from('privacy_notices')
                .select('*')
                .eq('is_current', true)
                .eq('is_published', true)
                .maybeSingle()

            if (cancelled) return
            if (noticeError) {
                console.error('Failed to load the current privacy notice:', noticeError)
                const schemaMissing = noticeError.code === 'PGRST205' || noticeError.code === '42P01'
                setPrivacyNoticeError(schemaMissing
                    ? 'Registration is temporarily unavailable because the privacy notice database has not been configured. Please contact the barangay administrator.'
                    : 'The Data Privacy Notice could not be loaded. Please try again later.')
            } else if (!data) {
                setPrivacyNoticeError('Registration is temporarily unavailable because no current Data Privacy Notice has been published.')
            } else {
                setPrivacyNotice(data as PrivacyNotice)
            }
            setPrivacyNoticeLoading(false)
        }

        void loadPrivacyNotice()
        return () => {
            cancelled = true
        }
    }, [])

    // Password criteria validations
    const hasMinLength = password.length >= 8
    const hasUppercase = /[A-Z]/.test(password)
    const hasLowercase = /[a-z]/.test(password)
    const hasNumber = /\d/.test(password)
    const hasSpecial = /[@$!%*#?&]/.test(password)
    const allCriteriaMet = hasMinLength && hasUppercase && hasLowercase && hasNumber && hasSpecial

    const handleSectorToggle = (val: string) => {
        setSectors(prev => 
            prev.includes(val) ? prev.filter(s => s !== val) : [...prev, val]
        )
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')

        if (password !== confirmPassword) {
            setError('Passwords do not match.')
            return
        }

        if (!allCriteriaMet) {
            setError('Please fulfill all password security requirements.')
            return
        }

        const cleanedPhone = phone.replace(/[\s-]/g, '')
        const phoneRegex = /^(09|\+639)\d{9}$/
        if (!phoneRegex.test(cleanedPhone)) {
            setError('Please enter a valid Philippine mobile number (e.g., 09171234567).')
            return
        }

        if (!birthdate) {
            setError('Please enter your birthdate.')
            return
        }
        const birthDateObj = new Date(birthdate)
        const today = new Date()
        if (birthDateObj >= today) {
            setError('Birthdate cannot be in the future.')
            return
        }
        let age = today.getFullYear() - birthDateObj.getFullYear()
        const m = today.getMonth() - birthDateObj.getMonth()
        if (m < 0 || (m === 0 && today.getDate() < birthDateObj.getDate())) {
            age--
        }
        if (age < 15) {
            setError('You must be at least 15 years old to register.')
            return
        }

        if (!gender) {
            setError('Please select your gender.')
            return
        }

        if (!relationshipStatus) {
            setError('Please select your relationship status.')
            return
        }

        if (!agreedToTerms) {
            setError('Please agree to the Terms and Conditions.')
            return
        }

        if (!privacyNotice || privacyNoticeLoading || privacyNoticeError) {
            setError(privacyNoticeError || 'The current Data Privacy Notice is still loading. Please wait and try again.')
            return
        }

        if (!privacyNoticeAcknowledged) {
            setError('Please acknowledge that you have read and understood the Data Privacy Notice.')
            return
        }

        if (privacyNotice.consent_required && !privacyConsentGiven) {
            setError('Please provide the required consent to continue.')
            return
        }

        setLoading(true)

        // Prevent duplicate accounts
        try {
            const { data: emailExists, error: checkError } = await supabase.rpc('check_email_exists', { p_email: email })
            if (!checkError && emailExists) {
                setError('This email address is already registered. Please use a different email or log in.')
                setLoading(false)
                return
            }
        } catch (e) {
            console.warn('Email check error:', e)
        }

        const fullName = `${firstName}${middleName ? ' ' + middleName : ''} ${lastName}${suffix ? ' ' + suffix : ''}`.trim()

        const { error: signUpError } = await signUp(email, password, {
            fullName,
            firstName,
            middleName: middleName || undefined,
            lastName,
            suffix: suffix || undefined,
            gender: gender as 'Male' | 'Female',
            relationshipStatus,
            address: address || undefined,
            phone: phone || undefined,
            birthdate: birthdate || undefined,
            sectors: sectors,
            privacyNoticeVersion: privacyNotice.version,
            privacyNoticeAcknowledged: true,
            privacyConsentGiven: privacyNotice.consent_applicable ? privacyConsentGiven : null
        }, `${window.location.origin}/auth/confirm`)

        if (signUpError) {
            setError(signUpError)
            setLoading(false)
            return
        }

        setSuccess(true)
        setLoading(false)
    }

    if (success) {
        return (
            <div className={styles.pageWrapper}>
                <div className={styles.bgBlob1} />
                <div className={styles.bgBlob2} />

                <div className={styles.slidingCard} style={{ maxWidth: '680px', height: 'auto', padding: '3rem 2.25rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#eff6ff', color: '#b4233a', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem', boxShadow: '0 4px 12px rgba(180, 35, 58, 0.15)' }}>
                        <CheckCircle size={36} />
                    </div>
                    <h2 style={{ fontSize: '1.5rem', color: '#111827', fontWeight: 800, marginBottom: '0.4rem', fontFamily: 'var(--font-poppins, sans-serif)' }}>Registration Successful!</h2>
                    <p style={{ color: '#4b5563', fontSize: '0.92rem', maxWidth: '480px', lineHeight: 1.55, marginBottom: '1.75rem' }}>
                        Your citizen account has been created. Follow the 2 steps below to activate and verify your resident access:
                    </p>

                    {/* Step-by-Step Verification Journey */}
                    <div style={{ width: '100%', maxWidth: '520px', display: 'flex', flexDirection: 'column', gap: '0.9rem', marginBottom: '2rem', textAlign: 'left' }}>
                        {/* Step 1 */}
                        <div style={{ display: 'flex', gap: '0.9rem', background: '#f8fafc', padding: '1rem 1.15rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                            <div style={{ width: '32px', height: '32px', minWidth: '32px', borderRadius: '50%', background: '#dbeafe', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.85rem' }}>
                                1
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                                    <Mail size={15} style={{ color: '#2563eb' }} />
                                    <strong style={{ fontSize: '0.9rem', color: '#1e293b' }}>Confirm Your Email</strong>
                                </div>
                                <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0, lineHeight: 1.45 }}>
                                    We sent a verification link to <strong style={{ color: '#1e293b' }}>{email}</strong>. Open your email inbox and click the link to activate your login.
                                </p>
                            </div>
                        </div>

                        {/* Step 2 */}
                        <div style={{ display: 'flex', gap: '0.9rem', background: '#eff6ff', padding: '1rem 1.15rem', borderRadius: '12px', border: '1px solid #bfdbfe' }}>
                            <div style={{ width: '32px', height: '32px', minWidth: '32px', borderRadius: '50%', background: '#b4233a', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.85rem' }}>
                                2
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                                    <ShieldCheck size={16} style={{ color: '#b4233a' }} />
                                    <strong style={{ fontSize: '0.9rem', color: '#30365f' }}>Sign In & Verify Resident Status</strong>
                                </div>
                                <p style={{ fontSize: '0.82rem', color: '#93243a', margin: 0, lineHeight: 1.45 }}>
                                    Sign in to your resident dashboard and submit your verification details (Valid ID / Proof of Residency) to obtain your official Barangay Resident ID and unlock document requests.
                                </p>
                            </div>
                        </div>
                    </div>

                    <Link 
                        href={`/login?registered=true&email=${encodeURIComponent(email)}${redirectUrl ? `&redirect=${encodeURIComponent(redirectUrl)}` : ''}`} 
                        className={styles.createButton} 
                        style={{ textDecoration: 'none', maxWidth: '320px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                    >
                        <span>Proceed to Sign In & Verify</span>
                        <ArrowRight size={16} />
                    </Link>
                </div>
            </div>
        )
    }

    return (
        <div className={styles.pageWrapper}>
            <div className={styles.bgBlob1} />
            <div className={styles.bgBlob2} />

            <div className={styles.slidingCard}>
                {/* ------------------------------------------------------------- */}
                {/* LEFT PANEL: Navy and red brand panel */}
                {/* ------------------------------------------------------------- */}
                <div 
                    className={styles.showcasePanel}
                    onMouseEnter={() => setIsPaused(true)}
                    onMouseLeave={() => setIsPaused(false)}
                >
                    <div className={styles.showcaseTop}>
                        {/* Branding Header */}
                        <div className={styles.brandingHeader}>
                            <div className={styles.logoRing}>
                                <Image 
                                    src="/logo.png" 
                                    alt="Barangay Gordon Heights Logo" 
                                    width={50} 
                                    height={50}
                                    priority
                                    style={{ objectFit: 'contain' }}
                                />
                            </div>
                            <div className={styles.brandTitles}>
                                <h2 className={styles.brandName}>Barangay Gordon Heights</h2>
                                <span className={styles.brandCity}>OLONGAPO CITY</span>
                            </div>
                        </div>

                        {/* Carousel Slides Container with Unified Text Box */}
                        <div className={styles.carouselViewport}>
                            {SLIDES.map((slide, index) => (
                                <div 
                                    key={slide.id} 
                                    className={`${styles.slideContent} ${index === activeSlide ? styles.activeSlide : ''}`}
                                    aria-hidden={index !== activeSlide}
                                >
                                    {/* Single Unified Modern Card/Text Box */}
                                    <div className={styles.unifiedBox}>
                                        <div className={styles.sectionHeaderRow}>
                                            <span className={styles.sectionTag}>{slide.sectionTitle}</span>
                                        </div>
                                        
                                        <p className={styles.sectionDescription}>
                                            {slide.description}
                                        </p>

                                        <div className={styles.boxDivider} />

                                        {/* Neatly Aligned 2-Column Feature Grid */}
                                        <ul className={styles.featureGrid}>
                                            {slide.features.map((feature, fIdx) => (
                                                <li key={fIdx} className={styles.featureItem}>
                                                    <div className={styles.checkBadge}>
                                                        <Check size={11} strokeWidth={3} />
                                                    </div>
                                                    <span>{feature}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Bottom Indicators & Waves */}
                    <div className={styles.showcaseBottom}>
                        <div className={styles.indicatorContainer} role="tablist">
                            {SLIDES.map((slide, idx) => (
                                <button
                                    key={slide.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={idx === activeSlide}
                                    aria-label={`Go to ${slide.sectionTitle}`}
                                    className={`${styles.indicatorDot} ${idx === activeSlide ? styles.activeDot : ''}`}
                                    onClick={() => setActiveSlide(idx)}
                                />
                            ))}
                        </div>
                        <span className={styles.slideCounter}>
                            {SLIDES[activeSlide].sectionTitle}
                        </span>
                    </div>

                    {/* Decorative Bottom Wave */}
                    <div className={styles.bottomWaveGraphic}>
                        <svg 
                            className={styles.bottomWaveSvg} 
                            viewBox="0 0 500 120" 
                            preserveAspectRatio="none"
                            fill="none" 
                            xmlns="http://www.w3.org/2000/svg"
                        >
                            <path 
                                d="M0,80 C150,120 320,30 500,75 L500,120 L0,120 Z" 
                                fill="rgba(197, 48, 69, 0.12)" 
                            />
                            <path 
                                d="M0,50 C130,15 300,105 500,40 L500,120 L0,120 Z" 
                                fill="rgba(180, 35, 58, 0.18)" 
                            />
                            <path 
                                d="M0,70 C160,35 340,110 500,60 L500,120 L0,120 Z" 
                                fill="rgba(48, 54, 95, 0.22)" 
                            />
                        </svg>
                    </div>
                </div>

                {/* ------------------------------------------------------------- */}
                {/* RIGHT PANEL: Structured Scrollable Registration Form          */}
                {/* ------------------------------------------------------------- */}
                <div className={styles.formPanel}>
                    {/* Top Row: Back to Home */}
                    <div className={styles.formTopRow}>
                        <Link href="/" className={styles.backButton}>
                            <ArrowLeft size={15} />
                            <span>Back to Home</span>
                        </Link>
                    </div>

                    {/* Scrollable Form Content */}
                    <div className={styles.scrollableFormArea}>
                        {/* Header */}
                        <div className={styles.formHeader}>
                            <div className={styles.formLogoBadge}>
                                <Image 
                                    src="/logo.png" 
                                    alt="Barangay Logo" 
                                    width={56} 
                                    height={56}
                                    priority
                                    style={{ objectFit: 'contain' }}
                                />
                            </div>
                            <h1 className={styles.formTitle}>Create Account</h1>
                            <div className={styles.formSubtitle}>Join the E-Barangay system</div>
                        </div>

                        {/* Error Alert */}
                        {error && (
                            <div className={`${styles.alertBox} ${styles.alertError}`} role="alert" style={{ marginBottom: '1rem' }}>
                                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                                <span>{error}</span>
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className={styles.form}>
                            {/* Row 1: First Name & Middle Name */}
                            <div className={styles.fieldRow}>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="firstName">First Name *</label>
                                    <input
                                        id="firstName"
                                        type="text"
                                        className={styles.inputField}
                                        value={firstName}
                                        onChange={(e) => setFirstName(e.target.value)}
                                        placeholder="Juan"
                                        required
                                        disabled={loading}
                                    />
                                </div>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="middleName">Middle Name</label>
                                    <input
                                        id="middleName"
                                        type="text"
                                        className={styles.inputField}
                                        value={middleName}
                                        onChange={(e) => setMiddleName(e.target.value)}
                                        placeholder="Luna"
                                        disabled={loading}
                                    />
                                </div>
                            </div>

                            {/* Row 2: Last Name & Suffix */}
                            <div className={styles.fieldRow}>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="lastName">Last Name *</label>
                                    <input
                                        id="lastName"
                                        type="text"
                                        className={styles.inputField}
                                        value={lastName}
                                        onChange={(e) => setLastName(e.target.value)}
                                        placeholder="Dela Cruz"
                                        required
                                        disabled={loading}
                                    />
                                </div>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="suffix">Suffix</label>
                                    <select
                                        id="suffix"
                                        className={styles.selectField}
                                        value={suffix}
                                        onChange={(e) => setSuffix(e.target.value)}
                                        disabled={loading}
                                    >
                                        <option value="">None</option>
                                        <option value="Jr.">Jr.</option>
                                        <option value="Sr.">Sr.</option>
                                        <option value="II">II</option>
                                        <option value="III">III</option>
                                        <option value="IV">IV</option>
                                        <option value="V">V</option>
                                    </select>
                                </div>
                            </div>

                            {/* Row 3: Email Address */}
                            <div className={styles.inputGroup}>
                                <label htmlFor="email">Email Address *</label>
                                <input
                                    id="email"
                                    type="email"
                                    className={styles.inputField}
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    required
                                    disabled={loading}
                                    autoComplete="username"
                                />
                            </div>

                            {/* Row 4: Password & Confirm Password */}
                            <div className={styles.fieldRow}>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="password">Password *</label>
                                    <div className={styles.passwordInputWrapper}>
                                        <input
                                            id="password"
                                            type={showPassword ? 'text' : 'password'}
                                            className={styles.inputField}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="••••••••"
                                            required
                                            disabled={loading}
                                            autoComplete="new-password"
                                        />
                                        <button
                                            type="button"
                                            className={styles.passwordToggle}
                                            onClick={() => setShowPassword(!showPassword)}
                                            tabIndex={-1}
                                        >
                                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>

                                <div className={styles.inputGroup}>
                                    <label htmlFor="confirmPassword">Confirm Password *</label>
                                    <div className={styles.passwordInputWrapper}>
                                        <input
                                            id="confirmPassword"
                                            type={showConfirmPassword ? 'text' : 'password'}
                                            className={styles.inputField}
                                            value={confirmPassword}
                                            onChange={(e) => setConfirmPassword(e.target.value)}
                                            placeholder="••••••••"
                                            required
                                            disabled={loading}
                                            autoComplete="new-password"
                                        />
                                        <button
                                            type="button"
                                            className={styles.passwordToggle}
                                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                            tabIndex={-1}
                                        >
                                            {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Password Requirements Box */}
                            <div className={styles.passwordValidationBox}>
                                <div className={`${styles.ruleItem} ${hasMinLength ? styles.valid : ''}`}>
                                    <div className={styles.ruleIcon}>{hasMinLength ? <Check size={12} strokeWidth={3} /> : '•'}</div>
                                    <span>At least 8 characters</span>
                                </div>
                                <div className={`${styles.ruleItem} ${hasUppercase ? styles.valid : ''}`}>
                                    <div className={styles.ruleIcon}>{hasUppercase ? <Check size={12} strokeWidth={3} /> : '•'}</div>
                                    <span>Uppercase letter</span>
                                </div>
                                <div className={`${styles.ruleItem} ${hasLowercase ? styles.valid : ''}`}>
                                    <div className={styles.ruleIcon}>{hasLowercase ? <Check size={12} strokeWidth={3} /> : '•'}</div>
                                    <span>Lowercase letter</span>
                                </div>
                                <div className={`${styles.ruleItem} ${hasNumber ? styles.valid : ''}`}>
                                    <div className={styles.ruleIcon}>{hasNumber ? <Check size={12} strokeWidth={3} /> : '•'}</div>
                                    <span>Number</span>
                                </div>
                                <div className={`${styles.ruleItem} ${hasSpecial ? styles.valid : ''}`}>
                                    <div className={styles.ruleIcon}>{hasSpecial ? <Check size={12} strokeWidth={3} /> : '•'}</div>
                                    <span>Special character (@$!%*#?&)</span>
                                </div>
                            </div>

                            {/* Row 5: Full Home Address */}
                            <div className={styles.inputGroup}>
                                <label htmlFor="address">Full Home Address *</label>
                                <input
                                    id="address"
                                    type="text"
                                    className={styles.inputField}
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    placeholder="Street, Blk/Lot, Gordon Heights, Olongapo City"
                                    required
                                    disabled={loading}
                                />
                            </div>

                            {/* Row 6: Phone Number & Birthdate */}
                            <div className={styles.fieldRow}>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="phone">Phone Number *</label>
                                    <input
                                        id="phone"
                                        type="tel"
                                        className={styles.inputField}
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="09XX XXX XXXX"
                                        required
                                        disabled={loading}
                                    />
                                </div>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="birthdate">Birthdate *</label>
                                    <input
                                        id="birthdate"
                                        type="date"
                                        className={styles.inputField}
                                        value={birthdate}
                                        onChange={(e) => setBirthdate(e.target.value)}
                                        required
                                        disabled={loading}
                                    />
                                </div>
                            </div>

                            {/* Row 7: Gender & Relationship Status */}
                            <div className={styles.fieldRow}>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="gender">Gender *</label>
                                    <select
                                        id="gender"
                                        className={styles.selectField}
                                        value={gender}
                                        onChange={(e) => setGender(e.target.value as any)}
                                        required
                                        disabled={loading}
                                    >
                                        <option value="">Select Gender</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                    </select>
                                </div>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="relationshipStatus">Relationship Status *</label>
                                    <select
                                        id="relationshipStatus"
                                        className={styles.selectField}
                                        value={relationshipStatus}
                                        onChange={(e) => setRelationshipStatus(e.target.value)}
                                        required
                                        disabled={loading}
                                    >
                                        <option value="">Select Status</option>
                                        <option value="Single">Single</option>
                                        <option value="Married">Married</option>
                                        <option value="Widowed">Widowed</option>
                                        <option value="Separated">Separated</option>
                                        <option value="Divorced">Divorced</option>
                                    </select>
                                </div>
                            </div>

                            {/* Row 8: Sectoral Classification (Optional) */}
                            <div className={styles.sectorAccordion}>
                                <button
                                    type="button"
                                    className={styles.sectorHeader}
                                    onClick={() => setShowSectors(!showSectors)}
                                >
                                    <span>Sectoral Classification (Optional) {sectors.length > 0 && `(${sectors.length} selected)`}</span>
                                    {showSectors ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                </button>
                                {showSectors && (
                                    <div className={styles.sectorChipsGrid}>
                                        {SECTOR_OPTIONS.map((opt) => {
                                            const isSelected = sectors.includes(opt.value)
                                            return (
                                                <div
                                                    key={opt.value}
                                                    className={`${styles.sectorChip} ${isSelected ? styles.activeChip : ''}`}
                                                    onClick={() => handleSectorToggle(opt.value)}
                                                >
                                                    <span>{opt.icon}</span>
                                                    <span>{opt.label || opt.value}</span>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>

                            <section className={styles.privacyNoticeCard} aria-labelledby="registrationPrivacyHeading">
                                <div className={styles.privacyNoticeHeader}>
                                    <ShieldCheck size={20} aria-hidden="true" />
                                    <div>
                                        <h2 id="registrationPrivacyHeading">Data Privacy Notice</h2>
                                        <p>{privacyNotice ? `Version ${privacyNotice.version}` : 'Required before registration'}</p>
                                    </div>
                                    <button
                                        type="button"
                                        className={styles.modalLink}
                                        onClick={() => setShowPrivacyModal(true)}
                                        disabled={!privacyNotice}
                                    >
                                        Read notice
                                    </button>
                                </div>
                                {privacyNoticeLoading ? (
                                    <p className={styles.privacyNoticeStatus}>Loading the current privacy notice…</p>
                                ) : privacyNotice ? (
                                    <p className={styles.privacyNoticeSummary}>
                                        Review how the barangay collects, uses, protects, and retains your information under the Data Privacy Act of 2012 (RA 10173).
                                    </p>
                                ) : (
                                    <p className={styles.privacyNoticeError} role="alert">
                                        {privacyNoticeError}
                                    </p>
                                )}

                                <label className={styles.privacyCheckboxRow} htmlFor="privacyNoticeAcknowledged">
                                    <input
                                        id="privacyNoticeAcknowledged"
                                        type="checkbox"
                                        checked={privacyNoticeAcknowledged}
                                        onChange={event => setPrivacyNoticeAcknowledged(event.target.checked)}
                                        required
                                        disabled={loading || !privacyNotice}
                                    />
                                    <span>I have read and understood the Data Privacy Notice.</span>
                                </label>

                                {privacyNotice?.consent_applicable && (
                                    <label className={styles.privacyCheckboxRow} htmlFor="privacyConsentGiven">
                                        <input
                                            id="privacyConsentGiven"
                                            type="checkbox"
                                            checked={privacyConsentGiven}
                                            onChange={event => setPrivacyConsentGiven(event.target.checked)}
                                            required={privacyNotice.consent_required}
                                            disabled={loading}
                                        />
                                        <span>
                                            I voluntarily consent to the processing of my personal information for the purposes where consent is the applicable lawful basis.
                                            {!privacyNotice.consent_required && <strong> Optional — declining will not prevent registration.</strong>}
                                        </span>
                                    </label>
                                )}
                            </section>

                            {/* Terms and Conditions Agreement */}
                            <div className={styles.termsRow}>
                                <input
                                    id="terms"
                                    type="checkbox"
                                    checked={agreedToTerms}
                                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                                    required
                                />
                                <label htmlFor="terms">
                                    I have read and agree to the <button type="button" onClick={() => setShowTermsModal(true)} className={styles.modalLink}>Terms and Conditions</button>.
                                </label>
                            </div>

                            {/* Submit Button */}
                            <button
                                type="submit"
                                className={styles.createButton}
                                disabled={loading || privacyNoticeLoading || !privacyNotice}
                            >
                                {loading ? (
                                    <>
                                        <span className={styles.spinnerIcon} />
                                        <span>Creating Account...</span>
                                    </>
                                ) : (
                                    'Create Account'
                                )}
                            </button>
                        </form>
                    </div>

                    {/* Bottom Registration Footer */}
                    <div className={styles.formDivider} />
                    <div className={styles.formFooter}>
                        <p className={styles.footerText}>
                            Already have an account?
                            <Link 
                                href={redirectUrl ? `/login?redirect=${encodeURIComponent(redirectUrl)}` : "/login"} 
                                className={styles.signinLink}
                            >
                                Sign in
                            </Link>
                        </p>
                    </div>
                </div>
            </div>

            {/* Terms Modal */}
            {showTermsModal && (
                <div className={styles.modalOverlay} onClick={() => setShowTermsModal(false)}>
                    <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
                        <div className={styles.modalHeader}>
                            <h3>Terms and Conditions</h3>
                            <button type="button" onClick={() => setShowTermsModal(false)} className={styles.closeButton}>&times;</button>
                        </div>
                        <div className={styles.modalBody}>
                            <p>These Terms and Conditions represent a binding agreement with Barangay Gordon Heights E-Barangay portal. By creating an account, you agree to:</p>
                            <ul>
                                <li>Provide accurate and truthful information during registration.</li>
                                <li>Use the portal services solely for legitimate barangay requests and transactions.</li>
                                <li>Maintain confidentiality of your login credentials.</li>
                                <li>Comply with local ordinances and national laws.</li>
                            </ul>
                            <h4>1. Acceptance of Terms</h4>
                            <p>By accessing or using E-Barangay, you agree to be bound by these terms. If you do not agree, please do not use our services.</p>
                            <h4>2. Account Responsibility</h4>
                            <p>You are responsible for all activities that occur under your account.</p>
                        </div>
                    </div>
                </div>
            )}

            {/* Privacy Modal */}
            {showPrivacyModal && (
                <div className={styles.modalOverlay} onClick={() => setShowPrivacyModal(false)}>
                    <div className={`${styles.modalContent} ${styles.privacyModalContent}`} onClick={e => e.stopPropagation()}>
                        <div className={styles.modalHeader}>
                            <h3>{privacyNotice?.title || 'Data Privacy Notice'}</h3>
                            <button type="button" onClick={() => setShowPrivacyModal(false)} className={styles.closeButton}>&times;</button>
                        </div>
                        <div className={styles.modalBody} style={{ whiteSpace: 'pre-wrap' }}>
                            {privacyNotice?.content || privacyNoticeError || 'The current Data Privacy Notice is unavailable.'}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default function RegisterPage() {
    return (
        <Suspense fallback={
            <div className={styles.pageWrapper}>
                <div className={styles.slidingCard} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span className={styles.spinnerIcon} style={{ borderColor: 'rgba(180, 35, 58, 0.2)', borderTopColor: '#b4233a', width: '2rem', height: '2rem' }} />
                </div>
            </div>
        }>
            <RegisterContent />
        </Suspense>
    )
}
