# Lead source picklist (2026-12-02)

Approved by Christopher 2026-12-02. Bob read the live counts on 2026-12-02.

## Checkout

`/home/wpauser/src/command-center`, branch `feature/dashboard-followup` (sits at 8ecba87).
The branch already holds the uncommitted dashboard follow-up diff (card t_47405aff, reviewed
and approved). Do not touch, revert, or commit any of those files. Your work adds files and
edits the business view files only.

## Test commands

- App: `npm run test` (vitest run)
- DB: `npm run test:db` (Docker Postgres via `scripts/test-dashboard-db.sh`)

## Baseline Bob read live on 2026-12-02 (goes in your handoff too)

```
select lead_source, count(*) from wpa.businesses group by 1 order by 2 desc
```
- null 1898
- street_pack_war_room 13
- walkhome_canvass 6
- warm intro 2
- existing relationship 1
- saw_in_person 1
- identified_dump_mine_pilot_01 1
- street_pack_homegrown_group 1
- street_pack_war_room_maps 1
- warm_intro_maritza 1
- Total 1925. 27 populated rows, nine spellings, six real things.

## Change 1 — migration, schema wpa

One new migration `supabase/migrations/20261202610000_d8_lead_source_picklist.sql`
(sorts after the untracked `20261202600000_d7_...`). Also add its filename to
`scripts/test-dashboard-db.sh` migration list.

- Add a check constraint on `wpa.businesses.lead_source`. Null stays allowed.
  Allowed values, exactly these six:
  `saw_in_person, referral, maps_scan, event, inbound, existing_relationship`
- Do NOT add NOT NULL. The 1,898 null rows are honestly unknown and stay null.
- Backfill the 27 populated rows, touch no other row:
  - 'street_pack_war_room' 13 rows -> maps_scan
  - 'street_pack_war_room_maps' 1 row -> maps_scan
  - 'identified_dump_mine_pilot_01' 1 row -> maps_scan
  - 'walkhome_canvass' 6 rows -> saw_in_person
  - 'warm intro' 2 rows -> referral
  - 'warm_intro_maritza' 1 row -> referral
  - 'street_pack_homegrown_group' 1 row -> referral, with a note in the migration comment
    that it came from a Facebook group post rather than a personal introduction
  - 'existing relationship' 1 row -> existing_relationship
  - 'saw_in_person' 1 row -> already valid, no change needed; count it in the summary
- Add a column comment giving each of the six values one line of meaning.
- Order inside the migration: backfill first, then the constraint, so the constraint never
  sees an old spelling. Or create the constraint NOT VALID then validate after backfill —
  either is fine, say which you chose.

Red first (DB): seed a business with an old spelling, run the backfill migration, assert
the mapped value; and inside a rolled-back transaction, insert a bogus value and prove the
constraint rejects it (expected SQLSTATE 23514). Must fail on current code.

## Change 2 — command-center app

- Show `lead_source` on the business detail view.
- Editable as a select with the six values plus an empty option (empty saves null).
- Offer it as a filter on the business list.
- Nothing else. No bulk edit, no reporting screen. Do not touch `lifecycle_stage` or any
  other column.

Red first (app): a test that the business detail renders lead_source and that the select
saves, plus a list filter test. Must fail on current code.

## Hard stops

- No commit, no push, no deploy, no live migration apply.
- Do not disturb the uncommitted dashboard diff already on the branch.
- Nothing client-facing. No new paid spend. No secrets.

## Done when

- Bogus insert inside a rolled-back transaction is rejected.
- The grouped count returns only the six values and null (in the DB harness seed).
- The CC business view displays the value, saves a change, and the list filters on it.
- Both suites pass. Handoff lists files, commands, results, the SQL, and the row counts.