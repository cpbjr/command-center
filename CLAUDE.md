# Command Center

White Pine Agency internal operations dashboard and CRM. React and TypeScript on the front end, Supabase Postgres behind it, plus a Python MCP server that gives the agency's AI agents a scoped interface to the same data.

## Read first

- `CONTEXT.md` defines the domain language: Business, Lead, Client, Contact, Contract, Activity, Task, and the lifecycle stages. Use those words in code, migrations, and commit messages.
- `README.md` covers the product surface and the MCP server.

## Database

Schema `wpa`. Always use `wpa`. Never `public`, and never the legacy `crm` or `taskboard` schemas.

Schema state lives in `supabase/migrations/`. Add a new migration for every change; never edit one that has been applied. Apply with:

```bash
npx supabase@latest link --project-ref <ref from supabase/config.toml>
npx supabase@latest db push
```

Row level security is on and anonymous access is revoked. Reads require an authenticated user; only the MCP server holds the service-role key. Do not add anon grants or policies to make a query work.

Regenerate types after any schema change:

```bash
npm run db:types
```

## Dev and tests

```bash
cp .env.example .env    # Supabase URL and anon key
npm install
npm run dev

npm test                                  # app logic and components
npm run test:db                           # SQL assertions, disposable Postgres
python -m pytest tests/test_mcp_crm.py    # MCP server, no live Supabase
```

The MCP tests run against a fake book and a fake token store. Keep them that way. They are the guard on per-label access, so a new tool needs a case there.

## MCP changes

`mcp_crm/server.py` holds the tool definitions and the access rules. Adding or changing a tool means updating the scope sets at the top of that file (`NANCY_TOOLS`, `WRITE_TOOLS`) in the same commit, or the label gate will leak.

## Deploy

Push to `main`. `.github/workflows/deploy.yml` builds and rsyncs `dist/`. The MCP server is a separate container and deploys independently. Live at https://dashboard.whitepineagency.com.

## Working conventions

- If the next step is obvious, take it. Do not stop to ask whether it should be done.
- Plans go to `.agent/Tasks/Implementation/`. When the work lands, record what was done and move the plan to `.agent/Tasks/completed/`.
- Durable insights go to `.agent/Knowledge/`.
- Task state lives in the database, not in markdown.
