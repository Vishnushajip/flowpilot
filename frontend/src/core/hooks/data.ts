import { useQuery, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../services/api'
import type { Me } from '../types/models'
import { toast } from '@/stores/ui'
export function useData<T>(path: string, interval = 0) {
  return useQuery({
    queryKey: [path.split(/[/?]/)[0], path],
    queryFn: ({ signal }) => api<T>(path, 'GET', undefined, signal),
    enabled: !!path,
    refetchInterval: interval || false,
  })
}
export function useMe() {
  return useData<Me>('auth/me', 60000)
}
export function useSearch() {
  const [text, setText] = useState(''),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(1)
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(text.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [text])
  return {
    text,
    setText,
    query,
    page,
    setPage,
    suffix: '?page=' + page + '&q=' + encodeURIComponent(query),
  }
}
export function useOptimistic<T, V>(
  key: QueryKey,
  perform: (variables: V) => Promise<unknown>,
  update: (old: T, v: V) => T,
  success: string,
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: perform,
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: key })
      const before = client.getQueryData<T>(key)
      if (before) client.setQueryData(key, update(before, v))
      return { before }
    },
    onError: (e, _, context) => {
      if (context?.before) client.setQueryData(key, context.before)
      toast(e.message, true)
    },
    onSuccess: () => toast(success),
    onSettled: () => client.invalidateQueries({ queryKey: [key[0]] }),
  })
}
