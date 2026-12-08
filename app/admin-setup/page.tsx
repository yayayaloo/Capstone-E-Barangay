'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PrivacyNotice } from '@/lib/types'

export default function AdminSetup() {
    const [email, setEmail] = useState('admin@ebarangay.com')
    const [password, setPassword] = useState('admin123')
    const [status, setStatus] = useState('')
    const [privacyNotice, setPrivacyNotice] = useState<PrivacyNotice | null>(null)
    const [privacyNoticeAcknowledged, setPrivacyNoticeAcknowledged] = useState(false)
    const [privacyConsentGiven, setPrivacyConsentGiven] = useState(false)

    useEffect(() => {
        const loadPrivacyNotice = async () => {
            const { data, error } = await supabase
                .from('privacy_notices')
                .select('*')
                .eq('is_current', true)
                .eq('is_published', true)
                .maybeSingle()

            if (error) {
                console.error('Failed to load the current privacy notice:', error)
                setStatus('The current Data Privacy Notice could not be loaded.')
                return
            }
            setPrivacyNotice(data as PrivacyNotice | null)
        }

        void loadPrivacyNotice()
    }, [])

    const handleCreateAdmin = async () => {
        if (!privacyNotice || !privacyNoticeAcknowledged) {
            setStatus('Read and acknowledge the current Data Privacy Notice before creating the account.')
            return
        }
        if (privacyNotice.consent_required && !privacyConsentGiven) {
            setStatus('The current notice requires consent for an identified purpose.')
            return
        }

        setStatus('Creating user...')
        
        // 1. Sign up the user
        const { data: authData, error: authError } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: 'System Administrator',
                    role: 'admin',
                    privacy_notice_version: privacyNotice.version,
                    privacy_notice_acknowledged: true,
                    privacy_consent_given: privacyNotice.consent_applicable ? privacyConsentGiven : null
                }
            }
        })

        if (authError) {
            setStatus(`Error creating user: ${authError.message}`)
            return
        }

        if (!authData.user) {
            setStatus('Error: User not returned after creation.')
            return
        }

        // Wait a brief moment for the database trigger to create the profile row
        setStatus('User created. Promoting to Admin...')
        await new Promise(resolve => setTimeout(resolve, 2000))

        // 2. Force the profile role to admin
        const { error: updateError } = await supabase
            .from('profiles')
            .update({ role: 'admin' })
            .eq('id', authData.user.id)

        if (updateError) {
            setStatus(`Created user, but failed to promote to Admin: ${updateError.message}`)
        } else {
            setStatus('SUCCESS! Admin account created. You can now login at /login')
        }
    }

    return (
        <div style={{ minHeight: '100vh', padding: '4rem', fontFamily: 'sans-serif', background: 'linear-gradient(135deg, #ffffff 0%, #eef6ff 38%, #dbeafe 68%, #ffffff 100%)' }}>
            <div style={{ maxWidth: '500px', margin: '0 auto' }}>
            <h2>Secret Admin Generator </h2>
            <p>This page will create a new admin account for you automatically.</p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '2rem' }}>
                <input 
                    type="text" 
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    style={{ padding: '0.5rem', background: '#222', color: 'white' }}
                />
                <input 
                    type="text" 
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    style={{ padding: '0.5rem', background: '#222', color: 'white' }}
                />
                {privacyNotice ? (
                    <section style={{ display: 'grid', gap: '0.75rem', padding: '1rem', border: '1px solid #d1d5db', borderRadius: '8px', background: '#fff', color: '#222' }}>
                        <strong>{privacyNotice.title} — Version {privacyNotice.version}</strong>
                        <details>
                            <summary style={{ cursor: 'pointer' }}>Read the full notice</summary>
                            <div style={{ maxHeight: '240px', overflowY: 'auto', paddingTop: '0.75rem', whiteSpace: 'pre-wrap', fontSize: '0.85rem' }}>
                                {privacyNotice.content}
                            </div>
                        </details>
                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                            <input
                                type="checkbox"
                                checked={privacyNoticeAcknowledged}
                                onChange={event => setPrivacyNoticeAcknowledged(event.target.checked)}
                            />
                            <span>I have read and understood the Data Privacy Notice.</span>
                        </label>
                        {privacyNotice.consent_applicable && (
                            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                                <input
                                    type="checkbox"
                                    checked={privacyConsentGiven}
                                    onChange={event => setPrivacyConsentGiven(event.target.checked)}
                                    required={privacyNotice.consent_required}
                                />
                                <span>
                                    I voluntarily consent to the processing of my personal information for the purposes where consent is the applicable lawful basis.
                                    {!privacyNotice.consent_required && ' Optional — declining will not prevent account creation.'}
                                </span>
                            </label>
                        )}
                    </section>
                ) : (
                    <p role="alert">{status || 'Loading the current Data Privacy Notice…'}</p>
                )}
                <button 
                    onClick={handleCreateAdmin}
                    style={{ padding: '1rem', background: '#b4233a', color: 'white', border: 'none', cursor: 'pointer' }}
                    disabled={!privacyNotice || !privacyNoticeAcknowledged || (privacyNotice.consent_required && !privacyConsentGiven)}
                >
                    Create Admin Account
                </button>
            </div>
            
            {status && (
                <div style={{ marginTop: '2rem', padding: '1rem', background: '#333', color: 'white', borderRadius: '8px' }}>
                    {status}
                </div>
            )}
            </div>
        </div>
    )
}
