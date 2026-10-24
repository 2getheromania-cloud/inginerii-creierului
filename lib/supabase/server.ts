import { createServerClient, type CookieMethodsServer } from '@supabase/ssr'
import { cookies } from 'next/headers'

// Next.js 15+ makes cookies() async. @supabase/ssr accepts async cookie
// methods, so we await inside them and createClient() stays synchronous
// for every existing caller.
function cookieMethods(): CookieMethodsServer {
  return {
    async getAll() {
      const cookieStore = await cookies()
      return cookieStore.getAll()
    },
    async setAll(cookiesToSet) {
      try {
        const cookieStore = await cookies()
        cookiesToSet.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        )
      } catch {}
    },
  }
}

const SESSION_MAX_AGE = 60 * 60 * 24 * 30 // 30 days

export function createClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: cookieMethods(),
      cookieOptions: { maxAge: SESSION_MAX_AGE },
    }
  )
}

export function createServiceClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: cookieMethods() }
  )
}
