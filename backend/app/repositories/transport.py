from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.transport_record import TransportRecord


class TransportRepository:
    """All queries are scoped by user_id — callers must never bypass it (spec #57)."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def list(
        self,
        *,
        user_id: uuid.UUID,
        record_type: str | None = "flight",
        search: str | None = None,
        status: str | None = None,
        cabin_class: str | None = None,
        carrier: str | None = None,
        trip_id: uuid.UUID | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
        sort: str = "newest",
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[TransportRecord], int]:
        filters = [TransportRecord.user_id == user_id]
        if record_type:
            filters.append(TransportRecord.type == record_type)
        if search:
            like = f"%{search}%"
            filters.append(
                or_(
                    TransportRecord.origin.ilike(like),
                    TransportRecord.destination.ilike(like),
                    TransportRecord.service_number.ilike(like),
                    TransportRecord.carrier.ilike(like),
                )
            )
        if status:
            filters.append(TransportRecord.status == status)
        if cabin_class:
            filters.append(TransportRecord.cabin_class == cabin_class)
        if carrier:
            filters.append(TransportRecord.carrier.ilike(f"%{carrier}%"))
        if trip_id is not None:
            filters.append(TransportRecord.trip_id == trip_id)
        if date_from is not None:
            filters.append(func.date(TransportRecord.departure_time) >= date_from)
        if date_to is not None:
            filters.append(func.date(TransportRecord.departure_time) <= date_to)

        # Spec #23 sort options. "newest" keeps the historic list behaviour;
        # "departure"/"arrival" are chronological for planning, while
        # "created" reflects when the row was added.
        if sort == "oldest":
            order_by = (
                TransportRecord.departure_time.asc().nullslast(),
                TransportRecord.created_at.asc(),
            )
        elif sort == "departure":
            order_by = (
                TransportRecord.departure_time.asc().nullslast(),
                TransportRecord.created_at.asc(),
            )
        elif sort == "arrival":
            order_by = (
                TransportRecord.arrival_time.asc().nullslast(),
                TransportRecord.created_at.asc(),
            )
        elif sort == "created":
            order_by = (TransportRecord.created_at.desc(), TransportRecord.id)
        else:  # newest
            order_by = (
                TransportRecord.departure_time.desc().nullslast(),
                TransportRecord.created_at.desc(),
            )

        total = self.db.scalar(select(func.count()).select_from(TransportRecord).where(*filters))
        stmt = (
            select(TransportRecord)
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt)), int(total or 0)

    def get(self, *, user_id: uuid.UUID, record_id: uuid.UUID) -> TransportRecord | None:
        return self.db.scalar(
            select(TransportRecord).where(
                TransportRecord.id == record_id,
                TransportRecord.user_id == user_id,
            )
        )

    def list_all(
        self,
        *,
        user_id: uuid.UUID,
        limit: int | None = None,
        trip_id: uuid.UUID | None = None,
    ) -> list[TransportRecord]:
        """Return all records for a user ordered by departure time desc.

        No hard cap by default: dashboard / statistics / wrapped / timeline /
        map must never silently drop rows once a user passes 10,000 records
        (spec #71); export has always streamed unbounded. Callers that want to
        bound the result — e.g. AI tool context — pass an explicit ``limit``.
        """
        stmt = (
            select(TransportRecord)
            .where(TransportRecord.user_id == user_id)
            .order_by(
                TransportRecord.departure_time.desc().nullslast(),
                TransportRecord.created_at.desc(),
            )
            .limit(limit)
        )
        if trip_id is not None:
            stmt = stmt.where(TransportRecord.trip_id == trip_id)
        return list(self.db.scalars(stmt))

    def search(
        self,
        *,
        user_id: uuid.UUID,
        query: str,
        record_type: str | None = None,
        limit: int = 20,
    ) -> list[TransportRecord]:
        """Keyword search across a user's records regardless of transport type.

        Only ever scoped to one user (spec #57); used by the AI agent (spec #31).
        """
        like = f"%{query}%"
        filters = [
            TransportRecord.user_id == user_id,
            or_(
                TransportRecord.origin.ilike(like),
                TransportRecord.destination.ilike(like),
                TransportRecord.service_number.ilike(like),
                TransportRecord.carrier.ilike(like),
            ),
        ]
        if record_type:
            filters.append(TransportRecord.type == record_type)
        stmt = (
            select(TransportRecord)
            .where(*filters)
            .order_by(
                TransportRecord.departure_time.desc().nullslast(),
                TransportRecord.created_at.desc(),
            )
            .limit(limit)
        )
        return list(self.db.scalars(stmt))

    def create(self, record: TransportRecord) -> TransportRecord:
        self.db.add(record)
        self.db.flush()
        self.db.refresh(record)
        return record

    def save(self, record: TransportRecord) -> TransportRecord:
        self.db.add(record)
        self.db.flush()
        self.db.refresh(record)
        return record

    def find_by_signature(
        self,
        *,
        user_id: uuid.UUID,
        signature: str,
    ) -> TransportRecord | None:
        """Find a record by its deduplication signature (spec #41)."""
        # The signature format: type|date|carrier|number|origin|destination
        parts = signature.split("|", 5)
        if len(parts) != 6:
            return None
        _, dep_date, carrier, number, origin, destination = parts

        filters = [
            TransportRecord.user_id == user_id,
            TransportRecord.type == parts[0],
        ]
        if dep_date:
            # Bind a real date object: `func.date()` is NullType, so comparing it
            # to a plain string makes PostgreSQL reject `date = varchar`.
            filters.append(
                func.date(TransportRecord.departure_time) == date.fromisoformat(dep_date)
            )
        else:
            filters.append(TransportRecord.departure_time.is_(None))

        def _match(column, value: str):
            return column.ilike(value) if value else column.is_(None)

        filters.append(_match(TransportRecord.carrier, carrier))
        filters.append(_match(TransportRecord.service_number, number))
        filters.append(_match(TransportRecord.origin, origin))
        filters.append(_match(TransportRecord.destination, destination))

        stmt = select(TransportRecord).where(*filters)
        return self.db.scalar(stmt)

    def delete(self, record: TransportRecord) -> None:
        self.db.delete(record)
        self.db.flush()
