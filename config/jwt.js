// JWT gizli anahtarı koda yazılmaz, .env dosyasındaki JWT_SECRET değişkeninden okunur.
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      "JWT_SECRET tanımlı değil. .env dosyasına JWT_SECRET ekleyin (bkz. .env.example).",
    );
  }
  return secret;
}

module.exports = { getJwtSecret };
