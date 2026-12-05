# KPI Dashboard — Plan

**Status:** Planning (KPI list agreed in chat; nothing built yet)
**Date:** 2026-12-05
**Branch:** `feature/kpi-dashboard-plan`

## Goal

A KPI view in Command Center for the new company. Pitch: **"We help you get found online, and answer every call."** That offer is the lead-in to deeper automation work, so the dashboard must show both the sales engine and whether the offer is retaining clients and opening automation upsells.

Get the KPIs right first, then build the UI.

## Requested KPIs (Christopher)

1. Calls / emails (first outreaches)
2. Meetings secured / held
3. Entered negotiations / sales closed
4. P/L visual with selectable date ranges
5. MRR vs. goal and vs. history
6. Table of open deals

## Recommended additions

### Sales funnel
- Stage conversion rates: outreach -> reply -> meeting booked -> meeting held -> proposal -> closed
- Meeting show rate (booked vs. held)
- Reply rate by channel (call / email / referral) and by niche (HVAC, dental, law, ...)
- Sales cycle length and average deal size
- Weighted pipeline value; open-deals table gets "days in stage" and "next action / date"
- Lead source on every deal

### Revenue and financial health
- MRR split: new / expansion / churned
- Setup (one-time) revenue vs. recurring
- Net revenue retention and logo churn
- Cash on hand and runway beside P/L
- Gross margin per client (call minutes, tools, hours)
- CAC and payback period

### Delivery and retention
- Calls answered %, missed calls recovered, calls -> booked appointments (per client)
- Visibility per client: GBP views/calls/directions, local pack rank, review count/rating, organic traffic
- Client health score (usage, results trend, last contact, payment status)
- Onboarding time (signed -> live)

### Automation upsell
- Upsell pipeline: clients pitched / outcome
- % of clients on 2+ services
- Recurring pain points heard on calls (candidates to productize)

### Operational
- Capacity: active clients vs. what can be served well; hours per client
- Goal pacing: on track / behind for MRR, meetings, closes

## v1 scope (top row + funnel)

Five headline numbers: **outreaches this week, meetings held, deals closed, MRR vs. goal, cash/runway.** Conversion rates directly below. Delivery metrics wait until the first few clients sign.

## Mapping to existing data (all in `wpa` schema)

| KPI | Source today | Gap |
|-----|--------------|-----|
| Outreaches, meetings | `wpa_activity` (`type` in call/email/meeting) | No outcome (replied / booked / held) field; show-rate not derivable |
| Pipeline stage, closed | `wpa_businesses.lifecycle_stage`; `stage_change` rows in `wpa_activity` | Stage history only via activity summaries (free text); need dated stage transitions for conversion and cycle length |
| MRR | `wpa_contracts.monthly_revenue`, `status`, `start_date`, `end_date` | Enough for MRR over time and churn; no setup-fee field; no new vs. expansion marker |
| Open deals table | `wpa_businesses` + pipeline stages | No deal value, expected close date, or probability |
| P/L | none | **No revenue/expense ledger.** Need an expenses table (and invoiced/paid revenue) |
| Goals | none | Need a goals table (metric, period, target) |
| Lead source | `lead_source` on `wpa_businesses` (added in #21) | Confirm it is populated and standardized |
| Client delivery metrics | none | New per-client metrics table or integration (call platform, GBP) |

## Open questions

1. Pricing model: flat monthly retainer, setup + monthly, or usage-based on calls? Decides how MRR and gross margin are computed.
2. Where is revenue/expense data today (spreadsheet, accounting tool)? Manual entry first, integrate later?
3. Which call/answering platform will be used? Determines what delivery KPIs can be automated.

## Proposed phases

1. **Data model.** Migrations (apply under `wpa`, never `public`): dated stage-transition table, expenses/revenue entries, goals, deal fields (value, probability, expected close), activity outcome. RLS authenticated-only, matching existing tables.
2. **Funnel + MRR.** Headline row, funnel conversion, MRR vs. goal/history, open-deals table.
3. **P/L.** Date-range selector and chart.
4. **Delivery + upsell.** Per-client metrics and health score once clients exist.

## Notes for implementation

- Follow existing patterns: React Query hooks in `src/hooks/`, UI in `src/components/<domain>/`, brand tokens in `.agent/SOPs/wpa-brand.css`.
- Load the frontend-design skill before building UI; "one ridge (terracotta) per view" rule applies.
- When complete, document the work and move this file to `.agent/Tasks/Completed/`.
