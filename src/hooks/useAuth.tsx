import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, db, rpc } from '@/lib/api'
import type { Access, Profile } from '@/lib/types'

export type MfaFactor = { id: string; status: 'verified' | 'unverified'; friendly_name: string; created_at: string }
export type Session = {
  user: { id: string; email: string; must_change_password: boolean; created_at: string }
  aal: 'aal1' | 'aal2'
  factors: MfaFactor[]
}
type SessionResponse = { user: Session['user'] | null; aal: Session['aal'] | null; factors: MfaFactor[] }

type AuthCtx = {
  session: Session | null
  loading: boolean
  profile: Profile | null
  access: Access | null
  isStaff: boolean
  can: (perm: string) => boolean
  /** Sessiya, profil va huquqlarni serverdan qayta o‘qish (kirish/chiqishdan keyin) */
  refresh: () => Promise<void>
  /** global — barcha qurilmalardagi sessiyalarni yakunlash */
  signOut: (scope?: 'local' | 'global') => Promise<void>
}

const AuthContext = createContext<AuthCtx | null>(null)

export const sessionKey = ['session'] as const

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()

  const sessionQ = useQuery({
    queryKey: sessionKey,
    queryFn: async () => {
      const r = await api.get<SessionResponse>('/api/auth/session')
      return r.user ? ({ user: r.user, aal: r.aal ?? 'aal1', factors: r.factors } as Session) : null
    },
    staleTime: 60_000,
    retry: 1,
  })
  const session = sessionQ.data ?? null
  const uid = session?.user.id

  // Sessiya muddati tugasa (server 401 qaytarsa) — holatni yangilash
  useEffect(() => {
    const onUnauthorized = () => qc.invalidateQueries({ queryKey: sessionKey })
    window.addEventListener('ht:unauthorized', onUnauthorized)
    return () => window.removeEventListener('ht:unauthorized', onUnauthorized)
  }, [qc])

  const profileQ = useQuery({
    queryKey: ['profile', uid],
    enabled: Boolean(uid),
    queryFn: async () => {
      const { data, error } = await db.from('profiles').select('*').eq('auth_user_id', uid!).maybeSingle()
      if (error) throw error
      return data as Profile | null
    },
  })
  const accessQ = useQuery({
    queryKey: ['access', uid, session?.aal],
    enabled: Boolean(uid),
    queryFn: () => rpc<Access>('my_access'),
  })

  const value = useMemo<AuthCtx>(() => {
    const access = accessQ.data ?? null
    const perms = new Set(access?.permissions ?? [])
    return {
      session,
      loading: sessionQ.isLoading || (Boolean(uid) && (profileQ.isLoading || accessQ.isLoading)),
      profile: profileQ.data ?? null,
      access,
      isStaff: (access?.roles ?? []).some((r) => r !== 'student'),
      can: (p) => perms.has(p),
      refresh: async () => {
        await qc.invalidateQueries({ queryKey: sessionKey })
        await Promise.all([qc.invalidateQueries({ queryKey: ['profile'] }), qc.invalidateQueries({ queryKey: ['access'] })])
      },
      signOut: async (scope = 'local') => {
        await api.post('/api/auth/logout', { scope }).catch(() => undefined)
        qc.clear()
        await qc.invalidateQueries({ queryKey: sessionKey })
      },
    }
  }, [session, sessionQ.isLoading, uid, profileQ.data, profileQ.isLoading, accessQ.data, accessQ.isLoading, qc])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
