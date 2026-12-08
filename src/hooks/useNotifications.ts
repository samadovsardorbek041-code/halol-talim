import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { db } from '@/lib/api'
import type { Notification } from '@/lib/types'
import { useAuth } from './useAuth'

/** Bildirishnomalar markazi */
export function useNotifications() {
  const { session } = useAuth()
  const qc = useQueryClient()
  const uid = session?.user.id

  const q = useQuery({
    queryKey: ['notifications', uid],
    enabled: Boolean(uid),
    // Yangi bildirishnomalar har 30 soniyada tekshiriladi (oyna ochiq bo‘lsa)
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const { data, error } = await db.from('notifications').select('*').order('created_at', { ascending: false }).limit(100)
      if (error) throw error
      return (data ?? []) as Notification[]
    },
  })

  const markRead = useMutation({
    mutationFn: async (ids: string[] | 'all') => {
      let query = db.from('notifications').update({ is_read: true })
      query = ids === 'all' ? query.eq('is_read', false) : query.in('id', ids)
      const { error } = await query
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications', uid] }),
  })

  const removeRead = useMutation({
    mutationFn: async () => {
      const { error } = await db.from('notifications').delete().eq('is_read', true)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications', uid] }),
  })

  const items = q.data ?? []
  return { items, unread: items.filter((n) => !n.is_read).length, isLoading: q.isLoading, markRead, removeRead }
}
