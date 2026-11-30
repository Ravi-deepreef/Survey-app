"""Request bodies for change-password (X2) and Google SSO (X8).

Responses reuse ``UserOut`` / ``TokenResponse`` from ``app.schemas.auth``.
Password rules are checked in the service so the 422 ``detail`` is a plain
string, as in ``docs/api-examples.json``.
"""

from pydantic import BaseModel, Field


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(min_length=1)
