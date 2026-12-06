# GBP refresh: a proposal, not a build

Written 2026-12-06 by Oscar. Nothing here is built, scheduled, or spending money. The GBP display
shipped; this is the freshness half, parked until Christopher picks where it runs.

## Where the data stands

Measured against the live database:

| Fact | Value |
|---|---|
| Businesses | 2,286 |
| With any GBP data (type, categories, or rating) | 2,263 |
| With no GBP data at all | 23 |
| Oldest discovery | 2026-02-06 |
| Newest discovery | 2026-12-04 |
| Discovered Feb–Mar 2026 | 1,904 |

So the fields exist and are mostly filled, but 1,904 of the rows were captured in one two-month window
and have not been re-read since. That is the real staleness: a rating captured nine months ago, and a
business that had no profile in March may have one now.

## What a refresh would do

Read the profile again for a slice of rows and update only these fields: `gbp_primary_type`,
`gbp_categories`, `rating`, `user_rating_count`, `google_maps_uri`, `business_status`. Never touch
`name`, `address`, `phone`, `lifecycle_stage`, `lead_source`, `notes`, or anything a human typed.
Mary's hand-filled values win: a refresh writes only fields that are empty or older than the run.

## Where it can run, and what each choice costs

1. **Supabase scheduled function (pg_cron + edge function).** No server of ours involved. Hardest to
   watch from here, and the Google key would live in Supabase secrets. Best if you want it to keep
   running when this machine is off.
2. **GitHub Action on a schedule.** Visible in the repo, revertible in one commit, logs kept, key in
   Actions secrets. Best if you want to be able to see and undo it yourself.
3. **Hermes cron on this machine.** Closest to my eyes, easiest to alert on, but only runs while the
   machine is awake.

Oscar's pick: (2), weekly, sliced — because it is reversible in one commit and you can read its log.

## The thing that decides the shape: Google bills per request

Place Details is billed per request. A full sweep of 2,286 rows per run is thousands of requests a
month, and a weekly full sweep is roughly 9,000. That number must be priced at the current rate before
anything is scheduled, and the rate is not something to guess at.

Cheaper shapes, in order of preference:

- **Slice, do not sweep.** Refresh the 50–100 rows a user actually opens that week, plus any row whose
  data is older than 90 days, at 25 rows a night. Spreads the cost and keeps what is on screen fresh.
- **Refresh on open.** When a lead card is opened, queue that business for a refresh. Cost lands only
  on rows that matter. Needs a small queue table and a worker.
- **Sweep quarterly.** One full pass every three months for background accuracy, sliced over a week.

## What must be decided before a card is written

1. Which of the three homes it runs in.
2. Cadence, and slice versus sweep.
3. Whether the Google key may be used for this at all, and its monthly ceiling.

Once those are answered the build is one card: a small job, one migration for the queue or state
column, tests against a recorded Places response, and a dry-run mode that writes nothing.
