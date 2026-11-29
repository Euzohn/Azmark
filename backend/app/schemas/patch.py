"""Shared null guard for PATCH (Update) schemas.

Update schemas make every field optional so an omitted field stays unchanged.
But a field backed by a NOT NULL column must reject an *explicit* null with
422 — letting it through reaches the database as an IntegrityError (500).
"""

from pydantic import field_validator


def reject_null(*fields: str):
    """Assign as a class attribute: explicit null on a required column → 422."""

    @field_validator(*fields, mode="after")
    @classmethod
    def _reject_explicit_null(cls, value):
        if value is None:
            raise ValueError("cannot be null; omit the field to leave it unchanged")
        return value

    return _reject_explicit_null
