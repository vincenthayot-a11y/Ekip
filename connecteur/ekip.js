// Règles métier d'Ekip utilisées par le connecteur (reprises d'index.html).
export class Erreur extends Error {}

const MODES = {
  esp: 'Espèces', cb: 'CB', amex: 'AMEX', ancv: 'ANCV / chèques vacances', chq: 'Chèques',
  bons: 'Bons cadeaux', vrmnt: 'Virement', vad: 'VAD', cbanque: 'Chèque de banque',
  cpt: 'Client en compte', credit: 'Crédit', acompte: 'Acompte',
};
export const MODES_SAISIE = Object.keys(MODES);
const HORS_ECART = ['encaisser', 'amex'];
const POSTES = {
  CH: 'Chaud', DC: 'Découpage', CR: 'Crudités', DS: 'Dessert', AI: 'Aide', S1: 'Ouverture',
  S2: 'Ouverture 2', S3: 'Salle 3', S4: 'Salle 4', S5: 'Salle 5', S6: 'Salle 6', S7: 'Salle 7',
  PL: 'Plonge', EX: 'Extra',
};
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
// Seuls champs salariés visibles sans l'accès aux rémunérations (liste blanche :
// un champ ajouté plus tard dans Ekip reste caché par défaut).
const CHAMPS_PUBLICS = ['id', 'n', 's', 't', 'h', 'jt', 'jours', 'ec', 'r', 'rs', 'fixed', 'tel',
  'email', 'inactif', 'entree', 'cpTotal', 'noAutoGen', 'maxConsec', 'maxDPW', 'pmDow', 'chNoDow'];
const NOMS_CHAMPS = {
  n: 'nom', s: 'section', t: 'type', h: 'heures_contrat_mois', ec: 'polyvalent', r: 'postes_cuisine',
  rs: 'postes_salle', cpTotal: 'conges_par_an', taux: 'taux_horaire_brut', salaire: 'salaire_mensuel',
  tauxHS: 'taux_heures_sup', primeCouv: 'prime_couverts', inactif: 'parti', entree: 'date_entree',
  jt: 'jours_travailles', jours: 'jours_choisis',
};

export const TYPES_ABSENCE = {
  indisponible: 'ind', conge: 'cp', maladie: 'mal', apres_midi_seulement: 'pm', absence: 'abs',
};
const NOM_TYPE = Object.fromEntries(Object.entries(TYPES_ABSENCE).map(([a, b]) => [b, a]));

export const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const arrondi = (x) => Math.round(x * 100) / 100;
const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

export function lireDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  const t = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!t || t.toISOString().slice(0, 10) !== s) throw new Erreur(`Date invalide : « ${s} » (attendu AAAA-MM-JJ).`);
  return { iso: s, mois: s.slice(0, 7), jour: String(+m[3]), dow: t.getUTCDay(), nom: `${JOURS[t.getUTCDay()]} ${s}` };
}
export function plage(du, au, max) {
  const a = lireDate(du), b = lireDate(au || du), out = [];
  if (b.iso < a.iso) throw new Erreur('La date de fin est avant la date de début.');
  for (let t = Date.parse(a.iso); t <= Date.parse(b.iso); t += 864e5) {
    out.push(lireDate(new Date(t).toISOString().slice(0, 10)));
    if (out.length > max) throw new Erreur(`Période trop longue : ${max} jours au maximum.`);
  }
  return out;
}
export const aujourdhui = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Martinique' }).format(new Date());

function heure(v, quoi) {
  const m = /^(\d{1,2})\s*[h:]\s*(\d{2})?$/i.exec(String(v).trim());
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59) throw new Erreur(`${quoi} : heure « ${v} » non comprise (exemple : 8h45).`);
  return +m[1] * 60 + +(m[2] || 0);
}
const hm = (m) => (m == null ? null : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`);

function montant(v, quoi) {
  if (v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Erreur(`${quoi} : montant invalide (${v}).`);
  return arrondi(v);
}

export function trouver(d, nom) {
  const n = norm(nom);
  const actifs = d.emps.filter((e) => !e.inactif);
  const ok = actifs.filter((e) => norm(e.n) === n);
  if (ok.length === 1) return ok[0];
  throw new Erreur(`${ok.length ? 'Plusieurs salariés s\'appellent' : 'Aucun salarié actif ne s\'appelle'} « ${nom} ». `
    + `Demande à la personne de qui il s'agit. Salariés actifs : ${actifs.map((e) => e.n).join(', ')}.`);
}
const nomDe = (d, id) => (d.emps.find((e) => e.id === +id) || {}).n || `salarié n°${id}`;

