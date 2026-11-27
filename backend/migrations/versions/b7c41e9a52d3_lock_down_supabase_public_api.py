"""lock down Supabase's public API on our tables

Supabase exposes every table in the `public` schema through its own REST API, and by default grants
the public `anon` and `authenticated` roles full access to them. StudyMate never uses that API (the
backend connects directly as the table owner), so this closes it: row-level security on with no
policies, and no privileges for those roles, now and for tables created later.

Does nothing on a plain PostgreSQL (no `anon` role) or on SQLite.

Revision ID: b7c41e9a52d3
Revises: 30486714b39c
Create Date: 2026-11-08 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op

revision: str = "b7c41e9a52d3"
down_revision: Union[str, None] = "30486714b39c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

LOCK_DOWN = """
DO $$
DECLARE r record; api_role text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    RETURN;  -- not Supabase
  END IF;

  -- With RLS on and no policies, only the table owner (our backend) can touch the rows.
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;

  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', api_role);
      -- Tables created by later migrations start closed too.
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
"""


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute(LOCK_DOWN)


def downgrade() -> None:
    # Deliberately does not re-open access to the public API.
    pass
