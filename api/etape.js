/* Compteurs d'étapes anonymes (25/12/2026).

   L'entonnoir `users/{uid}.funnel` n'existe que pour les comptes, or près de six
   téléchargements sur dix n'en créent pas : on ne savait pas où ces personnes
   s'arrêtent. Ici, un simple total par jour (heure de Paris), par étape, et par
   endroit (app ou site) : mesures/2026-12-26 → { app: { ouvre: 120, … } }.

   Aucun identifiant, aucune adresse, aucun lien avec un compte : on ne reçoit que
   des noms d'étapes, et seuls ceux de la liste sont acceptés. Chaque appareil
   n'envoie une étape qu'une fois (hmEtape, src/app.jsx). */

const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
  });
}

/* Seulement le site et l'app, et pas plus de 20 envois par minute depuis une même
   connexion (un appareil en fait 5 ou 6 en tout) : sans cela, une boucle posée par
   n'importe qui fausserait les totaux et userait le quota d'écritures de Firestore.
   L'adresse ne sert qu'à compter, en mémoire, jamais enregistrée. */
const ORIGINES = ['https://heritage-musulman.com', 'https://www.heritage-musulman.com', 'capacitor://localhost', 'https://localhost'];
const vus = new Map();
function trop(ip) {
  const minute = Math.floor(Date.now() / 60000);
  if (vus.size > 5000) vus.clear();
  const v = vus.get(ip);
  if (!v || v.m !== minute) { vus.set(ip, { m: minute, n: 1 }); return false; }
  v.n += 1;
  return v.n > 20;
}

const ETAPES = ['ouvre', 'onb_debut', 'onb_fin', 'video', 'lecon_ouverte', 'lecon_finie', 'offre_vue', 'offre_clic', 'compte', 'essai'];

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const h = req.headers || {};
  if (!ORIGINES.includes(h.origin)) return res.status(403).json({ error: 'Origine refusée' });
  if (trop(String(h['x-forwarded-for'] || '').split(',')[0].trim())) return res.status(429).json({ error: 'Trop d’envois' });

  let corps = req.body;
  if (typeof corps === 'string') { try { corps = JSON.parse(corps); } catch (e) { corps = null; } }
  const ou = corps && (corps.p === 'app' || corps.p === 'site') ? corps.p : null;
  const liste = corps && Array.isArray(corps.e) ? ETAPES.filter((x) => corps.e.includes(x)) : [];
  if (!ou || !liste.length) return res.status(400).json({ error: 'Étape inconnue' });

  const jour = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const plus = {};
  liste.forEach((x) => { plus[x] = admin.firestore.FieldValue.increment(1); });
  try {
    await admin.firestore().collection('mesures').doc(jour).set({ [ou]: plus }, { merge: true });
    return res.status(204).end();
  } catch (err) {
    console.error('[etape]', err && err.message);
    return res.status(500).json({ error: 'Non enregistré' });
  }
};
