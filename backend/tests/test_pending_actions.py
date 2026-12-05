"""Approval inbox for agent-proposed writes (spec #69, #85)."""

import json
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.models.activity import Activity
from app.models.expense import Expense
from app.models.note import Note
from app.models.pending_action import PendingAction, PendingActionStatus
from app.models.place import Place
from app.models.transport_record import TransportRecord
from app.models.trip import Trip
from tests.conftest import auth_headers, register_and_login


def _propose(client, secret, record_type, data, *, name="create_record", record_id=None) -> dict:
    """Generic MCP write proposal for any record type."""
    payload = {"record_type": record_type, "data": data}
    if record_id is not None:
        payload["record_id"] = record_id
    return _mcp_call(client, secret, name, payload)


def _confirm(client, headers, action_id) -> dict:
    resp = client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["status"] == "confirmed", body
    return body


def _make_write_token(client, username) -> tuple[str, dict[str, str]]:
    """Register, create a write-scope token, return (secret, session_headers)."""
    headers = auth_headers(register_and_login(client, username)["access_token"])
    created = client.post(
        "/api/v1/tokens", json={"name": "agent", "scope": "write"}, headers=headers
    ).json()
    return created["token"], headers


def _mcp_call(client, secret, name, arguments) -> dict:
    body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": name, "arguments": arguments},
    }
    resp = client.post(
        "/api/v1/mcp/",
        json=body,
        headers={
            "Authorization": f"Bearer {secret}",
            "Accept": "application/json, text/event-stream",
        },
    )
    assert resp.status_code == 200, resp.text
    return json.loads(resp.json()["result"]["content"][0]["text"])


def _propose_create(client, secret, record_type="flight", data=None) -> dict:
    payload = {
        "record_type": record_type,
        "data": data
        or {
            "origin": "HKG",
            "destination": "NRT",
            "departure_time": "2026-04-29T01:45:00Z",
            "arrival_time": "2026-04-29T06:10:00Z",
            "carrier": "Cathay Pacific",
            "service_number": "CX524",
        },
    }
    return _mcp_call(client, secret, "create_record", payload)


def test_pat_cannot_list_pending_actions(client):
    secret, _ = _make_write_token(client, "pa_pat_list")
    # A PAT authenticates, but the approval inbox is session-only.
    resp = client.get("/api/v1/pending-actions", headers=auth_headers(secret))
    assert resp.status_code == 403
    assert "browser session" in resp.json()["detail"]


def test_pat_cannot_confirm(client):
    secret, _ = _make_write_token(client, "pa_pat_confirm")
    proposal = _propose_create(client, secret)
    action_id = proposal["pending_action_id"]

    resp = client.post(
        f"/api/v1/pending-actions/{action_id}/confirm",
        json={},
        headers=auth_headers(secret),
    )
    assert resp.status_code == 403


def test_create_proposal_does_not_write_record(client, db):
    secret, _ = _make_write_token(client, "pa_no_write")
    proposal = _propose_create(client, secret)
    assert proposal["status"] == "pending_confirmation"
    assert "pending_action_id" in proposal

    # No transport record was created.
    assert db.scalar(select(TransportRecord)) is None
    # A pending action exists, attributed to the token.
    actions = list(db.scalars(select(PendingAction)))
    assert len(actions) == 1
    assert actions[0].status == PendingActionStatus.PENDING
    assert actions[0].token_name == "agent"


def test_session_confirm_creates_record(client, db):
    secret, headers = _make_write_token(client, "pa_confirm")
    proposal = _propose_create(client, secret)
    action_id = proposal["pending_action_id"]

    resp = client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["status"] == "confirmed"
    assert body["result"]["record_type"] == "flight"

    # The flight actually landed in the database.
    records = list(db.scalars(select(TransportRecord)))
    assert len(records) == 1
    assert records[0].service_number == "CX524"

    # Re-confirming the same action is rejected.
    resp = client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)
    assert resp.status_code == 409


