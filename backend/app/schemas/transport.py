import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.core.timezones import normalize_timezone
from app.schemas.patch import reject_null
from app.schemas.status import RecordStatus


def _normalize_tz(value: object) -> object:
    """Pydantic before-validator: offset strings → IANA names."""
    return normalize_timezone(value) if isinstance(value, str) else value


class FlightBase(BaseModel):
    @field_validator("departure_timezone", "arrival_timezone", mode="before")
    @classmethod
    def _normalize_timezone(cls, value: object) -> object:
        return _normalize_tz(value)

    status: str = Field(default="scheduled", max_length=20)
    departure_time: datetime | None = None
    arrival_time: datetime | None = None
    actual_departure_time: datetime | None = None
    actual_arrival_time: datetime | None = None
    departure_timezone: str | None = Field(default=None, max_length=64)
    arrival_timezone: str | None = Field(default=None, max_length=64)
    origin: str | None = Field(default=None, max_length=120)
    destination: str | None = Field(default=None, max_length=120)
    carrier: str | None = Field(default=None, max_length=120)
    airline_code: str | None = Field(default=None, max_length=3)
    service_number: str | None = Field(default=None, max_length=40)
    cabin_class: str | None = Field(default=None, max_length=20)
    seat: str | None = Field(default=None, max_length=10)
    seat_type: str | None = Field(default=None, max_length=20)
    departure_terminal: str | None = Field(default=None, max_length=20)
    departure_gate: str | None = Field(default=None, max_length=20)
    arrival_terminal: str | None = Field(default=None, max_length=20)
    arrival_gate: str | None = Field(default=None, max_length=20)
    check_in_desk: str | None = Field(default=None, max_length=20)
    baggage_belt: str | None = Field(default=None, max_length=20)
    aircraft_model: str | None = Field(default=None, max_length=60)
    aircraft_reg: str | None = Field(default=None, max_length=20)
    booking_reference: str | None = Field(default=None, max_length=64)
    ticket_number: str | None = Field(default=None, max_length=64)
    purchase_credential_type: str | None = Field(default=None, max_length=20)
    purchase_credential: str | None = Field(default=None, max_length=64)
    price: Decimal | None = None
    currency: str | None = Field(default=None, max_length=3)
    distance: Decimal | None = None
    notes: str | None = None
    trip_id: uuid.UUID | None = None


class FlightCreate(FlightBase):
    departure_time: AwareDatetime | None = None
    arrival_time: AwareDatetime | None = None
    actual_departure_time: AwareDatetime | None = None
    actual_arrival_time: AwareDatetime | None = None
    origin: str = Field(min_length=1, max_length=120)
    destination: str = Field(min_length=1, max_length=120)
    status: RecordStatus = "scheduled"


class FlightUpdate(BaseModel):
    _no_null = reject_null("status")

    @field_validator("departure_timezone", "arrival_timezone", mode="before")
    @classmethod
    def _normalize_timezone(cls, value: object) -> object:
        return _normalize_tz(value)

    status: RecordStatus | None = None
    departure_time: AwareDatetime | None = None
    arrival_time: AwareDatetime | None = None
    actual_departure_time: AwareDatetime | None = None
    actual_arrival_time: AwareDatetime | None = None
    departure_timezone: str | None = Field(default=None, max_length=64)
    arrival_timezone: str | None = Field(default=None, max_length=64)
    origin: str | None = Field(default=None, max_length=120)
    destination: str | None = Field(default=None, max_length=120)
    carrier: str | None = Field(default=None, max_length=120)
    airline_code: str | None = Field(default=None, max_length=3)
    service_number: str | None = Field(default=None, max_length=40)
    cabin_class: str | None = Field(default=None, max_length=20)
    seat: str | None = Field(default=None, max_length=10)
    seat_type: str | None = Field(default=None, max_length=20)
    departure_terminal: str | None = Field(default=None, max_length=20)
    departure_gate: str | None = Field(default=None, max_length=20)
    arrival_terminal: str | None = Field(default=None, max_length=20)
    arrival_gate: str | None = Field(default=None, max_length=20)
    check_in_desk: str | None = Field(default=None, max_length=20)
    baggage_belt: str | None = Field(default=None, max_length=20)
    aircraft_model: str | None = Field(default=None, max_length=60)
    aircraft_reg: str | None = Field(default=None, max_length=20)
    booking_reference: str | None = Field(default=None, max_length=64)
    ticket_number: str | None = Field(default=None, max_length=64)
    purchase_credential_type: str | None = Field(default=None, max_length=20)
    purchase_credential: str | None = Field(default=None, max_length=64)
    price: Decimal | None = None
    currency: str | None = Field(default=None, max_length=3)
    distance: Decimal | None = None
    notes: str | None = None
    trip_id: uuid.UUID | None = None


