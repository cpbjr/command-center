"""Dashboard widget tools. The client is already scoped to schema wpa.

The MCP runs on the service role, so row security never applies to these calls.
The money gate therefore lives here: a catalog row with requires_books true is
read only for the Buddy label. Every other label is refused with an error, never
zeros and never an empty success. The catalog is still read for every label so
list_widgets can name every card without reading a figure.

set_widget is a service-role write, so it is Buddy only as well. The layout user
is fixed by MCP_DASHBOARD_USER_ID and is never taken from a tool argument.
"""
import os
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

MONEY_LABEL = "grok"
MONEY_REFUSAL = "Only Buddy can read money widgets"
WRITE_REFUSAL = "Only Buddy can change a widget"
USER_ENV = "MCP_DASHBOARD_USER_ID"

CATALOG = "dashboard_widget_catalog"
LAYOUT = "dashboard_widgets"
CATALOG_COLUMNS = "widget_key,title,size,source,agent_description,requires_books"
LAYOUT_COLUMNS = "widget_key,state,position"
LAYOUT_STATES = ("shown", "hidden", "removed")
STATE_DEFAULT = "shown"
DEFAULT_QUIET_DAYS = 14
MOVEMENT_DAYS = 30
WEEKS_SHOWN = 8
DENVER = ZoneInfo("America/Denver")


def _error(text: str) -> dict:
    return {"error": text, "message": text}


def _rows(response) -> list:
    data = getattr(response, "data", None) or []
    return [dict(row) for row in data]


def _source_name(source) -> str:
    name = str(source or "").strip()
    if name.startswith("wpa."):
        name = name[len("wpa."):]
    return name


def _today() -> date:
    return datetime.now(DENVER).date()


def _as_date(value) -> date | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def _at(day: date, moment: time) -> datetime:
    return datetime.combine(day, moment, tzinfo=DENVER)


def _function_params(name: str, from_date=None, to_date=None, days=None) -> dict:
    """The arguments each widget function takes, with the plan's defaults.

    f_quiet_leads takes days. f_stage_movement takes timestamps and defaults to
    the last 30 days. f_weekly_outreach and f_appointments take dates and
    default to 8 Monday-started weeks in America/Denver.
    """
    if name == "f_quiet_leads":
        if days is None:
            return {"days": DEFAULT_QUIET_DAYS}
        count = int(days)
        if count < 1:
            raise ValueError("days must be a positive number")
        return {"days": count}
    if name == "f_stage_movement":
        end = _as_date(to_date) or _today()
        start = _as_date(from_date) or (end - timedelta(days=MOVEMENT_DAYS))
        return {
            "from_ts": _at(start, time.min).isoformat(),
            "to_ts": _at(end, time.max).isoformat(),
        }
    if name in ("f_weekly_outreach", "f_appointments"):
        end = _as_date(to_date) or _today()
        start = _as_date(from_date)
        if start is None:
            monday = end - timedelta(days=end.weekday())
            start = monday - timedelta(weeks=WEEKS_SHOWN - 1)
        return {"from_date": start.isoformat(), "to_date": end.isoformat()}
    raise ValueError(f"Unknown widget source {name}")


