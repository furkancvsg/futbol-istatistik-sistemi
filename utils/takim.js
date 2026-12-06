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
    .replace(/[^a-z0-9]/g, "");
}

// Takım Admini'nin sorumlu olduğu takım ile verilen takım aynı mı?
function isSameTeam(a, b) {
  const na = normalizeTeam(a);
  return na !== "" && na === normalizeTeam(b);
}

module.exports = { normalizeTeam, isSameTeam };