const journee = (d, j) => ((d.daily || {})[j.mois] || {})[j.jour];
const heuresJour = (d, j) => ((d.real || {})[j.mois] || {})[j.jour] || {};

/* ── Lecture ─────────────────────────────────────────────────────────── */
function somme(o, ecart) {
  return arrondi(Object.entries(o || {}).reduce((t, [k, v]) =>
    t + (ecart && HORS_ECART.includes(k) ? 0 : v || 0), 0));
}
const propre = (o) => Object.fromEntries(Object.entries(o || {})
  .filter(([, v]) => v != null && v !== 0).map(([k, v]) => [MODES[k] || k, v]));

export function voirCaisse(d, j) {
  const x = journee(d, j);
  if (!x) return null;
  const reel = somme(x.reel, true), clyo = somme(x.clyo, true);
  const decl = arrondi(Object.values(x.serveurs || {}).reduce((t, s) => t + (s.ca || 0), 0));
  const vide = !reel && !clyo && !decl && x.ca == null && x.couv == null && !x.obs;
  if (vide) return null;
  const { depenses, ...modes } = x.reel || {};
  const notes = Object.fromEntries(Object.entries(x.notesEnc || {}).map(([k, v]) =>
    [MODES[k] || k, { note: v.note, regle_ou_utilise: !!v.paid }]));
  return {
    ca: x.ca, couverts: x.couv,
    serveurs: Object.entries(x.serveurs || {}).map(([id, s]) => ({ nom: nomDe(d, id), ca: s.ca, couverts: s.couv })),
    clyo: propre(x.clyo), reel: propre(modes),
    depenses: x.depensesList || (depenses ? [{ montant: depenses }] : []),
    total_clyo: clyo, total_reel_avec_depenses: reel, ecart_reel_moins_clyo: arrondi(reel - clyo),
    fonds_veille: x.fdcVeille, fonds_jour: x.fdcJour,
    controle_caisse: reel || decl ? arrondi(reel - decl + (x.fdcJour || 0) - (x.fdcVeille || 0)) : null,
    ...(Object.keys(notes).length ? { notes_encaissements: notes } : {}),
    ...(x.obs ? { observations: x.obs } : {}),
    ...(x.partageCouv != null ? { couverts_partages: x.partageCouv } : {}),
  };
}
export function voirHeures(d, j) {
  return Object.entries(heuresJour(d, j)).filter(([, r]) => r && (r.total != null || r.arr != null || r.dep != null))
    .map(([id, r]) => ({
      nom: nomDe(d, id), arrivee: hm(r.arr), depart: hm(r.dep), duree: hm(r.total),
      ...(r.sect ? { section_du_jour: r.sect } : {}), ...(r.note ? { note: r.note } : {}),
    }));
}
export function voirPlanning(d, j) {
  return Object.entries(((d.pl || {})[j.mois] || {})[j.jour] || {}).filter(([, id]) => id != null)
    .map(([p, id]) => ({ poste: POSTES[p] || (p.startsWith('__') ? 'présent' : p), nom: nomDe(d, id) }));
}
export function voirAbsences(d, j) {
  const out = [];
  for (const t of Object.values(TYPES_ABSENCE)) {
    for (const [id, jours] of Object.entries((d[t] || {})[j.mois] || {})) {
      if (!Array.isArray(jours) || !jours.includes(+j.jour)) continue;
      const just = t === 'abs' && ((d.absj || {})[j.mois]?.[id] || []).includes(+j.jour);
      out.push({ nom: nomDe(d, id), type: NOM_TYPE[t], ...(t === 'abs' ? { justifiee: just } : {}) });
    }
  }
  return out;
}
export function voirJour(d, j, sections) {
  const s = {
    caisse: () => voirCaisse(d, j), heures: () => voirHeures(d, j),
    planning: () => voirPlanning(d, j), absences: () => voirAbsences(d, j),
    note: () => ((d.notes || {})[j.mois] || {})[j.jour] || null,
  };
  const out = { date: j.nom };
  if (((d.closed || {})[j.mois] || []).includes(+j.jour)) out.ferme = true;
  for (const k of sections) {
    const v = s[k]();
    if (v != null && (!Array.isArray(v) || v.length)) out[k] = v;
  }
  return out;
}
export function voirSalaries(d, paie, partis) {
  const un = (e) => Object.fromEntries(Object.entries(e)
    .filter(([k, v]) => (paie ? !['pbg', 'ptx', 'col'].includes(k) : CHAMPS_PUBLICS.includes(k))
      && v !== '' && v != null && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => [NOMS_CHAMPS[k] || k, v]));
  return {
    salaries: d.emps.filter((e) => partis || !e.inactif).map(un),
    ...(paie ? { reglages_paie: d.cfg } : {}),
  };
}

