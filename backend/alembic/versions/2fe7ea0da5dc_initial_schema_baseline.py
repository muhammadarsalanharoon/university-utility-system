"""initial_schema_baseline

Revision ID: 2fe7ea0da5dc
Revises: 
Create Date: 2026-11-21 23:47:55.656309

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector


# revision identifiers, used by Alembic.
revision: str = '2fe7ea0da5dc'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = Inspector.from_engine(bind)
    existing_tables = inspector.get_table_names()

    from app.database import Base
    import app.models  # noqa: F401

    if not existing_tables or "users" not in existing_tables:
        # Fresh database: create full schema from metadata
        Base.metadata.create_all(bind=bind)
    else:
        # Existing database: ensure all tables exist then update indexes/columns
        Base.metadata.create_all(bind=bind)

        # Apply indexes if not already created
        try:
            with op.batch_alter_table('attendances', schema=None) as batch_op:
                batch_op.create_index(batch_op.f('ix_attendances_device_id'), ['device_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_attendances_marked_at'), ['marked_at'], unique=False)
                batch_op.create_index(batch_op.f('ix_attendances_session_id'), ['session_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_attendances_status'), ['status'], unique=False)
                batch_op.create_index(batch_op.f('ix_attendances_student_id'), ['student_id'], unique=False)
        except Exception:
            pass

        try:
            with op.batch_alter_table('equipment_bookings', schema=None) as batch_op:
                batch_op.create_index(batch_op.f('ix_equipment_bookings_approved_by'), ['approved_by'], unique=False)
                batch_op.create_index(batch_op.f('ix_equipment_bookings_equipment_id'), ['equipment_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_equipment_bookings_start_time'), ['start_time'], unique=False)
                batch_op.create_index(batch_op.f('ix_equipment_bookings_status'), ['status'], unique=False)
                batch_op.create_index(batch_op.f('ix_equipment_bookings_user_id'), ['user_id'], unique=False)
        except Exception:
            pass

        try:
            with op.batch_alter_table('notifications', schema=None) as batch_op:
                batch_op.create_index(batch_op.f('ix_notifications_created_at'), ['created_at'], unique=False)
                batch_op.create_index(batch_op.f('ix_notifications_event_key'), ['event_key'], unique=False)
                batch_op.create_index(batch_op.f('ix_notifications_is_read'), ['is_read'], unique=False)
                batch_op.create_index(batch_op.f('ix_notifications_type'), ['type'], unique=False)
                batch_op.create_index(batch_op.f('ix_notifications_user_id'), ['user_id'], unique=False)
        except Exception:
            pass

        try:
            with op.batch_alter_table('resource_loans', schema=None) as batch_op:
                batch_op.create_index(batch_op.f('ix_resource_loans_due_date'), ['due_date'], unique=False)
                batch_op.create_index(batch_op.f('ix_resource_loans_issued_at'), ['issued_at'], unique=False)
                batch_op.create_index(batch_op.f('ix_resource_loans_resource_id'), ['resource_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_resource_loans_returned_at'), ['returned_at'], unique=False)
                batch_op.create_index(batch_op.f('ix_resource_loans_student_id'), ['student_id'], unique=False)
        except Exception:
            pass

        try:
            with op.batch_alter_table('sessions', schema=None) as batch_op:
                batch_op.create_index(batch_op.f('ix_sessions_batch_id'), ['batch_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_sessions_date'), ['date'], unique=False)
                batch_op.create_index(batch_op.f('ix_sessions_section_id'), ['section_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_sessions_start_time'), ['start_time'], unique=False)
                batch_op.create_index(batch_op.f('ix_sessions_subject_id'), ['subject_id'], unique=False)
        except Exception:
            pass

        try:
            with op.batch_alter_table('users', schema=None) as batch_op:
                batch_op.create_index(batch_op.f('ix_users_batch_id'), ['batch_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_users_department_id'), ['department_id'], unique=False)
                batch_op.create_index(batch_op.f('ix_users_section_id'), ['section_id'], unique=False)
        except Exception:
            pass


def downgrade() -> None:
    pass