class FlightRead(FlightBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    type: str
    trip_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class FlightList(BaseModel):
    items: list[FlightRead]
    total: int
    page: int
    page_size: int


class TrainBase(BaseModel):
    @field_validator("departure_timezone", "arrival_timezone", mode="before")
    @classmethod
    def _normalize_timezone(cls, value: object) -> object:
        return _normalize_tz(value)

    status: str = Field(default="scheduled", max_length=20)
    departure_time: datetime | None = None
    arrival_time: datetime | None = None
    actual_departure_time: datetime | None = None
    actual_arrival_time: datetime | None = None
    departure_timezone: str | None = Field(default=None, max_length=64)
    arrival_timezone: str | None = Field(default=None, max_length=64)
    origin: str | None = Field(default=None, max_length=120)
    destination: str | None = Field(default=None, max_length=120)
    carrier: str | None = Field(default=None, max_length=120)
    service_number: str | None = Field(default=None, max_length=40)
    cabin_class: str | None = Field(default=None, max_length=20)
    seat: str | None = Field(default=None, max_length=10)
    train_type: str | None = Field(default=None, max_length=30)
    carriage: str | None = Field(default=None, max_length=20)
    seat_type: str | None = Field(default=None, max_length=20)
    ticket_type: str | None = Field(default=None, max_length=30)
    departure_gate: str | None = Field(default=None, max_length=20)
    arrival_gate: str | None = Field(default=None, max_length=20)
    booking_reference: str | None = Field(default=None, max_length=64)
    ticket_number: str | None = Field(default=None, max_length=64)
    purchase_credential_type: str | None = Field(default=None, max_length=20)
    purchase_credential: str | None = Field(default=None, max_length=64)
    price: Decimal | None = None
    currency: str | None = Field(default=None, max_length=3)
    distance: Decimal | None = None
    notes: str | None = None
    trip_id: uuid.UUID | None = None


class TrainCreate(TrainBase):
    departure_time: AwareDatetime | None = None
    arrival_time: AwareDatetime | None = None
    actual_departure_time: AwareDatetime | None = None
    actual_arrival_time: AwareDatetime | None = None
    origin: str = Field(min_length=1, max_length=120)
    destination: str = Field(min_length=1, max_length=120)
    status: RecordStatus = "scheduled"


class TrainUpdate(BaseModel):
    _no_null = reject_null("status")

    @field_validator("departure_timezone", "arrival_timezone", mode="before")
    @classmethod
    def _normalize_timezone(cls, value: object) -> object:
        return _normalize_tz(value)

    status: RecordStatus | None = None
    departure_time: AwareDatetime | None = None
    arrival_time: AwareDatetime | None = None
    actual_departure_time: AwareDatetime | None = None
    actual_arrival_time: AwareDatetime | None = None
    departure_timezone: str | None = Field(default=None, max_length=64)
    arrival_timezone: str | None = Field(default=None, max_length=64)
    origin: str | None = Field(default=None, max_length=120)
    destination: str | None = Field(default=None, max_length=120)
    carrier: str | None = Field(default=None, max_length=120)
    service_number: str | None = Field(default=None, max_length=40)
    cabin_class: str | None = Field(default=None, max_length=20)
    seat: str | None = Field(default=None, max_length=10)
    train_type: str | None = Field(default=None, max_length=30)
    carriage: str | None = Field(default=None, max_length=20)
    seat_type: str | None = Field(default=None, max_length=20)
    ticket_type: str | None = Field(default=None, max_length=30)
    departure_gate: str | None = Field(default=None, max_length=20)
    arrival_gate: str | None = Field(default=None, max_length=20)
    booking_reference: str | None = Field(default=None, max_length=64)
    ticket_number: str | None = Field(default=None, max_length=64)
    purchase_credential_type: str | None = Field(default=None, max_length=20)
    purchase_credential: str | None = Field(default=None, max_length=64)
    price: Decimal | None = None
    currency: str | None = Field(default=None, max_length=3)
    distance: Decimal | None = None
    notes: str | None = None
    trip_id: uuid.UUID | None = None


class TrainRead(TrainBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    type: str
    trip_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class TrainList(BaseModel):
    items: list[TrainRead]
    total: int
    page: int
    page_size: int


class OtherTransportBase(BaseModel):
    @field_validator("departure_timezone", "arrival_timezone", mode="before")
    @classmethod
    def _normalize_timezone(cls, value: object) -> object:
        return _normalize_tz(value)

    status: str = Field(default="scheduled", max_length=20)
    departure_time: datetime | None = None
    arrival_time: datetime | None = None
    actual_departure_time: datetime | None = None
    actual_arrival_time: datetime | None = None
    departure_timezone: str | None = Field(default=None, max_length=64)
    arrival_timezone: str | None = Field(default=None, max_length=64)
    origin: str | None = Field(default=None, max_length=120)
    destination: str | None = Field(default=None, max_length=120)
    carrier: str | None = Field(default=None, max_length=120)
    service_number: str | None = Field(default=None, max_length=40)
    vehicle_type: str | None = Field(default=None, max_length=30)
    seat: str | None = Field(default=None, max_length=10)
    departure_gate: str | None = Field(default=None, max_length=20)
    arrival_gate: str | None = Field(default=None, max_length=20)
    booking_reference: str | None = Field(default=None, max_length=64)
    ticket_number: str | None = Field(default=None, max_length=64)
    purchase_credential_type: str | None = Field(default=None, max_length=20)
    purchase_credential: str | None = Field(default=None, max_length=64)
    price: Decimal | None = None
    currency: str | None = Field(default=None, max_length=3)
    distance: Decimal | None = None
    notes: str | None = None
    trip_id: uuid.UUID | None = None


class OtherTransportCreate(OtherTransportBase):
    departure_time: AwareDatetime | None = None
    arrival_time: AwareDatetime | None = None
    actual_departure_time: AwareDatetime | None = None
    actual_arrival_time: AwareDatetime | None = None
    origin: str = Field(min_length=1, max_length=120)
    destination: str = Field(min_length=1, max_length=120)
    status: RecordStatus = "scheduled"


class OtherTransportUpdate(BaseModel):
    _no_null = reject_null("status")

    @field_validator("departure_timezone", "arrival_timezone", mode="before")
    @classmethod
    def _normalize_timezone(cls, value: object) -> object:
        return _normalize_tz(value)

    status: RecordStatus | None = None
    departure_time: AwareDatetime | None = None
    arrival_time: AwareDatetime | None = None
    actual_departure_time: AwareDatetime | None = None
    actual_arrival_time: AwareDatetime | None = None
    departure_timezone: str | None = Field(default=None, max_length=64)
    arrival_timezone: str | None = Field(default=None, max_length=64)
    origin: str | None = Field(default=None, max_length=120)
    destination: str | None = Field(default=None, max_length=120)
    carrier: str | None = Field(default=None, max_length=120)
    service_number: str | None = Field(default=None, max_length=40)
    vehicle_type: str | None = Field(default=None, max_length=30)
    seat: str | None = Field(default=None, max_length=10)
    departure_gate: str | None = Field(default=None, max_length=20)
    arrival_gate: str | None = Field(default=None, max_length=20)
    booking_reference: str | None = Field(default=None, max_length=64)
    ticket_number: str | None = Field(default=None, max_length=64)
    purchase_credential_type: str | None = Field(default=None, max_length=20)
    purchase_credential: str | None = Field(default=None, max_length=64)
    price: Decimal | None = None
    currency: str | None = Field(default=None, max_length=3)
    distance: Decimal | None = None
    notes: str | None = None
    trip_id: uuid.UUID | None = None


class OtherTransportRead(OtherTransportBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    type: str
    trip_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class OtherTransportList(BaseModel):
    items: list[OtherTransportRead]
    total: int
    page: int
    page_size: int
