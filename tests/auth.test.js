const jwt = require("jsonwebtoken");
const httpMocks = require("node-mocks-http");
const User = require("../models/User");

jest.mock("../models/User");
const authMiddleware = require("../middlewares/authMiddleware");
const requireRole = require("../middlewares/requireRole");

process.env.JWT_SECRET = "test-secret";

describe("authMiddleware", () => {
  it("token yoksa 401 dönmeli", async () => {
    const req = httpMocks.createRequest();
    const res = httpMocks.createResponse();
    const next = jest.fn();

    await authMiddleware(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("yanlış anahtarla imzalanmış token'ı reddetmeli", async () => {
    const token = jwt.sign({ role: "Kurucu Admin" }, "baska-anahtar");
    const req = httpMocks.createRequest({
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = httpMocks.createResponse();
    const next = jest.fn();

    await authMiddleware(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("rolü token'dan değil veritabanından okumalı", async () => {
    // Token alındığında Admin'di, sonra Kurucu Admin yetkisini kaldırdı
    const token = jwt.sign(
      { id: "1", role: "Admin", responsibleTeam: "Galatasaray" },
      "test-secret",
    );
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({
        _id: "1",
        username: "furkan",
        role: "Kullanıcı",
        responsibleTeam: "",
      }),
    });
    const req = httpMocks.createRequest({
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = httpMocks.createResponse();
    const next = jest.fn();

    await authMiddleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user.role).toBe("Kullanıcı");
  });

  it("silinmiş hesabın token'ını reddetmeli", async () => {
    const token = jwt.sign({ id: "1", role: "Admin" }, "test-secret");
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue(null),
    });
    const req = httpMocks.createRequest({
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = httpMocks.createResponse();
    const next = jest.fn();

    await authMiddleware(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });
});

describe("requireRole", () => {
  it("izin verilmeyen rolü 403 ile reddetmeli", () => {
    const req = httpMocks.createRequest();
    req.user = { role: "Kullanıcı" };
    const res = httpMocks.createResponse();
    const next = jest.fn();

    requireRole("Admin", "Süper Admin", "Kurucu Admin")(req, res, next);

    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("izin verilen rolde devam etmeli", () => {
    const req = httpMocks.createRequest();
    req.user = { role: "Kurucu Admin" };
    const res = httpMocks.createResponse();
    const next = jest.fn();

    requireRole("Kurucu Admin")(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });
});
