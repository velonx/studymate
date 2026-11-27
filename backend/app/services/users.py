from app.models import User
from app.schemas.auth import MeOut, PreferencesOut, ProfileOut


def to_me(user: User) -> MeOut:
    return MeOut(
        id=user.id,
        email=user.email,
        auth_provider=user.auth_provider,
        profile=ProfileOut.model_validate(user.profile),
        preferences=PreferencesOut.model_validate(user.preferences),
    )