/* ── Modification (sur une copie des données) ────────────────────────── */
export function modifierJournee(d, a) {
  const j = lireDate(a.date);
  if (j.iso > aujourdhui()) throw new Erreur(`Le ${j.nom} n'est pas encore passé : vérifie la date.`);
  const alertes = [];
  d.daily[j.mois] ??= {};
  d.real ??= {};
  const vide = { ca: null, couv: null, fdcVeille: null, fdcJour: null, clyo: {}, reel: {}, serveurs: {}, obs: '' };
  const x = d.daily[j.mois][j.jour] || vide;
  x.clyo ||= {}; x.reel ||= {}; x.serveurs ||= {};
  let caisse = false;

  for (const cote of ['clyo', 'reel']) {
    for (const [k, v] of Object.entries(a[cote] || {})) {
      if (!MODES[k]) throw new Erreur(`Mode de paiement inconnu : ${k}.`);
      x[cote][k] = montant(v, `${MODES[k]} (${cote})`);
      caisse = true;
    }
  }
  // La CB réelle comprend l'AMEX ; le champ AMEX reste vide (règle de Vincent).
  if (a.reel?.amex) {
    if (a.reel.cb == null) throw new Erreur('AMEX réel : donne aussi le montant CB, les deux sont additionnés.');
    x.reel.cb = arrondi(a.reel.cb + a.reel.amex);
    x.reel.amex = null;
    alertes.push(`AMEX ${a.reel.amex} € ajouté à la CB ${a.reel.cb} € : CB réel = ${x.reel.cb} €.`);
  }
  if (a.depenses) {
    x.depensesList = a.depenses.map((p) => ({
      montant: montant(p.montant, 'Dépense') || 0, note: (p.nature || '').trim(), facture: !!p.facture,
    }));
    x.reel.depenses = arrondi(x.depensesList.reduce((t, p) => t + p.montant, 0)) || null;
    if (!x.depensesList.length) delete x.depensesList;
    caisse = true;
  }
  if (a.fonds_jour !== undefined) { x.fdcJour = montant(a.fonds_jour, 'Fonds de caisse du jour'); caisse = true; }
  if (a.fonds_veille !== undefined) { x.fdcVeille = montant(a.fonds_veille, 'Fonds de caisse de la veille'); caisse = true; }
  for (const k of ['credit', 'bons']) {
    const n = a[`note_${k}`];
    if (n) { x.notesEnc = { ...x.notesEnc, [k]: { note: n.note || '', paid: !!n.regle_ou_utilise } }; caisse = true; }
  }
  if (a.observations !== undefined) { x.obs = a.observations; caisse = true; }
  if (a.partager_couverts !== undefined) { x.partageCouv = a.partager_couverts; caisse = true; }

  const present = (e) => {
    x.presentIds = [...new Set([...(x.presentIds || []), e.id])];
    if (x.retires) x.retires = x.retires.filter((i) => i !== e.id);
    d.real[j.mois] ??= {};
    d.real[j.mois][j.jour] ??= {};
  };
  const poser = (e, champs) => {
    present(e);
    const r = d.real[j.mois][j.jour];
    r[e.id] = { arr: null, dep: null, total: null, note: '', sect: null, ...r[e.id], ...champs };
  };
  const vus = new Set();
  for (const h of a.heures || []) {
    const e = trouver(d, h.salarie);
    if (vus.has(e.id)) throw new Erreur(`${e.n} apparaît deux fois dans les heures.`);
    vus.add(e.id);
    const c = {};
    if (h.arrivee != null || h.depart != null) {
      if (h.arrivee == null || h.depart == null) throw new Erreur(`${e.n} : il faut l'arrivée et le départ.`);
      c.arr = heure(h.arrivee, e.n); c.dep = heure(h.depart, e.n);
      if (c.dep <= c.arr) throw new Erreur(`${e.n} : le départ (${h.depart}) est avant l'arrivée (${h.arrivee}).`);
      c.total = c.dep - c.arr;
    } else if (h.duree != null) {
      Object.assign(c, { arr: null, dep: null, total: heure(h.duree, e.n) });
    } else if (!h.section) throw new Erreur(`${e.n} : aucune heure donnée.`);
    if (c.total > 720) alertes.push(`${e.n} : plus de 12 heures, à vérifier.`);
    if (h.section) c.sect = h.section === e.s ? null : h.section;
    poser(e, c);
  }
  vus.clear();
  for (const s of a.serveurs || []) {
    const e = trouver(d, s.nom);
    if (vus.has(e.id)) throw new Erreur(`${e.n} apparaît deux fois dans les serveurs.`);
    vus.add(e.id);
    const c = { ca: null, couv: null, ...x.serveurs[e.id] };
    if (s.ca !== undefined) c.ca = montant(s.ca, `CA de ${e.n}`);
    if (s.couverts !== undefined) c.couv = montant(s.couverts, `Couverts de ${e.n}`);
    x.serveurs[e.id] = c;
    present(e);
    // Ekip n'affiche le CA que pour quelqu'un compté en salle ce jour-là.
    const r = d.real[j.mois][j.jour][e.id];
    if (((r && r.sect) || e.s) !== 'salle') {
      poser(e, { sect: e.s === 'salle' ? null : 'salle' });
      alertes.push(`${e.n} est compté(e) en salle ce jour-là, car un CA ou des couverts sont donnés.`);
    }
    caisse = true;
  }
  if (!caisse && !(a.heures || []).length) throw new Erreur('Rien à enregistrer.');

  if (caisse && x.fdcVeille == null) {
    for (let k = 1; k <= 7; k++) {
      const v = lireDate(new Date(Date.parse(j.iso) - k * 864e5).toISOString().slice(0, 10));
      const f = journee(d, v)?.fdcJour;
      if (f != null) { x.fdcVeille = f; alertes.push(`Fonds de la veille repris du ${v.nom} : ${f} €.`); break; }
    }
  }
  // Totaux du jour, comme recalcDailyTotals dans Ekip.
  const reel = Object.entries(x.reel).filter(([k, v]) => v && !HORS_ECART.includes(k));
  const sv = Object.values(x.serveurs);
  const cas = sv.filter((s) => s.ca != null), cvs = sv.filter((s) => s.couv != null);
  if (reel.length) x.ca = arrondi(reel.reduce((t, [, v]) => t + v, 0));
  else if (cas.length) x.ca = arrondi(cas.reduce((t, s) => t + s.ca, 0));
  if (cvs.length) x.couv = cvs.reduce((t, s) => t + s.couv, 0);
  d.daily[j.mois][j.jour] = x;

  const vue = voirCaisse(d, j);
  if (vue && Math.abs(vue.ecart_reel_moins_clyo) >= 5 && vue.total_clyo && vue.total_reel_avec_depenses) {
    alertes.push(`Écart Réel − Clyo de ${vue.ecart_reel_moins_clyo} €.`);
  }
  if (vue && Math.abs(vue.controle_caisse || 0) >= 5 && cas.length && reel.length) {
    alertes.push(`Contrôle de caisse : ${vue.controle_caisse > 0 ? 'excédent' : 'manque'} de ${Math.abs(vue.controle_caisse)} €.`);
  }
  return { jours: [j], sections: ['caisse', 'heures'], alertes };
}

