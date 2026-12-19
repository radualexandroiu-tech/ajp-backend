// ================================================================
// AJP - TEST ISOLAT pentru noul portal CSM (portal.csm1909.ro / ECRIS V) - versiunea 2 (diagnostic)
// Nu modifica nimic in aplicatie si nu scrie nimic in baza de date.
// Face cereri de CITIRE si arata EXACT de ce esueaza conexiunea, daca esueaza.
// Folosire: deschide in browser https://ajp-backend.vercel.app/api/test-csm
// Dupa test, fisierul se sterge din GitHub.
// ================================================================

const NUMAR_TEST = '392/176/2025';
const BASE = 'https://portal-be.csm1909.ro/api';

function descrieEroare(e) {
  const c = e && e.cause;
  return {
    nume: e && e.name,
    mesaj: String((e && e.message) || e),
    cauzaCod: c && (c.code || c.errno) || null,
    cauzaMesaj: c && c.message || null
  };
}

async function cerere(url, optiuni, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 12000);
  const started = Date.now();
  try {
    const r = await fetch(url, Object.assign({ signal: ctrl.signal }, optiuni || {}));
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) {}
    return { ok: r.ok, status: r.status, ms: Date.now() - started, json, textStart: json ? null : text.slice(0, 200) };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - started, eroare: descrieEroare(e) };
  } finally {
    clearTimeout(t);
  }
}

function postJson(url, body) {
  return cerere(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'AJP-v2 (agenda personala avocat; test)'
    },
    body: JSON.stringify(body)
  });
}

function scurt(r) {
  return { status: r.status, ms: r.ms, eroare: r.eroare || null, textStart: r.textStart || null };
}

module.exports = async function handler(req, res) {
  const out = {
    numarCautat: NUMAR_TEST,
    regiuneVercel: process.env.VERCEL_REGION || null,
    versiuneNode: process.version
  };

  // Teste de conexiune, in paralel: portalul nou (API + pagina), plus portal.just.ro ca "martor" (stim ca merge)
  const [api, front, martor] = await Promise.all([
    postJson(BASE + '/Cautare/CautaDosare', {
      institutie_id: null, numarDosar: NUMAR_TEST, numeParte: '', dataStartDosar: null, dataStopDosar: null
    }),
    cerere('https://portal.csm1909.ro/', { headers: { 'User-Agent': 'AJP-v2 (test)' } }),
    cerere('https://portal.just.ro/', { headers: { 'User-Agent': 'AJP-v2 (test)' } })
  ]);

  out.conexiune = {
    portalNou_API: scurt(api),
    portalNou_pagina: scurt(front),
    portalVechi_martor: scurt(martor)
  };

  const lista = Array.isArray(api.json) ? api.json : [];
  out.pas1_cautare = {
    nrRezultate: lista.length,
    rezultate: lista.slice(0, 5).map(d => ({
      dosarId: d.dosarId, numarDosar: d.numarDosar, institutieId: d.institutieId,
      instanta: d.denumireInstitutie, stadiu: d.stadiuProcesual, dataInregistrare: d.dataInregistrare
    }))
  };

  if (lista.length > 0 && lista[0].dosarId != null) {
    const d = await postJson(BASE + '/Dosar', { dosarId: String(lista[0].dosarId), utilizatorId: null });
    const j = d.json && typeof d.json === 'object' ? d.json : null;
    out.pas2_dosar = {
      status: d.status, ms: d.ms, eroare: d.eroare || null, textStart: d.textStart || null,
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

  const reusit = api.status === 200 && lista.length > 0 && out.pas2_dosar && out.pas2_dosar.status === 200;
  return res.status(200).json({ ok: true, reusit: !!reusit, ...out });
};

module.exports.config = { maxDuration: 40 };
