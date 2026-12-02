import { useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import { buildLayout, toSaveRows } from '@/lib/dashboard-layout'
import type { Layout } from '@/lib/dashboard-layout'
import type {
  DashboardWidgetCatalogRow,
  DashboardWidgetRow,
  SavedLayoutRow,
} from '@/lib/widgets'

// wpa.dashboard_widget_catalog, wpa.dashboard_widgets and books.can_read() ship
// in 20261202120000_dashboard_schema.sql but are not in database.types.ts yet
// (that file is regenerated from the live project after the migration applies),
// so this one client reference is untyped. Every result is cast to a
// hand-written row type before it is used.
const dashboardDb = supabase as unknown as SupabaseClient

export function useWidgetCatalog() {
  return useQuery<DashboardWidgetCatalogRow[]>({
    queryKey: queryKeys.dashboard.catalog(),
    queryFn: async () => {
      // The catalog has no position column, so widget_key is the stable order
      // buildLayout uses to break ties.
      const { data, error } = await dashboardDb
        .from('dashboard_widget_catalog')
        .select('*')
        .order('widget_key', { ascending: true })
      if (error) throw error
      return (data as DashboardWidgetCatalogRow[] | null) ?? []
    },
  })
}

export function useSavedLayout() {
  return useQuery<SavedLayoutRow[]>({
    queryKey: queryKeys.dashboard.layout(),
    queryFn: async () => {
      // Own-row row security (user_id = auth.uid()) scopes this to the signed-in
      // user, so the client never sends user_id.
      const { data, error } = await dashboardDb.from('dashboard_widgets').select('*')
      if (error) throw error
      return (data as DashboardWidgetRow[] | null) ?? []
    },
  })
}

export function useCanReadBooks() {
  return useQuery<boolean>({
    queryKey: queryKeys.dashboard.canReadBooks(),
    queryFn: async () => {
      // The typed client only accepts schema 'wpa', so books goes through the
      // untyped reference above. This is the narrow way to reach books.can_read().
      const { data, error } = await dashboardDb.schema('books').rpc('can_read')
      // A failed check must hide the money cards, never show them as $0.
      if (error) return false
      return data === true
    },
  })
}

export function useSaveLayout() {
  const queryClient = useQueryClient()
  const layoutKey = queryKeys.dashboard.layout()

  return useMutation<SavedLayoutRow[], Error, Layout, { previous?: SavedLayoutRow[] }>({
    mutationFn: async (layout) => {
      const rows = toSaveRows(layout)
      if (rows.length === 0) return rows
      // user_id comes from the column default auth.uid().
      const { error } = await dashboardDb
        .from('dashboard_widgets')
        .upsert(rows, { onConflict: 'user_id,widget_key' })
      if (error) throw error
      return rows
    },
    onMutate: async (layout) => {
      await queryClient.cancelQueries({ queryKey: layoutKey })
      const previous = queryClient.getQueryData<SavedLayoutRow[]>(layoutKey)
      queryClient.setQueryData(layoutKey, toSaveRows(layout))
      return { previous }
    },
    onError: (_error, _layout, context) => {
      // The save failed, so the board must not keep the unsaved order: put the
      // last known rows back.
      if (context?.previous) queryClient.setQueryData(layoutKey, context.previous)
    },
    onSettled: () => {
      // Re-read the rows the database actually holds.
      queryClient.invalidateQueries({ queryKey: layoutKey })
    },
    retry: false,
  })
}

// The board as the page renders it: the catalog, the user's saved rows and the
// books check combined by buildLayout. While the queries load, the layout is
// built from empty data, which is the default board with no money cards.
export function useDashboardLayout(): {
  layout: Layout
  isLoading: boolean
  error: Error | null
} {
  const catalog = useWidgetCatalog()
  const saved = useSavedLayout()
  const canReadBooks = useCanReadBooks()

  const layout = useMemo(
    () => buildLayout(catalog.data ?? [], saved.data ?? [], canReadBooks.data === true),
    [catalog.data, saved.data, canReadBooks.data],
  )

  return {
    layout,
    isLoading: catalog.isLoading || saved.isLoading || canReadBooks.isLoading,
    error: catalog.error ?? saved.error ?? canReadBooks.error ?? null,
  }
}
