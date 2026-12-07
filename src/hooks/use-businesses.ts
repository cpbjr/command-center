import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys, businessCacheRoots } from '@/lib/query-keys'
import { isPendingAudit } from '@/lib/audit'
import type { LifecycleStage } from '@/lib/lifecycle'
import type { LeadSource } from '@/lib/lead-source'

// est_monthly_value lives on wpa_businesses but is not in database.types.ts or
// the businesses view yet, so the two value hooks read the base table through
// an untyped client and cast the one column they ask for.
const baseDb = supabase as unknown as SupabaseClient

// Business rows are read under all of these keys (Leads page + Discovery page),
// so every business mutation must invalidate the full set.
function invalidateBusinessCaches(queryClient: QueryClient) {
  for (const key of businessCacheRoots) {
    queryClient.invalidateQueries({ queryKey: key })
  }
}

/**
 * `wpa_businesses_with_score` is a stored view that predates the `summary`
 * column, so it does not expose it. Read summary from the base table for the
 * rows in hand and merge it in. No SQL, no view change.
 */
async function attachSummaries(rows: Business[]): Promise<Business[]> {
  if (rows.length === 0) return rows

  const ids = rows.map((row) => row.id)
  const { data, error } = await supabase
    .from('wpa_businesses')
    .select('id, summary')
    .in('id', ids)

  if (error) throw error

  const byId = new Map((data ?? []).map((row) => [row.id, row.summary]))
  return rows.map((row) => ({ ...row, summary: byId.get(row.id) ?? null }))
}

export interface Business {
  id: string
  name: string
  address: string
  phone: string
  website_url: string
  gbp_categories: string[]
  // Stored GBP display name; the column is NOT NULL DEFAULT '', so an empty
  // string is the common "not filled in" value.
  gbp_primary_type?: string | null
  search_query: string
  discovered_at: string
  lifecycle_stage: LifecycleStage
  dropped_reason: 'declined' | 'not_a_fit' | 'no_response' | null
  discovery_rank: number | null
  rank_total_candidates: number | null
  google_maps_uri: string
  business_status: string
  rating: number | null
  user_rating_count: number | null
  latest_score: number | null
  notes: string
  summary?: string | null
  folder_path: string | null
  lead_source: LeadSource | null
}

export interface BusinessAudit {
  id: string
  business_id: string
  audited_at: string
  score: number | null
  has_schema: boolean | null
  has_sameas: boolean | null
  category_aligned: boolean | null
  nap_consistent: boolean | null
  mobile_speed_score: number | null
  // `MANUAL_AUDIT_REQUESTED - <ts>` marks the stub a queued audit writes, so
  // the card can tell "in progress" from "no audit" and "finished".
  pitch_summary: string | null
}

export interface UseBusinessesOptions {
  page: number
  pageSize: number
  stageFilter: LifecycleStage[]
  scoreRange: [number, number]
  search: string
  category: string
  noWebsite: boolean
  leadSource: LeadSource | ''
}

export interface BusinessesResult {
  data: Business[]
  count: number
}

// PostgREST answers 416 / PGRST103 when a Range request starts past the last
// row while count=exact is requested. That is a paging condition, not a
// failure the leads page should ever render.
function isRangeNotSatisfiable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { code, status } = error as { code?: string; status?: number }
  return code === 'PGRST103' || status === 416
}

// Offset of the last page that still has rows: 0 for an empty set, otherwise
// the highest page-aligned offset below the total.
function lastPageOffset(total: number, pageSize: number): number {
  if (total <= 0) return 0
  return Math.floor((total - 1) / pageSize) * pageSize
}

