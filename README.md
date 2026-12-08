# White Pine Agency Command Center

The internal operations dashboard and CRM for **White Pine Agency**, a marketing agency serving small local businesses.

One React application runs the pipeline, clients, projects, tasks, and cost tracking. One MCP server exposes the same data to the agency's AI agents, so a lead captured on a phone call reaches the CRM without anyone retyping it.

Two agents work against that server in production: **Grok Bot**, which reads the pipeline and drives the dashboard, and **Nancy**, an xAI voice agent that answers inbound calls and files the lead while the caller is still on the line.

- **App:** https://dashboard.whitepineagency.com (login required)
- **MCP endpoint:** https://whitepine-tech.com/crm/mcp (bearer token required)

## What it does

The agency's book of business lives in a single Postgres schema, and every surface reads from it.

**Dashboard.** A drag-and-drop board of widgets covering the pipeline, today's calls and meetings, outreach, revenue against cost, and CRM summaries. Each widget is backed by a Postgres view or function declared in a catalog table, so adding a metric is a migration plus a row, not a new endpoint.

**Leads and clients.** A lead is not a separate record. The Business row *is* the lead, and its lifecycle stage says where it stands:

```
identified -> new_prospect -> lead -> client
                  |            |          |
                  +------------+-> dropped (lead never signed)

                                  client -> relationship_ended (former client)
                                                    |
                                     re-engagement -> client
```

`client` and `relationship_ended` are never bare dropdown picks. They are reached through the `convert_to_client` and `end_engagement` RPCs, which write the contract row alongside the stage change, so the paper trail and the status cannot drift apart.

**The rest.** Projects and task boards with an append-only event log, client documents, Google Business Profile analytics and scores, discovery leads, and a cost page built from recorded daily costs.

## The MCP server

`mcp_crm/` is a Streamable HTTP MCP server that sits on top of the same schema. It is the interface two agents use in production:

| Client | Label | Access |
| --- | --- | --- |
| **Grok Bot** | `grok` | Full read surface, contact updates, dashboard widget control, and the money widgets |
| **Nancy** | `nancy` | Voice agent for inbound calls: contact lookup, lead capture, activity logging, follow-up tasks, and compact 4-field payloads |

Access is enforced per token, not per deployment. Tokens are minted as `crm_...` strings, stored only as SHA-256 hashes, and carry a label that decides which tools answer. Nancy asking for revenue gets a refusal, not a zero. Every call is logged with its label.

**Read tools.** `search`, `find_contact_by_phone`, `get_business`, `get_contact`, `list_businesses`, `list_contacts`, `list_tasks`, `list_activity`, `list_widgets`, `get_widget`

**Write tools.** `create_contact`, `add_contact_note`, `log_activity`, `create_task`, `update_task`, `add_task_event`, `link_task`, `update_contact`, `set_widget`

Two details that matter in practice:

- `find_contact_by_phone` matches any punctuation of the ten digits, because a caller ID is never formatted the way the record is.
- `create_contact` returns the existing contact unchanged when the phone number is already on file, so a repeat caller does not become a duplicate lead.

The agent surface is deliberately narrow. There is no tool to delete a business, no tool to move a stage, and no tool to convert a client. Those are the `convert_to_client`, `move_to_stage`, and `end_engagement` RPCs, and they stay behind the UI where a human signs off.

## Stack

| Layer | Choice |
| --- | --- |
| Front end | React 19, TypeScript, Vite, Tailwind CSS v4, Radix primitives, Recharts |
| Data | Supabase (Postgres), schema `wpa`, row level security, authenticated-only reads |
| Client state | TanStack Query |
| MCP | Python, `mcp` SDK, Starlette, uvicorn |
| Tests | Vitest and Testing Library (app), pytest (MCP), Dockerised Postgres for SQL assertions |
| CI/CD | GitHub Actions, build and rsync on push to `main` |

## Repository layout

```
src/
  pages/         Dashboard, Leads, Clients, Projects, Tasks, Costs, Discovery, Docs
  components/    UI grouped by domain
  hooks/         TanStack Query hooks
  lib/           Supabase client, widget definitions, formatting, domain rules
supabase/
  migrations/    Every schema change, in order
  test/          SQL assertions run against a throwaway Postgres container
mcp_crm/
  server.py      Tool definitions and per-label access rules
  live.py        Supabase reader
  dashboard.py   Widget catalog and money gate
  tokens.py      Token mint, hash, verify, revoke
tests/           pytest suite for the MCP server
```

## Local development

```bash
cp .env.example .env    # add your Supabase URL and anon key
npm install
npm run dev
```

Migrations are applied separately:

```bash
npx supabase@latest link --project-ref <your-project-ref>
npx supabase@latest db push
```

Regenerate database types after a schema change:

```bash
npm run db:types
```

## Tests

```bash
npm test                                  # Vitest, app logic and components
npm run test:db                           # SQL assertions in a disposable Postgres container
python -m pytest tests/test_mcp_crm.py    # MCP server, no live Supabase
```

The MCP suite runs against a fake book and a fake token store, so it exercises the access rules and payload shapes without touching production data.

## Deployment

The app deploys on push to `main` through `.github/workflows/deploy.yml`: build, then rsync `dist/` to the web server. Changes limited to `mcp_crm/`, `supabase/`, or `tests/` do not trigger a front-end deploy.

The MCP server is a separate container (`mcp_crm/Dockerfile`) and is deployed independently of the app.

## Access and data

The schema is not publicly readable. Anonymous access is revoked, row level security is on, and the dashboard requires a signed-in user. The MCP server uses a service-role connection behind its own token layer, so an agent never holds database credentials. Secrets live in environment variables and GitHub Actions secrets, never in the repo.