def test_reject_leaves_no_record(client, db):
    secret, headers = _make_write_token(client, "pa_reject")
    proposal = _propose_create(client, secret)
    action_id = proposal["pending_action_id"]

    resp = client.post(f"/api/v1/pending-actions/{action_id}/reject", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["status"] == "rejected"
    assert db.scalar(select(TransportRecord)) is None


def test_resolved_filter_is_applied_before_pagination(client):
    secret, headers = _make_write_token(client, "pa_resolved_filter")
    pending = _propose_create(client, secret)
    rejected = _propose_create(client, secret)
    client.post(f"/api/v1/pending-actions/{rejected['pending_action_id']}/reject", headers=headers)

    resolved = client.get(
        "/api/v1/pending-actions",
        params={"status": "resolved", "page_size": 1},
        headers=headers,
    ).json()
    assert resolved["total"] == 1
    assert resolved["items"][0]["id"] == rejected["pending_action_id"]

    pending_only = client.get(
        "/api/v1/pending-actions",
        params={"status": "pending"},
        headers=headers,
    ).json()
    assert pending_only["total"] == 1
    assert pending_only["items"][0]["id"] == pending["pending_action_id"]


def test_duplicate_keeps_pending_then_force(client, db):
    secret, headers = _make_write_token(client, "pa_dup")
    # Seed an identical flight directly.
    client.post(
        "/api/v1/flights",
        json={
            "origin": "HKG",
            "destination": "NRT",
            "departure_time": "2026-04-29T01:45:00Z",
            "arrival_time": "2026-04-29T06:10:00Z",
            "carrier": "Cathay Pacific",
            "service_number": "CX524",
        },
        headers=headers,
    )

    proposal = _propose_create(client, secret)
    action_id = proposal["pending_action_id"]

    resp = client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)
    assert resp.status_code == 409
    assert resp.json()["detail"]["message"] == "Duplicate record"

    # The action is still pending, so the user can retry with force.
    action = db.scalar(select(PendingAction).where(PendingAction.id == uuid.UUID(action_id)))
    assert action.status == PendingActionStatus.PENDING

    resp = client.post(
        f"/api/v1/pending-actions/{action_id}/confirm", json={"force": True}, headers=headers
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["status"] == "confirmed"


def test_pending_action_user_isolation(client):
    secret_a, headers_a = _make_write_token(client, "pa_iso_a")
    proposal = _propose_create(client, secret_a)
    action_id = proposal["pending_action_id"]

    headers_b = auth_headers(register_and_login(client, "pa_iso_b")["access_token"])
    assert client.get(f"/api/v1/pending-actions/{action_id}", headers=headers_b).status_code == 404
    assert (
        client.post(
            f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers_b
        ).status_code
        == 404
    )
    # Alice still sees it.
    assert client.get("/api/v1/pending-actions", headers=headers_a).json()["total"] == 1


def test_update_proposal_changes_fields(client, db):
    secret, headers = _make_write_token(client, "pa_update")
    created = client.post(
        "/api/v1/flights",
        json={
            "origin": "HKG",
            "destination": "NRT",
            "departure_time": "2026-04-29T01:45:00Z",
            "arrival_time": "2026-04-29T06:10:00Z",
            "carrier": "Cathay Pacific",
            "service_number": "CX524",
        },
        headers=headers,
    ).json()

    proposal = _mcp_call(
        client,
        secret,
        "update_record",
        {"record_type": "flight", "record_id": created["id"], "data": {"seat": "33C"}},
    )
    action_id = proposal["pending_action_id"]

    resp = client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["status"] == "confirmed"

    record = db.scalar(select(TransportRecord))
    assert record.seat == "33C"


def test_invalid_proposal_returns_errors(client, db):
    secret, _ = _make_write_token(client, "pa_invalid")
    payload = _mcp_call(
        client,
        secret,
        "create_record",
        {"record_type": "flight", "data": {"origin": "HKG"}},  # missing destination
    )
    assert payload["error"] == "invalid proposal"
    assert any(field["field"] == "destination" for field in payload["fields"])
    # No pending action was created for a rejected proposal.
    assert db.scalar(select(PendingAction)) is None


def test_expired_action_cannot_be_confirmed(client, db):
    secret, headers = _make_write_token(client, "pa_expired")
    proposal = _propose_create(client, secret)
    action_id = proposal["pending_action_id"]

    action = db.scalar(select(PendingAction).where(PendingAction.id == uuid.UUID(action_id)))
    action.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.commit()

    # Confirming an expired proposal is refused with 409; the row flips to
    # "expired" so the inbox shows why it is gone.
    resp = client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)
    assert resp.status_code == 409
    assert "expired" in resp.json()["detail"]

    action = db.scalar(select(PendingAction).where(PendingAction.id == uuid.UUID(action_id)))
    assert action.status == PendingActionStatus.EXPIRED


