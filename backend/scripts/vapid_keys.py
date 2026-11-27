"""Print a new VAPID key pair for task reminders.

    python -m scripts.vapid_keys

Put both lines in the API's environment (deploy/.env.production). Keep the private key secret;
if it changes, every device has to turn reminders on again.
"""

import base64

from cryptography.hazmat.primitives import serialization
from py_vapid import Vapid01


def b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


v = Vapid01()
v.generate_keys()
private = v.private_key.private_numbers().private_value.to_bytes(32, "big")
public = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
print(f"VAPID_PRIVATE_KEY={b64(private)}")
print(f"VAPID_PUBLIC_KEY={b64(public)}")
