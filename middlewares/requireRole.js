// authMiddleware'den sonra kullanılır. Kullanıcının rolü izin verilen roller
// arasında değilse isteği 403 ile reddeder.
// Örnek: router.post("/", authMiddleware, requireRole("Admin", "Süper Admin"), ...)
module.exports =
  (...allowedRoles) =>
  (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "Bu işlem için yetkiniz bulunmamaktadır." });
    }
    next();
  };
