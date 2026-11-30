from app.security import hash_password, verify_password


def test_hash_is_not_plaintext_and_verifies():
    h = hash_password("survey123")
    assert h != "survey123"
    assert h.startswith("$2")
    assert verify_password("survey123", h)


def test_wrong_password_fails():
    assert not verify_password("nope", hash_password("survey123"))


def test_garbage_hash_fails_closed():
    assert not verify_password("x", "not-a-bcrypt-hash")
