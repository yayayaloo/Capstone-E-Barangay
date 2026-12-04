import { Suspense } from 'react'
import ResetPasswordContent from './ResetPasswordContent'

export default function ResetPasswordPage() {
    return (
        <Suspense fallback={
            <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #ffffff 0%, #eef6ff 38%, #dbeafe 68%, #ffffff 100%)' }}>
                <div style={{ textAlign: 'center', color: '#30365f', fontWeight: 600 }}>
                    <div style={{
                        width: '32px',
                        height: '32px',
                        border: '3px solid #dbeafe',
                        borderTopColor: '#b4233a',
                        borderRadius: '50%',
                        animation: 'spin 0.8s linear infinite',
                        margin: '0 auto 12px'
                    }} />
                    Loading Password Reset...
                </div>
            </div>
        }>
            <ResetPasswordContent />
        </Suspense>
    )
}
