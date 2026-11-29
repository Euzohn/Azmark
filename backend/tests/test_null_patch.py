"""PATCH with an explicit null must never 500.

Update schemas accept null for optional fields (clearing them) but reject it
with 422 for fields backed by NOT NULL columns — before the request reaches
the database. The sweep over every updatable field keeps future schemas
honest: a new nullable field on a required column would resurface as a 500.
"""

from io import BytesIO

import pytest
from PIL import Image

from app.schemas.activity import ActivityUpdate
from app.schemas.expense import ExpenseUpdate
from app.schemas.hotel import HotelUpdate
from app.schemas.note import NoteUpdate
from app.schemas.place import PlaceUpdate
from app.schemas.transport import FlightUpdate, OtherTransportUpdate, TrainUpdate
from app.schemas.trip import TripUpdate
from tests.conftest import auth_headers, register_and_login

CASES = [
    ("/flights", {"origin": "HKG", "destination": "SIN"}, FlightUpdate),
    ("/trains", {"origin": "北京南", "destination": "上海虹桥"}, TrainUpdate),
    ("/other-transports", {"origin": "A站", "destination": "B站"}, OtherTransportUpdate),
    ("/hotels", {"hotel": "Test Hotel", "check_in": "2026-04-29"}, HotelUpdate),
    ("/activities", {"name": "Test Activity"}, ActivityUpdate),
    ("/expenses", {"amount": "10.00", "currency": "CNY"}, ExpenseUpdate),
    ("/places", {"name": "Test Place"}, PlaceUpdate),
    ("/notes", {"title": "Test Note"}, NoteUpdate),
    ("/trips", {"name": "Test Trip"}, TripUpdate),
]

REQUIRED = {
    "/flights": ["status"],
    "/trains": ["status"],
    "/other-transports": ["status"],
    "/hotels": ["hotel", "check_in", "status"],
    "/activities": ["name", "type"],
    "/expenses": ["category", "amount", "currency"],
    "/places": ["type", "name"],
    "/notes": ["title"],
    "/trips": ["name", "status", "timeline_order_mode"],
}


def _headers(client, username: str) -> dict[str, str]:
    return auth_headers(register_and_login(client, username)["access_token"])


@pytest.mark.parametrize(("path", "payload", "schema"), CASES, ids=[c[0] for c in CASES])
def test_null_patch_never_500(client, path, payload, schema):
    headers = _headers(client, f"null_sweep{path.strip('/').replace('-', '_')}")
    created = client.post(f"/api/v1{path}", json=payload, headers=headers)
    assert created.status_code in (200, 201), created.text
    rid = created.json()["id"]
    for field in schema.model_fields:
        resp = client.patch(f"/api/v1{path}/{rid}", json={field: None}, headers=headers)
        assert resp.status_code in (200, 422), (path, field, resp.status_code, resp.text)


@pytest.mark.parametrize(("path", "payload", "schema"), CASES, ids=[c[0] for c in CASES])
def test_null_patch_required_fields_rejected(client, path, payload, schema):
    headers = _headers(client, f"null_req{path.strip('/').replace('-', '_')}")
    created = client.post(f"/api/v1{path}", json=payload, headers=headers)
    assert created.status_code in (200, 201), created.text
    rid = created.json()["id"]
    for field in REQUIRED[path]:
        resp = client.patch(f"/api/v1{path}/{rid}", json={field: None}, headers=headers)
        assert resp.status_code == 422, (path, field, resp.status_code, resp.text)
    # The record is untouched by the rejected patches.
    got = client.get(f"/api/v1{path}/{rid}", headers=headers)
    assert got.status_code == 200


def test_null_patch_clears_optional_field(client):
    headers = _headers(client, "null_optional")
    created = client.post(
        "/api/v1/hotels",
        json={"hotel": "Optional Hotel", "check_in": "2026-04-29", "notes": "to clear"},
        headers=headers,
    ).json()
    resp = client.patch(f"/api/v1/hotels/{created['id']}", json={"notes": None}, headers=headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["notes"] is None


def test_null_patch_profile_rejects_required_preferences(client):
    headers = _headers(client, "null_profile")
    for field in ("locale", "timezone", "currency"):
        resp = client.patch("/api/v1/auth/me", json={field: None}, headers=headers)
        assert resp.status_code == 422, (field, resp.status_code, resp.text)
    # email is nullable: clearing it stays allowed.
    resp = client.patch("/api/v1/auth/me", json={"email": None}, headers=headers)
    assert resp.status_code == 200, resp.text


def test_null_patch_photo_filename_rejected(client):
    headers = _headers(client, "null_photo")
    buffer = BytesIO()
    Image.new("RGB", (8, 8), (120, 30, 30)).save(buffer, format="JPEG")
    uploaded = client.post(
        "/api/v1/photos",
        files={"file": ("photo.jpg", buffer.getvalue(), "image/jpeg")},
        headers=headers,
    )
    assert uploaded.status_code in (200, 201), uploaded.text
    photo_id = uploaded.json()["id"]
    resp = client.patch(f"/api/v1/photos/{photo_id}", json={"filename": None}, headers=headers)
    assert resp.status_code == 422, resp.text


def test_null_patch_trip_item_sort_order_rejected(client):
    headers = _headers(client, "null_trip_item")
    trip = client.post("/api/v1/trips", json={"name": "Item Trip"}, headers=headers).json()
    client.post(
        "/api/v1/flights",
        json={"origin": "HKG", "destination": "SIN", "trip_id": trip["id"]},
        headers=headers,
    )
    detail = client.get(f"/api/v1/trips/{trip['id']}", headers=headers).json()
    item_id = detail["items"][0]["id"]
    resp = client.patch(
        f"/api/v1/trips/{trip['id']}/items/{item_id}",
        json={"sort_order": None},
        headers=headers,
    )
    assert resp.status_code == 422, resp.text
