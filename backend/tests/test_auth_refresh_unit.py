from auth_refresh import hash_refresh


def test_refresh_hash_stable():
    assert hash_refresh("abc") == hash_refresh("abc")
    assert hash_refresh("abc") != hash_refresh("abd")