export function useBusinesses(options: UseBusinessesOptions) {
  const { page, pageSize, stageFilter, scoreRange, search, category, noWebsite, leadSource } = options
  const queryClient = useQueryClient()
  const listKey = queryKeys.businesses.list(options)

  return useQuery<BusinessesResult>({
    queryKey: listKey,
    queryFn: async () => {
      // One builder for both shapes: a page request carries the range and
      // count=exact, a count-only request sets head and asks for no rows.
      const buildListQuery = (range: { from: number; to: number } | null) => {
        const source = supabase.from('wpa_businesses_with_score')
        let query = (
          range === null
            ? source.select('*', { count: 'exact', head: true })
            : source.select('*', { count: 'exact' })
        ).order('latest_score', { ascending: false, nullsFirst: false })

        if (range) {
          query = query.range(range.from, range.to)
        }

        if (stageFilter.length > 0) {
          query = query.in('lifecycle_stage', stageFilter)
        }

        if (search.trim()) {
          query = query.or(
            `name.ilike.%${search.trim()}%,address.ilike.%${search.trim()}%`
          )
        }

        if (category) {
          query = query.eq('search_query', category)
        }

        if (noWebsite) {
          query = query.or('website_url.is.null,website_url.eq.')
        }

        if (leadSource) {
          query = query.eq('lead_source', leadSource)
        }

        const [minScore, maxScore] = scoreRange
        if (minScore > 0) {
          query = query.gte('latest_score', minScore)
        }
        if (maxScore < 5) {
          query = query.lte('latest_score', maxScore)
        }

        return query
      }

      // Clamp before sending: the cache already holds the total for this exact
      // query key from an earlier successful response. A stale total can still
      // slip through, which the 416 fallback below covers.
      const knownCount = queryClient.getQueryData<BusinessesResult>(listKey)?.count
      let from = page * pageSize
      if (typeof knownCount === 'number' && from >= knownCount) {
        from = lastPageOffset(knownCount, pageSize)
      }

      let response = await buildListQuery({ from, to: from + pageSize - 1 })

      if (response.error) {
        if (!isRangeNotSatisfiable(response.error)) throw response.error

        // The clamp trusted a stale total, or there was no total yet. Learn the
        // true one with a single count-only request, then refetch the last page.
        const countResponse = await buildListQuery(null)
        if (countResponse.error) throw countResponse.error
        const trueTotal = countResponse.count ?? 0
        if (trueTotal === 0) return { data: [], count: 0 }

        const lastFrom = lastPageOffset(trueTotal, pageSize)
        response = await buildListQuery({ from: lastFrom, to: lastFrom + pageSize - 1 })

        if (response.error) {
          // The database shrank again between the count and the refetch. That
          // must not surface as an error either.
          if (isRangeNotSatisfiable(response.error)) {
            return { data: [], count: trueTotal }
          }
          throw response.error
        }

        return {
          data: await attachSummaries((response.data as Business[]) ?? []),
          count: response.count ?? trueTotal,
        }
      }

      return {
        data: await attachSummaries((response.data as Business[]) ?? []),
        count: response.count ?? 0,
      }
    },
    placeholderData: (prev) => prev,
  })
}

/**
 * One business row, full shape (all columns the lead sheet reads), by id.
 * Same source and `Business` shape as `useBusinesses`. Null when no id is given
 * or the row is gone. Lives under the `businesses` key root so every business
 * mutation that invalidates that root also refreshes this read.
 */
export function useBusiness(businessId: string | null) {
  return useQuery<Business | null>({
    queryKey: queryKeys.businesses.detail(businessId),
    enabled: !!businessId,
    queryFn: async () => {
      if (!businessId) return null

      const { data, error } = await supabase
        .from('wpa_businesses_with_score')
        .select('*')
        .eq('id', businessId)
        .maybeSingle()

      if (error) throw error
      if (!data) return null
      const [business] = await attachSummaries([data as Business])
      return business
    },
  })
}

export function useBusinessCategories() {
  return useQuery<string[]>({
    queryKey: queryKeys.businesses.categories(),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wpa_businesses_with_score')
        .select('search_query')
        .not('search_query', 'is', null)

      if (error) throw error

      const unique = Array.from(
        new Set(
          (data ?? [])
            .map((row) => row.search_query)
            .filter((q): q is string => Boolean(q))
        )
      ).sort()

      return unique
    },
    staleTime: 5 * 60 * 1000,
  })
}

// A queued audit runs in the background, so the drawer has to ask again until
// the scored row replaces the MANUAL_AUDIT_ stub.
const AUDIT_REFETCH_INTERVAL_MS = 15_000

export function useBusinessAudit(businessId: string | null) {
  return useQuery<BusinessAudit | null>({
    queryKey: queryKeys.businesses.audit(businessId),
    queryFn: async () => {
      if (!businessId) return null

      const { data, error } = await supabase
        .from('wpa_audits')
        .select('*')
        .eq('business_id', businessId)
        .order('audited_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error) throw error
      return data as BusinessAudit | null
    },
    enabled: !!businessId,
    // Gate the 15s refetch on the newest row: only an in-flight stub polls,
    // a scored row (0 included) and no row do not. React Query drops the timer
    // when the observer goes inactive, so this hook stops polling as soon as
    // the call site passes null (the lead drawer does that while closed).
    refetchInterval: (query) =>
      isPendingAudit(query.state.data) ? AUDIT_REFETCH_INTERVAL_MS : false,
  })
}

export function useMoveToStage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: LifecycleStage }) => {
      const { error } = await supabase.rpc('move_to_stage', {
        p_business_id: id, p_stage: stage, p_actor: 'human',
      })
      if (error) throw error
    },
    onSuccess: () => invalidateBusinessCaches(queryClient),
  })
}

