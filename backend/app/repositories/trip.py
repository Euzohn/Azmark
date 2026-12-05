import uuid

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.models.activity import Activity
from app.models.expense import Expense
from app.models.hotel import Hotel
from app.models.note import Note
from app.models.transport_record import TransportRecord
from app.models.trip import Trip
from app.models.trip_item import TripItem


class TripRepository:
    """All queries are scoped by user_id — callers must never bypass it (spec #57)."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def list_trips(
        self,
        *,
        user_id: uuid.UUID,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[Trip], int]:
        filters = [Trip.user_id == user_id]
        if search:
            like = f"%{search}%"
            filters.append(
                or_(
                    Trip.name.ilike(like),
                    Trip.origin.ilike(like),
                    Trip.destination.ilike(like),
                )
            )
        total = self.db.scalar(select(func.count()).select_from(Trip).where(*filters))
        stmt = (
            select(Trip)
            .where(*filters)
            .order_by(
                Trip.start_date.desc().nullslast(),
                Trip.created_at.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt)), int(total or 0)

    def get(self, *, user_id: uuid.UUID, trip_id: uuid.UUID) -> Trip | None:
        return self.db.scalar(select(Trip).where(Trip.id == trip_id, Trip.user_id == user_id))

    def create(self, trip: Trip, *, commit: bool = True) -> Trip:
        self.db.add(trip)
        if commit:
            self.db.commit()
        else:
            self.db.flush()
        self.db.refresh(trip)
        return trip

    def save(self, trip: Trip, *, commit: bool = True) -> Trip:
        self.db.add(trip)
        if commit:
            self.db.commit()
        else:
            self.db.flush()
        self.db.refresh(trip)
        return trip

    def delete(self, trip: Trip, *, commit: bool = True) -> None:
        self.db.delete(trip)
        if commit:
            self.db.commit()
        else:
            self.db.flush()

    def clear_records(self, *, user_id: uuid.UUID, trip_id: uuid.UUID) -> None:
        """Drop trip items and unlink records so nothing is orphaned (spec #57)."""
        self.db.execute(
            delete(TripItem).where(
                TripItem.user_id == user_id,
                TripItem.trip_id == trip_id,
            )
        )
        self.db.execute(
            update(TransportRecord)
            .where(
                TransportRecord.user_id == user_id,
                TransportRecord.trip_id == trip_id,
            )
            .values(trip_id=None)
        )
        # Mirror the DB-level ON DELETE SET NULL so SQLite (tests) behaves the
        # same as Postgres: trips detach without deleting hotels/activities.
        self.db.execute(
            update(Hotel)
            .where(Hotel.user_id == user_id, Hotel.trip_id == trip_id)
            .values(trip_id=None)
        )
        self.db.execute(
            update(Activity)
            .where(Activity.user_id == user_id, Activity.trip_id == trip_id)
            .values(trip_id=None)
        )
        # Expenses and notes are not timeline members; keep them as records
        # without a trip (and expenses keep their source link).
        self.db.execute(
            update(Expense)
            .where(Expense.user_id == user_id, Expense.trip_id == trip_id)
            .values(trip_id=None)
        )
        self.db.execute(
            update(Note)
            .where(Note.user_id == user_id, Note.trip_id == trip_id)
            .values(trip_id=None)
        )
        self.db.flush()

    def list_records(self, *, user_id: uuid.UUID, trip_id: uuid.UUID) -> list[TransportRecord]:
        """All transport records in the trip, any type (spec #15/#16)."""
        stmt = (
            select(TransportRecord)
            .where(
                TransportRecord.user_id == user_id,
                TransportRecord.trip_id == trip_id,
            )
            .order_by(
                TransportRecord.departure_time.asc().nullslast(),
                TransportRecord.created_at.asc(),
            )
        )
        return list(self.db.scalars(stmt))