def test_read_token_cannot_call_write_tools(client):
    headers = auth_headers(register_and_login(client, "pa_readonly")["access_token"])
    secret = client.post(
        "/api/v1/tokens", json={"name": "ro", "scope": "read"}, headers=headers
    ).json()["token"]

    payload = _mcp_call(
        client,
        secret,
        "create_record",
        {"record_type": "flight", "data": {"origin": "HKG", "destination": "NRT"}},
    )
    assert payload["error"].startswith("This access token is read-only")


def test_get_pending_action_status_tool(client):
    secret, headers = _make_write_token(client, "pa_status")
    proposal = _propose_create(client, secret)
    action_id = proposal["pending_action_id"]

    status = _mcp_call(client, secret, "get_pending_action", {"pending_action_id": action_id})
    assert status["status"] == "pending"

    client.post(f"/api/v1/pending-actions/{action_id}/reject", headers=headers)
    status = _mcp_call(client, secret, "get_pending_action", {"pending_action_id": action_id})
    assert status["status"] == "rejected"


def test_audit_trail_attributes_token(client):
    secret, headers = _make_write_token(client, "pa_audit")
    proposal = _propose_create(client, secret)
    action_id = proposal["pending_action_id"]

    client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)

    entries = client.get("/api/v1/audit-logs", headers=headers).json()["items"]
    actions = {entry["action"] for entry in entries}
    assert "create_pending_action" in actions
    assert "confirm_pending_action" in actions
    create_entry = next(e for e in entries if e["action"] == "create_pending_action")
    assert create_entry["meta"]["actor"]["name"] == "agent"
    assert create_entry["meta"]["record_type"] == "flight"


def test_create_proposal_audit_carries_request_context(client):
    """MCP rides the same HTTP transport, so the proposal audit records where it came from (#47)."""
    secret, headers = _make_write_token(client, "pa_ctx")
    _propose_create(client, secret)

    entries = client.get("/api/v1/audit-logs", headers=headers).json()["items"]
    entry = next(e for e in entries if e["action"] == "create_pending_action")
    # Even though there is no REST handler, the ASGI request context is threaded
    # through the tool call: the client IP (raw + hash), a sanitised client hint
    # and the correlation id all land on the row.
    assert entry["ip"], "the MCP request's client IP should be stored"
    assert entry["ip_hash"], "the address should also be hashed"
    assert entry["user_agent"], "the MCP client's user-agent should be captured"
    assert entry["request_id"], "the request id should correlate this row"
    # The actor is still attributed to the personal access token, not just an IP.
    assert entry["meta"]["actor"]["id"]


# -- new entity types (trip/expense/note/place/activity) ----------------------
# The same "propose, then a human confirms" rule covers every record type, not
# just transport and hotel.