export function useMarkDropped() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string | null }) => {
      const { error: e1 } = await supabase.from('wpa_businesses')
        .update({ dropped_reason: reason }).eq('id', id)
      if (e1) throw e1
      const { error: e2 } = await supabase.rpc('move_to_stage', {
        p_business_id: id, p_stage: 'dropped', p_actor: 'human',
      })
      if (e2) throw e2
    },
    onSuccess: () => invalidateBusinessCaches(queryClient),
  })
}

export function useEndEngagement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ business_id, close_reason }: { business_id: string; close_reason: string }) => {
      const { error } = await supabase.rpc('end_engagement', {
        p_business_id: business_id, p_close_reason: close_reason, p_actor: 'human',
      })
      if (error) throw error
    },
    onSuccess: () => {
      invalidateBusinessCaches(queryClient)
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts.all })
    },
  })
}

export function useUpdateBusinessNotes() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes: string }) => {
      const { error } = await supabase
        .from('wpa_businesses')
        .update({ notes })
        .eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      invalidateBusinessCaches(queryClient)
    },
  })
}

export interface UpdateBusinessIdentity {
  id: string
  name: string
  phone: string
  address: string
  website_url: string
}

// The four identity columns live on the base table. Saving writes all four as
// given (empty string is a real value, not "skip") so a cleared field clears.
export function useUpdateBusiness() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, name, phone, address, website_url }: UpdateBusinessIdentity) => {
      const { error } = await supabase
        .from('wpa_businesses')
        .update({ name, phone, address, website_url })
        .eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      invalidateBusinessCaches(queryClient)
    },
  })
}

export function useUpdateBusinessFolderPath() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, folder_path }: { id: string; folder_path: string | null }) => {
      const { error } = await supabase
        .from('wpa_businesses')
        .update({ folder_path })
        .eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      invalidateBusinessCaches(queryClient)
    },
  })
}

// The lead source picklist lives on the base table. Clearing the select saves
// null, which the database check allows.
export function useUpdateBusinessLeadSource() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, lead_source }: { id: string; lead_source: LeadSource | null }) => {
      const { error } = await supabase
        .from('wpa_businesses')
        .update({ lead_source })
        .eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      invalidateBusinessCaches(queryClient)
    },
  })
}

// The estimated monthly value is kept on the base table, not on the
// businesses-with-score view, so it is read and written on its own.
export function useBusinessValue(businessId: string | null) {
  return useQuery<number | null>({
    queryKey: queryKeys.businesses.value(businessId),
    enabled: !!businessId,
    queryFn: async () => {
      if (!businessId) return null

      const { data, error } = await baseDb
        .from('wpa_businesses')
        .select('est_monthly_value')
        .eq('id', businessId)
        .maybeSingle()

      if (error) throw error
      const row = data as { est_monthly_value: number | null } | null
      return row?.est_monthly_value ?? null
    },
  })
}

// Saves through the same table update the other business fields use. No new
// RPC, no new API.
export function useUpdateBusinessValue() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      id,
      est_monthly_value,
    }: {
      id: string
      est_monthly_value: number | null
    }) => {
      const { error } = await baseDb
        .from('wpa_businesses')
        .update({ est_monthly_value })
        .eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      invalidateBusinessCaches(queryClient)
      // The pipeline value card sums est_monthly_value, so a saved edit has to
      // refetch it.
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.pipelineValue() })
    },
  })
}

export function useRequestAudit() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (businessId: string) => {
      const timestamp = new Date().toISOString()
      const { error } = await supabase
        .from('wpa_audits')
        .insert({
          business_id: businessId,
          score: null,
          issues: [],
          pitch_summary: `MANUAL_AUDIT_REQUESTED - ${timestamp}`,
          audited_at: timestamp,
        })

      if (error) throw error
    },
    onSuccess: (_data, businessId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.businesses.audit(businessId) })
    },
  })
}

export function useBusinessesSimple(search = '') {
  const trimmed = search.trim()
  return useQuery<{ id: string; name: string }[]>({
    queryKey: queryKeys.businesses.simple(trimmed),
    queryFn: async () => {
      let query = supabase
        .from('wpa_businesses')
        .select('id, name')
        .order('name', { ascending: true })
        .limit(20)

      if (trimmed) {
        query = query.ilike('name', `%${trimmed}%`)
      }

      const { data, error } = await query
      if (error) throw error
      return (data as { id: string; name: string }[]) ?? []
    },
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  })
}

export function useConvertToClient() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      business_id,
      service_tier,
      monthly_revenue,
    }: {
      business_id: string
      service_tier: string
      monthly_revenue?: number
    }) => {
      const { data, error } = await supabase.rpc('convert_to_client', {
        p_business_id: business_id,
        p_service_tier: service_tier,
        p_monthly_revenue: monthly_revenue ?? 0,
      })
      if (error) throw error
      return data
    },
    onSuccess: () => {
      invalidateBusinessCaches(queryClient)
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts.all })
    },
  })
}
