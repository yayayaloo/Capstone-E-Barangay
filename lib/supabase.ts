import { createBrowserClient } from '@supabase/ssr'

let _supabase: ReturnType<typeof createBrowserClient> | null = null

export function getSupabaseConfigError() {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        return 'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, then restart the dev server.'
    }

    return null
}

export function getSupabase() {
    if (_supabase) return _supabase

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (getSupabaseConfigError()) {
        if (typeof window === 'undefined') {
            console.warn('BUILD-TIME WARNING: Supabase environment variables are missing. Using placeholders for static generation.')
        } else {
            console.error('RUNTIME ERROR: Supabase environment variables are missing! The application will not function.')
        }
    }

    _supabase = createBrowserClient(
        url || 'https://placeholder.supabase.co',
        key || 'placeholder_key',
        {
            auth: {
                lock: async (_name: string, _acquireTimeout: number, fn: () => Promise<any>) => {
                    return await fn()
                }
            }
        }
    )
    return _supabase
}

export const supabase = getSupabase()