class DashboardTools:
    """list_widgets, get_widget and set_widget over a schema-scoped client."""

    def __init__(self, client):
        self.client = client

    def list_widgets(self) -> dict:
        user_id = (os.environ.get(USER_ENV) or "").strip()
        if not user_id:
            return _error(f"{USER_ENV} is not set")

        catalog = _rows(
            self.client.table(CATALOG)
            .select(CATALOG_COLUMNS)
            .order("widget_key")
            .execute()
        )
        layout = _rows(
            self.client.table(LAYOUT)
            .select(LAYOUT_COLUMNS)
            .eq("user_id", user_id)
            .execute()
        )
        saved = {row.get("widget_key"): row for row in layout}

        counts = {"shown": 0, "hidden": 0, "removed": 0}
        widgets = []
        for row in catalog:
            key = row.get("widget_key")
            entry = saved.get(key) or {}
            state = entry.get("state") or STATE_DEFAULT
            if state not in counts:
                state = STATE_DEFAULT
            counts[state] += 1
            widgets.append({
                "key": key,
                "title": row.get("title"),
                "state": state,
                "position": entry.get("position"),
                "requires_books": bool(row.get("requires_books")),
            })

        summary = (
            f"{len(widgets)} widgets, {counts['shown']} shown, "
            f"{counts['hidden']} hidden, {counts['removed']} removed"
        )
        return {"message": summary, "widgets": widgets}

    def get_widget(
        self,
        key: str,
        label: str,
        from_date: str | None = None,
        to_date: str | None = None,
        days: int | None = None,
    ) -> dict:
        text_key = str(key or "").strip()
        cards = _rows(
            self.client.table(CATALOG)
            .select(CATALOG_COLUMNS)
            .eq("widget_key", text_key)
            .limit(1)
            .execute()
        )
        if not cards:
            return _error(f"Unknown widget: {text_key}")
        card = cards[0]

        if card.get("requires_books") and label != MONEY_LABEL:
            return _error(MONEY_REFUSAL)

        source = _source_name(card.get("source"))
        if not source:
            return _error(f"Widget {text_key} has no source")

        try:
            if source.startswith("f_"):
                params = _function_params(source, from_date, to_date, days)
                data = _rows(self.client.rpc(source, params).execute())
            else:
                data = _rows(self.client.table(source).select("*").execute())
        except Exception as exc:  # noqa: BLE001 - any read failure is an error result
            return _error(f"{text_key}: {exc}")

        title = card.get("title") or text_key
        description = card.get("agent_description") or ""
        message = f"{title}: {len(data)} rows. {description}".strip()
        return {
            "message": message,
            "widget": text_key,
            "requires_books": bool(card.get("requires_books")),
            "rows": data,
        }

    def set_widget(
        self,
        key: str,
        state: str,
        position: int | None = None,
        label: str = "",
    ) -> dict:
        """Move one widget on the configured user's layout.

        This is a service-role write, so it is Buddy only. The user comes from
        the environment and never from a tool argument, which means a token
        cannot point the write at another user's layout. Money widgets may be
        moved: the layout says nothing about the figures behind the card.
        """
        if label != MONEY_LABEL:
            return _error(WRITE_REFUSAL)

        user_id = (os.environ.get(USER_ENV) or "").strip()
        if not user_id:
            return _error(f"{USER_ENV} is not set")

        text_key = str(key or "").strip()
        cards = _rows(
            self.client.table(CATALOG)
            .select(CATALOG_COLUMNS)
            .eq("widget_key", text_key)
            .limit(1)
            .execute()
        )
        if not cards:
            return _error(f"Unknown widget: {text_key}")

        if state not in LAYOUT_STATES:
            allowed = ", ".join(LAYOUT_STATES)
            return _error(f"state must be one of {allowed}")

        if position is not None and (
            isinstance(position, bool)
            or not isinstance(position, int)
            or position < 0
        ):
            return _error("position must be a whole number, zero or more")

        resolved = position
        if resolved is None:
            # Keep the saved position when the caller does not name one.
            try:
                current = _rows(
                    self.client.table(LAYOUT)
                    .select(LAYOUT_COLUMNS)
                    .eq("user_id", user_id)
                    .eq("widget_key", text_key)
                    .limit(1)
                    .execute()
                )
            except Exception as exc:  # noqa: BLE001 - a read failure is an error result
                return _error(f"{text_key}: {exc}")
            if current:
                resolved = current[0].get("position")

        payload = {
            "user_id": user_id,
            "widget_key": text_key,
            "state": state,
            "position": resolved,
        }
        try:
            self.client.table(LAYOUT).upsert(
                payload, on_conflict="user_id,widget_key"
            ).execute()
        except Exception as exc:  # noqa: BLE001 - any write failure is an error result
            return _error(f"{text_key}: {exc}")

        shown_position = "unset" if resolved is None else str(resolved)
        message = (
            f"Widget {text_key} is {state} at position {shown_position} "
            f"for {user_id}"
        )
        return {
            "message": message,
            "widget": text_key,
            "state": state,
            "position": resolved,
            "user_id": user_id,
        }
