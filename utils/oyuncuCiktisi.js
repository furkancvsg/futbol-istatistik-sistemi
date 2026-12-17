// Oyuncuyu API cevabına çevirir: teamId kimlik olarak kalır, takımın adı da
// "team" alanıyla eklenir. Ön yüz ve API kullanıcıları takım adını ayrıca sormak zorunda kalmaz.
//
// teamId populate edilmişse ({ _id, name }) ad oradan alınır; edilmemişse
// takimAdi parametresi kullanılır.
function oyuncuCiktisi(oyuncu, takimAdi) {
  if (!oyuncu) return oyuncu;
  const o = typeof oyuncu.toObject === "function" ? oyuncu.toObject() : { ...oyuncu };
  const doldurulmus = o.teamId && typeof o.teamId === "object" && "name" in o.teamId;
  return {
    ...o,
    teamId: doldurulmus ? o.teamId._id : (o.teamId ?? null),
    team: doldurulmus ? o.teamId.name : (takimAdi ?? null),
  };
}

module.exports = { oyuncuCiktisi };