def test_trip_write_round_trip(client, db):
    secret, headers = _make_write_token(client, "pa_trip")
    proposal = _propose(
        client,
        secret,
        "trip",
        {"name": "Kyushu 2026", "start_date": "2026-05-01", "end_date": "2026-05-08"},
    )
    assert proposal["status"] == "pending_confirmation"
    assert "Kyushu 2026" in proposal["summary"]
    assert db.scalar(select(Trip)) is None  # not written yet

    body = _confirm(client, headers, proposal["pending_action_id"])
    assert body["result"]["record_type"] == "trip"
    trip = db.scalar(select(Trip))
    assert trip is not None and trip.name == "Kyushu 2026"


def test_expense_write_round_trip(client, db):
    secret, headers = _make_write_token(client, "pa_expense")
    proposal = _propose(
        client,
        secret,
        "expense",
        {"amount": 18.5, "currency": "jpy", "category": "food", "description": "Ramen"},
    )
    assert proposal["status"] == "pending_confirmation"
    assert db.scalar(select(Expense)) is None

    body = _confirm(client, headers, proposal["pending_action_id"])
    assert body["result"]["record_type"] == "expense"
    expense = db.scalar(select(Expense))
    assert expense is not None
    assert str(expense.amount) == "18.50"
    assert expense.currency == "JPY"  # schema normalizes to upper case


def test_note_write_round_trip(client, db):
    secret, headers = _make_write_token(client, "pa_note")
    proposal = _propose(client, secret, "note", {"title": "Packing list", "content": "adapter"})
    assert db.scalar(select(Note)) is None

    body = _confirm(client, headers, proposal["pending_action_id"])
    assert body["result"]["record_type"] == "note"
    note = db.scalar(select(Note))
    assert note is not None and note.title == "Packing list"


def test_place_write_round_trip(client, db):
    secret, headers = _make_write_token(client, "pa_place")
    proposal = _propose(
        client,
        secret,
        "place",
        {"name": "Dotonbori", "type": "attraction", "city": "Osaka", "lat": 34.6687},
    )
    assert db.scalar(select(Place)) is None

    body = _confirm(client, headers, proposal["pending_action_id"])
    assert body["result"]["record_type"] == "place"
    place = db.scalar(select(Place))
    assert place is not None
    assert place.name == "Dotonbori"
    assert place.type == "attraction"


def test_activity_write_round_trip(client, db):
    secret, headers = _make_write_token(client, "pa_activity")
    proposal = _propose(
        client,
        secret,
        "activity",
        {
            "name": "TeamLab",
            "type": "sightseeing",
            "start_at": "2026-05-02T10:00:00Z",
            "end_at": "2026-05-02T12:00:00Z",
            "price": 30,
            "currency": "JPY",
        },
    )
    assert db.scalar(select(Activity)) is None

    body = _confirm(client, headers, proposal["pending_action_id"])
    assert body["result"]["record_type"] == "activity"
    activity = db.scalar(select(Activity))
    assert activity is not None
    assert activity.name == "TeamLab"
    assert activity.currency == "JPY"


def test_new_types_support_update_and_propose_only(client, db):
    """An update proposal for a new type changes nothing until confirmed."""
    secret, headers = _make_write_token(client, "pa_new_upd")
    created = client.post("/api/v1/notes", json={"title": "Old"}, headers=headers).json()

    proposal = _propose(
        client,
        secret,
        "note",
        {"title": "New"},
        name="update_record",
        record_id=created["id"],
    )
    action_id = proposal["pending_action_id"]
    assert db.scalar(select(Note)).title == "Old"  # untouched before confirm

    _confirm(client, headers, action_id)
    assert db.scalar(select(Note)).title == "New"


def test_new_type_invalid_args_return_field_errors(client):
    """Validation errors come back to the agent while it can still fix the call."""
    secret, _ = _make_write_token(client, "pa_new_invalid")
    # expense needs amount + currency
    payload = _propose(client, secret, "expense", {"description": "no amount"})
    assert payload["error"] == "invalid proposal"
    fields = {f["field"] for f in payload["fields"]}
    assert "amount" in fields
    assert "currency" in fields

    # unknown record type is rejected
    payload = _propose(client, secret, "souvenir", {"name": "Magnet"})
    assert payload["error"] == "invalid proposal"
    assert any(f["field"] == "record_type" for f in payload["fields"])


