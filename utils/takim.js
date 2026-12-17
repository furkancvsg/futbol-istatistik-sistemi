// Takım isimlerini karşılaştırmak için tek bir standart biçime çevirir.
// "Fenerbahçe", " fenerbahce ", "FENERBAHÇE" -> "fenerbahce"
// Yetki kontrollerinin hepsi bu fonksiyonu kullanmalı ki Türkçe karakterli
// takımlarda (Fenerbahçe, Beşiktaş...) eşleşme hatası olmasın.
function normalizeTeam(metin) {
  if (!metin) return "";
  return metin
    .toString()
    .trim()
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/đ/g, "d")
    // Diğer aksanlı harfler (Džeko, Sánchez, Tadić): harfi aksanından ayırıp aksanı at
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Takım Admini'nin sorumlu olduğu takım ile verilen takım aynı mı?
function isSameTeam(a, b) {
  const na = normalizeTeam(a);
  return na !== "" && na === normalizeTeam(b);
}

// Ligdeki takımlar arasında verilen isme karşılık gelen takımın resmi adını
// döndürür ("fenerbahce" -> "Fenerbahçe"). Ligde yoksa null döner.
async function resmiTakimAdi(isim) {
  if (!normalizeTeam(isim)) return null;
  const Team = require("../models/Teams");
  const takimlar = await Team.find({}, "name");
  const bulunan = takimlar.find((t) => isSameTeam(t.name, isim));
  return bulunan ? bulunan.name : null;
}

// Verilen isme karşılık gelen ligdeki takımı ({ _id, name }) döndürür.
// "fenerbahce" -> Fenerbahçe takımı. Ligde yoksa null.
async function takimBul(isim) {
  if (!normalizeTeam(isim)) return null;
  const Team = require("../models/Teams");
  const takimlar = await Team.find({}, "name");
  return takimlar.find((t) => isSameTeam(t.name, isim)) || null;
}

// Kimliği verilen takımın adı (takım silinmiş ya da kimlik boşsa "")
async function takimAdi(teamId) {
  if (!teamId) return "";
  const Team = require("../models/Teams");
  const takim = await Team.findById(teamId, "name");
  return takim ? takim.name : "";
}

module.exports = { normalizeTeam, isSameTeam, resmiTakimAdi, takimBul, takimAdi };
