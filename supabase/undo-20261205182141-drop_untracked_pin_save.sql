-- Undo for 20261205182141_drop_untracked_pin_save.sql
-- Recreates the two objects exactly as they were live before the drop. The
-- function body is copied from pg_get_functiondef, not retyped.

begin;

create table if not exists wpa.app_secrets (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table wpa.app_secrets enable row level security;

CREATE OR REPLACE FUNCTION wpa.banbury_pin_set_save(p_id uuid, p_payload jsonb, p_ops_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_expected text;
  v_row wpa.banbury_pin_sets;
begin
  select s.value
    into v_expected
  from wpa.app_secrets s
  where s.name = 'banbury_ops_key';

  if v_expected is null or p_ops_key is null or p_ops_key is distinct from v_expected then
    raise exception 'invalid ops key' using errcode = '42501';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'payload must be a jsonb object' using errcode = '22023';
  end if;

  if p_id is not null then
    update wpa.banbury_pin_sets t
       set play_date = coalesce((p_payload->>'play_date')::date, t.play_date),
           label = coalesce(p_payload->>'label', t.label),
           status = coalesce(p_payload->>'status', t.status),
           start_hole = coalesce((p_payload->>'start_hole')::int, t.start_hole),
           pins = coalesce(p_payload->'pins', t.pins),
           avoid = coalesce(p_payload->'avoid', t.avoid),
           public_token = case
             when p_payload ? 'public_token'
               then nullif(p_payload->>'public_token', '')
             else t.public_token
           end,
           updated_at = now()
     where t.id = p_id
     returning t.* into v_row;
  end if;

  if v_row is null then
    insert into wpa.banbury_pin_sets as t
      (play_date, label, status, start_hole, pins, avoid, public_token, created_by)
    values (
      coalesce((p_payload->>'play_date')::date, current_date),
      coalesce(p_payload->>'label', ''),
      coalesce(p_payload->>'status', 'draft'),
      coalesce((p_payload->>'start_hole')::int, 1),
      coalesce(p_payload->'pins', '{}'::jsonb),
      coalesce(p_payload->'avoid', '{}'::jsonb),
      nullif(p_payload->>'public_token', ''),
      nullif(p_payload->>'created_by', '')
    )
    returning t.* into v_row;
  end if;

  return to_jsonb(v_row);
end;
$function$;

revoke all on function wpa.banbury_pin_set_save(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function wpa.banbury_pin_set_save(uuid, jsonb, text) to anon;

commit;