def test_activity_bad_window_rejected_at_proposal(client, db):
    """end_at before start_at is rejected up front, so nothing becomes pending."""
    secret, _ = _make_write_token(client, "pa_act_win")
    proposal = _propose(
        client,
        secret,
        "activity",
        {
            "name": "Backwards",
            "start_at": "2026-05-02T12:00:00Z",
            "end_at": "2026-05-02T10:00:00Z",  # end before start
        },
    )
    assert proposal["error"] == "invalid proposal"
    # A model-level validator reports an empty field, with the key in the message.
    assert any("end_at" in f["field"] or "end_at" in f["message"] for f in proposal["fields"])
    assert db.scalar(select(Activity)) is None
    assert db.scalar(select(PendingAction)) is None


def test_activity_unknown_place_fails_at_confirm(client, db):
    """A proposal that validates but cannot be written flips to FAILED at confirm."""
    secret, headers = _make_write_token(client, "pa_act_place")
    ghost_place = str(uuid.uuid4())
    proposal = _propose(
        client,
        secret,
        "activity",
        {"name": "Ghost visit", "type": "sightseeing", "place_id": ghost_place},
    )
    assert proposal["status"] == "pending_confirmation"
    action_id = proposal["pending_action_id"]

    # The pending action is stored, but confirming cannot write the activity
    # because the referenced place does not exist (or belongs to someone else).
    resp = client.post(f"/api/v1/pending-actions/{action_id}/confirm", json={}, headers=headers)
    assert resp.status_code == 400  # PendingActionInvalidError -> 400
    action = db.scalar(select(PendingAction).where(PendingAction.id == uuid.UUID(action_id)))
    assert action.status == PendingActionStatus.FAILED
    assert db.scalar(select(Activity)) is None  # never a silent partial write


# -- timezone re-anchoring at the MCP write gate ------------------------------
# Agents estimate offsets poorly; the gate trusts the wall clock + IANA zone.


def _dt(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def test_validate_create_reanchors_wall_clock():
    from app.services.pending_action import validate_create

    payload = validate_create(
        "flight",
        {
            "origin": "SZX",
            "destination": "PVG",
            "departure_time": "2026-05-01T10:05:00+00:00",  # wrong offset
            "departure_timezone": "Asia/Shanghai",
        },
    )
    assert _dt(payload["departure_time"]) == datetime(2026, 5, 1, 2, 5, tzinfo=UTC)


def test_validate_create_reanchoring_is_idempotent():
    from app.services.pending_action import validate_create

    payload = validate_create(
        "flight",
        {
            "origin": "SZX",
            "destination": "PVG",
            "departure_time": "2026-05-01T10:05:00+08:00",  # already correct
            "departure_timezone": "Asia/Shanghai",
        },
    )
    assert _dt(payload["departure_time"]) == datetime(2026, 5, 1, 2, 5, tzinfo=UTC)


def test_validate_update_reanchors_wall_clock():
    from app.services.pending_action import validate_update

    result = validate_update(
        "train",
        str(uuid.uuid4()),
        {
            "departure_time": "2026-05-01T10:05:00+00:00",
            "departure_timezone": "Asia/Shanghai",
        },
    )
    assert _dt(result["data"]["departure_time"]) == datetime(2026, 5, 1, 2, 5, tzinfo=UTC)


def test_validate_create_leaves_non_transport_untouched():
    from app.services.pending_action import validate_create

    # A hotel has no transport time fields; re-anchoring is a no-op.
    payload = validate_create(
        "hotel",
        {"hotel": "Ryokan", "check_in": "2026-05-01", "check_out": "2026-05-02"},
    )
    assert payload["check_in"] == "2026-05-01"
