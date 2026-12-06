// Centralized React Query key factory.
//
// Every queryKey in the app is produced here so the keys used for reads and the
// keys used for invalidation can never drift apart. Each entity exposes an `all`
// root (used for broad invalidation) plus the specific keys its hooks read under.
//
// `as const` keeps the tuples literally-typed, which lets invalidateQueries match
// by prefix (e.g. queryKeys.tasks.all invalidates every tasks key).

export const queryKeys = {
  businesses: {
    all: ['businesses'] as const,
    list: (options: unknown) => ['businesses', options] as const,
    categories: () => ['business-categories'] as const,
    audit: (businessId: string | null) => ['business-audit', businessId] as const,
    simpleRoot: ['businesses-simple'] as const,
    simple: (search = '') => ['businesses-simple', search] as const,
    detail: (businessId: string | null) => ['businesses', 'detail', businessId] as const,
    value: (businessId: string | null) => ['businesses', 'value', businessId] as const,
  },

  discovery: {
    stats: () => ['discovery-stats'] as const,
    recent: (limit: number) => ['discovery-recent', limit] as const,
    search: (query: string) => ['discovery-search', query] as const,
  },

  tasks: {
    all: ['tasks'] as const,
    list: (categoryFilter?: string, contractId?: number, businessId?: string) =>
      ['tasks', categoryFilter, contractId, businessId] as const,
    detail: (taskId: number | null) => ['tasks', 'detail', taskId] as const,
    byProject: (projectId: number | null) => ['tasks', { projectId }] as const,
    templates: () => ['tasks', 'templates'] as const,
    openCountsByContract: () => ['tasks', 'open-counts-by-contract'] as const,
  },

  taskEvents: {
    byTask: (taskId: number | null) => ['task-events', taskId] as const,
  },

  projects: {
    all: ['projects'] as const,
    list: (filters: unknown) => ['projects', filters] as const,
    detail: (id: number | null) => ['projects', id] as const,
  },

  projectUpdates: {
    byProject: (projectId: number | null) => ['project-updates', projectId] as const,
  },

  contracts: {
    all: ['contracts'] as const,
  },

  clientBaselines: {
    byContract: (contractId: number | null) => ['client-baselines', contractId] as const,
    latest: (contractId: number | null) => ['client-baselines', contractId, 'latest'] as const,
  },

  contacts: {
    byBusiness: (businessId: string | null) => ['contacts', 'business', businessId] as const,
    notes: (contactId: number | null) => ['contact-notes', contactId] as const,
  },

  documents: {
    all: (typeFilter?: string) => ['documents', 'all', typeFilter] as const,
    byContract: (contractId: number | null) => ['documents', 'contract', contractId] as const,
    byBusiness: (businessId: string | null) => ['documents', 'business', businessId] as const,
  },

  fileTree: {
    listing: (path: string | null) => ['file-listing', path] as const,
  },

  activity: {
    byBusiness: (businessId: string | null) => ['activity', businessId] as const,
  },

  dashboard: {
    catalog: () => ['dashboard', 'catalog'] as const,
    layout: () => ['dashboard', 'layout'] as const,
    canReadBooks: () => ['dashboard', 'can-read-books'] as const,
    stageBoard: () => ['dashboard', 'stage-board'] as const,
    stageMovement: (from: string, to: string) =>
      ['dashboard', 'stage-movement', from, to] as const,
    quietLeads: (days: number) => ['dashboard', 'quiet-leads', days] as const,
    quietLeadsRoot: () => ['dashboard', 'quiet-leads'] as const,
    callsToday: (day: string) => ['dashboard', 'calls-today', day] as const,
    targets: () => ['dashboard', 'targets'] as const,
    weeklyOutreach: (from: string, to: string) =>
      ['dashboard', 'weekly-outreach', from, to] as const,
    appointments: (from: string, to: string) =>
      ['dashboard', 'appointments', from, to] as const,
    leadSources: () => ['dashboard', 'lead-sources'] as const,
    salesCycle: () => ['dashboard', 'sales-cycle'] as const,
    pipelineValue: () => ['dashboard', 'pipeline-value'] as const,
    pnl: () => ['dashboard', 'pnl'] as const,
    expenses: () => ['dashboard', 'expenses'] as const,
    mrr: () => ['dashboard', 'mrr'] as const,
    cashRunway: () => ['dashboard', 'cash-runway'] as const,
    revenueByClient: () => ['dashboard', 'revenue-by-client'] as const,
    hourlyRate: () => ['dashboard', 'hourly-rate'] as const,
    overdueInvoices: () => ['dashboard', 'overdue-invoices'] as const,
    todayTasks: () => ['dashboard', 'today-tasks'] as const,
    reviewInbox: () => ['dashboard', 'review-inbox'] as const,
    bobActivity: () => ['dashboard', 'bob-activity'] as const,
  },

  gbpScores: {
    byContract: (contractId: number | null) => ['gbp-scores', contractId] as const,
  },

  gbpInsights: {
    byContract: (contractId: number | null) => ['gbp-insights', contractId] as const,
  },

  gbpAnalytics: {
    all: ['gbp-analytics'] as const,
    forPeriod: (contractId: number | null, periodStart: string, periodEnd: string) =>
      ['gbp-analytics', contractId, periodStart, periodEnd] as const,
    prior: (contractId: number | null, periodStart: string) =>
      ['gbp-analytics-prior', contractId, periodStart] as const,
    byContract: (contractId: number) => ['gbp-analytics', contractId] as const,
    priorByContract: (contractId: number) => ['gbp-analytics-prior', contractId] as const,
  },

  costs: {
    since: (dateStr: string) => ['costs', dateStr] as const,
  },
} as const

// Business rows are read under all of these roots (Leads page + Discovery page),
// so every business mutation must invalidate the full set.
export const businessCacheRoots = [
  queryKeys.businesses.all,
  ['discovery-recent'],
  ['discovery-search'],
  queryKeys.discovery.stats(),
] as const