export function modifierAbsence(d, a) {
  const e = trouver(d, a.salarie);
  const t = TYPES_ABSENCE[a.type];
  if (a.action === 'ajouter' && !t) throw new Erreur('Précise le type d\'absence.');
  const jours = plage(a.du, a.au, 366);
  const alertes = [];
  const change = [];
  for (const j of jours) {
    const n = +j.jour;
    const liste = (k) => { ((d[k] ??= {})[j.mois] ??= {})[e.id] ??= []; return d[k][j.mois]; };
    const avant = JSON.stringify(voirAbsences(d, j));
    // Un jour n'a qu'un seul type d'absence.
    for (const k of [...Object.values(TYPES_ABSENCE), 'absj']) {
      if (a.action === 'retirer' && t && k !== t && !(t === 'abs' && k === 'absj')) continue;
      if (d[k]?.[j.mois]?.[e.id]) d[k][j.mois][e.id] = d[k][j.mois][e.id].filter((v) => v !== n);
    }
    if (a.action === 'ajouter') {
      liste(t)[e.id].push(n);
      if (t === 'abs' && a.justifiee) liste('absj')[e.id].push(n);
      const p = voirPlanning(d, j).filter((s) => s.nom === e.n);
      if (p.length && t !== 'pm') alertes.push(`${e.n} est au planning le ${j.nom} (${p.map((s) => s.poste).join(', ')}) : à remplacer dans Ekip.`);
    }
    if (JSON.stringify(voirAbsences(d, j)) !== avant) change.push(j);
  }
  if (!change.length) throw new Erreur('Rien à changer : c\'est déjà le cas dans Ekip.');
  return { jours: change, sections: ['absences'], alertes, nom: e.n };
}
