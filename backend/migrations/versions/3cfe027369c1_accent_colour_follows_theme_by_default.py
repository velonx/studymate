"""accent colour follows theme by default

Revision ID: 3cfe027369c1
Revises: eac275562626
Create Date: 2026-11-02 08:31:07.800818

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '3cfe027369c1'
down_revision: Union[str, None] = 'eac275562626'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Everyone had the old hard-coded orange, which was never a real choice.
    op.execute("UPDATE user_preferences SET accent_color = 'default' WHERE accent_color = '#E8730C'")


def downgrade() -> None:
    op.execute("UPDATE user_preferences SET accent_color = '#E8730C' WHERE accent_color = 'default'")
