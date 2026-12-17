from werkzeug.security import generate_password_hash, check_password_hash

def hash_password(password: str) -> str:
    """Hashes password securely using Werkzeug's default PBKDF2/scrypt implementation."""
    return generate_password_hash(password, method='scrypt')

def verify_password(password: str, hashed: str) -> bool:
    """Verifies plain password against stored hash."""
    if not hashed:
        return False
    return check_password_hash(hashed, password)
