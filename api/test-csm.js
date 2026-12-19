// ================================================================
// AJP - TEST ISOLAT pentru noul portal CSM (portal.csm1909.ro / ECRIS V)
// Nu modifica nimic in aplicatie si nu scrie nimic in baza de date.
// Face doar 2 cereri de CITIRE pentru un singur dosar si arata ce raspunde serverul.
// Folosire: deschide in browser https://ajp-backend.vercel.app/api/test-csm
// ================================================================

// Varianta simplificata: fara parola, blocata pe un singur dosar de test (392/176/2025).
// Dupa test, fisierul se sterge din GitHub.
const NUMAR_TEST = '392/176/2025';
const BASE = 'https://portal-be.csm1909.ro/api';

async function postJson(url, body) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  const started = Date.now();
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'AJP-v2 (agenda personala avocat; test)'
      },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) {}
    return { ok: r.ok, status: r.status, ms: Date.now() - started, json, textStart: json ? null : text.slice(0, 300) };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - started, error: String(e && e.message || e) };
  } finally {
    clearTimeout(t);
  }
}

module.exports = async function handler(req, res) {
  const numar = NUMAR_TEST;

  const out = { numarCautat: numar, pas1_cautare: null, pas2_dosar: null };

  // PAS 1: cautare dupa numar (fara instanta)
  const s = await postJson(BASE + '/Cautare/CautaDosare', {
    institutie_id: null, numarDosar: numar, numeParte: '', dataStartDosar: null, dataStopDosar: null
  });
  const lista = Array.isArray(s.json) ? s.json : [];
  out.pas1_cautare = {
    status: s.status, ms: s.ms, eroare: s.error || null, raspunsNonJson: s.textStart || null,
    nrRezultate: lista.length,
    rezultate: lista.slice(0, 5).map(d => ({
      dosarId: d.dosarId, numarDosar: d.numarDosar, institutieId: d.institutieId,
      instanta: d.denumireInstitutie, stadiu: d.stadiuProcesual, dataInregistrare: d.dataInregistrare
    }))
  };

  // PAS 2: fisa primului rezultat
  if (lista.length > 0 && lista[0].dosarId != null) {
    const d = await postJson(BASE + '/Dosar', { dosarId: String(lista[0].dosarId), utilizatorId: null });
    const j = d.json && typeof d.json === 'object' ? d.json : null;
    out.pas2_dosar = {
      status: d.status, ms: d.ms, eroare: d.error || null, raspunsNonJson: d.textStart || null,
      dataUltimaModificare: j ? j.dataUltimaModificare : null,
      stadiu: j ? j.denumireStadiuProcesual : null,
      nrParti: j && Array.isArray(j.parti) ? j.parti.length : null,
      nrSedinte: j && Array.isArray(j.sedinte) ? j.sedinte.length : null,
      sedinte: j && Array.isArray(j.sedinte) ? j.sedinte.slice(0, 5).map(x => ({
        data: x.dataSedinta, ora: x.oraEstimata, complet: x.complet,
        solutiePeScurt: x.solutiePeScurt ? String(x.solutiePeScurt).slice(0, 200) : null
      })) : null,
      caiAtac: j ? j.caiAtac : null
    };
  }

  const reusit = out.pas1_cautare.status === 200 && out.pas1_cautare.nrRezultate > 0 &&
    out.pas2_dosar && out.pas2_dosar.status === 200;
  return res.status(200).json({ ok: true, reusit: !!reusit, ...out });
};

module.exports.config = { maxDuration: 30 };
