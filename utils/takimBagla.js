const { isSameTeam } = require("./takim");

// Eski (isimle bağlı) oyuncuları ligdeki takımlarla eşleştirir.
// Dönüş: eslesenler [{ _id, teamId }] ve takımı bulunamayan oyuncular.
function takimEslestir(oyuncular, takimlar) {
  const eslesenler = [];
  const eslesmeyenler = [];
  for (const oyuncu of oyuncular) {
    const takim = takimlar.find((t) => isSameTeam(t.name, oyuncu.team));
    if (takim) eslesenler.push({ _id: oyuncu._id, teamId: takim._id });
    else eslesmeyenler.push(oyuncu);
  }
  return { eslesenler, eslesmeyenler };
}

module.exports = { takimEslestir };
