




const { useState, useEffect, useRef } = React;

/* ═══ Mode app (iOS / Android, depuis le 23/11/2026) ═══
   Le même code tourne sur le site et dans l'app (Capacitor, dossier ../app).
   Dans l'app : accueil « Aujourd'hui » + barre d'onglets, connexion Google et
   Apple natives, achats intégrés Apple au lieu de Stripe/PayPal (règle 3.1.1
   de l'App Store), rappel quotidien en notification locale. Le pont natif
   (app/native/bridge.js) expose `window.HMNative`.
   `?app=1` ouvre un aperçu jouable dans le navigateur (avant la sortie de
   l'app, pour Ayoub et les testeurs) ; `?app=0` en sort. Sans pont natif,
   Google passe par la connexion web, et Apple, l'achat et les notifications
   affichent un message d'aperçu. */
const HM_CAP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const HM_NATIVE = HM_CAP || (function () {
  try {
    if (/[?&]app=0\b/.test(location.search)) sessionStorage.removeItem('hm_app_preview');
    if (/[?&]app=1\b/.test(location.search)) sessionStorage.setItem('hm_app_preview', '1');
    return sessionStorage.getItem('hm_app_preview') === '1';
  } catch (e) { return false; }
})();
/* Dans l'app, les fichiers sont servis en local (capacitor://localhost) : les
   appels à l'API doivent viser le vrai domaine. Sur le site, chemin relatif. */
const HM_PREVIEW_BUY = HM_NATIVE && !HM_CAP && /[?&]buy=1/.test(location.search);
/* Interface « app » aussi sur le site mobile (28/11/2026). Un ami d'Ayoub,
   après avoir essayé l'app : « beaucoup plus agréable à naviguer que le
   site ». Sur téléphone, le site prend donc l'accueil « Aujourd'hui », la
   barre d'onglets et les écrans compacts de l'app. HM_NATIVE reste réservé à
   ce qui dépend vraiment de l'app : achat App Store, connexion native,
   notifications, textes imposés par Apple. Ordinateur inchangé ; robots
   (Google indexe la version mobile) : site classique. `?app=0` remet le site
   classique pour la session. */
const HM_APPUI = HM_NATIVE || (function () {
  try {
    if (/[?&]app=0\b/.test(location.search)) sessionStorage.setItem('hm_site_ui', '1');
    if (sessionStorage.getItem('hm_site_ui') === '1') return false;
    if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent)) return false;
    return window.matchMedia('(max-width: 760px)').matches;
  } catch (e) { return false; }
})();
const HM_API = HM_CAP ? 'https://heritage-musulman.com' : '';
/* Fichiers que l'app relit sur le site (25/12/2026) : une invocation ajoutée ou
   la vidéo du jour arrive ainsi dans l'app sans repasser par Apple. La copie
   livrée avec l'app reste le filet : hors ligne, réseau lent (2,5 s) ou fichier
   incomplet, c'est elle qui sert. Sur le site, simple lecture du fichier. */
function hmDataJson(name, ok) {
  const read = function (url, opt) {
    return fetch(url, opt).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) { if (!ok(d)) throw new Error(name + ' incomplet'); return d; });
  };
  if (!HM_API) return read('/' + name);
  return new Promise(function (resolve, reject) {
    let filet = false;
    const local = function () { if (filet) return; filet = true; read('/' + name).then(resolve, reject); };
    const t = setTimeout(local, 2500);
    read(HM_API + '/' + name, { cache: 'no-cache' }).then(function (d) { clearTimeout(t); resolve(d); }, function () { clearTimeout(t); local(); });
  });
}
if (HM_APPUI) { try { document.documentElement.classList.add('hm-app'); } catch (e) {} }
if (HM_APPUI && !HM_NATIVE) {
  try {
    document.documentElement.classList.add('hm-web');
    const st = document.createElement('style');
    st.textContent = 'html.hm-web body { -webkit-user-select:auto !important; user-select:auto !important; }';
    document.head.appendChild(st);
  } catch (e) {}
}
/* Garanties affichées près du prix. Dans l'app, c'est Apple qui encaisse et
   rembourse : on ne promet pas un remboursement qu'on ne gère pas. */
const HM_REFUND = HM_NATIVE ? 'Paiement par Apple' : 'Remboursé 14 jours';
const HM_REFUND_LONG = HM_NATIVE ? 'Paiement sécurisé par Apple' : 'Satisfait ou remboursé 14 jours';
/* 24/12/2026 (Ayoub) : « résiliable à tout moment » était écrit à vingt
   endroits, jusque dans les boutons. Il reste là où il est utile ou obligatoire
   (écran de paiement, FAQ, CGV, mention Apple) ; ailleurs, on dit à quoi sert
   l'abonnement. Une fois, en petit, sans insister. */
const HM_SUPPORT = 'Sans publicité. C’est ton abonnement qui fait vivre ' + (HM_NATIVE ? 'l’app.' : 'le site.');

/* ═══ Firebase ═══
   Initialisé ici et non plus dans index.html : les SDK y sont désormais
   différés pour ne plus bloquer le premier rendu, et un script inline
   s'exécuterait avant eux. app.js est le dernier script différé de la page,
   donc Firebase est garanti chargé à cet instant. */
try {
  firebase.initializeApp({
    apiKey: "AIzaSyB5EBPkPUOnC1wmF0Sr8kNmiLa5AhHc3bk",
    authDomain: "heritage-musulman.firebaseapp.com",
    projectId: "heritage-musulman",
    storageBucket: "heritage-musulman.firebasestorage.app",
    messagingSenderId: "163564732732",
    appId: "1:163564732732:web:8e5e4be344683a0822de39",
  });
  window._auth = firebase.auth();
  /* E-mails Firebase (mot de passe oublié…) en français : sans ça, le
     modèle par défaut partait en anglais (« Reset your password… »). */
  window._auth.languageCode = 'fr';
  window._db = firebase.firestore();
} catch (e) { console.warn('Firebase non configuré:', e.message); }

/* ═══ Entonnoir de l'offre Pro (depuis le 20/11/2026) ═══
   Le 19-20/11, 40 inscrits venus d'un Reel et UNE seule page de paiement
   ouverte. Impossible de savoir si personne n'atteignait l'offre, ou si
   l'offre ne convainquait pas : le site ne comptait rien entre « inscrit » et
   « page Stripe ». On compte maintenant trois étapes, par endroit :
     vue_<src>   l'offre s'affiche (gate-*, cmp, page, essai)
     clic_<src>  on clique « s'abonner » depuis cet endroit
     stripe      la page de paiement Stripe est créée
   Rangé dans users/{uid}.funnel (compteurs + horodatage de la 1re fois).
   Un visiteur non connecté est mis en attente dans le navigateur et versé sur
   son compte à la connexion. Lecture : scripts/funnel-stats.js. */
/* ═══ Étapes anonymes (25/12/2026) ═══
   L'entonnoir ci-dessous n'existe que pour les comptes. Ici, un total par jour et
   par étape (api/etape.js), sans identifiant ni lien avec le compte, pour voir où
   s'arrêtent ceux qui n'en créent pas. Une fois par appareil et par étape, et
   seulement les appareils NOUVEAUX : ceux qui avaient déjà des données fausseraient
   le parcours. Ni robots, ni aperçu de l'app dans un navigateur. */
const HM_ETAPE_KEY = 'hm_etapes_v1';
const hmEtapeOn = (function () {
  try {
    if (HM_NATIVE && !HM_CAP) return false;
    if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent)) return false;
    const v = localStorage.getItem(HM_ETAPE_KEY);
    if (v) return !JSON.parse(v).ancien;
    const ancien = Object.keys(localStorage).some(function (k) { return /^(hm_|quiz_score_|blindtest_)/.test(k); });
    localStorage.setItem(HM_ETAPE_KEY, ancien ? '{"ancien":1}' : '{}');
    return !ancien;
  } catch (e) { return false; }
})();
let hmEtapeFile = [];
let hmEtapeMinuteur = null;
function hmEtape(nom) {
  if (!hmEtapeOn) return;
  try {
    const vu = JSON.parse(localStorage.getItem(HM_ETAPE_KEY) || '{}');
    if (vu[nom]) return;
    vu[nom] = 1;
    localStorage.setItem(HM_ETAPE_KEY, JSON.stringify(vu));
  } catch (e) { return; }
  hmEtapeFile.push(nom);
  clearTimeout(hmEtapeMinuteur);
  hmEtapeMinuteur = setTimeout(hmEtapeEnvoi, 1500);
}
function hmEtapeEnvoi() {
  if (!hmEtapeFile.length) return;
  const e = hmEtapeFile;
  hmEtapeFile = [];
  // text/plain : pas de requête préalable (CORS) depuis l'app.
  try {
    fetch(HM_API + '/api/etape', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ p: HM_CAP ? 'app' : 'site', e: e }) }).catch(function () {});
  } catch (x) {}
}
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') hmEtapeEnvoi(); });
// Étapes lues dans l'entonnoir : rien à ajouter là où il est déjà appelé.
const HM_ETAPE_DE = [
  [/^onb_commencer$/, 'onb_debut'],
  [/^onb_programme-ok$/, 'onb_fin'],
  [/^(video_clic|onb_video)/, 'video'],
  [/^(pwc_|clic_(?!carte-|paiement-|pw-carte))/, 'offre_clic'],
  [/^pw_ok_essai/, 'essai'],
];

var hmFunnelLast = 'inconnu';
function hmFunnel(evt, src) {
  var key = (evt + (src ? '_' + src : '')).replace(/[^a-z0-9_-]/gi, '_').slice(0, 40);
  HM_ETAPE_DE.forEach(function (x) { if (x[0].test(key)) hmEtape(x[1]); });
  if (evt === 'vue' && src) hmFunnelLast = src;
  var u = window._auth && window._auth.currentUser;
  if (!u || !window._db) {
    try {
      var q = JSON.parse(localStorage.getItem('hm_funnel_pending') || '[]');
      if (q.length < 60) { q.push([key, Date.now()]); localStorage.setItem('hm_funnel_pending', JSON.stringify(q)); }
    } catch (e) {}
    return;
  }
  hmFunnelWrite(u.uid, [[key, Date.now()]]);
}
function hmFunnelWrite(uid, items) {
  try {
    var inc = firebase.firestore.FieldValue.increment;
    var f = {};
    items.forEach(function (it) {
      f[it[0]] = inc(1);
      f[it[0] + '_last'] = it[1];
    });
    window._db.collection('users').doc(uid).set({ funnel: f }, { merge: true }).catch(function () {});
  } catch (e) {}
}
function hmFunnelFlush(uid) {
  try {
    var q = JSON.parse(localStorage.getItem('hm_funnel_pending') || '[]');
    if (!q.length) return;
    localStorage.removeItem('hm_funnel_pending');
    hmFunnelWrite(uid, q);
  } catch (e) {}
}

/* ═══ Scripts tiers chargés à la demande ═══
   Une promesse par adresse : deux appels simultanés partagent le même
   téléchargement au lieu d'en lancer deux. */
const hmScripts = {};
function hmLoadScript(src) {
  if (!hmScripts[src]) {
    hmScripts[src] = new Promise(function (resolve, reject) {
      const sc = document.createElement('script');
      sc.src = src;
      sc.async = true;
      sc.onload = resolve;
      sc.onerror = function () { delete hmScripts[src]; reject(new Error('Échec du chargement : ' + src)); };
      document.head.appendChild(sc);
    });
  }
  return hmScripts[src];
}

/* Stripe pesait 256 Ko sur chaque visite, pour moins de 1 % de visiteurs qui
   atteignent le paiement. Il est désormais préchargé une fois la page
   affichée et le navigateur au repos — la caisse reste instantanée pour qui
   y va, et Stripe garde ses signaux antifraude sur la plupart des sessions —
   mais il ne dispute plus jamais la bande passante au premier écran. */
function hmLoadStripe() {
  if (window.Stripe) return Promise.resolve(window.Stripe);
  return hmLoadScript('https://js.stripe.com/v3/').then(function () { return window.Stripe; });
}
try {
  const st = document.createElement('style');
  st.textContent = '@keyframes hmPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.8)}}';
  document.head.appendChild(st);
} catch (e) {}
window.addEventListener('load', function () {
  const go = function () { hmLoadStripe().catch(function () {}); };
  if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 6000 });
  else setTimeout(go, 3000);
});

/* ═══ Offre Pro — argumentaire centralisé ═══
   L'annuel est le plan par défaut (cf. api/create-checkout.js).
   Mensuel sur 12 mois : 4,99 × 12 = 59,88€. L'annuel à 29,99€ économise donc
   29,89€, soit −50%. Tous les chiffres vivent ici : un écart de prix entre deux
   écrans détruit la confiance juste avant le paiement.

   Le mensuel est passé de 7,99€ à 4,99€ le 06/09/2026. À 7,99, l'annuel ne
   valait que 3,75 mois d'abonnement mensuel : personne de rationnel ne prenait
   le mensuel, qui n'était donc pas une offre mais un leurre — et il faisait
   paraître le site cher au premier coup d'œil. À 4,99 le rapport passe à 6
   mois : l'annuel reste évidemment meilleur (moitié prix) et le mensuel devient
   une vraie porte d'entrée pour qui refuse de s'engager sur un an. */
const PRO_MONTHLY = '7,90€';            // depuis le 23/11/2026 (4,99 € = offre de lancement, gardé par les abonnés d'avant)
const PRO_YEAR_AT_MONTHLY = '94,80€'; // 7,90 × 12
/* ═══ Prix régional (09/12/2026, choix d'Ayoub) ═══
   Depuis les vidéos d'invocation, ~30 % des visiteurs viennent d'Afrique de
   l'Ouest et centrale, où 29,99 € pèse trois fois plus lourd. Dans ces pays,
   l'annuel est à 14,99 € sur le SITE (jamais dans l'app : prix App Store).
   Le mensuel ne change pas. Le pays vient de Vercel (en-tête
   x-vercel-ip-country) : /api/geo pour l'affichage, et c'est
   api/create-checkout.js qui fixe le prix réellement payé, avec la même liste
   de pays. Les deux listes doivent rester identiques. */
const HM_PPP_COUNTRIES = ['CI', 'SN', 'ML', 'GN', 'BF', 'CM', 'BJ', 'TG', 'NE'];
const HM_REGION_KEY = 'hm_region_v1';
let HM_PPP = false;
try { HM_PPP = !HM_NATIVE && HM_PPP_COUNTRIES.indexOf(localStorage.getItem(HM_REGION_KEY) || '') >= 0; } catch (e) {}
let PRO_ANNUAL, PRO_ANNUAL_NUM, PRO_SAVE, PRO_DISCOUNT, PRO_EQ_MONTH, PRO_PER_DAY, PRO_ANNUAL_FCFA;
function hmApplyRegion() {
  if (HM_PPP) {
    PRO_ANNUAL = '14,99€'; PRO_ANNUAL_NUM = 14.99;
    PRO_SAVE = '79,81€';      // 94,80 − 14,99
    PRO_DISCOUNT = '−84%';    // 79,81 / 94,80
    PRO_EQ_MONTH = '1,25€';   // 14,99 / 12
    PRO_PER_DAY = '0,04€';    // 14,99 / 365
    PRO_ANNUAL_FCFA = '≈ 9 830 FCFA'; // 14,99 × 655,957 (parité fixe)
  } else {
    PRO_ANNUAL = '29,99€'; PRO_ANNUAL_NUM = 29.99;
    PRO_SAVE = '64,81€';      // 94,80 − 29,99
    PRO_DISCOUNT = '−68%';    // 64,81 / 94,80
    PRO_EQ_MONTH = '2,50€';   // 29,99 / 12
    PRO_PER_DAY = '0,08€';    // 29,99 / 365
    PRO_ANNUAL_FCFA = '';
  }
}
hmApplyRegion();
if (!HM_NATIVE) {
  try {
    fetch('/api/geo').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d) return;
      const c = String(d.country || '');
      try { localStorage.setItem(HM_REGION_KEY, c); } catch (e) {}
      const on = HM_PPP_COUNTRIES.indexOf(c) >= 0;
      if (on !== HM_PPP) { HM_PPP = on; hmApplyRegion(); window.dispatchEvent(new Event('hm-region')); }
    }).catch(function () {});
  } catch (e) {}
}
/* Essai gratuit de 7 jours sur l'annuel par carte, site seulement (28/11/2026,
   choix d'Ayoub) : 0 € aujourd'hui, e-mail avant la fin, résiliable en 1 clic.
   Le serveur (api/create-checkout.js) ne l'accorde qu'une fois par adresse.
   L'app a son propre essai, géré par Apple. */
const PRO_TRIAL_DAYS = 7;
const PRO_TRIAL = !HM_NATIVE;

/* Nombre de membres — une seule source, comme les prix.
   Le site affichait « +90 » sur les avis et « +130 » dans la modale Pro alors
   que Firebase en comptait 183 : trois chiffres pour une même réalité, sur des
   écrans que le même visiteur enchaîne. Un compteur qui se contredit décrédibilise
   tout le reste de la page, y compris le prix.
   Volontairement arrondi EN DESSOUS du réel (225 comptes au 06/09/2026) : une
   preuve sociale doit rester vraie même sans être remise à jour chaque semaine. */
const MEMBERS_COUNT = '+2 000'; // 2 162 comptes au 24/12/2026

/* ═══ Offre de lancement du mensuel (choix d'Ayoub, 20/11/2026) ═══
   Le mensuel à 4,99 € repasse à 7,90 € le lundi 23/11/2026 : l'échéance est
   RÉELLE, ce n'est pas une fausse urgence. Le compte à rebours disparaît tout
   seul à l'heure dite ; mais le prix affiché (PRO_MONTHLY) et le tarif Stripe
   (api/create-checkout.js) doivent être changés ENSEMBLE ce jour-là — un écart
   entre l'affiché et le débité serait pire que tout.
   Un abonnement Stripe garde le prix auquel il a été souscrit : « tu gardes
   4,99 € tant que ton abonnement reste actif » est donc vrai, à condition de
   ne pas migrer les abonnés existants vers le nouveau tarif. */
const PROMO_END = Date.parse('2026-11-22T23:00:00Z'); // lundi 23/11, 00:00 heure de Paris
const PRO_MONTHLY_NEXT = '7,90€';
function hmPromoOn() { return Date.now() < PROMO_END; }
function hmDefaultPlan() { return hmPromoOn() ? 'monthly' : 'annual'; }
function useCountdown(end) {
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(function () {
    if (Date.now() >= end) return;
    const t = setInterval(function () { setNow(Date.now()); }, 1000);
    return function () { clearInterval(t); };
  }, [end]);
  return Math.max(0, end - now);
}
function hmSplit(ms) {
  const sec = Math.floor(ms / 1000);
  return { j: Math.floor(sec / 86400), h: Math.floor(sec / 3600) % 24, m: Math.floor(sec / 60) % 60, s: sec % 60 };
}
const pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

/* Compte à rebours de l'offre. `light` : sur fond blanc (fenêtre de paiement).
   `compact` : une ligne, pour les encarts. */
function PromoCountdown({ light, compact, style }) {
  const left = useCountdown(PROMO_END);
  if (left <= 0) return null;
  const t = hmSplit(left);
  const f = 'Plus Jakarta Sans,sans-serif';
  if (compact) {
    return (
      <span style={Object.assign({ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: f, fontSize: 11.5, fontWeight: 800, color: light ? '#9a6b00' : '#ffd97a', background: light ? 'rgba(200,167,39,0.12)' : 'rgba(255,190,60,0.12)', border: '1px solid ' + (light ? 'rgba(200,167,39,0.35)' : 'rgba(255,190,60,0.35)'), borderRadius: 999, padding: '3px 10px', fontVariantNumeric: 'tabular-nums' }, style)}>
        ⏳ {PRO_MONTHLY}/mois encore {t.j > 0 ? t.j + ' j ' : ''}{pad2(t.h)} h {pad2(t.m)} min {pad2(t.s)} s
      </span>
    );
  }
  const box = function (v, l) {
    return (
      <div style={{ flex: 1, minWidth: 0, background: light ? '#fff' : 'rgba(0,0,0,0.35)', border: '1px solid ' + (light ? 'rgba(200,167,39,0.35)' : 'rgba(255,200,90,0.25)'), borderRadius: 11, padding: '8px 2px 6px', textAlign: 'center' }}>
        <div style={{ fontFamily: f, fontSize: 22, fontWeight: 900, lineHeight: 1, color: light ? '#1a1a1a' : '#ffe6a6', fontVariantNumeric: 'tabular-nums' }}>{pad2(v)}</div>
        <div style={{ fontFamily: f, fontSize: 9.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: light ? '#8a7a4a' : 'rgba(255,230,166,0.6)', marginTop: 4 }}>{l}</div>
      </div>
    );
  };
  return (
    <div style={Object.assign({ position: 'relative', overflow: 'hidden', borderRadius: 16, padding: '13px 14px 12px', marginBottom: 14, textAlign: 'center', fontFamily: f,
      background: light ? 'linear-gradient(135deg,#fff8e1,#fdf0c8)' : 'linear-gradient(135deg,rgba(255,176,32,0.16),rgba(200,120,10,0.08) 60%,rgba(200,167,39,0.12))',
      border: '1px solid ' + (light ? 'rgba(200,167,39,0.5)' : 'rgba(255,190,60,0.45)'),
      boxShadow: light ? 'none' : '0 0 30px rgba(255,170,40,0.10)' }, style)}>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 900, letterSpacing: '0.14em', textTransform: 'uppercase', color: light ? '#9a6b00' : '#ffc85a', marginBottom: 6 }}>
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: light ? '#e09a00' : '#ffb020', boxShadow: '0 0 0 3px rgba(255,176,32,0.25)', animation: 'hmPulse 1.6s ease-in-out infinite' }} />
        Offre de lancement
      </div>
      <div style={{ fontSize: 14.5, fontWeight: 800, color: light ? '#1a1a1a' : '#fff', lineHeight: 1.35, marginBottom: 10 }}>
        Le mensuel à <span style={{ color: light ? '#b07d00' : '#ffd97a' }}>{PRO_MONTHLY}</span> jusqu'à dimanche minuit
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 9 }}>
        {box(t.j, 'jours')}{box(t.h, 'heures')}{box(t.m, 'min')}{box(t.s, 'sec')}
      </div>
      <div style={{ fontSize: 11.5, lineHeight: 1.5, color: light ? '#5c5130' : 'rgba(255,240,210,0.75)' }}>
        Dès lundi, le mensuel passe à <strong style={{ color: light ? '#1a1a1a' : '#fff' }}>{PRO_MONTHLY_NEXT}</strong>. Abonné avant ? <strong style={{ color: light ? '#1a1a1a' : '#fff' }}>Tu gardes {PRO_MONTHLY}</strong> tant que ton abonnement reste actif.
      </div>
    </div>
  );
}

/* Économie de l'annuel, comparée au mensuel — le seul autre prix réellement
   en vente. Plus de prix barré (retiré le 04/11/2026, choix d'Ayoub) : barrer
   « 59,88 € » laissait croire à un ancien prix qui n'a jamais été affiché. */
function ProSavings({ align }) {
  return (
    <div style={{ display:'flex', justifyContent:align || 'center', fontFamily:'Plus Jakarta Sans,sans-serif' }}>
      <span style={{ fontSize:11.5, fontWeight:800, color:'#4ade80', background:'rgba(74,222,128,0.12)', border:'1px solid rgba(74,222,128,0.3)', borderRadius:20, padding:'3px 10px', textAlign:'center', lineHeight:1.4 }}>
        {PRO_DISCOUNT} par rapport au mensuel · tu économises {PRO_SAVE}
      </span>
    </div>
  );
}

/* Pourquoi le Pro sert au quotidien.
   Une liste de fonctionnalités décrit ce qu'on achète, pas ce que ça change.
   Chaque ligne relie donc un déblocage à un usage de tous les jours et à la
   valeur du savoir en islam — c'est ce qui justifie la dépense, pas le prix. */
const PRO_WHY = [
  { icon:'🕌', title:'Comprends enfin ta prière', desc:'Tu récites déjà 5 fois par jour. Le mot-à-mot transforme chaque salât en un moment que tu comprends vraiment.' },
  { icon:'🔥', title:'Un peu chaque jour', desc:'Dans les transports, après le fajr, avant de dormir. Le savoir se construit par la régularité.' },
  { icon:'🤲', title:'Même en butant, c\'est récompensé', desc:'« Celui qui lit le Coran en butant, et pour qui c\'est difficile, aura deux récompenses. » — Bukhari 4937, Muslim 798' },
  { icon:'📜', title:'Un devoir, pas un loisir', desc:'« La recherche du savoir est une obligation pour tout musulman. » — Ibn Majah 224' },
];

/* `limit` sert les modales : au-delà de 2 arguments, le bouton d'achat passe
   sous la ligne de flottaison sur mobile et il faut scroller pour payer. */
function ProWhyGrid({ columns, limit }) {
  const items = limit ? PRO_WHY.slice(0, limit) : PRO_WHY;
  return (
    <div className="pro-why-grid" style={{ display:'grid', gridTemplateColumns: columns === 1 ? '1fr' : 'repeat(auto-fit,minmax(230px,1fr))', gap:10, textAlign:'left' }}>
      {items.map(function(w) {
        return (
          <div key={w.title} style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(200,167,39,0.16)', borderRadius:12, padding:'12px 14px', display:'flex', gap:10, alignItems:'flex-start' }}>
            <span style={{ fontSize:18, flexShrink:0, lineHeight:1.2 }}>{w.icon}</span>
            <div>
              <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, fontWeight:800, color:'#f0ede6', marginBottom:3 }}>{w.title}</div>
              <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11.5, color:'rgba(240,237,230,0.5)', lineHeight:1.55 }}>{w.desc}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* Toutes les modales passent par un portal sur document.body.
   Sans ça, un ancêtre animé (.fade-up, .reveal-*) porte un `transform`, ce qui
   en fait le bloc conteneur des descendants `position:fixed`. L'overlay se
   dimensionne alors sur la section (souvent bien plus haute que l'écran) au
   lieu du viewport : scrollHeight devient égal à clientHeight, la modale ne
   défile plus, et son bas — dont le bouton d'achat — reste inatteignable
   puisque le body est déjà verrouillé. */
/* ─── Verrou de défilement, partagé et compté ───

   Chaque modale figeait le corps de page pour son compte : `position: fixed` +
   `top: -scrollY`, restauré à la fermeture. Ça marche pour UNE modale. Dès que
   deux se superposent — la porte invité ouvre l'inscription, l'inscription
   ouvre la bienvenue — la seconde lit `window.scrollY` alors que le corps est
   DÉJÀ figé : elle lit donc 0, et restaure 0 en refermant. D'où la page qui
   remonte brutalement en haut après « Commencer ».

   Un seul verrou, compté : seule la première prise mémorise la position, seule
   la dernière libération la rend. */
let hmLockDepth = 0;
/* Remonte en haut de l'écran, immédiatement, partout (iPhone compris).
   `behavior: 'instant'` n'est pas reconnu par tous les Safari : l'appel
   échouait et l'écran restait en bas. On coupe le défilement doux le temps du
   saut, et on recommence après le rendu (et après la fermeture d'une fenêtre,
   qui rétablit l'ancienne position). */
function hmScrollTop() {
  function go() {
    try {
      const h = document.documentElement, prev = h.style.scrollBehavior;
      h.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0); h.scrollTop = 0; if (document.body) document.body.scrollTop = 0;
      h.style.scrollBehavior = prev;
    } catch (e) {}
  }
  go();
  try { requestAnimationFrame(go); } catch (e) {}
  setTimeout(go, 80);
  setTimeout(go, 260);
}
let hmLockY = 0;
function hmLockScroll() {
  if (hmLockDepth === 0) {
    hmLockY = window.scrollY || window.pageYOffset || 0;
    const b = document.body.style;
    b.position = 'fixed';
    b.top = '-' + hmLockY + 'px';
    b.left = '0';
    b.right = '0';
    b.width = '100%';
  }
  hmLockDepth += 1;
}
function hmUnlockScroll() {
  hmLockDepth -= 1;
  if (hmLockDepth > 0) return;
  hmLockDepth = 0;
  const b = document.body.style;
  b.position = ''; b.top = ''; b.left = ''; b.right = ''; b.width = '';
  window.scrollTo(0, hmLockY);
}

function ModalPortal({ children }) {
  return ReactDOM.createPortal(children, document.body);
}

/* ─── Plafond des relances Pro automatiques ───
   Une relance non sollicitée ne convertit qu'une fois : au-delà, l'utilisateur
   la ferme par réflexe. On limite donc les popups AUTOMATIQUES à 1 par session
   de navigation (les clics volontaires sur un contenu verrouillé, eux, ouvrent
   toujours le paywall). */
function hmCanShowProGate(key) {
  try {
    const k = 'hm_progate_' + key;
    if (sessionStorage.getItem(k)) return false;
    sessionStorage.setItem(k, '1');
    return true;
  } catch (e) { return true; }
}

/* ─── Logo image ─── */
function CrescentLogo({ size = 32 }) {
  return (
    <img
      src="uploads/logo-560.webp"
      alt="Héritage Musulman"
      style={{
        width: size, height: size,
        objectFit: 'contain', display: 'block', opacity: "1"
      }} />);


}

/* ─── SVG: Star icon ─── */
function StarIcon({ size = 20, color = '#c8a727' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
    </svg>);

}

/* ─── Islamic Arabesque SVG ─── */
function ArabesqueDivider({ color = 'rgba(200,167,39,0.25)' }) {
  return (
    <svg className="arabesque" width="120" height="24" viewBox="0 0 120 24" fill="none" style={{ display: 'block', margin: '0 auto' }} aria-hidden="true">
      <path d="M60 12 C50 6 40 6 30 12 C20 18 10 18 0 12" stroke={color} strokeWidth="1.5" fill="none" />
      <path d="M60 12 C70 6 80 6 90 12 C100 18 110 18 120 12" stroke={color} strokeWidth="1.5" fill="none" />
      <circle cx="60" cy="12" r="3" fill={color} />
      <circle cx="30" cy="12" r="1.5" fill={color} />
      <circle cx="90" cy="12" r="1.5" fill={color} />
    </svg>);

}

/* --- Auth Context --- */
const AuthContext = React.createContext(null);
function useAuth() { return React.useContext(AuthContext); }

/* ═══ Accès : ce qui est offert, à qui, et jusqu'à quand ═══

   L'ancien modèle donnait UN TIERS du contenu SANS LIMITE : 285 questions de
   niveau Débutant, le Blind Test Débutant illimité, 5 sourates sur 38. Six mois
   d'usage avant de rencontrer le moindre mur — donc, pour l'immense majorité,
   jamais. 225 inscrits et zéro achat : les gens n'étaient pas bloqués, donc ils
   ne payaient pas.

   Le nouveau modèle inverse exactement ça : TOUT le contenu, mais une fois par
   jour. Le visiteur goûte le niveau Avancé et les 114 sourates au lieu d'ignorer
   qu'ils existent, et il rencontre la limite dès le premier jour. Il sait ce
   qu'il achète, et il le sait tout de suite.

   Trois règles, et c'est tout :
   1. Quiz et Blind Test : tous les niveaux, une partie par jour.
   2. Comprendre : Al-Fâtiha et Al-Ikhlâs jouables sans limite (choix d'Ayoub,
      14/11/2026 — avant : 5 sourates + une sourate Pro par semaine). L'écoute
      et le mot-à-mot des 38 sourates restent libres : seul le jeu est payant.
   3. La progression, les statistiques et la série sont gratuites pour tous.
      Les cacher derrière le Pro supprimait le mécanisme même qui donne envie de
      payer : on ne s'attache pas à ce qu'on ne voit pas grandir.

   Tout est vérifié côté client, comme l'était déjà l'ancien verrouillage. Ce
   n'est pas un coffre-fort, c'est une règle du jeu — quelqu'un qui la contourne
   n'aurait pas payé de toute façon. */

/* Comptes créés avant cette date : ils gardent leur Débutant illimité. Ils sont
   225, c'est toute la communauté, et leur retirer ce qu'ils avaient serait payer
   la refonte avec la seule chose qui a de la valeur aujourd'hui. Ils gagnent en
   plus l'accès quotidien aux niveaux supérieurs. */
const HM_CUTOVER = Date.UTC(2026, 8, 6);
const HM_TRIAL_DAYS = 2;
/* Fin de l'essai de 2 jours (04/11/2026, choix d'Ayoub). Les comptes créés
   après cette date n'y ont plus droit ; ceux déjà en essai le terminent.

   Pourquoi : l'essai repoussait la décision d'achat de 48 h. L'envie de payer
   est la plus forte au moment où l'on bute sur la limite, en pleine partie ;
   avec l'essai, ce moment tombait deux jours plus tard, souvent quand la
   personne n'était plus là — il ne restait qu'un e-mail pour la relancer. La
   seule vente obtenue jusque-là l'avait été sans essai.

   À la place : le compte gratuit garde sa partie quotidienne, et le mur
   (2e partie, sourate Pro) vend tout de suite, avec « satisfait ou remboursé
   14 jours » pour retirer le risque que l'essai retirait. */
const HM_TRIAL_STOP = Date.UTC(2026, 10, 4, 12, 15, 0);
const HM_QUOTA_KEY = 'hm_quota_v1';
const HM_TRIAL_KEY = 'hm_trial_v1';
const HM_WELCOME_KEY = 'hm_trial_welcome_v1';

/* ── Goûter, puis mur (site, 01/12/2026, choix d'Ayoub) ──
   Fin de « 1 partie par jour » sur le site : 3 manches de Blind Test et
   3 questions de Quiz pour goûter, une fois, puis le mur tombe en pleine
   partie, au moment où l'envie est la plus forte, avec l'essai 7 jours.
   Raison : 0,77 % des inscrits payaient ; la partie quotidienne offerte
   suffisait à la plupart et retirait toute raison de payer.
   Comprendre : Al-Fâtiha reste libre (sourate de la prière), Al-Ikhlâs passe
   Pro. Le verset du jour reste libre.
   08/12/2026 (choix d'Ayoub) : même régime sur le site ET dans l'app, plus
   strict : 2 manches / 2 questions, et seule Al-Fâtiha est ouverte (écoute,
   sens et jeu) ; les autres sourates, découverte comprise, passent Pro. Le
   verset du jour reste libre : c'est lui qui fait revenir. */
const HM_TASTE = true;
const HM_TASTE_MAX = { bt: 2, quiz: 2 };
const HM_TASTE_KEY = 'hm_taste_v1';
function hmTasteUsed(kind) {
  try { return (JSON.parse(localStorage.getItem(HM_TASTE_KEY)) || {})[kind] || 0; } catch (e) { return 0; }
}
function hmTasteTake(kind) {
  try {
    const t = JSON.parse(localStorage.getItem(HM_TASTE_KEY)) || {};
    t[kind] = (t[kind] || 0) + 1;
    localStorage.setItem(HM_TASTE_KEY, JSON.stringify(t));
  } catch (e) {}
}
function hmTasteOver(kind) { return HM_TASTE && hmTasteUsed(kind) >= HM_TASTE_MAX[kind]; }

function hmToday() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function hmRead(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
}
function hmWrite(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}

/* ── Quota quotidien (Quiz, Blind Test) ── */
function hmQuotaState() {
  const s = hmRead(HM_QUOTA_KEY, null);
  if (!s || s.day !== hmToday()) return { day: hmToday(), used: {} };
  return s;
}
/* Activités jouées aujourd'hui (jour local), pour les « défis du jour » de
   l'app. Distinct du quota : un abonné n'en consomme pas, mais joue quand même. */
const HM_PLAYED_KEY = 'hm_played_v1';
function hmPlayedToday() {
  try { const o = JSON.parse(localStorage.getItem(HM_PLAYED_KEY) || '{}'); return o.day === hmDay(0) ? (o.kinds || {}) : {}; }
  catch (e) { return {}; }
}
function hmPlayedMark(kind) {
  try {
    const kinds = hmPlayedToday(); kinds[kind] = 1;
    localStorage.setItem(HM_PLAYED_KEY, JSON.stringify({ day: hmDay(0), kinds: kinds }));
  } catch (e) {}
}
function hmQuotaUsed(kind) {
  return (hmQuotaState().used || {})[kind] || 0;
}
function hmQuotaTake(kind) {
  const s = hmQuotaState();
  s.used = s.used || {};
  s.used[kind] = (s.used[kind] || 0) + 1;
  hmWrite(HM_QUOTA_KEY, s);
  window.dispatchEvent(new CustomEvent('heritage:quota'));
}
/* Heure à laquelle la limite se lève — « demain » est vague, un horaire ne l'est
   pas, et savoir quand on récupère quelque chose fait revenir. */
function hmQuotaResetIn() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
  const mins = Math.max(1, Math.round((midnight - now) / 60000));
  if (mins < 60) return mins + ' min';
  const h = Math.floor(mins / 60);
  return h + ' h' + (mins % 60 ? ' ' + (mins % 60) + ' min' : '');
}

/* ── Essai de 2 jours, offert à la création du compte ──
   Sans carte et sans Stripe : le but n'est pas d'encaisser, c'est que la
   personne vive l'accès complet puis le perde. Ce qu'on a eu puis perdu pèse
   bien plus lourd que ce qu'on nous promet. */
/* L'essai court depuis la création du compte, lue sur l'objet Firebase.

   Il vivait dans localStorage, ce qui posait deux problèmes : vider les données
   du site rouvrait un essai neuf indéfiniment — le mur se contournait en trois
   clics — et changer d'appareil en offrait un second. Firebase Auth porte déjà
   cette date, et la porte AUSSI côté serveur : les relances par e-mail tombent
   donc exactement en même temps que le mur, sans rien stocker de plus.

   Ce qui reste dans localStorage est uniquement ce qui a été *vu* — l'écran de
   bienvenue, l'annonce de fin. Ce sont des faits d'interface, pas des droits :
   les perdre ne redonne aucun accès. */
function hmTrialStartedAt(user) {
  if (!user || !user.metadata || !user.metadata.creationTime) return 0;
  const t = Date.parse(user.metadata.creationTime);
  return isNaN(t) ? 0 : t;
}
function hmWelcomePending(uid) {
  if (!uid) return false;
  return !hmRead(HM_WELCOME_KEY, {})[uid];
}
function hmWelcomeSeen(uid) {
  if (!uid) return;
  const seen = hmRead(HM_WELCOME_KEY, {});
  seen[uid] = 1;
  hmWrite(HM_WELCOME_KEY, seen);
}

/* L'e-mail de bienvenue part au moment où l'essai s'ouvre réellement, pas à
   l'événement « inscription » : c'est le seul instant dont on est sûr qu'un
   accès vient d'être accordé. Sans attente ni gestion d'erreur visible — un
   e-mail qui ne part pas ne doit jamais retenir l'écran de bienvenue. Le
   serveur refuse les doublons, l'appeler deux fois est sans conséquence. */
function hmSendWelcomeEmail() {
  try {
    const u = window._auth && window._auth.currentUser;
    if (!u) return;
    u.getIdToken().then(function (token) {
      fetch(HM_API + '/api/welcome-email', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
      }).catch(function () {});
    }).catch(function () {});
  } catch (e) {}
}
/* L'essai est terminé mais l'utilisateur ne l'a pas encore appris. Sert à
   n'annoncer la fin qu'une fois, au premier mur rencontré — annoncer une perte
   deux fois, c'est de l'insistance ; ne l'annoncer jamais, c'est laisser
   croire que le site s'est mis à mal fonctionner. */
const HM_JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const HM_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/* Calculée depuis la création du compte : l'écran de bienvenue peut
   s'afficher plus tard (autre appareil, autre navigateur), et « maintenant + 2
   jours » annonçait alors une date qui n'était plus la vraie. */
function hmTrialEndDate(user) {
  const d = new Date((hmTrialStartedAt(user) || Date.now()) + HM_TRIAL_DAYS * 86400000);
  return HM_JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + HM_MOIS[d.getMonth()];
}

function hmTrialEndPending(user) {
  if (!user || !user.uid) return false;
  if (!hmTrialStartedAt(user)) return false;
  if (hmAccessLeft(user) > 0) return false;
  /* Seuls ceux qui ont vu l'essai s'ouvrir ont quelque chose à perdre : sans
     ça, un compte créé avant la refonte lirait « ton essai est terminé » pour
     un essai qui n'a jamais existé. */
  if (hmWelcomePending(user.uid)) return false;
  return !hmRead(HM_TRIAL_KEY + '_seen', {})[user.uid];
}
function hmTrialEndSeen(uid) {
  if (!uid) return;
  const seen = hmRead(HM_TRIAL_KEY + '_seen', {});
  seen[uid] = 1;
  hmWrite(HM_TRIAL_KEY + '_seen', seen);
}

function hmTrialLeft(user) {
  const started = hmTrialStartedAt(user);
  if (!started || started >= HM_TRIAL_STOP) return 0;
  const left = HM_TRIAL_DAYS * 86400000 - (Date.now() - started);
  return left > 0 ? Math.ceil(left / 86400000) : 0;
}

/* ── Réouverture exceptionnelle pour les membres d'avant ──

   L'essai de 2 jours ne se déclenche qu'à la création du compte : les ~230
   membres inscrits avant la refonte n'y ont donc jamais eu droit, et sont au
   régime gratuit sans avoir jamais vu ce qu'ils manquent.

   Cette fenêtre leur rouvre tout le site pendant deux jours. Elle existe pour
   qu'un e-mail puisse le leur annoncer SANS mentir — annoncer un accès qu'on
   n'a pas ouvert se découvre au premier clic, et une liste ne se brûle qu'une
   fois.

   Elle s'éteint d'elle-même à la date de fin : aucune intervention à prévoir,
   et rien à nettoyer ensuite. */
const HM_REOPEN_START = new Date(2026, 8, 17, 0, 0, 0).getTime();
const HM_REOPEN_END = new Date(2026, 8, 20, 0, 0, 0).getTime();

function hmReopenLeft(user) {
  const created = hmTrialStartedAt(user);
  /* Réservée aux comptes antérieurs : un nouvel inscrit a déjà son essai, lui
     ajouter cette fenêtre lui donnerait cinq jours au lieu de deux. */
  if (!created || created >= HM_REOPEN_START) return 0;
  const now = Date.now();
  if (now < HM_REOPEN_START || now >= HM_REOPEN_END) return 0;
  return Math.ceil((HM_REOPEN_END - now) / 86400000);
}

/* Le plus généreux des deux l'emporte : les deux fenêtres ne se cumulent
   jamais, elles se recouvrent au pire. */
function hmAccessLeft(user) {
  return Math.max(hmTrialLeft(user), hmReopenLeft(user));
}

/* ── Ce que l'essai a réellement apporté ──

   Pendant deux jours, `isPro` est vrai : l'interface traitait la personne en
   essai exactement comme un abonné. Aucune sourate, aucune partie ne portait
   la marque « Pro ». Elle utilisait « un site » sans jamais savoir quelle part
   de ce qu'elle aimait était payante — et le jour 3, des choses disparaissaient
   sans qu'elle ait su lesquelles avaient de la valeur.

   On note donc ce qui n'aurait pas été accessible sans l'essai : les sourates
   Pro ouvertes, et les parties jouées au-delà de la première du jour. C'est ce
   bilan, réel et personnel, qu'on rappelle au moment où l'accès se referme. */
const HM_TRIAL_USE_KEY = 'hm_trial_use_v1';
function hmTrialUseRead(uid) {
  const u = hmRead(HM_TRIAL_USE_KEY, {})[uid];
  return u || { surahs: [], days: {} };
}
function hmTrialRecord(uid, kind, id) {
  if (!uid) return;
  const all = hmRead(HM_TRIAL_USE_KEY, {});
  const u = all[uid] || { surahs: [], days: {} };
  if (kind === 'surah') {
    if (u.surahs.indexOf(id) < 0) u.surahs.push(id);
  } else {
    const d = hmToday();
    u.days[d] = u.days[d] || {};
    u.days[d][kind] = (u.days[d][kind] || 0) + 1;
  }
  all[uid] = u;
  hmWrite(HM_TRIAL_USE_KEY, all);
  window.dispatchEvent(new CustomEvent('heritage:trialuse'));
}
/* Une partie par jour reste gratuite : seules celles d'au-delà comptent comme
   un apport de l'essai. Annoncer « 6 parties » quand 2 auraient été offertes
   de toute façon serait gonfler le bilan. */
function hmTrialSummary(uid) {
  const u = hmTrialUseRead(uid);
  let extra = 0;
  Object.keys(u.days).forEach(function (d) {
    Object.keys(u.days[d]).forEach(function (k) { extra += Math.max(0, u.days[d][k] - 1); });
  });
  return { surahs: u.surahs.length, extra: extra };
}
function hmTrialSummaryText(sum) {
  const parts = [];
  if (sum.surahs) parts.push(sum.surahs + (sum.surahs > 1 ? ' sourates Pro' : ' sourate Pro'));
  if (sum.extra) parts.push(sum.extra + (sum.extra > 1 ? ' parties en plus' : ' partie en plus'));
  return parts.join(' et ');
}

/* ── Régime hérité ── */
function hmIsLegacy(user) {
  if (!user || !user.metadata || !user.metadata.creationTime) return false;
  const created = Date.parse(user.metadata.creationTime);
  return !isNaN(created) && created < HM_CUTOVER;
}

/* ── Sourate Pro de la semaine (Comprendre) ──
   Déterministe : tout le monde a la même, et elle change le lundi. Un tirage
   aléatoire par visiteur aurait rendu la chose impossible à annoncer. */
function hmWeekIndex() {
  return Math.floor((Date.now() - Date.UTC(2026, 0, 5)) / (7 * 86400000));
}
function hmWeeklyPick(lockedIds) {
  if (!lockedIds || !lockedIds.length) return null;
  return lockedIds[((hmWeekIndex() % lockedIds.length) + lockedIds.length) % lockedIds.length];
}
function hmWeeklyResetIn() {
  const ms = (hmWeekIndex() + 1) * 7 * 86400000 + Date.UTC(2026, 0, 5) - Date.now();
  const days = Math.ceil(ms / 86400000);
  return days <= 1 ? 'demain' : 'dans ' + days + ' jours';
}

/* ─── Guest Gate Modal (après 1ère action gratuite) ─── */
function GuestGateModal({ onClose, context = 'default' }) {
  const { openAuth, openQuickCheckout } = useAuth();
  const overlayRef = React.useRef(null);
  /* Le compte se demande après UN essai : une manche de Blind Test, une
     question de quiz, la découverte d'une sourate. Assez pour savoir ce
     qu'on obtient, pas assez pour s'en passer. Jusqu'au 02/11/2026 on pouvait
     cliquer « Continuer sans compte » et jouer indéfiniment : la demande
     d'inscription était une suggestion, et la plupart des visiteurs la
     refusaient sans conséquence.

     Ce que la modale promet est ce que le compte gratuit donne vraiment :
     une partie offerte chaque jour, Al-Fâtiha et Al-Ikhlâs, la progression gardée. */
  const FEATS = [HM_NATIVE ? '✓ Gratuit' : '✓ Gratuit, sans carte bancaire', HM_TASTE ? '✓ Al-Fâtiha en entier, mot à mot' : '✓ 1 partie offerte chaque jour', HM_TASTE ? '✓ Le verset du jour, chaque jour' : '✓ Al-Fâtiha et Al-Ikhlâs en entier', '✓ Ta progression sauvegardée'];
  const GATE_COPY = {
    default: {
      emoji: '🎯',
      title: 'Continue avec ton compte',
      sub: <>Crée ton compte pour continuer<br/>et garder ta progression.<br/><strong style={{color:'rgba(240,237,230,0.85)'}}>Ça prend 10 secondes.</strong></>,
    },
    blindtest: {
      emoji: '🎵',
      title: 'Continue la partie',
      sub: <>Crée ton compte pour jouer<br/>les manches suivantes et garder ton score.<br/><strong style={{color:'rgba(240,237,230,0.85)'}}>Ça prend 10 secondes.</strong></>,
    },
    quiz: {
      emoji: '🧠',
      title: 'Continue le quiz',
      sub: <>Crée ton compte pour répondre<br/>aux questions suivantes.<br/><strong style={{color:'rgba(240,237,230,0.85)'}}>Ça prend 10 secondes.</strong></>,
    },
    studio: {
      emoji: '🎬',
      title: 'Ta vidéo est prête !',
      sub: <>Crée ton compte pour<br/>télécharger ta vidéo.<br/><strong style={{color:'rgba(240,237,230,0.85)'}}>Ça prend 10 secondes.</strong></>,
    },
    comprendre: {
      emoji: '📖',
      title: 'Maintenant, retiens-les',
      sub: <>Quelques questions sur ces mots.<br/>Ton compte garde ta progression.<br/><strong style={{color:'rgba(240,237,230,0.85)'}}>Ça prend 10 secondes.</strong></>,
    },
  };
  const copy = GATE_COPY[context] || GATE_COPY.default;
  React.useEffect(function () {
    hmLockScroll();
    if (overlayRef.current) overlayRef.current.scrollTop = 0;
    return hmUnlockScroll;
  }, []);
  return (
    <ModalPortal><div ref={overlayRef} onClick={function(e){ if(e.target===e.currentTarget) onClose(); }}
      style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', backdropFilter:'blur(10px)', zIndex:10000, display:'flex', alignItems:'flex-start', justifyContent:'center', padding:'24px 20px', overflowY:'auto', WebkitOverflowScrolling:'touch', animation:'overlayFade 0.25s ease-out' }}>
      <div style={{ background:'linear-gradient(145deg,#0a1f12,#071510)', border:'1px solid rgba(200,167,39,0.35)', borderRadius:22, padding:'36px 28px', maxWidth:400, width:'100%', margin:'16px auto', textAlign:'center', boxShadow:'0 0 80px rgba(200,167,39,0.12), 0 40px 60px rgba(0,0,0,0.6)', animation:'proPop 0.38s cubic-bezier(0.34,1.56,0.64,1)' }}>
        <div style={{ fontSize:44, marginBottom:14 }}>{copy.emoji}</div>
        <h2 style={{ fontFamily:'Cinzel,serif', fontSize:21, color:'#f0ede6', margin:'0 0 10px', lineHeight:1.2 }}>
          {copy.title}
        </h2>
        <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:14, color:'rgba(240,237,230,0.55)', lineHeight:1.7, margin:'0 0 20px' }}>
          {copy.sub}
        </p>
        {/* Avantages compte gratuit */}
        <div style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:12, padding:'12px 16px', marginBottom:22, textAlign:'left' }}>
          {FEATS.map(function(f) {
            return <div key={f} style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, color:'rgba(240,237,230,0.65)', marginBottom:6 }}>{f}</div>;
          })}
        </div>
        <button onClick={function(){ openAuth(); onClose(); }}
          style={{ width:'100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border:'none', color: '#fff', padding:'14px', borderRadius:12, fontSize:15, fontWeight:800, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', marginBottom:10, boxShadow:'0 4px 20px rgba(200,167,39,0.35)' }}>
          Créer mon compte gratuit →
        </button>
        <button onClick={function(){ openAuth('login'); onClose(); }}
          style={{ background:'none', border:'none', color:'rgba(240,237,230,0.6)', fontSize:13, fontWeight:700, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', padding:'8px 12px' }}>
          J'ai déjà un compte
        </button>
      </div>
    </div></ModalPortal>
  );
}

/* ─── Pro Gate Modal ─── */
/* ─── Bienvenue : l'essai s'annonce ───

   Sans cet écran, l'essai était muet : l'utilisateur recevait deux jours
   d'accès complet sans le savoir, et les perdait sans avoir su qu'il les avait.
   Toute la mécanique repose sur la perte ressentie — un cadeau ignoré ne se
   perd pas, il ne fait que rendre le site plus restrictif sans raison
   apparente. C'était pire que pas d'essai du tout.

   On nomme donc ce qui est ouvert, et surtout on dit d'avance ce qui se
   referme. Annoncer la fin dès le début n'est pas un aveu : c'est ce qui donne
   sa valeur aux deux jours. */
function TrialWelcomeModal({ onClose, navigate }) {
  const { openQuickCheckout, user } = useAuth();
  React.useEffect(function () { hmFunnel('vue', 'essai'); }, []);
  React.useEffect(function () { hmLockScroll(); return hmUnlockScroll; }, []);
  return (
    <ModalPortal><div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.84)', backdropFilter:'blur(10px)', zIndex:10002, display:'flex', alignItems:'center', justifyContent:'center', padding:16, animation:'overlayFade 0.25s ease-out' }}>
      <div onClick={function(e){ e.stopPropagation(); }} style={{ background:'linear-gradient(150deg,#0c2415,#07160e)', border:'1px solid rgba(200,167,39,0.4)', borderRadius:24, maxWidth:400, width:'100%', padding:'32px 26px 24px', textAlign:'center', boxShadow:'0 0 90px rgba(200,167,39,0.14), 0 40px 70px rgba(0,0,0,0.65)', animation:'proPop 0.4s cubic-bezier(0.34,1.56,0.64,1)' }}>

        <div style={{ width:58, height:58, borderRadius:'50%', margin:'0 auto 16px', background:'rgba(200,167,39,0.12)', border:'1.5px solid rgba(200,167,39,0.35)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:26 }}>✦</div>

        <h2 style={{ fontFamily:'Cinzel,serif', fontSize:21, color:'#f0ede6', margin:'0 0 8px', lineHeight:1.25 }}>
          Tes 2 jours commencent
        </h2>
        <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13.5, color:'rgba(240,237,230,0.55)', lineHeight:1.6, margin:'0 0 20px' }}>
          Accès complet, sans carte bancaire.<br />Tout le site est ouvert jusqu'au {hmTrialEndDate(user)}.
        </p>

        <ul style={{ listStyle:'none', padding:0, margin:'0 0 20px', textAlign:'left' }}>
          {[
            ['∞', 'Quiz et Blind Test sans limite'],
            ['📖', "Les 38 sourates de Comprendre"],
          ].map(function (it) {
            return (
              <li key={it[1]} style={{ display:'flex', alignItems:'center', gap:11, marginBottom:11 }}>
                <span style={{ width:30, height:30, flexShrink:0, borderRadius:9, background:'rgba(200,167,39,0.1)', border:'1px solid rgba(200,167,39,0.22)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:14 }}>{it[0]}</span>
                <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13.5, color:'rgba(240,237,230,0.8)' }}>{it[1]}</span>
              </li>
            );
          })}
        </ul>

        {/* Dire maintenant ce qui se referme : c'est ce qui donne leur valeur
            aux deux jours, et ça évite que le jour 3 passe pour une panne. */}
        <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11.5, color:'rgba(240,237,230,0.4)', lineHeight:1.5, margin:'0 0 18px' }}>
          Tout ce qui porte l'étiquette <strong style={{ color:'#e6c84a' }}>PRO</strong> t'est ouvert pendant ces 2 jours. Ensuite, tu gardes chaque jour une partie de Quiz et une de Blind Test, et Al-Fâtiha et Al-Ikhlâs en entier.
        </p>

        {/* « Commencer » refermait la fenêtre et laissait la personne sur
            l'accueil : elle venait d'obtenir un accès complet sans jamais le
            voir. Le bouton l'emmène maintenant dans Comprendre, où les 38
            sourates sont ouvertes — la preuve immédiate de ce qu'elle a reçu.
            Et il nomme la récompense plutôt que l'action : on ne clique pas
            pour « commencer », on clique pour profiter de deux jours. */}
        {/* Qui s'inscrit au milieu d'une partie veut la continuer : depuis le
            02/11, le compte se demande après une manche ou une question. On ne
            l'emmène dans Comprendre que s'il ne jouait à rien. */}
        <button onClick={function(){ onClose(); const h = (window.location.hash || '').slice(1); const enJeu = h === 'blind-test' || h === 'test' || h === 'comprendre' || h.indexOf('quiz-') === 0; if (navigate && !enJeu) navigate('comprendre'); }} style={{ width:'100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border:'none', color:'#fff', padding:'15px', borderRadius:12, fontSize:15, fontWeight:800, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', boxShadow:'0 4px 22px rgba(200,167,39,0.32)', marginBottom:10 }}>
          Profiter de mes 2 jours →
        </button>
        <button onClick={function(){ onClose(); openQuickCheckout(); }} style={{ background:'none', border:'none', color:'rgba(240,237,230,0.35)', fontSize:12.5, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif' }}>
          Passer directement à Pro — {PRO_ANNUAL}/an
        </button>
      </div>
    </div></ModalPortal>
  );
}

/* ─── Choix du plan, sur le mur ───
   « 29,99 € » seul fait peur à qui découvre le site depuis cinq minutes : c'est
   le chiffre le plus gros de l'écran, et il se lit comme une dépense d'un coup.
   Le mensuel à 4,99 € est donc montré à côté, comme vraie porte d'entrée —
   l'annuel reste présélectionné et son avantage (−50 %, 2,50 €/mois) se voit
   sans calcul. Le bouton d'achat suit le plan choisi. */
function ProPlanPicker({ plan, setPlan }) {
  const f = 'Plus Jakarta Sans,sans-serif';
  const promo = hmPromoOn();
  const card = function (on) {
    return { flex: 1, position: 'relative', textAlign: 'center', cursor: 'pointer', fontFamily: f, borderRadius: 14, padding: '16px 8px 12px',
      background: on ? 'linear-gradient(160deg, rgba(200,167,39,0.18), rgba(200,167,39,0.05))' : 'rgba(255,255,255,0.03)',
      border: on ? '2px solid #c8a727' : '1px solid rgba(255,255,255,0.12)', color: '#f0ede6', transition: 'all .15s' };
  };
  const badge = function (txt, bg) {
    return <span style={{ position: 'absolute', top: -10, left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', fontSize: 10.5, fontWeight: 900, letterSpacing: '0.04em', color: '#fff', background: bg, borderRadius: 999, padding: '3px 9px' }}>{txt}</span>;
  };
  const annual = (
    <button key="a" type="button" role="radio" aria-checked={plan === 'annual'} onClick={function () { setPlan('annual'); }} style={card(plan === 'annual')}>
      {badge(PRO_DISCOUNT + (promo ? ' · le moins cher' : ' · conseillé'), 'linear-gradient(135deg,#1f9455,#0d5730)')}
      <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'rgba(240,237,230,0.65)', marginBottom: 3 }}>Annuel</span>
      <span style={{ display: 'block', fontSize: 23, fontWeight: 900, color: plan === 'annual' ? '#e6c84a' : '#f0ede6', lineHeight: 1.1 }}>{PRO_EQ_MONTH}<span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(240,237,230,0.6)' }}>/mois</span></span>
      <span style={{ display: 'block', fontSize: 11, color: 'rgba(240,237,230,0.55)', marginTop: 4 }}>{PRO_ANNUAL} par an{PRO_ANNUAL_FCFA ? ' · ' + PRO_ANNUAL_FCFA : ''}</span>
    </button>
  );
  const monthly = (
    <button key="m" type="button" role="radio" aria-checked={plan === 'monthly'} onClick={function () { setPlan('monthly'); }} style={card(plan === 'monthly')}>
      {promo && badge('Offre de lancement', 'linear-gradient(135deg,#e0900a,#a35f00)')}
      <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'rgba(240,237,230,0.65)', marginBottom: 3 }}>Mensuel</span>
      <span style={{ display: 'block', fontSize: 23, fontWeight: 900, color: plan === 'monthly' ? '#e6c84a' : '#f0ede6', lineHeight: 1.1 }}>{PRO_MONTHLY}<span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(240,237,230,0.6)' }}>/mois</span></span>
      <span style={{ display: 'block', fontSize: 11, color: 'rgba(240,237,230,0.55)', marginTop: 4 }}>{promo ? PRO_MONTHLY_NEXT + ' dès lundi' : 'sans essai gratuit'}</span>
    </button>
  );
  return (
    <div style={{ marginBottom: 14 }}>
      {promo && <div style={{ textAlign: 'center', marginBottom: 16 }}><PromoCountdown compact /></div>}
      <div role="radiogroup" aria-label="Choisis ton abonnement" style={{ display: 'flex', gap: 10 }}>
        {promo ? [monthly, annual] : [annual, monthly]}
      </div>
      <p style={{ fontFamily: f, fontSize: 11.5, color: 'rgba(240,237,230,0.5)', textAlign: 'center', margin: '9px 0 0', lineHeight: 1.5 }}>
        {plan === 'annual'
          ? (PRO_TRIAL
            ? <><strong style={{ color: '#4ade80' }}>{PRO_TRIAL_DAYS} jours gratuits</strong>, puis {PRO_ANNUAL}/an · tu économises {PRO_SAVE}</>
            : <>Soit {PRO_PER_DAY} par jour · tu économises <strong style={{ color: '#4ade80' }}>{PRO_SAVE}</strong> sur l'année</>)
          : <>Débité dès aujourd’hui · l’essai gratuit est sur l’annuel</>}
      </p>
    </div>
  );
}

/* Bouton d'achat du mur : libellé et montant suivent le plan choisi. */
/* Prépare la caisse dès que l'offre s'affiche : réveille la fonction de paiement
   (0,19 s au lieu de 0,74 s à froid, un appel sur deux, mesuré le 25/12/2026) et
   ouvre les connexions vers Stripe. Demande vide : aucun paiement n'est créé. */
let hmPayChaud = 0;
function hmPayPrep() {
  if (HM_NATIVE || Date.now() - hmPayChaud < 240000) return;
  const first = !hmPayChaud;
  hmPayChaud = Date.now();
  try { fetch(HM_API + '/api/create-checkout', { method: 'OPTIONS' }).catch(function () {}); } catch (e) {}
  hmLoadStripe().catch(function () {});
  if (first) ['https://checkout.stripe.com', 'https://api.stripe.com', 'https://m.stripe.network'].forEach(function (h) {
    const l = document.createElement('link');
    l.rel = 'preconnect'; l.href = h; l.crossOrigin = 'anonymous';
    document.head.appendChild(l);
  });
}

function ProBuyButton({ plan, onClick }) {
  React.useEffect(hmPayPrep, []);
  return (
    <button onClick={onClick} className="pro-buy"
      style={{ width: '100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '16px', borderRadius: 14, fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', marginBottom: 8, boxShadow: '0 6px 22px rgba(168,128,26,0.4), 0 1px 0 rgba(255,255,255,0.22) inset' }}>
      {plan === 'monthly' ? 'Continuer — ' + PRO_MONTHLY + '/mois'
        : PRO_TRIAL ? <>Essayer {PRO_TRIAL_DAYS} jours gratuits<span style={{ display: 'block', fontSize: 11.5, fontWeight: 600, opacity: 0.85, marginTop: 2 }}>0 € aujourd’hui, puis {PRO_ANNUAL}/an</span></>
        : 'Continuer — ' + PRO_ANNUAL + '/an'}
    </button>
  );
}

/* ─── Ce que le Pro rapporte — le cœur du mur de paiement ───
   Depuis la fin de l'essai (04/11/2026), le paiement se propose au moment où
   l'on bute sur la limite. À cet instant la personne ne connaît le site que
   depuis quelques minutes : une liste de fonctionnalités ne suffit pas, il
   faut qu'elle voie ce qu'elle y GAGNE, et qu'elle ait des raisons de faire
   confiance.

   Trois rentabilités, dans l'ordre où on se les pose :
   1. concrète — ce que je saurai faire (comprendre le Coran, ma prière) ;
   2. religieuse — apprendre le Coran n'est jamais perdu. Hadiths authentiques
      UNIQUEMENT, référence numérotée à chaque fois, en français seulement.
      On ne dit jamais que l'abonnement rapporte des récompenses : c'est
      l'apprentissage qui est récompensé, le site n'en est que le moyen ;
   3. financière — le prix rapporté au mois et au jour.
   Puis les preuves : un avis réel (repris de la section avis), le nombre de
   membres, et les garanties qui retirent le risque. */
const PRO_GAINS = [
  ['🕌', 'Comprends chaque mot de ta prière', "Al-Falaq, An-Nâs, Al-Kawthar, Al-'Asr… les sourates que tu récites chaque jour, enfin comprises mot par mot."],
  ['📖', "Plus d'un mot du Coran sur deux", "Al-Fâtiha et tout le Juz 'Amma : leurs mots reviennent dans tout le Coran. Tu les reconnaîtras partout."],
  ['🔥', 'Un peu chaque jour', 'Écoute, comprends, joue. Dans les transports, après le fajr, avant de dormir.'],
  ['∞', 'Quiz et Blind Test sans limite', '740 questions, 114 sourates : autant de parties que tu veux.'],
];
const PRO_AVIS = [
  { t: 'Je le recommande, tout est complet et très bien expliqué.', n: 'Yacine' },
  { t: "Très bon site instructif, il m'aide beaucoup à l'apprentissage.", n: 'Mathis' },
  { t: 'Ta plateforme est magnifique.', n: 'Mohtar' },
];
const PRO_HADITHS = [
  { t: "Quiconque emprunte un chemin en quête de science, Allah lui facilitera par là un chemin vers le Paradis.", s: 'Muslim 2699' },
  { t: "Celui qui lit une lettre du Livre d'Allah obtient une bonne action, et la bonne action vaut dix fois autant.", s: 'Tirmidhi 2910' },
  { t: "Celui qui lit le Coran en butant, et pour qui c'est difficile, aura deux récompenses.", s: 'Bukhari 4937 · Muslim 798' },
];
/* Version courte (22/11/2026, à la demande d'Ayoub : « trop d'infos, trop
   long »). L'ancienne enchaînait six blocs — gains détaillés, trois hadiths,
   budget, trois avis, fondateur, garanties — sous le prix : sur mobile, la
   fenêtre faisait quatre écrans. On garde l'essentiel : ce que ça débloque, en
   trois lignes, et un seul hadith. Les garanties restent dans le pied collant,
   à côté du bouton, là où on les cherche. */
/* 08/12/2026 (Ayoub : « vends le résultat, pas le produit ») : la fenêtre ne
   liste plus des fonctionnalités (parties illimitées, nombre de sourates) mais
   ce que la personne saura faire. Le client type prie cinq fois par jour sans
   comprendre : on lui montre sa prière, sourate par sourate, ouverte d'un coup.
   Les jeux passent en bonus, sur une ligne. Toujours court (règle du 22/11). */
const PRO_RESULTS = [
  ['🤲', 'Tu sais ce que tu dis dans ta prière', 'Chaque mot des sourates que tu récites, avec son sens.'],
  ['📖', 'Tu reconnais un mot du Coran sur deux', 'Les mots du Juz ‘Amma reviennent dans tout le Coran.'],
  ['🔥', 'Tu progresses chaque jour, et tu le vois', 'Ta jauge monte à chaque verset compris.'],
];
const PRO_PRAYER_PATH = ['Al-Fâtiha', 'Al-Ikhlâs', 'Al-Falaq', 'An-Nâs', 'Al-Kawthar', 'Al-‘Asr'];
function ProValue({ skipQuran }) {
  const f = 'Plus Jakarta Sans,sans-serif';
  return (
    <div style={{ textAlign: 'left' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 11, margin: '4px 0 14px', padding: '0 2px' }}>
        {PRO_RESULTS.map(function (r) {
          return (
            <div key={r[1]} style={{ display: 'flex', gap: 11, alignItems: 'flex-start', fontFamily: f }}>
              <span style={{ width: 30, height: 30, flexShrink: 0, borderRadius: 9, background: 'rgba(200,167,39,0.12)', border: '1px solid rgba(200,167,39,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>{r[0]}</span>
              <span>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 800, color: '#f0ede6', lineHeight: 1.3 }}>{r[1]}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'rgba(240,237,230,0.55)', lineHeight: 1.4, marginTop: 1 }}>{r[2]}</span>
              </span>
            </div>
          );
        })}
      </div>
      {/* La prière, sourate par sourate : la Fâtiha déjà acquise, le reste à ouvrir. */}
      <div style={{ padding: '11px 12px', borderRadius: 14, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', marginBottom: 10 }}>
        <div style={{ fontFamily: f, fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(240,237,230,0.5)', marginBottom: 8 }}>Les sourates de ta prière</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} translate="no">
          {PRO_PRAYER_PATH.map(function (n, i) {
            const ok = i === 0;
            return <span key={n} style={{ fontFamily: f, fontSize: 12, fontWeight: 800, padding: '5px 9px', borderRadius: 999, color: ok ? '#4ade80' : '#f0ede6', background: ok ? 'rgba(74,222,128,0.12)' : 'rgba(200,167,39,0.12)', border: '1px solid ' + (ok ? 'rgba(74,222,128,0.35)' : 'rgba(200,167,39,0.35)') }}>{ok ? '✓ ' : '🔓 '}{n}</span>;
          })}
        </div>
      </div>
      <p style={{ fontFamily: f, fontSize: 12, color: 'rgba(240,237,230,0.5)', margin: '0 2px 14px' }}>+ en bonus : Quiz et Blind Test sans limite (740 questions, 114 sourates)</p>
      <figure style={{ margin: 0, padding: '10px 13px', borderRadius: 12, background: 'rgba(200,167,39,0.07)', borderLeft: '3px solid rgba(200,167,39,0.6)' }}>
        <blockquote style={{ margin: 0, fontFamily: "'Cormorant Garamond', Georgia, serif", fontStyle: 'italic', fontSize: 15, lineHeight: 1.4, color: '#f7eecb' }}>« {PRO_HADITHS[0].t} »</blockquote>
        <figcaption style={{ fontFamily: f, fontSize: 10.5, fontWeight: 800, color: 'rgba(200,167,39,0.8)', marginTop: 4 }}>Prophète ﷺ — {PRO_HADITHS[0].s}</figcaption>
      </figure>
    </div>
  );
}

/* `reason` dit CE QUI vient de bloquer. Une modale qui parle du mur qu'on vient
   de heurter convertit mieux qu'un argumentaire général : l'utilisateur sait
   déjà ce qu'il veut, il faut le lui vendre, pas lui présenter le site. */
const PRO_GATE_COPY = {
  'quota-quiz': {
    icon: '✓',
    title: 'Ta partie du jour est faite',
    body: function (t) { return <>Elle revient dans <strong style={{ color: '#c8a727' }}>{t}</strong>.<br />Ou continue maintenant, sans attendre.</>; },
  },
  'quota-blindtest': {
    icon: '✓',
    title: 'Ta partie du jour est faite',
    body: function (t) { return <>Elle revient dans <strong style={{ color: '#c8a727' }}>{t}</strong>.<br />Ou continue maintenant, sans attendre.</>; },
  },
  'taste-blindtest': {
    icon: '✦',
    title: 'Et si tu comprenais ce que tu écoutes ?',
    body: function () { return <>Tes manches offertes sont jouées. Avec Pro, tu continues sans limite, et tu comprends chaque mot des sourates de ta prière.<br /><strong style={{ color: '#c8a727' }}>7 jours gratuits</strong>, 0 € aujourd'hui.</>; },
  },
  'taste-quiz': {
    icon: '✦',
    title: 'Va plus loin que le quiz',
    body: function () { return <>Tes questions offertes sont jouées. Avec Pro, tu continues sans limite, et tu comprends enfin chaque mot de ta prière.<br /><strong style={{ color: '#c8a727' }}>7 jours gratuits</strong>, 0 € aujourd'hui.</>; },
  },
  'invocations': {
    icon: '🤲',
    title: 'Une invocation pour chaque moment',
    body: function () { return <>Les {INV_N} invocations du Coran, avec leur histoire, la récitation mot à mot et la phonétique pour les apprendre par cœur. Et chaque mot des sourates de ta prière.<br /><strong style={{ color: '#c8a727' }}>7 jours gratuits</strong>, 0 € aujourd'hui.</>; },
  },
  'weekly': {
    icon: '✦',
    title: 'Cette sourate est pour plus tard',
    body: function (t) { return <>Une nouvelle sourate s'ouvre <strong style={{ color: '#c8a727' }}>{t}</strong>.<br />Avec Pro, les 38 sont là maintenant.</>; },
  },
  'trial-over': {
    icon: '✦',
    title: 'Tes 2 jours sont terminés',
    body: function (t, user) {
      const bilan = user ? hmTrialSummaryText(hmTrialSummary(user.uid)) : '';
      if (!bilan) return <>Tu as vu tout ce que contient Héritage.<br />Garde-le pour <strong style={{ color: '#c8a727' }}>{PRO_PER_DAY} par jour</strong>.</>;
      return <>En deux jours, tu as ouvert <strong style={{ color: '#f0ede6' }}>{bilan}</strong>.<br />Garde tout cela pour <strong style={{ color: '#c8a727' }}>{PRO_PER_DAY} par jour</strong>.</>;
    },
  },
};

function ProGateModal(props) {
  // App : une seule fenêtre, aux prix de l'App Store (voir AppPaywall).
  if (HM_NATIVE) return <AppPaywall src={props.src || 'gate-' + (props.reason || 'general')} onClose={props.onClose} onDone={props.onDone} navigate={props.navigate} />;
  return <WebProGateModal {...props} />;
}
function WebProGateModal({ onClose, navigate, reason }) {
  const { openQuickCheckout, user } = useAuth();
  /* Au premier mur qui suit la fin de l'essai, on explique la perte avant de
     parler du quota : sans ça, le jour 3 ressemble à un site qui s'est mis à
     mal fonctionner. Une seule fois — ensuite les motifs normaux reprennent. */
  const endPending = user && hmTrialEndPending(user);
  const effective = endPending ? 'trial-over' : reason;
  React.useEffect(function () { if (endPending) hmTrialEndSeen(user.uid); }, [endPending]);
  const copy = PRO_GATE_COPY[effective] || null;
  const delay = effective === 'weekly' ? hmWeeklyResetIn() : hmQuotaResetIn();
  const [plan, setPlan] = React.useState(hmDefaultPlan());
  const overlayRef = React.useRef(null);
  React.useEffect(function () { hmFunnel('vue', 'gate-' + (effective || 'general')); hmOfferSeen(); }, []);
  React.useEffect(function () {
    hmLockScroll();
    if (overlayRef.current) overlayRef.current.scrollTop = 0;
    return hmUnlockScroll;
  }, []);
  return (
    <ModalPortal><div ref={overlayRef} onClick={onClose} className="pro-sheet-overlay" style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.82)', backdropFilter:'blur(10px)', zIndex:10000, display:'flex', alignItems:'center', justifyContent:'center', padding:'16px', animation:'overlayFade 0.25s ease-out' }}>
      <div className="pro-modal-card pro-sheet" onClick={function(e){ e.stopPropagation(); }} style={{ background:'linear-gradient(145deg,#0a1f12,#071510)', border:'1px solid rgba(200,167,39,0.35)', borderRadius:22, maxWidth:400, width:'100%', textAlign:'center', boxShadow:'0 0 80px rgba(200,167,39,0.12), 0 40px 60px rgba(0,0,0,0.6)', animation:'proPop 0.38s cubic-bezier(0.34,1.56,0.64,1)' }}>

        {/* Zone défilante : l'argumentaire peut être long sans jamais repousser
            le bouton d'achat hors de l'écran. */}
        <div className="pro-modal-scroll" style={{ padding:'26px 24px 16px' }}>
          {/* Cadrage par la progression, pas par le verrou : on félicite avant de proposer */}
          <div className="pro-sheet-icon" style={{ width:52, height:52, borderRadius:'50%', background:'rgba(200,167,39,0.1)', border:'1.5px solid rgba(200,167,39,0.3)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:24, margin:'0 auto 14px' }}>{copy ? copy.icon : '✦'}</div>

          <h2 style={{ fontFamily:'Cinzel,serif', fontSize:20, color:'#f0ede6', margin:'0 0 8px', lineHeight:1.2 }}>{copy ? copy.title : 'Tu es prêt pour la suite'}</h2>
          <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13.5, color:'rgba(240,237,230,0.55)', lineHeight:1.6, margin:'0 0 16px' }}>
            {copy ? copy.body(delay, user) : <>Tu as fait le tour du contenu du jour.<br/>Avec <strong style={{color:'#c8a727'}}>Pro</strong>, plus aucune limite.</>}
          </p>

          {/* Prix remonté au-dessus de l'argumentaire : c'est l'information que
              l'utilisateur cherche en premier. Deux plans côte à côte, pour que
              le premier chiffre lu ne soit pas 29,99 € seul. */}
          <ProValue />

          <div style={{ height: 14 }} />
          <ProPlanPicker plan={plan} setPlan={setPlan} />
        </div>

        {/* Pied collant : prix et bouton restent visibles quel que soit le défilement. */}
        <div className="pro-modal-footer" style={{ padding:'12px 24px 16px' }}>
          <ProBuyButton plan={plan} onClick={function(){ onClose(); openQuickCheckout('card', plan); }} />
          <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:6, flexWrap:'wrap', marginBottom:8 }}>
            <span style={{ color:'#4ade80', fontSize:12, flexShrink:0 }}>✓</span>
            <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11, fontWeight:700, color:'rgba(255,255,255,0.62)' }}>{HM_REFUND_LONG}</span>
          </div>
          <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:10.5, color:'rgba(240,237,230,0.42)', margin:'0 0 8px' }}>{HM_SUPPORT}</p>
          <button onClick={onClose}
            style={{ background:'none', border:'none', color:'rgba(240,237,230,0.32)', fontSize:13, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif' }}>
            {effective && (effective.indexOf('taste') === 0 || effective === 'invocations') ? 'Plus tard' : 'Continuer en gratuit'}
          </button>
        </div>
      </div>
    </div></ModalPortal>
  );
}

/* Navigateurs intégrés aux applis (TikTok, Instagram, Facebook, Snapchat).
   Google y refuse toute connexion (« disallowed_useragent ») : le bouton
   y mènerait à une page d'erreur. Or c'est précisément là qu'arrivent les
   visiteurs des vidéos — on ne leur montre donc que l'e-mail. */
function hmInAppBrowser() {
  try { return /FBAN|FBAV|Instagram|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\//i.test(navigator.userAgent || ''); }
  catch (e) { return false; }
}

const HM_GOOGLE_G = (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </svg>
);

/* --- Auth Modal --- */
/* Ce que la personne va garder en créant son compte, dit au moment où elle le
   crée. Posé juste avant openAuth, lu une fois. */
let hmAuthNote = null;
function hmKeepNote(n) {
  return n > 0
    ? { t: n > 1 ? 'Garde tes ' + n + ' mots' : 'Garde ton premier mot', s: 'Ton compte gratuit garde tout et ouvre la leçon\u00a02.' }
    : { t: 'La leçon 2 t’attend', s: 'Crée ton compte gratuit pour continuer Al\u2011Fâtiha.' };
}
function AuthModal({ onClose, initialTab }) {
  const [note] = useState(function () { const n = hmAuthNote; hmAuthNote = null; return n; });
  /* L'onglet d'ouverture suit le bouton qui a ouvert la modale : « Connexion »
     doit montrer le formulaire de connexion, pas celui d'inscription. La
     modale est demontee a la fermeture, donc cet etat initial est relu a
     chaque ouverture. Inscription reste le defaut : c'est ce que veut la
     majorite des visiteurs. */
  const [tab, setTab] = useState(initialTab === 'login' ? 'login' : 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const { onAuthSuccess, checkoutIntent } = useAuth();

  const sendReset = async () => {
    if (!email) { setError('Entre ton email pour réinitialiser.'); return; }
    if (!window._auth) { setError('Firebase non configuré.'); return; }
    setLoading(true); setError('');
    try {
      await window._auth.sendPasswordResetEmail(email);
      setForgotSent(true);
    } catch(e) {
      const m = { 'auth/user-not-found': 'Aucun compte avec cet email.', 'auth/invalid-email': 'Email invalide.' };
      setError(m[e.code] || 'Erreur. Réessaie.');
    } finally { setLoading(false); }
  };
  const errorFr = (code) => {
    const m = {
      'auth/email-already-in-use': 'Email déjà utilisé.',
      'auth/invalid-email': 'Email invalide.',
      'auth/weak-password': 'Mot de passe trop court (6 caractères min).',
      'auth/user-not-found': 'Aucun compte avec cet email.',
      'auth/wrong-password': 'Mot de passe incorrect.',
      'auth/invalid-credential': 'Email ou mot de passe incorrect.',
      'auth/too-many-requests': 'Trop de tentatives. Réessaie plus tard.',
      'auth/account-exists-with-different-credential': 'Un compte existe déjà avec cet email : connecte-toi avec ton mot de passe.',
      'auth/operation-not-allowed': 'La connexion Google n\'est pas encore activée.',
      'auth/unauthorized-domain': 'La connexion Google n\'est pas autorisée sur ce site.',
      'auth/network-request-failed': 'Connexion internet instable. Réessaie.',
    };
    return m[code] || 'Une erreur est survenue.';
  };
  /* Un tap au lieu de trois champs : sur mobile, inventer un mot de passe est
     le moment où l'on abandonne. Le même bouton sert à l'inscription et à la
     connexion — Firebase dit lui-même si le compte est neuf, et seul un compte
     neuf compte comme une inscription (pixel, écran de bienvenue). */
  /* Dans l'app : connexion native (les popups OAuth sont bloquées dans une
     WebView), puis le SDK web est connecté avec le jeton — même compte. */
  const nativeIn = async (which) => {
    if (!window.HMNative) { setError("Aperçu : la connexion " + (which === 'apple' ? 'Apple' : 'Google') + " s'ouvrira ici dans l'app."); return; }
    setError(''); setLoading(true);
    try {
      const res = which === 'apple' ? await window.HMNative.signInApple() : await window.HMNative.signInGoogle();
      const neuf = !!(res && res.additionalUserInfo && res.additionalUserInfo.isNewUser);
      onAuthSuccess(neuf ? 'signup' : 'login');
      onClose();
    } catch (e) {
      const m = String((e && (e.code || e.message)) || '');
      if (!/cancel|annul|1001|12501/i.test(m)) setError(errorFr(e && e.code) || 'Connexion impossible, réessaie.');
    } finally { setLoading(false); }
  };
  const googleIn = async () => {
    if (HM_NATIVE && window.HMNative) return nativeIn('google');
    if (!window._auth || !window.firebase) { setError('Firebase non configuré.'); return; }
    setError(''); setLoading(true);
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const res = await window._auth.signInWithPopup(provider);
      const neuf = !!(res && res.additionalUserInfo && res.additionalUserInfo.isNewUser);
      onAuthSuccess(neuf ? 'signup' : 'login');
      onClose();
    } catch (e) {
      if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') { /* fermé par l'utilisateur */ }
      else if (e.code === 'auth/popup-blocked') {
        // Fenêtre bloquée : on bascule sur la redirection, reprise au retour (cf. AuthProvider).
        try { await window._auth.signInWithRedirect(provider); return; } catch (e2) { setError(errorFr(e2.code)); }
      }
      else setError(errorFr(e.code));
    } finally { setLoading(false); }
  };
  const showGoogle = HM_NATIVE || !hmInAppBrowser();

  const submit = async () => {
    if (!window._auth) { setError('Firebase non configuré.'); return; }
    setError(''); setLoading(true);
    try {
      if (tab === 'signup') {
        const cred = await window._auth.createUserWithEmailAndPassword(email, password);
        /* Le compte existe : tout ce qui suit est du confort. Une coupure
           réseau sur la mise à jour du profil ne doit pas faire passer une
           inscription réussie pour un échec. */
        try {
          if (name) await cred.user.updateProfile({ displayName: name });
        } catch (e2) { console.warn('post-inscription:', e2); }
        onAuthSuccess('signup');
      } else {
        await window._auth.signInWithEmailAndPassword(email, password);
        onAuthSuccess('login');
      }
      onClose();
    } catch(e) { setError(errorFr(e.code)); }
    finally { setLoading(false); }
  };
  const tabBtn = (active) => ({
    flex: 1, padding: '9px', borderRadius: 8, border: 'none', cursor: 'pointer',
    fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 14, fontWeight: 600,
    background: active ? 'rgba(200,167,39,0.15)' : 'transparent',
    color: active ? '#c8a727' : 'rgba(255,255,255,0.4)', transition: 'all 0.2s'
  });
  const inp = {
    width: '100%', background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10,
    padding: '13px 16px', color: '#fff', fontSize: 16, marginBottom: 12,
    fontFamily: 'Plus Jakarta Sans, sans-serif', outline: 'none', display: 'block'
  };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.82)', zIndex: 2000,
      display: 'flex', justifyContent: 'center', overflowY: 'auto', WebkitOverflowScrolling: 'touch',
      padding: 'calc(20px + env(safe-area-inset-top)) 20px calc(20px + env(safe-area-inset-bottom))', boxSizing: 'border-box'
    }} onClick={onClose}>
      {/* margin auto : centrée quand elle tient, défilable quand l'écran est plus petit
          (avant : alignItems center coupait le haut et le bas, sans défilement). */}
      <div className="auth-modal-box" style={{ background: 'linear-gradient(160deg,#0d1f13 0%,#091409 100%)',
        border: '1px solid rgba(200,167,39,0.22)', borderRadius: 22,
        padding: '36px 32px', maxWidth: 420, width: '100%', margin: 'auto', boxSizing: 'border-box'
      }} onClick={e => e.stopPropagation()}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <img src="uploads/logo-560.webp" alt="Héritage Musulman" className="auth-modal-logo" style={{ width: 150, height: 150, objectFit: 'contain', display: 'block', margin: '0 auto 8px' }} />
          <h2 style={{ color: '#c8a727', fontSize: 22, fontWeight: 800, margin: 0 }}>
            {tab === 'signup' ? 'Créer un compte' : 'Connexion'}
          </h2>
        </div>
        {/* Ce que donne le compte, au moment de le créer : sans cette ligne, la
            modale ne disait que « Créer un compte » — un effort sans contrepartie. */}
        {tab === 'signup' && !checkoutIntent && !forgotMode && note && (
          <p style={{ textAlign: 'center', color: 'rgba(240,237,230,0.75)', fontSize: 14, lineHeight: 1.5, margin: '-12px 0 18px', textWrap: 'balance', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
            <strong style={{ color: '#e6c84a', fontSize: 16 }}>{note.t}</strong><br />{note.s}
          </p>
        )}
        {tab === 'signup' && !checkoutIntent && !forgotMode && !note && (
          <p style={{ textAlign: 'center', color: 'rgba(240,237,230,0.75)', fontSize: 13.5, lineHeight: 1.5, margin: '-12px 0 18px', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
            <strong style={{ color: '#e6c84a' }}>{HM_NATIVE ? 'Compte gratuit' : 'Gratuit, sans carte bancaire'}</strong><br />{HM_TASTE ? 'Al-Fâtiha offerte' : '1 partie offerte chaque jour'} · ta progression gardée
          </p>
        )}
        {checkoutIntent && !forgotMode && (
          <div style={{ background: 'rgba(200,167,39,0.08)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 12, padding: '10px 14px', marginBottom: 18, textAlign: 'center' }}>
            <span style={{ color: 'rgba(240,237,230,0.75)', fontSize: 12.5, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              {HM_NATIVE ? <><strong style={{ color: '#e6c84a' }}>Dernière étape{(hmStoreCached() || {}).trialDays ? ' avant tes ' + hmStoreCached().trialDays + ' jours gratuits' : ''}</strong><br />Ton compte garde tes mots, ton programme et ton Pro.</> : '🔒 Une dernière étape avant le paiement — pour retrouver ton accès Pro sur tous tes appareils.'}
            </span>
          </div>
        )}
        <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: 10, padding: 4, marginBottom: 24 }}>
          <button style={tabBtn(tab === 'signup')} onClick={() => { setTab('signup'); setError(''); }}>Créer un compte</button>
          <button style={tabBtn(tab === 'login')} onClick={() => { setTab('login'); setError(''); }}>Se connecter</button>
        </div>
        {forgotMode ? (
          <>
            {forgotSent ? (
              <div style={{ textAlign: 'center', padding: '12px 0 20px' }}>
                <div style={{ fontSize: 36, marginBottom: 12 }}>📧</div>
                <p style={{ color: '#4ade80', fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Email envoyé !</p>
                <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, lineHeight: 1.6 }}>
                  Vérifie ta boîte mail (et tes spams). Clique sur le lien pour réinitialiser ton mot de passe.
                </p>
              </div>
            ) : (
              <>
                <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, marginBottom: 16, lineHeight: 1.6 }}>
                  Entre ton email — on t'envoie un lien pour réinitialiser ton mot de passe.
                </p>
                <input type="email" placeholder="Ton email" value={email} onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendReset()} style={inp} />
                {error && <p style={{ color: '#f87171', fontSize: 13, marginBottom: 12, textAlign: 'center' }}>{error}</p>}
                <button onClick={sendReset} disabled={loading} style={{
                  width: '100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
                  border: 'none', color: '#fff', padding: '14px', borderRadius: 10,
                  fontSize: 15, fontWeight: 700, cursor: loading ? 'wait' : 'pointer',
                  fontFamily: 'Plus Jakarta Sans, sans-serif', marginBottom: 12
                }}>{loading ? '…' : 'Envoyer le lien'}</button>
              </>
            )}
            <button onClick={() => { setForgotMode(false); setForgotSent(false); setError(''); }} style={{
              display: 'block', width: '100%', background: 'none', border: 'none',
              color: 'rgba(255,255,255,0.35)', fontSize: 13, cursor: 'pointer',
              fontFamily: 'Plus Jakarta Sans, sans-serif'
            }}>← Retour à la connexion</button>
          </>
        ) : (
          <>
            {showGoogle && (
              <>
                {/* Déjà membre du site : « Masquer mon e-mail » d'Apple créerait un
                    second compte vide. On le dit avant le choix, pas après. */}
                {HM_NATIVE && (
                  <p style={{ margin: '0 0 12px', padding: '10px 12px', borderRadius: 10, background: 'rgba(230,200,74,0.08)', border: '1px solid rgba(230,200,74,0.25)', fontSize: 12.5, lineHeight: 1.5, color: 'rgba(240,237,230,0.8)', fontFamily: 'Plus Jakarta Sans, sans-serif', textAlign: 'left' }}>
                    <strong style={{ color: '#e6c84a' }}>Déjà inscrit sur le site ?</strong> Connecte-toi de la même façon (Google ou e-mail) pour retrouver ta progression et ton abonnement.
                  </p>
                )}
                {/* Règle 4.8 de l'App Store : qui propose Google doit proposer Apple. */}
                {HM_NATIVE && (
                  <button onClick={function () { nativeIn('apple'); }} disabled={loading} style={{
                    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                    background: '#000', border: '1px solid rgba(255,255,255,0.25)', color: '#fff', padding: '13px 16px',
                    borderRadius: 10, fontSize: 15.5, fontWeight: 600, cursor: loading ? 'wait' : 'pointer',
                    fontFamily: 'Plus Jakarta Sans, sans-serif', marginBottom: 10
                  }}>
                    <svg width="17" height="17" viewBox="0 0 384 512" fill="#fff" aria-hidden="true"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>
                    Continuer avec Apple
                  </button>
                )}
                <button onClick={googleIn} disabled={loading} style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                  background: '#fff', border: '1px solid #dadce0', color: '#1f1f1f', padding: '13px 16px',
                  borderRadius: 10, fontSize: 15.5, fontWeight: 600, cursor: loading ? 'wait' : 'pointer',
                  fontFamily: 'Plus Jakarta Sans, sans-serif', marginBottom: 14
                }}>
                  {HM_GOOGLE_G}
                  Continuer avec Google
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 14px' }}>
                  <span style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.1)' }} />
                  <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>ou avec ton email</span>
                  <span style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.1)' }} />
                </div>
              </>
            )}
            {tab === 'signup' && <input type="text" name="given-name" autoComplete="given-name" placeholder="Prénom (optionnel)" value={name} onChange={e => setName(e.target.value)} style={inp} />}
            <input type="email" name="email" autoComplete={tab === 'signup' ? 'email' : 'username'} inputMode="email" autoCapitalize="none" autoCorrect="off" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} style={inp} />
            <input type="password" name="password" autoComplete={tab === 'signup' ? 'new-password' : 'current-password'} placeholder={tab === 'signup' ? 'Mot de passe (6 caractères min.)' : 'Mot de passe'} value={password} onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && submit()} style={{...inp, marginBottom: tab === 'login' ? 6 : 18}} />
            {tab === 'login' && (
              <div style={{ textAlign: 'right', marginBottom: 16 }}>
                <button onClick={() => { setForgotMode(true); setError(''); }} style={{
                  background: 'none', border: 'none', color: 'rgba(200,167,39,0.7)',
                  fontSize: 12, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif',
                  textDecoration: 'underline'
                }}>Mot de passe oublié ?</button>
              </div>
            )}
            {error && <p style={{ color: '#f87171', fontSize: 13, marginBottom: 14, textAlign: 'center' }}>{error}</p>}
            <button onClick={submit} disabled={loading} style={{
              width: '100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
              border: 'none', color: '#fff', padding: '14px', borderRadius: 10,
              fontSize: 15, fontWeight: 700, cursor: loading ? 'wait' : 'pointer',
              fontFamily: 'Plus Jakarta Sans, sans-serif', marginBottom: 14
            }}>{loading ? '…' : (tab === 'signup' ? 'Créer mon compte' : 'Se connecter')}</button>
            <button onClick={onClose} style={{
              display: 'block', width: '100%', background: 'none', border: 'none',
              color: 'rgba(255,255,255,0.28)', fontSize: 13, cursor: 'pointer',
              fontFamily: 'Plus Jakarta Sans, sans-serif'
            }}>Annuler</button>
          </>
        )}
      </div>
    </div>
  );
}

/* --- Subscription Page --- */
function SubscriptionPage({ navigate }) {
  const { user, openAuth } = useAuth();
  React.useEffect(function () { hmFunnel('vue', 'page'); }, []);
  const firstName = user && user.displayName ? user.displayName.split(' ')[0] : null;
  /* Ces états restent AVANT la sortie « visiteur » : placés après, la page
     plantait dès que la connexion arrivait (lien ouvert par un membre,
     inscription faite ici). Corrigé le 24/12/2026. */
  const [showCheckout, setShowCheckout] = React.useState(false);
  const [checkoutLoading, setCheckoutLoading] = React.useState(false);
  const [checkoutError, setCheckoutError] = React.useState(null);
  const checkoutRef = React.useRef(null);
  const containerRef = React.useRef(null);
  const genRef = React.useRef(0);
  const busyRef = React.useRef(false);

  /* Page vue par un visiteur NON connecté.

     Elle affichait un cadenas, un prix et « connecte-toi » : aucun argument,
     aucune raison de payer. Or c'est la destination du bouton le plus visible
     du site — « S'abonner » dans la barre de navigation — et celle du bouton
     principal de l'email. Sur du trafic publicitaire, une impasse à cet endroit
     coûte directement de l'argent.

     Elle dit maintenant ce qu'on achète, ce que ça coûte rapporté à la journée,
     et pourquoi on peut faire confiance. L'action principale reste la création
     de compte : on ne peut pas s'abonner sans compte, et la partie gratuite
     du jour est un bien meilleur premier pas qu'un formulaire de paiement. */
  if (!user) {
    const inclus = [
      ['🤲', 'Tu comprends ce que tu dis dans ta prière', 'Al-Fâtiha, Al-Ikhlâs, Al-Falaq, An-Nâs… chaque mot avec son sens.'],
      ['📖', 'Tu reconnais un mot du Coran sur deux', 'Les mots du Juz ‘Amma reviennent dans tout le Coran.'],
      ['🔥', 'Tu vois ta progression chaque jour', 'Ta jauge monte à chaque verset compris.'],
      ['✦', 'En bonus : Quiz et Blind Test sans limite', '740 questions, les 114 sourates.'],
    ];
    return (
      <div style={{ minHeight: '100vh', padding: '96px 20px 60px', background: 'radial-gradient(ellipse 80% 60% at 50% -10%, rgba(200,167,39,0.08) 0%, transparent 70%)', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
        <div style={{ maxWidth: 520, margin: '0 auto', textAlign: 'center' }}>

          <h1 style={{ fontFamily: 'Cinzel, serif', fontSize: 30, fontWeight: 600, color: '#fff', margin: '0 0 12px', lineHeight: 1.25 }}>
            Comprends enfin ce que tu récites
          </h1>
          <p style={{ color: 'rgba(240,237,230,0.55)', fontSize: 15.5, lineHeight: 1.6, margin: '0 0 30px' }}>
            Cinq fois par jour, tu récites le Coran. Avec Pro, chaque mot a un sens.
          </p>

          {/* Le prix rapporté à la journée. Un abonnement annuel se compare mal
              dans l'absolu ; ramené au jour, il se compare à des dépenses que
              chacun connaît. */}
          <PromoCountdown />
          <div style={{ background: 'linear-gradient(160deg, rgba(200,167,39,0.09), rgba(200,167,39,0.03))', border: '1px solid rgba(200,167,39,0.28)', borderRadius: 18, padding: '26px 24px', marginBottom: 26 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 7, marginBottom: 6 }}>
              <span style={{ fontFamily: 'Cinzel, serif', fontSize: 40, fontWeight: 700, color: '#e6c84a', lineHeight: 1 }}>{PRO_ANNUAL}</span>
              <span style={{ fontSize: 15, color: 'rgba(240,237,230,0.45)' }}>/ an</span>
            </div>
            <div style={{ fontSize: 13.5, color: 'rgba(240,237,230,0.5)', marginBottom: 14 }}>
              soit {PRO_EQ_MONTH}/mois — <strong style={{ color: '#e6c84a' }}>{PRO_PER_DAY} par jour</strong>
            </div>
            {!HM_NATIVE && <ProSavings />}
            <p style={{ fontSize: 13.5, lineHeight: 1.6, color: '#4ade80', fontWeight: 700, margin: '14px 0 0' }}>
              {PRO_TRIAL_DAYS} jours gratuits pour essayer · 0 € aujourd’hui
            </p>
          </div>

          <div style={{ textAlign: 'left', marginBottom: 28 }}>
            {inclus.map(function (it) {
              return (
                <div key={it[1]} style={{ display: 'flex', alignItems: 'flex-start', gap: 13, marginBottom: 15 }}>
                  <span style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 10, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{it[0]}</span>
                  <span>
                    <span style={{ display: 'block', fontSize: 14.5, fontWeight: 800, color: '#f0ede6', lineHeight: 1.35 }}>{it[1]}</span>
                    <span style={{ display: 'block', fontSize: 13, color: 'rgba(240,237,230,0.45)', lineHeight: 1.45 }}>{it[2]}</span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* Ce qui reste quand l'abonnement s'arrête. Le dire ici enlève la
              peur du piège, qui est le premier frein sur un abonnement annuel. */}
          <p style={{ fontSize: 14, lineHeight: 1.7, color: 'rgba(240,237,230,0.55)', margin: '0 0 28px' }}>
            Ce que tu apprends ici te reste, abonné ou non.<br />
            L'abonnement enlève les limites, il ne retient rien en otage.
          </p>

          <button onClick={openAuth} style={{ width: '100%', maxWidth: 380, background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '17px 32px', borderRadius: 14, fontSize: 16.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif', boxShadow: '0 6px 26px rgba(200,167,39,0.32)', marginBottom: 12 }}>
            Créer mon compte gratuit →
          </button>
          <p style={{ fontSize: 12.5, color: 'rgba(240,237,230,0.4)', margin: '0 0 24px' }}>
            {HM_NATIVE ? 'Compte gratuit.' : 'Gratuit, sans carte bancaire.'} Al-Fâtiha offerte en entier.<br />
            Déjà un compte&nbsp;? Ce même bouton te connecte.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 18px', marginBottom: 26 }}>
            {['Sans publicité', HM_REFUND].map(function (t) {
              return (
                <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: 'rgba(255,255,255,0.6)' }}>
                  <span style={{ color: '#4ade80' }}>✓</span>{t}
                </span>
              );
            })}
          </div>

          <p style={{ fontSize: 13, color: 'rgba(230,200,74,0.75)', fontWeight: 700, margin: '0 0 26px' }}>
            {MEMBERS_COUNT} membres apprennent déjà ici
          </p>

          <button onClick={() => navigate('home')} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.25)', fontSize: 13, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif', textDecoration: 'underline' }}>
            Retour à l'accueil
          </button>
        </div>
      </div>
    );
  }

  const destroyCheckout = function() {
    if (checkoutRef.current) {
      try { checkoutRef.current.destroy(); } catch (e) {}
      checkoutRef.current = null;
    }
  };

  const openCheckout = async function(method) {
    hmFunnel('clic', 'page');
    if (HM_NATIVE) { window.dispatchEvent(new CustomEvent('hm-buy', { detail: {} })); return; }
    var myGen = ++genRef.current;
    setCheckoutLoading(true);
    setCheckoutError(null);
    setShowCheckout(true);
    destroyCheckout();
    while (busyRef.current) {
      await new Promise(function (r) { setTimeout(r, 30); });
      if (myGen !== genRef.current) return;
    }
    busyRef.current = true;
    try {
      var stripe = (await hmLoadStripe())('pk_live_51TVoHLCI24S0XRebTf9xPgcK5lOEAiVaWRXMsWii5u9qGzI661YAxmE9o5AyC0jBZLsqIGh3NiyQNe4pXeUdpkoC00zU3o9AOV');
      var res = await fetch(HM_API + '/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Même raison que dans QuickCheckoutModal : le paiement doit se rattacher
        // au compte connecté, pas à l'adresse retapée dans le formulaire Stripe.
        body: JSON.stringify({ method: method || 'card', email: (user && user.email) || undefined }),
      });
      var data = await res.json();
      if (data.error) throw new Error(data.error);
      if (myGen !== genRef.current) return;
      hmFunnel('stripe');
      var checkout = await stripe.initEmbeddedCheckout({ clientSecret: data.clientSecret });
      if (myGen !== genRef.current) { try { checkout.destroy(); } catch (e) {} return; }
      destroyCheckout();
      checkoutRef.current = checkout;
      setCheckoutLoading(false);
      setTimeout(function() {
        if (containerRef.current && checkoutRef.current === checkout) checkout.mount(containerRef.current);
      }, 80);
    } catch(err) {
      if (myGen === genRef.current) { hmFunnel('pay', 'erreur'); setCheckoutError('Le paiement n’a pas pu s’ouvrir. Vérifie ta connexion, puis réessaie.'); setCheckoutLoading(false); }
    } finally {
      busyRef.current = false;
    }
  };

  const closeCheckout = function() {
    genRef.current++;
    destroyCheckout();
    setShowCheckout(false);
    setCheckoutLoading(false);
    setCheckoutError(null);
  };
  const features = [
    { icon: '🕌', title: 'Quiz islamiques', desc: '740 questions — Coran, prophètes, piliers, histoire' },
    { icon: '🎵', title: 'Blind Test Coran', desc: 'Reconnais les sourates à l\'écoute' },
    { icon: '📅', title: 'Nouveau contenu', desc: 'Enrichi régulièrement incha\'Allah' },
  ];
  return (
    <div className="fade-up sub-page-wrap" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '100px 20px 40px', textAlign: 'center',
      background: 'radial-gradient(ellipse 80% 60% at 50% -10%, rgba(200,167,39,0.08) 0%, transparent 70%)' }}>

      {/* Success badge */}
      <div className="sub-badge-wrap" style={{ position: 'relative', marginBottom: 20 }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%',
          background: 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(34,197,94,0.05))',
          border: '2px solid rgba(34,197,94,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto' }}>✓</div>
        <div style={{ position: 'absolute', top: -5, right: -5, width: 20, height: 20, borderRadius: '50%',
          background: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 10 }}>🌙</div>
      </div>

      {/* Title */}
      <h1 className="sub-title" style={{ fontSize: 26, fontWeight: 900, color: '#fff', marginBottom: 6, letterSpacing: '-0.5px' }}>
        Passe à Pro 🔓
      </h1>
      <p className="sub-welcome" style={{ color: 'rgba(255,255,255,0.55)', fontSize: 15, marginBottom: 8, maxWidth: 380 }}>
        {firstName ? <><strong style={{ color: '#c8a727' }}>{firstName}</strong>, débloques l'accès complet.</> : 'Débloque l\'accès complet — quiz illimités, blind test, studio.'}
      </p>
      <p className="sub-hadith" style={{ color: 'rgba(200,167,39,0.65)', fontSize: 12, marginBottom: 32, fontStyle: 'italic', maxWidth: 360 }}>
        « Celui qui suit un chemin pour acquérir une connaissance, Allah lui facilite le chemin vers le Paradis. »
      </p>

      {/* Card */}
      <div className="sub-card" style={{ background: 'linear-gradient(160deg, rgba(200,167,39,0.06) 0%, rgba(255,255,255,0.02) 100%)',
        border: '1px solid rgba(200,167,39,0.3)', borderRadius: 24, padding: '36px 28px',
        maxWidth: 420, width: '100%', marginBottom: 20, backdropFilter: 'blur(10px)',
        boxShadow: '0 0 60px rgba(200,167,39,0.06)' }}>

        <PromoCountdown />
        {/* Badge */}
        <div style={{ display: 'inline-block', background: 'rgba(200,167,39,0.12)',
          border: '1px solid rgba(200,167,39,0.3)', borderRadius: 30, padding: '4px 14px',
          fontSize: 12, color: '#c8a727', fontWeight: 700, marginBottom: 20, letterSpacing: 0.5 }}>
          ✦ ACCÈS COMPLET
        </div>

        {/* Price */}
        <div style={{ marginBottom: 6, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 4 }}>
          <span className="sub-price" style={{ fontSize: 52, fontWeight: 900, color: '#c8a727', lineHeight: 1 }}>{PRO_ANNUAL}</span>
          <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 16, marginBottom: 8 }}>/an</span>
        </div>
        <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 13, marginBottom: 10 }}>soit {PRO_EQ_MONTH}/mois — {PRO_PER_DAY} par jour</div>
        <div style={{ marginBottom: 12 }}><ProSavings /></div>
        <div style={{ background:'rgba(74,222,128,0.08)', border:'1px solid rgba(74,222,128,0.22)', borderRadius:10, padding:'8px 14px', marginBottom:20, display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
          <span style={{ color:'#4ade80', fontSize:15, flexShrink:0 }}>✓</span>
          <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, fontWeight:700, color:'rgba(255,255,255,0.78)' }}>{HM_REFUND_LONG}</span>
        </div>
        <p style={{ color: 'rgba(255,255,255,0.28)', fontSize: 12, marginBottom: 20, lineHeight: 1.6 }}>
          {PRO_PER_DAY} par jour — moins qu'un café par mois, pour un savoir qui te suit toute ta vie.
        </p>

        {/* Features */}
        <div style={{ marginBottom: 28 }}>
          {features.map(f => (
            <div key={f.icon} style={{ display: 'flex', alignItems: 'flex-start', gap: 12,
              marginBottom: 14, textAlign: 'left' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10,
                background: 'rgba(200,167,39,0.1)', display: 'flex', alignItems: 'center',
                justifyContent: 'center', fontSize: 17, flexShrink: 0 }}>{f.icon}</div>
              <div>
                <div style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>{f.title}</div>
                <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>{f.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <button
          onClick={() => openCheckout('card')}
          className="sub-cta-btn"
          style={{ width: '100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
            border: 'none', color: '#fff', padding: '16px', borderRadius: 12,
            fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif',
            letterSpacing: 0.3, boxShadow: '0 4px 24px rgba(200,167,39,0.25)',
            transition: 'transform 0.15s, box-shadow 0.15s'
          }}
          onMouseOver={e => { e.currentTarget.style.transform='translateY(-2px)'; e.currentTarget.style.boxShadow='0 8px 32px rgba(200,167,39,0.35)'; }}
          onMouseOut={e => { e.currentTarget.style.transform=''; e.currentTarget.style.boxShadow='0 4px 24px rgba(200,167,39,0.25)'; }}
        >
          🔓 Débloquer l'accès — {PRO_ANNUAL}/an
        </button>

        {/* Séparateur */}
        <div style={{ display:'flex', alignItems:'center', gap:12, margin:'14px 0' }}>
          <div style={{ flex:1, height:1, background:'rgba(255,255,255,0.08)' }} />
          <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, color:'rgba(255,255,255,0.25)' }}>ou</span>
          <div style={{ flex:1, height:1, background:'rgba(255,255,255,0.08)' }} />
        </div>

        {/* PayPal — paiement unique 1 mois (jamais dans l'app) */}
        {!HM_NATIVE && <button
          onClick={() => openCheckout('paypal')}
          style={{ width:'100%', background:'#FFC439', border:'none', color:'#003087', padding:'14px', borderRadius:12,
            fontSize:15, fontWeight:800, cursor:'pointer', fontFamily:'Plus Jakarta Sans, sans-serif',
            boxShadow:'0 4px 20px rgba(255,196,57,0.35)', transition:'transform 0.15s, box-shadow 0.15s',
            display:'flex', alignItems:'center', justifyContent:'center', gap:10
          }}
          onMouseOver={e => { e.currentTarget.style.transform='translateY(-2px)'; e.currentTarget.style.boxShadow='0 8px 28px rgba(255,196,57,0.5)'; }}
          onMouseOut={e => { e.currentTarget.style.transform=''; e.currentTarget.style.boxShadow='0 4px 20px rgba(255,196,57,0.35)'; }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="#003087"><path d="M20.067 8.478c.492.88.556 2.014.3 3.327-.74 3.806-3.276 5.12-6.514 5.12h-.5a.805.805 0 0 0-.794.68l-.04.22-.63 3.99-.032.17a.804.804 0 0 1-.794.68H8.54a.483.483 0 0 1-.477-.558l.925-5.832.01-.07c.06-.372.382-.64.758-.64h1.482c3.102 0 5.533-1.258 6.243-4.895.312-1.588.05-2.85-.693-3.85a3.745 3.745 0 0 0-.72-.332z"/><path d="M18.14 7.7a6.143 6.143 0 0 0-.738-.16 9.294 9.294 0 0 0-1.476-.108H11.4a.804.804 0 0 0-.795.68L9.418 16.05l-.01.07a.805.805 0 0 0 .795.92h1.773c.37 0 .692-.267.76-.63l.63-3.99.04-.22a.804.804 0 0 1 .795-.68h.5c3.237 0 5.773-1.314 6.513-5.12.27-1.313.197-2.443-.327-3.327a3.83 3.83 0 0 0-1.747-.663 6.73 6.73 0 0 0-1.1 3.29z"/></svg>
          PayPal — {PRO_MONTHLY} · 1 mois
        </button>}
        {!HM_NATIVE && <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11, color:'rgba(255,255,255,0.25)', marginTop:8 }}>
          Paiement unique · renouvellement manuel par email
        </p>}

        {/* Trust */}
        <div className="sub-trust" style={{ display: 'flex', justifyContent: 'center', gap: 16, marginTop: 16, flexWrap: 'wrap' }}>
          {['🔒 Paiement sécurisé', '📵 Sans pub', '✦ Halal'].map(t => (
            <span key={t} style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11 }}>{t}</span>
          ))}
        </div>
      </div>

      {/* Skip */}
      <button onClick={() => navigate('home')} style={{
        background: 'none', border: 'none', color: 'rgba(255,255,255,0.25)',
        fontSize: 13, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif',
        textDecoration: 'underline', textDecorationColor: 'rgba(255,255,255,0.1)'
      }}>Continuer sans abonnement →</button>

      {/* ── Embedded Checkout Modal ── */}
      {showCheckout && (
        <ModalPortal><div onClick={function(e){ if(e.target===e.currentTarget) closeCheckout(); }} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.88)', backdropFilter:'blur(12px)', zIndex:10000, display:'flex', alignItems:'center', justifyContent:'center', padding:'20px' }}>
          <div style={{ background:'#fff', borderRadius:20, width:'100%', maxWidth:520, maxHeight:'90vh', overflowY:'auto', position:'relative', boxShadow:'0 40px 80px rgba(0,0,0,0.6)' }}>
            {/* Close */}
            <button onClick={closeCheckout} style={{ position:'absolute', top:14, right:14, zIndex:10, background:'rgba(0,0,0,0.07)', border:'none', borderRadius:'50%', width:32, height:32, cursor:'pointer', fontSize:16, display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'sans-serif' }}>✕</button>

            {/* Loading */}
            {checkoutLoading && (
              <div style={{ padding:60, textAlign:'center', fontFamily:'Plus Jakarta Sans,sans-serif' }}>
                <div style={{ width:40, height:40, border:'3px solid #f0e8d0', borderTopColor:'#c8a727', borderRadius:'50%', margin:'0 auto 16px', animation:'spin 0.8s linear infinite' }} />
                <p style={{ color:'#555', fontSize:14 }}>Chargement du paiement sécurisé…</p>
              </div>
            )}

            {/* Error */}
            {checkoutError && (
              <div style={{ padding:40, textAlign:'center', fontFamily:'Plus Jakarta Sans,sans-serif' }}>
                <div style={{ fontSize:32, marginBottom:12 }}>⚠️</div>
                <p style={{ color:'#dc2626', fontSize:14, marginBottom:20 }}>{checkoutError}</p>
                <button onClick={() => openCheckout('card')} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border:'none', color: '#fff', padding:'12px 28px', borderRadius:10, fontSize:14, fontWeight:700, cursor:'pointer' }}>Réessayer</button>
              </div>
            )}

            {/* Checkout container */}
            {!checkoutLoading && !checkoutError && <div ref={containerRef} style={{ minHeight:200 }} />}
          </div>
        </div></ModalPortal>
      )}
    </div>
  );
}

/* --- Profile Page --- */
function ProfilePage({ navigate }) {
  const { user, logout, isPro, paidPro, trialing, trialLeft, openQuickCheckout } = useAuth();
  const [cancelState, setCancelState] = React.useState('idle'); // idle | confirm | loading | done | error
  const [cancelEndDate, setCancelEndDate] = React.useState('');
  const [cancelError, setCancelError] = React.useState('');

  const handleCancel = async function() {
    if (cancelState === 'idle') { setCancelState('confirm'); return; }
    if (cancelState === 'confirm') {
      setCancelState('loading');
      try {
        /* Le serveur ne fait plus confiance à l'adresse envoyée : il résilie
           l'abonnement de l'utilisateur prouvé par ce jeton. */
        var idToken = await window._auth.currentUser.getIdToken();
        var res = await fetch(HM_API + '/api/cancel-subscription', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + idToken },
          body: JSON.stringify({}),
        });
        var data = await res.json();
        if (data.error) throw new Error(data.error);
        setCancelEndDate(data.endDate + (data.trial ? ' · essai résilié, rien ne sera prélevé' : ''));
        setCancelState('done');
      } catch(e) {
        setCancelError(e.message);
        setCancelState('error');
      }
    }
  };
  const CATS = [
    { key: 'prophetes',  title: 'Les Prophètes',       icon: '🌙', color: '#c8a727' },
    { key: 'piliers',    title: 'Les 5 Piliers',        icon: '🕌', color: '#60a5fa' },
    { key: 'histoire',   title: 'Histoire islamique',   icon: '📜', color: '#fb923c' },
    { key: 'compagnons', title: 'Les Compagnons',       icon: '⭐', color: '#a78bfa' },
    { key: 'jugement',   title: 'Jour du Jugement',     icon: '⚖️', color: '#4ade80' },
    { key: 'hadiths',    title: 'Hadiths & Sunna',      icon: '📖', color: '#34d399' },
    { key: 'fiqh',       title: 'Fiqh & Pratique',      icon: '🤲', color: '#f472b6' },
  ];
  const LEVELS = [
    { id: 'debutant', label: 'Débutant', icon: '🌱', color: '#4ade80' },
    { id: 'amateur',  label: 'Amateur',  icon: '⭐', color: '#60a5fa' },
    { id: 'avance',   label: 'Avancé',   icon: '🔥', color: '#fb923c' },
  ];

  // Sanitize + load scores (cap correct at total to fix old 11/10 bug)
  const scores = {};
  CATS.forEach(cat => {
    scores[cat.key] = {};
    LEVELS.forEach(lv => {
      const key = 'quiz_score_' + cat.key + '_' + lv.id;
      const s = localStorage.getItem(key);
      if (s) {
        const parsed = JSON.parse(s);
        parsed.correct = Math.min(parsed.correct, parsed.total);
        localStorage.setItem(key, JSON.stringify(parsed)); // fix in place
        scores[cat.key][lv.id] = parsed;
      }
    });
  });

  const allScores = CATS.flatMap(cat => LEVELS.map(lv => scores[cat.key][lv.id]).filter(Boolean));
  const totalCompleted = allScores.length;
  const totalPossible = CATS.length * LEVELS.length;
  const avgScore = totalCompleted > 0
    ? Math.round(allScores.reduce((a, s) => a + (s.correct / s.total * 100), 0) / totalCompleted)
    : 0;
  const globalPct = Math.round((totalCompleted / totalPossible) * 100);

  const catAvgs = CATS.map(cat => {
    const cs = LEVELS.map(lv => scores[cat.key][lv.id]).filter(Boolean);
    if (!cs.length) return null;
    return { ...cat, avg: Math.round(cs.reduce((a, s) => a + s.correct / s.total * 100, 0) / cs.length) };
  }).filter(Boolean);
  const bestCat = catAvgs.length ? catAvgs.sort((a, b) => b.avg - a.avg)[0] : null;

  const motiv = (() => {
    if (globalPct === 0) return { msg: "Lance-toi ! Chaque grand voyage commence par un premier pas.", icon: '🚀' };
    if (globalPct < 20)  return { msg: "Bien démarré ! Continue sur ta lancée.", icon: '🌱' };
    if (globalPct < 50)  return { msg: "Belle progression ! Tu maîtrises déjà l'essentiel.", icon: '⭐' };
    if (globalPct < 80)  return { msg: "Impressionnant ! Tu es sur la voie de la maîtrise.", icon: '🔥' };
    return { msg: "Mashallah ! Tu as une connaissance approfondie de l'islam.", icon: '🏆' };
  })();

  const memberSince = user && user.metadata && user.metadata.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    : null;

  return (
    <div className="fade-up profile-page" style={{ minHeight: '100vh', padding: '100px 24px 80px' }}>
      <div style={{ maxWidth: 760, margin: '0 auto' }}>

        <button onClick={() => navigate('home')} style={{
          background: 'none', border: 'none', color: 'rgba(255,255,255,0.45)',
          fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
          marginBottom: 32, padding: 0, fontFamily: 'Plus Jakarta Sans, sans-serif'
        }}>← Accueil</button>

        {/* Header */}
        <div style={{
          background: 'linear-gradient(135deg,rgba(200,167,39,0.08) 0%,rgba(26,92,53,0.15) 100%)',
          border: '1px solid rgba(200,167,39,0.2)', borderRadius: 24,
          padding: '32px', marginBottom: 24, display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap'
        }}>
          <div style={{
            width: 72, height: 72, borderRadius: '50%', flexShrink: 0,
            background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 28, fontWeight: 800, color: '#fff'
          }}>
            {((user && (user.displayName || user.email)) || '?')[0].toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ color: '#fff', fontSize: 22, fontWeight: 800, margin: '0 0 4px' }}>
              {(user && user.displayName) || 'Mon compte'}
            </h1>
            <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 14, margin: '0 0 8px' }}>{user && user.email}</p>
            {memberSince && (
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20,
                background: 'rgba(200,167,39,0.12)', border: '1px solid rgba(200,167,39,0.25)',
                color: '#c8a727', textTransform: 'uppercase', letterSpacing: '0.08em'
              }}>Membre depuis {memberSince}</span>
            )}
          </div>
          <button onClick={logout} style={{
            background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
            color: 'rgba(255,255,255,0.4)', padding: '8px 16px', borderRadius: 8,
            fontSize: 13, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif'
          }}>Déconnexion</button>
        </div>

        {/* Essai en cours : ni « abonnement actif », ni bouton de résiliation.
            Le premier est faux, le second échouerait — il n'y a rien à résilier
            chez Stripe — et l'utilisateur croirait son accès déjà payé, donc ne
            s'abonnerait jamais. */}
        {trialing && (
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,167,39,0.2)', borderRadius: 16, padding: '20px 24px', marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#c8a727', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>✦ Essai en cours</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>
                {trialLeft === 1 ? 'Dernier jour' : trialLeft + ' jours restants'} · aucun paiement, aucune carte enregistrée
              </div>
            </div>
            <button onClick={function(){ openQuickCheckout(); }} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '10px 18px', borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              Passer à Pro — {PRO_ANNUAL}
            </button>
          </div>
        )}

        {/* Abonnement Pro — résiliation */}
        {paidPro && (
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,167,39,0.2)', borderRadius: 16, padding: '20px 24px', marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#c8a727', textTransform: 'uppercase', letterSpacing: 1 }}>✦ Abonnement Pro actif</span>
                </div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>{PRO_ANNUAL}/an · Résiliable à tout moment</div>
              </div>
              {cancelState === 'idle' && (
                <button onClick={handleCancel} style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: 'rgba(239,68,68,0.7)', padding: '8px 16px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                  Résilier l'abonnement
                </button>
              )}
              {cancelState === 'confirm' && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => setCancelState('idle')} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.5)', padding: '8px 14px', borderRadius: 10, fontSize: 12, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>Annuler</button>
                  <button onClick={handleCancel} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#ef4444', padding: '8px 14px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>Confirmer la résiliation</button>
                </div>
              )}
              {cancelState === 'loading' && <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)' }}>Résiliation en cours…</span>}
              {cancelState === 'done' && <span style={{ fontSize: 13, color: '#4ade80', fontWeight: 700 }}>✓ Accès conservé jusqu'au {cancelEndDate}</span>}
              {cancelState === 'error' && <span style={{ fontSize: 12, color: '#ef4444' }}>Erreur : {cancelError}</span>}
            </div>
          </div>
        )}

        {/* Motivation */}
        <div style={{
          background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,167,39,0.15)',
          borderRadius: 16, padding: '20px 24px', marginBottom: 24,
          display: 'flex', alignItems: 'center', gap: 16
        }}>
          <span style={{ fontSize: 32, flexShrink: 0 }}>{motiv.icon}</span>
          <div>
            <p style={{ color: '#fff', fontWeight: 700, fontSize: 15, margin: '0 0 3px' }}>{motiv.msg}</p>
            <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13, margin: 0 }}>
              {totalCompleted}/{totalPossible} niveaux complétés · {globalPct}% de progression globale
            </p>
          </div>
        </div>

        {/* Stats */}
        <div className="profile-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 14, marginBottom: 32 }}>
          {[
            { label: 'Quiz terminés',      val: totalCompleted, suffix: `/${totalPossible}`, color: '#c8a727',   big: true },
            { label: 'Score moyen',        val: avgScore + '%', suffix: '',                 color: avgScore >= 70 ? '#4ade80' : avgScore >= 50 ? '#60a5fa' : '#fb923c', big: true },
            { label: 'Meilleure catégorie',val: bestCat ? bestCat.icon : '—', suffix: '',  color: bestCat ? bestCat.color : '#fff', sub: bestCat ? bestCat.title : 'Aucune', big: false },
          ].map((s, i) => (
            <div key={i} style={{
              background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 16, padding: '20px 16px', textAlign: 'center'
            }}>
              <div style={{ fontSize: s.big ? 30 : 26, fontWeight: 900, color: s.color, marginBottom: 4 }}>
                {s.val}<span style={{ fontSize: 14, opacity: 0.6 }}>{s.suffix}</span>
              </div>
              {s.sub && <div style={{ color: s.color, fontSize: 11, fontWeight: 600, marginBottom: 3 }}>{s.sub}</div>}
              <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Category progress */}
        <h2 style={{ color: '#fff', fontSize: 18, fontWeight: 800, marginBottom: 16 }}>Ma progression par catégorie</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {CATS.map(cat => {
            const catScores = LEVELS.map(lv => ({ ...lv, score: scores[cat.key][lv.id] || null }));
            const done = catScores.filter(l => l.score).length;
            const avg = done > 0
              ? Math.round(catScores.filter(l => l.score).reduce((a, l) => a + l.score.correct / l.score.total * 100, 0) / done)
              : null;
            return (
              <div key={cat.key} style={{
                background: 'rgba(255,255,255,0.03)', border: `1px solid ${cat.color}22`,
                borderRadius: 18, padding: '22px 24px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{
                      width: 46, height: 46, borderRadius: 12, flexShrink: 0,
                      background: `${cat.color}18`, border: `1px solid ${cat.color}44`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22
                    }}>{cat.icon}</div>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 700, fontSize: 16 }}>{cat.title}</div>
                      <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12 }}>
                        {done}/3 niveaux · {done === 0 ? 'Non commencé' : done === 3 ? '✓ Complété' : 'En cours'}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {avg !== null && (
                      <span style={{ fontSize: 20, fontWeight: 900, color: avg >= 70 ? '#4ade80' : avg >= 50 ? '#60a5fa' : '#fb923c' }}>
                        {avg}%
                      </span>
                    )}
                    <button onClick={() => navigate('quiz-' + cat.key)} style={{
                      background: `${cat.color}18`, border: `1px solid ${cat.color}44`,
                      color: cat.color, padding: '7px 16px', borderRadius: 8,
                      fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      fontFamily: 'Plus Jakarta Sans, sans-serif'
                    }}>{done === 0 ? 'Commencer' : done === 3 ? 'Rejouer' : 'Continuer →'}</button>
                  </div>
                </div>
                <div className="cat-levels-row" style={{ display: 'flex', gap: 10 }}>
                  {catScores.map(lv => (
                    <div key={lv.id} style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ color: lv.score ? lv.color : 'rgba(255,255,255,0.2)', fontSize: 11, fontWeight: 700 }}>
                          {lv.icon} {lv.label}
                        </span>
                        {lv.score && <span style={{ color: lv.color, fontSize: 11, fontWeight: 700 }}>{lv.score.correct}/{lv.score.total}</span>}
                      </div>
                      <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', borderRadius: 3,
                          background: lv.score ? `linear-gradient(90deg,${lv.color}88,${lv.color})` : 'transparent',
                          width: lv.score ? `${Math.round(lv.score.correct / lv.score.total * 100)}%` : '0%',
                          transition: 'width 0.8s ease'
                        }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Blind test progression ── */}
        {(() => {
          const BT_LEVELS = [
            { id: 'debutant', label: 'Débutant', icon: '🌱', color: '#4ade80', desc: 'Juz Amma' },
            { id: 'amateur',  label: 'Amateur',  icon: '⭐', color: '#c8a727', desc: 'Sourates moyennes' },
            { id: 'avance',   label: 'Avancé',   icon: '🔥', color: '#f87171', desc: 'Tout le Coran' },
          ];
          const btScores = BT_LEVELS.map(lv => {
            const s = localStorage.getItem('blindtest_score_' + lv.id);
            return { ...lv, score: s ? JSON.parse(s) : null };
          });
          const btDone = btScores.filter(l => l.score).length;
          return (
            <div style={{ marginTop: 32 }}>
              <h2 style={{ color: '#fff', fontSize: 18, fontWeight: 800, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                🎵 Écoute &amp; Devine
                <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.35)', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>{btDone}/3 niveaux</span>
              </h2>
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,167,39,0.15)', borderRadius: 18, padding: '22px 24px' }}>
                <div style={{ display: 'flex', gap: 10 }}>
                  {btScores.map(lv => (
                    <div key={lv.id} style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, alignItems: 'center' }}>
                        <span style={{ color: lv.score ? lv.color : 'rgba(255,255,255,0.2)', fontSize: 12, fontWeight: 700 }}>{lv.icon} {lv.label}</span>
                        {lv.score && <span style={{ color: lv.color, fontSize: 12, fontWeight: 700 }}>{lv.score.correct}/{lv.score.total}</span>}
                      </div>
                      <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', borderRadius: 3, background: lv.score ? `linear-gradient(90deg,${lv.color}88,${lv.color})` : 'transparent', width: lv.score ? `${Math.round(lv.score.correct/lv.score.total*100)}%` : '0%', transition: 'width 0.8s ease' }} />
                      </div>
                      <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 10, marginTop: 4 }}>{lv.desc}</div>
                    </div>
                  ))}
                </div>
                <button onClick={() => navigate('blind-test')} style={{
                  marginTop: 18, width: '100%', background: 'rgba(200,167,39,0.08)', border: '1px solid rgba(200,167,39,0.25)',
                  color: '#c8a727', padding: '11px', borderRadius: 10, fontSize: 14, fontWeight: 700,
                  cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif'
                }}>{btDone === 0 ? 'Commencer Écoute & Devine →' : btDone === 3 ? 'Rejouer →' : 'Continuer →'}</button>
              </div>
            </div>
          );
        })()}

        {/* CTA continue */}
        {totalCompleted < totalPossible && (
          <div style={{
            marginTop: 32,
            background: 'linear-gradient(135deg,rgba(200,167,39,0.08),rgba(26,92,53,0.12))',
            border: '1px solid rgba(200,167,39,0.2)', borderRadius: 20, padding: '28px', textAlign: 'center'
          }}>
            <p style={{ color: '#c8a727', fontWeight: 800, fontSize: 16, marginBottom: 6 }}>
              Continue ta progression 🏆
            </p>
            <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 14, marginBottom: 20 }}>
              {totalPossible - totalCompleted} niveau{totalPossible - totalCompleted > 1 ? 'x' : ''} restant{totalPossible - totalCompleted > 1 ? 's' : ''}
            </p>
            <button onClick={() => navigate('quiz')} style={{
              background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none',
              color: '#fff', padding: '14px 32px', borderRadius: 12,
              fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif'
            }}>Accéder aux quiz →</button>
          </div>
        )}

        <DeleteAccountBlock navigate={navigate} />

      </div>
    </div>
  );
}

/* Suppression définitive du compte, depuis le profil (site et app).
   Exigée par Apple pour toute app où l'on crée un compte (règle 5.1.1(v)).
   Deux étapes : ouvrir, puis taper SUPPRIMER pour éviter tout accident. */
function DeleteAccountBlock({ navigate }) {
  const [step, setStep] = React.useState('idle'); // idle | confirm | loading | done | error
  const [typed, setTyped] = React.useState('');
  const [err, setErr] = React.useState('');
  const [appleSub, setAppleSub] = React.useState(false);
  const FF = 'Plus Jakarta Sans, sans-serif';

  const doDelete = async function () {
    setStep('loading'); setErr('');
    try {
      var idToken = await window._auth.currentUser.getIdToken(true);
      var res = await fetch(HM_API + '/api/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + idToken },
        body: '{}',
      });
      var data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Erreur');
      try {
        Object.keys(localStorage).forEach(function (k) {
          if (/^(hm_|quiz_score_|cmp_)/.test(k)) localStorage.removeItem(k);
        });
      } catch (e) {}
      setAppleSub(!!data.appleSub);
      setStep('done');
      try { await window._auth.signOut(); } catch (e) {}
      try { if (window.HMNative && window.HMNative.signOut) window.HMNative.signOut(); } catch (e) {}
    } catch (e) {
      setErr(e.message || 'Erreur');
      setStep('error');
    }
  };

  const box = { marginTop: 40, padding: '20px 22px', borderRadius: 14, border: '1px solid rgba(248,113,113,0.18)', background: 'rgba(248,113,113,0.04)', fontFamily: FF };
  const small = { color: 'rgba(255,255,255,0.45)', fontSize: 13, lineHeight: 1.55, margin: '0 0 12px' };

  if (step === 'done') {
    return (
      <div style={box}>
        <p style={{ color: '#fff', fontWeight: 700, fontSize: 15, margin: '0 0 6px' }}>Ton compte a été supprimé.</p>
        <p style={small}>Ta progression et tes données ont été effacées. Tout abonnement par carte a été arrêté.</p>
        {appleSub && <p style={small}>Ton abonnement App Store se gère dans Réglages → ton nom → Abonnements : pense à le résilier là-bas.</p>}
        <button onClick={() => navigate('home')} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', padding: '10px 18px', borderRadius: 10, fontSize: 14, cursor: 'pointer', fontFamily: FF }}>Retour à l'accueil</button>
      </div>
    );
  }

  if (step === 'idle') {
    return (
      <div style={{ marginTop: 40, textAlign: 'center' }}>
        <button onClick={() => setStep('confirm')} style={{ background: 'none', border: 'none', color: 'rgba(248,113,113,0.7)', fontSize: 13, cursor: 'pointer', textDecoration: 'underline', fontFamily: FF }}>Supprimer mon compte</button>
      </div>
    );
  }

  return (
    <div style={box}>
      <p style={{ color: '#f87171', fontWeight: 800, fontSize: 15, margin: '0 0 8px' }}>Supprimer définitivement mon compte</p>
      <p style={small}>Ta progression (mots appris, séries, scores) et ton compte seront effacés. C'est irréversible.</p>
      <p style={small}>Un abonnement payé par carte sera arrêté immédiatement, sans remboursement automatique de la période en cours.{HM_NATIVE ? " Un abonnement App Store doit être résilié dans Réglages → ton nom → Abonnements." : ''}</p>
      <p style={{ ...small, color: 'rgba(255,255,255,0.7)' }}>Pour confirmer, écris <strong>SUPPRIMER</strong> :</p>
      <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="SUPPRIMER" autoCapitalize="characters" style={{ width: '100%', boxSizing: 'border-box', padding: '11px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(0,0,0,0.25)', color: '#fff', fontSize: 15, marginBottom: 12, fontFamily: FF }} />
      {step === 'error' && <p style={{ color: '#f87171', fontSize: 13, margin: '0 0 12px' }}>{err}</p>}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button disabled={typed.trim().toUpperCase() !== 'SUPPRIMER' || step === 'loading'} onClick={doDelete} style={{ flex: 1, minWidth: 140, background: typed.trim().toUpperCase() === 'SUPPRIMER' ? '#dc2626' : 'rgba(220,38,38,0.25)', border: 'none', color: '#fff', padding: '12px 16px', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: FF }}>{step === 'loading' ? 'Suppression…' : 'Supprimer mon compte'}</button>
        <button onClick={() => { setStep('idle'); setTyped(''); }} style={{ flex: 1, minWidth: 120, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', padding: '12px 16px', borderRadius: 10, fontSize: 14, cursor: 'pointer', fontFamily: FF }}>Annuler</button>
      </div>
    </div>
  );
}

/* ─── Navbar ─── */
function Navbar({ navigate }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, logout, openAuth, isPro } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /* Le Studio revient en navigation. Il avait été retiré parce qu'un site qui
     enseigne l'islam n'a pas à vendre un éditeur vidéo — le raisonnement tient
     toujours. Mais la vidéo TikTok qui apporte le plus de trafic (80 000 vues,
     130 inscrits) le présente explicitement : quelqu'un qui arrive en le
     cherchant doit le trouver. Promettre une fonctionnalité puis la cacher coûte
     plus cher que de l'afficher. */
  const navLinks = ['Accueil', 'Comprendre', 'Invocations', 'Blind test', 'Quiz', 'Studio'];
  const pageMap = { 'Comprendre': 'comprendre', 'Invocations': 'invocations', 'Blind test': 'blind-test', 'Quiz': 'quiz', 'Studio': 'studio' };

  return (
    <nav style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
      /* Transparent tant qu'on n'a pas défilé : le bandeau sombre coupait le
         dégradé du hero. Il revient (fond + flou) dès qu'il passe sur du contenu. */
      background: scrolled ? 'rgba(3,14,8,0.82)' : 'transparent',
      backdropFilter: scrolled ? 'blur(6px)' : 'none',
      WebkitBackdropFilter: scrolled ? 'blur(6px)' : 'none',
      borderBottom: scrolled ? '1px solid rgba(200,167,39,0.13)' : '1px solid transparent',
      boxShadow: scrolled ? '0 4px 32px rgba(0,0,0,0.45)' : 'none',
      transition: 'all 0.3s ease',
      padding: '0 32px'
    }}>
      <div className="navbar-inner" style={{
        maxWidth: 1280, margin: '0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        height: 68, position: 'relative'
      }}>
        {/* Logo */}
        <div className="navbar-logo" style={{ cursor: 'pointer', flexShrink: 0 }} onClick={() => navigate('home')}>
          <CrescentLogo size={105} />
        </div>

        {/* Desktop nav links */}
        <div className="hide-mobile" style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          {navLinks.map((link) => {
            const isActive = (link === 'Accueil' && window.location.hash === '') ||
              (pageMap[link] && window.location.hash === '#' + pageMap[link]);
            return (
              <a key={link} href="#" onClick={(e) => { e.preventDefault(); if (pageMap[link]) navigate(pageMap[link]); else navigate('home'); hmScrollTop(); }}
                style={{
                  color: isActive ? '#c8a727' : 'rgba(255,255,255,0.82)',
                  textDecoration: 'none',
                  fontSize: 14,
                  fontWeight: 500,
                  padding: '7px 18px',
                  borderRadius: 6,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  fontFamily: 'Plus Jakarta Sans, sans-serif',
                  transition: 'color 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#c8a727'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = isActive ? '#c8a727' : 'rgba(255,255,255,0.82)'; }}>
                {link}
              </a>
            );
          })}
        </div>

        {/* CTA buttons */}
        <div className="hide-mobile" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {user ? (
            <>
              {isPro ? (
                <div className="nav-pro-wrap">
                  <button onClick={() => navigate('profile')} className="nav-pro-btn" title="Compte Pro — voir mon profil">
                    <div style={{ width:24, height:24, borderRadius:'50%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:800, color: '#fff', flexShrink:0 }}>
                      {(user.displayName || user.email || '?')[0].toUpperCase()}
                    </div>
                    <span style={{ overflow:'hidden', textOverflow:'ellipsis', maxWidth:100 }}>
                      {user.displayName || user.email.split('@')[0]}
                    </span>
                    <span style={{ fontSize:10, background:'rgba(200,167,39,0.15)', borderRadius:4, padding:'1px 6px', flexShrink:0, color:'rgba(200,167,39,0.85)', fontWeight:700, letterSpacing:'0.05em' }}>PRO</span>
                  </button>
                </div>
              ) : (
                <button onClick={() => navigate('profile')} className="nav-free-btn" title="Mon compte — passer à Pro">
                  <div style={{ width:24, height:24, borderRadius:'50%', background:'rgba(200,167,39,0.2)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:700, color:'rgba(200,167,39,0.9)', flexShrink:0 }}>
                    {(user.displayName || user.email || '?')[0].toUpperCase()}
                  </div>
                  <span style={{ overflow:'hidden', textOverflow:'ellipsis', maxWidth:90 }}>
                    {user.displayName || user.email.split('@')[0]}
                  </span>
                </button>
              )}
              <button onClick={logout} style={{
                background: 'transparent', border: '1px solid rgba(255,255,255,0.12)',
                color: 'rgba(255,255,255,0.4)', padding: '7px 12px', borderRadius: 8,
                fontSize: 12, fontWeight: 500, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.75)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; }}>
                ↩ Déco
              </button>
            </>
          ) : (
            <>
              <button onClick={() => openAuth('login')} style={{
                background: 'transparent', border: '1.5px solid rgba(255,255,255,0.25)',
                color: '#fff', padding: '8px 16px', borderRadius: 8,
                fontSize: 13, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
                fontFamily: 'Plus Jakarta Sans, sans-serif'
              }}
              onMouseEnter={(e) => {e.target.style.background = 'rgba(255,255,255,0.08)';}}
              onMouseLeave={(e) => {e.target.style.background = 'transparent';}}>
                Connexion
              </button>
            </>
          )}
        </div>

        {/* Mobile burger — LEFT */}
        <button className="hide-desktop mobile-burger" onClick={() => setMenuOpen(!menuOpen)} style={{
          background: 'none', border: 'none', cursor: 'pointer', padding: 8, order: 1
        }}>
          <div style={{ width: 28, height: 2.5, background: '#ffffff', marginBottom: 6, transition: 'all 0.3s', borderRadius: 2,
            transform: menuOpen ? 'rotate(45deg) translate(6px,6px)' : 'none' }} />
          <div style={{ width: 28, height: 2.5, background: '#ffffff', marginBottom: 6, borderRadius: 2, opacity: menuOpen ? 0 : 1 }} />
          <div style={{ width: 28, height: 2.5, background: '#ffffff', borderRadius: 2, transition: 'all 0.3s',
            transform: menuOpen ? 'rotate(-45deg) translate(6px,-6px)' : 'none' }} />
        </button>

        {/* Mobile account button — RIGHT */}
        <button className="hide-desktop mobile-account-btn" onClick={() => user ? navigate('profile') : openAuth()} style={{
          background: user ? 'rgba(200,167,39,0.15)' : 'rgba(255,255,255,0.08)',
          border: user ? '1px solid rgba(200,167,39,0.35)' : '1px solid rgba(255,255,255,0.18)',
          color: user ? '#c8a727' : '#fff',
          borderRadius: 10, padding: '7px 14px', cursor: 'pointer',
          fontSize: 13, fontWeight: 700, fontFamily: 'Plus Jakarta Sans, sans-serif',
          order: 3
        }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
          </svg>
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen &&
      <div style={{
        background: 'linear-gradient(160deg,#071a0d 0%,#050f08 100%)',
        backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
        borderTop: '1px solid rgba(200,167,39,0.18)',
        padding: '8px 20px 28px',
        boxShadow: '0 20px 60px rgba(0,0,0,0.7)'
      }}>
        {/* Divider doré */}
        <div style={{ height: 1, background: 'linear-gradient(90deg,transparent,rgba(200,167,39,0.4),transparent)', margin: '4px 0 20px' }} />

        {/* Nav links */}
        {navLinks.map((link, i) =>
          <a key={link} href="#" onClick={(e) => { e.preventDefault(); setMenuOpen(false); if (pageMap[link]) navigate(pageMap[link]); else navigate('home'); hmScrollTop(); }} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            color: '#fff', textDecoration: 'none',
            fontSize: 17, fontWeight: 600, padding: '14px 4px',
            borderBottom: i < navLinks.length - 1 ? '1px solid rgba(255,255,255,0.06)' : 'none',
            fontFamily: 'Plus Jakarta Sans, sans-serif', letterSpacing: '-0.2px'
          }}>
            {link}
            <span style={{ color: 'rgba(200,167,39,0.5)', fontSize: 16 }}>›</span>
          </a>
        )}

        {/* Divider */}
        <div style={{ height: 1, background: 'linear-gradient(90deg,transparent,rgba(200,167,39,0.25),transparent)', margin: '20px 0 18px' }} />

        {/* Auth section */}
        {user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px',
              background: 'rgba(200,167,39,0.07)', borderRadius: 12, border: '1px solid rgba(200,167,39,0.15)' }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 800, color: '#fff', flexShrink: 0 }}>
                {((user.displayName || user.email || '?')[0]).toUpperCase()}
              </div>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ color: '#fff', fontWeight: 700, fontSize: 14 }}>{user.displayName || 'Mon compte'}</div>
                <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.email}</div>
              </div>
            </div>
            <button onClick={() => { setMenuOpen(false); navigate('profile'); }} style={{
              background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.3)',
              color: '#c8a727', padding: '13px', borderRadius: 12, fontSize: 15, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif'
            }}>Ma progression →</button>
            <button onClick={() => { setMenuOpen(false); logout(); }} style={{
              background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
              color: 'rgba(255,255,255,0.45)', padding: '11px', borderRadius: 12, fontSize: 14, fontWeight: 600,
              cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif'
            }}>Déconnexion</button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button onClick={() => { setMenuOpen(false); openAuth('signup'); }} style={{
              background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
              border: 'none', color: '#fff', padding: '15px', borderRadius: 12,
              fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif',
              letterSpacing: '-0.2px'
            }}>S'inscrire</button>
            <button onClick={() => { setMenuOpen(false); openAuth('login'); }} style={{
              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
              color: 'rgba(255,255,255,0.7)', padding: '13px', borderRadius: 12, fontSize: 14, fontWeight: 600,
              cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif'
            }}>Se connecter</button>
          </div>
        )}
      </div>
      }
    </nav>);

}

/* ─── Ciel de l'accueil : du Fajr à l'Isha ───
   En descendant la page, le fond traverse une journée : nuit étoilée sous le
   hero, aube, ciel de midi, lumière dorée de l'Asr, braise du Maghrib, puis
   la nuit et le croissant au moment de l'offre. Un repère discret de la
   journée de prière, sans texte de plus à lire.

   Performance : cinq calques de dégradé FIXES superposés dont on ne change
   que l'opacité, plus un soleil qu'on ne fait que translater — uniquement des
   propriétés composées par le GPU, aucun repaint au scroll. Pas de
   background-attachment: fixed (cassé sur iOS, 76 % du trafic).
   Monté dans <body> par portail : le conteneur de page a une animation
   d'entrée (transform), qui ferait défiler un enfant position: fixed. */
const SKY_STOPS = [0, 0.16, 0.4, 0.62, 0.8, 1];
function HomeSky() {
  const ref = React.useRef(null);
  React.useEffect(function () {
    const root = ref.current;
    if (!root) return;
    const layers = root.querySelectorAll('.sky-l');
    const sun = root.querySelector('.sky-sun');
    const stars = root.querySelector('.sky-stars');
    const moon = root.querySelector('.sky-moon');
    // Zellige du hero : en descendant, il tourne lentement, s'approche et
    // s'efface dans le ciel — comme si on passait sous la coupole.
    const zel = document.querySelector('.hero-bg');
    const calme = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, lastHz = -1;
    const clamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
    const paint = function () {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? clamp(window.scrollY / max) : 0;
      for (let i = 0; i < layers.length; i++) {
        const a = SKY_STOPS[i], b = SKY_STOPS[i + 1];
        layers[i].style.opacity = clamp((p - a) / (b - a)).toFixed(3);
      }
      // Étoiles : un fond étoilé discret toute la page, plus dense la nuit
      // (sous le hero et après le Maghrib).
      const st = 0.5 + (p < 0.3 ? 0.25 * (1 - p / 0.3) : p > 0.74 ? 0.5 * clamp((p - 0.74) / 0.2) : 0);
      stars.style.opacity = st.toFixed(3);
      // Soleil : se lève à l'aube, culmine à midi, se couche au Maghrib.
      const t = clamp((p - 0.1) / 0.72);
      const vis = p < 0.1 || p > 0.84 ? 0 : Math.min(1, Math.sin(Math.PI * t) * 2.2);
      const w = window.innerWidth, h = window.innerHeight;
      const x = (0.08 + 0.84 * t) * w, y = h * (0.82 - 0.62 * Math.sin(Math.PI * t));
      sun.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
      sun.style.opacity = vis.toFixed(3);
      moon.style.opacity = clamp((p - 0.86) / 0.1).toFixed(3);
      if (zel && !calme) {
        const hz = clamp(window.scrollY / h);
        if (hz < 1 || lastHz < 1) {
          lastHz = hz;
          // Échelle toujours assez grande pour que la rotation ne découvre
          // jamais les coins de l'image (portrait 375×812 : 4° → ×1,15).
          zel.style.transform = 'translate3d(0,' + Math.round(hz * h * 0.35) + 'px,0) scale(' + (1.06 + hz * 0.2).toFixed(4) + ') rotate(' + (hz * 4).toFixed(3) + 'deg)';
          zel.style.setProperty('--zf', (1 - hz * 0.85).toFixed(3));
        }
      }
    };
    const onScroll = function () { if (!raf) raf = requestAnimationFrame(paint); };
    paint();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // La page s'allonge quand les images et sections différées arrivent.
    const ro = window.ResizeObserver ? new ResizeObserver(onScroll) : null;
    if (ro) ro.observe(document.body);
    return function () {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (ro) ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <ModalPortal>
      <div ref={ref} className="home-sky" aria-hidden="true">
        <div className="sky-l sky-fajr" />
        <div className="sky-l sky-dhuhr" />
        <div className="sky-l sky-asr" />
        <div className="sky-l sky-maghrib" />
        <div className="sky-l sky-isha" />
        <div className="sky-stars" />
        <div className="sky-sun" />
        <svg className="sky-moon" viewBox="0 0 64 64">
          <path d="M40 6a26 26 0 1 0 18 44A22 22 0 1 1 40 6z" fill="#e6c84a" />
        </svg>
      </div>
    </ModalPortal>
  );
}

/* ═══ Hero ═══
   Simple, comme à l'époque où les visiteurs jouaient : un titre, une phrase,
   un bouton. Les onglets et les démos animées ont été retirés (13/11/2026) :
   trop d'éléments à lire avant de savoir quoi faire. Comprendre reste le
   bouton principal ; Blind Test et Quiz sont accessibles en un geste, juste
   en dessous, pour ceux qui arrivent d'une vidéo de jeu. */

function HeroIcon({ id, color }) {
  if (id === 'blind-test') {
    return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 10v4M8 6.5v11M12 3.5v17M16 7.5v9M20 10v4" />
    </svg>;
  }
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M9.1 9.2a3 3 0 0 1 5.8 1c0 2-2.9 2.9-2.9 2.9" /><circle cx="12" cy="17.6" r="1" fill={color} stroke="none" />
  </svg>;
}

function Hero({ navigate }) {
  const { user } = useAuth();
  /* Membre qui revient : l'accueil lui vend un site qu'il connaît déjà.
     On lui montre d'abord son rendez-vous du jour, en une touche. */
  const cst = user ? cmpLoad() : null;
  const doneToday = !!(cst && cst.daily && cst.daily[hmDay(0)] != null);
  const serie = cst ? cmpLiveStreak(cst) : 0;
  return (
    <section className="hero-section">
      <div className="hero-bg" aria-hidden="true" />

      <div className="hero-inner">
        {user && (
          <button onClick={function () { navigate('comprendre'); }} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', maxWidth: 420, margin: '0 auto 22px', padding: '12px 16px', borderRadius: 16, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', background: doneToday ? 'rgba(74,222,128,0.08)' : 'linear-gradient(135deg,rgba(230,200,74,0.2),rgba(230,200,74,0.06))', border: '1px solid ' + (doneToday ? 'rgba(74,222,128,0.35)' : 'rgba(230,200,74,0.55)') }}>
            <span style={{ fontSize: 24 }}>{doneToday ? '✅' : '☀️'}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 900, color: '#f0ede6' }}>{doneToday ? 'Verset du jour fait' : 'Ton verset du jour t’attend'}</span>
              <span style={{ display: 'block', fontSize: 12.5, color: 'rgba(240,237,230,0.6)' }}>{serie > 0 ? '🔥 ' + serie + ' jour' + (serie > 1 ? 's' : '') + ' d’affilée' : 'Commence ta série aujourd’hui'}{doneToday ? ' · reviens demain' : ''}</span>
            </span>
            <span style={{ color: '#e6c84a', fontSize: 20, fontWeight: 900 }}>→</span>
          </button>
        )}
        {/* Preuve sociale avant le scroll (81 % des meilleurs heros la
            montrent, 41 % en moyenne). Chiffre arrondi en dessous du reel,
            voir MEMBERS_COUNT. */}
        <p className="hero-proof">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#e6c84a" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9" cy="8" r="3.1" /><path d="M2.9 19.2a6.1 6.1 0 0 1 12.2 0" />
            <path d="M16.4 5.4a3.1 3.1 0 0 1 0 5.2M18 14.2a6.1 6.1 0 0 1 3.1 5" />
          </svg>
          <span><strong>{MEMBERS_COUNT} membres</strong> apprennent déjà ici</span>
        </p>

        <h1 className="hero-h1">
          Apprends ton deen.<br />
          <em>En jouant, à&nbsp;ton&nbsp;rythme.</em>
        </h1>
        <p className="hero-lead">
          Comprends le Coran mot à mot, reconnais les sourates à l'oreille,
          teste tes connaissances. Un peu chaque jour.
        </p>

        <button className="hero-cta" onClick={function () { navigate('comprendre'); }}>
          <span className="cta-txt">Commencer gratuitement</span>
          <span className="cta-arrow" aria-hidden="true">→</span>
        </button>

        {/* Les freins leves, colles au bouton — y compris sur mobile :
            « sans carte bancaire » est la premiere crainte avant l'inscription. */}
        <ul className="hero-sub">
          {['Gratuit', 'Sans pub', 'Sans carte bancaire'].map(function (t) {
            return (
              <li key={t}>
                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#4ade80" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12.6l5.2 5.2L20 6.6" />
                </svg>
                {t}
              </li>
            );
          })}
        </ul>

        <div className="hero-acts">
          <span className="ha-or">ou joue directement</span>
          <button type="button" className="ha-chip" onClick={function () { navigate('blind-test'); }}>
            <HeroIcon id="blind-test" color="#4ade80" />Blind Test
          </button>
          <button type="button" className="ha-chip" onClick={function () { navigate('quiz'); }}>
            <HeroIcon id="quiz" color="#60a5fa" />Quiz
          </button>
        </div>
      </div>
    </section>
  );
}

/* ─── Feature Cards ─── */
function FeatureCards({ navigate }) {
  const cards = [
    {
      num: '01', icon: '🎵', tag: 'POPULAIRE', tagColor: '#c8a727', tagRgb: '200,167,39',
      title: 'Blind Test Coran',
      hook: 'Reconnais à l\'oreille ce que tu n\'arrives pas à retenir par cœur.',
      desc: 'Sourates, récitateurs, thèmes — un format addictif qui grave les versets dans ta mémoire sans effort.',
      free: HM_TASTE ? '2 manches offertes pour goûter' : 'Une partie par jour · tous niveaux',
      pro: '114 sourates · Tous niveaux · Illimité',
      accent: { from:'rgba(30,22,4,0.97)', to:'rgba(8,6,1,0.99)', border:'rgba(200,167,39,0.32)', glow:'rgba(200,167,39,0.16)', line:'#c8a727' },
      page: 'blind-test',
    },
    {
      num: '02', icon: '🧠', tag: null, tagColor: '#7bc99a', tagRgb: '123,201,154',
      title: 'Quiz Islamiques',
      hook: 'Teste tes connaissances. Surprends-toi toi-même.',
      desc: '740 questions sur 8 thèmes — Coran, prophètes ﷺ, histoire, jurisprudence. Trois niveaux, et un mode Mélange qui pioche partout.',
      free: HM_TASTE ? '2 questions offertes pour goûter' : 'Une partie par jour · tous niveaux',
      pro: 'Tous niveaux · Toutes catégories · Illimité',
      accent: { from:'rgba(6,22,13,0.97)', to:'rgba(2,8,4,0.99)', border:'rgba(100,180,130,0.28)', glow:'rgba(100,180,130,0.12)', line:'#4ade80' },
      page: 'quiz',
    },
    {
      num: '03', icon: '📖', tag: 'NOUVEAU', tagColor: '#c8a727', tagRgb: '200,167,39',
      title: 'Comprends le Coran',
      hook: 'Tu pries en arabe depuis des années — sans vraiment comprendre les mots.',
      desc: "Apprends le Coran mot à mot. Le Juz 'Amma seul te donne plus de la moitié des mots du Coran — ils reviennent partout. Écoute, comprends, joue, et un jour tu comprends ta prière.",
      free: HM_TASTE ? 'Al-Fâtiha offerte · le verset du jour' : 'Al-Fâtiha et Al-Ikhlâs offertes · écoute de tout le Juz \'Amma',
      pro: "Al-Fâtiha et tout le Juz 'Amma — 38 sourates, 571 versets",
      accent: { from:'rgba(30,22,4,0.97)', to:'rgba(8,6,1,0.99)', border:'rgba(200,167,39,0.32)', glow:'rgba(200,167,39,0.16)', line:'#c8a727' },
      page: 'comprendre',
    },
    {
      num: '04', icon: '🎬', tag: null, tagColor: '#a78bfa', tagRgb: '167,139,250',
      title: 'Studio Vidéo',
      hook: 'Crée tes vidéos de récitation à partager — chaque vue peut être une sadaqa jariya.',
      desc: 'Sous-titres arabes et français, fonds, polices. Poste sur TikTok, Instagram et YouTube en quelques clics.',
      free: 'Créer · Prévisualiser · Personnaliser',
      pro: 'Téléchargement HD · Export illimité',
      accent: { from:'rgba(18,14,30,0.97)', to:'rgba(5,4,10,0.99)', border:'rgba(167,139,250,0.28)', glow:'rgba(167,139,250,0.12)', line:'#a78bfa' },
      page: 'studio',
    },
  ];

  return (
    <section id="features" style={{ padding:'96px 24px 80px', background:'transparent', position:'relative', overflow:'hidden' }}>

      <div style={{ maxWidth:1120, margin:'0 auto', position:'relative', zIndex:1, display:'flex', flexDirection:'column' }}>

        {/* ── Bande : l'importance du savoir (déplacée plus bas via order) ── */}
        <div className="reveal-scale section-text-backdrop" style={{ textAlign:'center', marginTop:80, marginBottom:0, order:3, width:'100%' }}>
          <p style={{ fontSize:11.5, fontWeight:700, letterSpacing:'0.16em', textTransform:'uppercase', color:'var(--gold)', marginBottom:14, fontFamily:'Plus Jakarta Sans,sans-serif' }}>
            ◆ Pourquoi c'est essentiel
          </p>
          <h2 style={{ fontFamily:'Cinzel,serif', fontWeight:700, fontSize:'clamp(26px,4.6vw,46px)', color:'#f0ede6', lineHeight:1.18, margin:'0 0 14px' }}>
            Apprendre sa religion<br/><span style={{ color:'var(--gold)' }}>n'est pas une option.</span>
          </h2>
          <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:'clamp(15px,1.8vw,17px)', color:'rgba(240,237,230,0.5)', maxWidth:560, margin:'0 auto 44px', lineHeight:1.8 }}>
            Le savoir est au cœur de l'islam — une voie vers Allah, élevée et récompensée. Voici ce qu'en disent le Coran et le Prophète ﷺ.
          </p>

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))', gap:22, maxWidth:1000, margin:'0 auto 44px', textAlign:'left' }}>
            {[
              { ar:'طَلَبُ الْعِلْمِ فَرِيضَةٌ عَلَى كُلِّ مُسْلِمٍ', fr:'« La recherche du savoir est une obligation pour tout musulman. »', src:'Hadith — Ibn Majah' },
              { ar:'قُلْ هَلْ يَسْتَوِي الَّذِينَ يَعْلَمُونَ وَالَّذِينَ لَا يَعْلَمُونَ', fr:'« Dis : sont-ils égaux, ceux qui savent et ceux qui ne savent pas ? »', src:'Coran — Az-Zumar (39:9)' },
              { ar:'يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ', fr:'« Allah élèvera en degrés ceux d\'entre vous qui ont cru et ceux à qui le savoir a été donné. »', src:'Coran — Al-Moujadalah (58:11)' },
            ].map(function(item, i) {
              return (
                <div key={i} style={{ background:'linear-gradient(160deg,rgba(200,167,39,0.06) 0%,rgba(255,255,255,0.015) 100%)', border:'1px solid rgba(200,167,39,0.22)', borderRadius:18, padding:'26px 24px', display:'flex', flexDirection:'column', gap:14, boxShadow:'0 4px 24px rgba(0,0,0,0.35)' }}>
                  <div style={{ fontFamily:'Amiri,Georgia,serif', fontSize:24, color:'#f0e4bf', lineHeight:1.9, direction:'rtl', textAlign:'right' }}>{item.ar}</div>
                  <div style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:18, fontStyle:'italic', color:'rgba(240,237,230,0.82)', lineHeight:1.5 }}>{item.fr}</div>
                  <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, fontWeight:700, letterSpacing:'0.06em', color:'var(--gold)' }}>{item.src}</div>
                </div>
              );
            })}
          </div>

          <p style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:'clamp(18px,2.4vw,24px)', fontStyle:'italic', color:'rgba(240,237,230,0.7)', maxWidth:620, margin:'0 auto 56px', lineHeight:1.6 }}>
            Et si on rendait cet apprentissage <span style={{ color:'var(--gold)', fontStyle:'normal', fontWeight:600 }}>simple, vivant et addictif</span> ? Ici, tu apprends ta religion <strong style={{ color:'#f0ede6', fontWeight:600 }}>en jouant</strong> — et tu progresses sans t'en rendre compte.
          </p>
          <ArabesqueDivider color="rgba(200,167,39,0.3)" />
        </div>

        {/* ── En-tête section ── */}
        <div className="reveal-scale section-text-backdrop" style={{ textAlign:'center', marginBottom:64 }}>
          <p style={{ fontSize:11.5, fontWeight:700, letterSpacing:'0.16em', textTransform:'uppercase', color:'var(--gold)', marginBottom:14, fontFamily:'Plus Jakarta Sans,sans-serif' }}>
            ◆ Les activités
          </p>
          <h2 style={{ fontFamily:'Cinzel,serif', fontWeight:700, fontSize:'clamp(28px,5vw,52px)', color:'#f0ede6', lineHeight:1.15, margin:'0 0 16px' }}>
            Joue. Apprends. Crée.
          </h2>
          <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:'clamp(15px,1.8vw,17px)', color:'rgba(240,237,230,0.45)', maxWidth:480, margin:'0 auto 24px', lineHeight:1.8 }}>
            Quatre activités pour enrichir ta foi — sans que ça ressemble à un cours.
          </p>
          <ArabesqueDivider color="rgba(200,167,39,0.35)" />
        </div>

        {/* ── Cartes ── */}
        <div className="reveal-stagger-alt" style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))', gap:28 }}>
          {cards.map(function(card, i) {
            var ac = card.accent;
            return (
              <div key={i}
                onClick={function(){ if (card.page && navigate) navigate(card.page); }}
                style={{ background:'linear-gradient(160deg,'+ac.from+' 0%,'+ac.to+' 100%)', border:'1px solid '+ac.border, borderRadius:26, padding:'36px 30px', position:'relative', overflow:'hidden', boxShadow:'0 8px 44px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05)', transition:'all 0.3s ease', cursor:card.page?'pointer':'default', display:'flex', flexDirection:'column' }}
                onMouseEnter={function(e){ e.currentTarget.style.transform='translateY(-8px) scale(1.01)'; e.currentTarget.style.boxShadow='0 20px 60px rgba(0,0,0,0.7), 0 0 40px '+ac.glow+', inset 0 1px 0 rgba(255,255,255,0.08)'; }}
                onMouseLeave={function(e){ e.currentTarget.style.transform='none'; e.currentTarget.style.boxShadow='0 8px 44px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05)'; }}>

                {/* Ligne top colorée */}
                <div style={{ position:'absolute', top:0, left:'8%', right:'8%', height:2, background:'linear-gradient(90deg,transparent,'+ac.line+',transparent)', borderRadius:2 }} />
                {/* Glow coin */}
                <div style={{ position:'absolute', top:-50, right:-50, width:160, height:160, background:'radial-gradient(circle,'+ac.glow+' 0%,transparent 70%)', pointerEvents:'none' }} />
                {/* Numéro watermark */}
                <div style={{ position:'absolute', bottom:20, right:24, fontFamily:'Cinzel,serif', fontSize:64, fontWeight:700, color:'rgba(255,255,255,0.025)', lineHeight:1, userSelect:'none', pointerEvents:'none' }}>{card.num}</div>

                {/* Badge tag */}
                {card.tag && (
                  <span style={{ position:'absolute', top:22, right:22, background:'rgba(200,167,39,0.14)', border:'1px solid rgba(200,167,39,0.35)', borderRadius:100, padding:'3px 12px', fontSize:10, fontWeight:800, color:'#c8a727', letterSpacing:'0.1em', textTransform:'uppercase' }}>{card.tag}</span>
                )}

                {/* Contenu */}
                <div style={{ position:'relative', zIndex:1, flexGrow:1, display:'flex', flexDirection:'column' }}>

                  {/* Icône */}
                  <div style={{ fontSize:38, marginBottom:18, lineHeight:1, filter:'drop-shadow(0 0 10px '+ac.glow+')' }}>{card.icon}</div>

                  {/* Titre */}
                  <h3 style={{ fontFamily:'Cinzel,serif', fontWeight:700, fontSize:21, marginBottom:10, color:'#f0ede6', lineHeight:1.25 }}>{card.title}</h3>

                  {/* Hook italique */}
                  <p style={{ fontFamily:'Cormorant Garamond,serif', fontStyle:'italic', fontSize:16, color:'rgba(240,237,230,0.55)', lineHeight:1.5, marginBottom:14, fontWeight:400 }}>{card.hook}</p>

                  {/* Desc */}
                  <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13.5, lineHeight:1.8, color:'rgba(240,237,230,0.48)', marginBottom:28, flexGrow:1 }}>{card.desc}</p>

                  {/* Free / Pro pills */}
                  <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:24 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:9, background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.09)', borderRadius:10, padding:'9px 14px' }}>
                      <span style={{ color:'#4ade80', fontSize:13, fontWeight:800, flexShrink:0 }}>✓</span>
                      <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, color:'rgba(240,237,230,0.55)', fontWeight:500 }}>Gratuit — {card.free}</span>
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:9, background:'rgba('+card.tagRgb+',0.07)', border:'1px solid rgba('+card.tagRgb+',0.22)', borderRadius:10, padding:'9px 14px' }}>
                      <span style={{ color:card.tagColor, fontSize:13, fontWeight:800, flexShrink:0 }}>✦</span>
                      <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, color:'rgba(240,237,230,0.7)', fontWeight:500 }}>Pro — {card.pro}</span>
                    </div>
                  </div>

                  {/* CTA */}
                  <div style={{ display:'inline-flex', alignItems:'center', gap:6, fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13.5, fontWeight:700, color:card.tagColor, letterSpacing:'0.01em' }}>
                    Essayer maintenant <span style={{ fontSize:16 }}>→</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ─── Comparison Table ─── */
function ComparisonTable({ navigate }) {
  const { user, isPro, openAuth, openQuickCheckout } = useAuth();
  const freeItems = [
  { text: 'Tous les niveaux, tous les thèmes', ok: true },
  { text: HM_TASTE ? '2 questions de Quiz pour goûter' : 'Une partie de Quiz par jour', ok: true },
  { text: HM_TASTE ? '2 manches de Blind Test pour goûter' : 'Une partie de Blind Test par jour', ok: true },
  { text: HM_TASTE ? 'Al-Fâtiha et le verset du jour, mot à mot' : 'Al-Fâtiha et Al-Ikhlâs, mot à mot', ok: true },
  { text: '🔒 Le sens de chaque mot des 38 sourates', ok: false },
  { text: '🔒 Quiz illimités tous niveaux', ok: false },
  { text: '🔒 Blind Test sans limite', ok: false },
  /* La progression passe au gratuit. La cacher supprimait le mécanisme même
     qui donne envie de payer : on ne s'attache pas à ce qu'on ne voit pas
     grandir, et on ne paie pas pour ce à quoi on ne s'est pas attaché. */
  { text: 'Progression, statistiques et série', ok: true },
  { text: '🔒 Sans limite quotidienne', ok: false },
  { text: '🔒 Tout le Juz \'Amma — 37 sourates', ok: false }];

  const proItems = [
  { text: 'Quiz illimités · tous niveaux · toutes catégories', icon: '🧠' },
  { text: 'Blind test Coran complet — 114 sourates', icon: '🎵' },
  { text: 'Aucune limite quotidienne', icon: '∞' },
  /* « chaque semaine » était faux : 5 ajouts de contenu en 6 mois. Une cadence
     chiffrée qu'on ne tient pas dans un argumentaire d'abonnement, c'est une
     promesse vendue et non rendue. */
  { text: 'Du contenu ajouté régulièrement', icon: '🆕' },
  { text: 'Accès sur mobile & tablette', icon: '📱' },
  { text: 'Soutien à la communauté islamique FR 🤍', icon: '🕌' }];


  return (
    <section style={{ padding: '80px 24px', background: 'transparent', position: 'relative', overflow: 'hidden' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div className="reveal-left section-text-backdrop" style={{ textAlign: 'center', marginBottom: 56 }}>
          <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 12 }}>
            ◆ COMPARAISON
          </p>
          <h2 style={{
            fontFamily: 'Playfair Display, serif', fontWeight: 900,
            fontSize: 'clamp(26px,4.5vw,44px)', color: '#fff',
            fontFamily: 'Playfair Display, serif', fontWeight: 900,
            letterSpacing: '-0.5px', lineHeight: 1.15
          }}>
            Gratuit vs Abonné
          </h2>
        </div>

        <div className="reveal-stagger" style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 24, alignItems: 'stretch'
        }}>
          {/* Free column */}
          <div style={{
            background: 'rgba(255,255,255,0.05)', borderRadius: 20,
            border: '1px solid rgba(200,167,39,0.15)',
            padding: '32px 28px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.05)'
          }}>
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: 8 }}>Version gratuite</p>
              <p style={{ fontSize: 32, fontWeight: 800, color: '#c8a727' }}>0€</p>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Pour commencer</p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {freeItems.map((item, i) =>
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{
                  width: 20, height: 20, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: item.ok ? 'var(--green-light)' : 'rgba(255,255,255,0.05)',
                  fontSize: 11, fontWeight: 700,
                  color: item.ok ? '#c8a727' : 'rgba(255,255,255,0.15)',
                  flexShrink: 0
                }}>
                    {item.ok ? '✓' : '✕'}
                  </span>
                  <span style={{
                  fontSize: 14,
                  color: item.ok ? '#fff' : 'rgba(255,255,255,0.25)',
                  textDecoration: item.ok ? 'none' : 'line-through'
                }}>{item.text}</span>
                </div>
              )}
            </div>
            <button onClick={function(){ navigate('start'); }} style={{
              marginTop: 28, width: '100%',
              background: 'transparent', border: '1.5px solid rgba(255,255,255,0.25)',
              color: '#fff', padding: '13px', borderRadius: 10,
              fontSize: 14, fontWeight: 700, cursor: 'pointer',
              fontFamily: 'Plus Jakarta Sans, sans-serif',
              transition: 'all 0.2s'
            }}
            onMouseEnter={(e) => {e.currentTarget.style.background = 'rgba(255,255,255,0.08)';e.currentTarget.style.borderColor = 'rgba(255,255,255,0.4)';}}
            onMouseLeave={(e) => {e.currentTarget.style.background = 'transparent';e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)';}}>
              {isPro ? '✦ Continuer' : user ? 'Accéder au contenu gratuit' : 'Commencer gratuitement'}
            </button>
          </div>

          {/* Pro column */}
          <div style={{
            background: 'linear-gradient(145deg, var(--green-dark), #1f6e3f)',
            borderRadius: 20,
            padding: '32px 28px',
            boxShadow: '0 12px 48px rgba(26,92,53,0.3)',
            position: 'relative', overflow: 'hidden'
          }}>
            <div style={{ position: 'absolute', top: -2, right: 20 }}>
              <div style={{ background: 'var(--gold)', color: '#ffffff', fontSize: 11, fontWeight: 800, padding: '4px 14px', borderRadius: '0 0 10px 10px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Recommandé
              </div>
            </div>
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)', marginBottom: 8 }}>Accès complet</p>
              <div style={{ marginBottom: 2 }}>
                
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                <p style={{ fontSize: 38, fontWeight: 800, color: '#c8a727' }}>{PRO_ANNUAL}</p>
                <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)' }}>/an</p>
              </div>
              <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 2, marginBottom: 8 }}>soit {PRO_EQ_MONTH}/mois — {PRO_PER_DAY} par jour</p>
              <ProSavings align="flex-start" />
              <div style={{ background:'rgba(74,222,128,0.08)', border:'1px solid rgba(74,222,128,0.22)', borderRadius:10, padding:'7px 12px', marginTop:4, display:'flex', alignItems:'center', gap:6 }}>
                <span style={{ color:'#4ade80', fontSize:13, flexShrink:0 }}>✓</span>
                <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, fontWeight:700, color:'rgba(255,255,255,0.72)' }}>{HM_REFUND_LONG}</span>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, position: 'relative', zIndex: 1 }}>
              {proItems.map((item, i) =>
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 16, flexShrink: 0 }}>{item.icon}</span>
                  <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.88)' }}>{item.text}</span>
                </div>
              )}
            </div>
            {!isPro && (
              <div style={{ marginTop:24, display:'flex', alignItems:'center', justifyContent:'center', gap:7, background:'rgba(74,222,128,0.1)', border:'1px solid rgba(74,222,128,0.28)', borderRadius:20, padding:'5px 14px' }}>
                <span style={{ fontSize:11 }}>✓</span>
                <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11, fontWeight:700, color:'#7bc99a', letterSpacing:'0.05em' }}>{HM_REFUND_LONG}</span>
              </div>
            )}
            <button onClick={() => isPro ? navigate('blind-test') : openQuickCheckout()} style={{
              marginTop: isPro ? 32 : 12, width: '100%', position: 'relative', zIndex: 1,
              background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
              border: 'none', color: '#fff', padding: '15px', borderRadius: 10,
              fontSize: 15, fontWeight: 800, cursor: 'pointer',
              fontFamily: 'Plus Jakarta Sans, sans-serif',
              boxShadow: '0 4px 20px rgba(200,167,39,0.35)',
              transition: 'all 0.2s'
            }}
            onMouseEnter={(e) => {e.currentTarget.style.boxShadow='0 6px 28px rgba(200,167,39,0.55)';e.currentTarget.style.transform='translateY(-1px)';e.currentTarget.style.background='linear-gradient(135deg,#b88d1f,#7a590a)';}}
            onMouseLeave={(e) => {e.currentTarget.style.boxShadow='0 4px 20px rgba(200,167,39,0.35)';e.currentTarget.style.transform='translateY(0)';e.currentTarget.style.background='linear-gradient(135deg,#a8801a,#6d4f08)';}}>
              {isPro ? '✦ Commencer une activité →' : 'Débloquer l\'accès complet →'}
            </button>
          </div>
        </div>
      </div>
    </section>);

}

/* ─── Studio Viral Section ─── */
function StudioViralSection({ navigate }) {
  const stats = [
    { value: '847M', label: 'vues #islam sur TikTok en 2024', icon: '🔥' },
    { value: '×12', label: 'croissance contenu islamique FR', icon: '📈' },
    { value: '100%', label: 'contenu vérifié islamiquement', icon: '🕌' },
  ];
  const phones = [
    { views: '2.4M', likes: '187K', comments: '4.2K', shares: '43K', user: '@nour_islamique', tag: '#coran #fyp #islam' },
    { views: '1.1M', likes: '94K', comments: '2.1K', shares: '28K', user: '@deen_content', tag: '#rappel #islamfr #fyp' },
  ];
  // Reel de versets qui défile dans les téléphones — effet "studio vivant"
  const VERSE_REEL = [
    { arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', fr: 'Au nom d\'Allah, le Tout Miséricordieux', ref: 'Al-Fatiha · V.1' },
    { arabic: 'وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ', fr: 'Celui qui s\'en remet à Allah, Il lui suffit', ref: 'At-Talaq · V.3' },
    { arabic: 'إِنَّ مَعَ الْعُسْرِ يُسْرًا', fr: 'À côté de la difficulté est, certes, une facilité', ref: 'Ash-Sharh · V.6' },
    { arabic: 'فَاذْكُرُونِي أَذْكُرْكُمْ', fr: 'Souvenez-vous de Moi, Je Me souviendrai de vous', ref: 'Al-Baqara · V.152' },
    { arabic: 'وَقُل رَّبِّ زِدْنِي عِلْمًا', fr: 'Ô mon Seigneur, accrois mes connaissances', ref: 'Ta-Ha · V.114' },
    { arabic: 'الَّذِينَ آمَنُوا وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ اللَّهِ', fr: 'C\'est par l\'évocation d\'Allah que les cœurs s\'apaisent', ref: 'Ar-Ra\'d · V.28' },
  ];
  const [reelIdx, setReelIdx] = React.useState(0);
  React.useEffect(function () {
    const id = setInterval(function () {
      setReelIdx(function (v) { return (v + 1) % VERSE_REEL.length; });
    }, 3400);
    return function () { clearInterval(id); };
  }, []);
  return (
    <section style={{ background: 'linear-gradient(180deg, #030d06 0%, #020a04 100%)', padding: '100px 24px', position: 'relative', overflow: 'hidden' }}>
      {/* bg glow */}
      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 700, height: 500, background: 'radial-gradient(ellipse, rgba(200,167,39,0.06) 0%, transparent 70%)', pointerEvents: 'none' }} />

      <div style={{ maxWidth: 1100, margin: '0 auto', position: 'relative', zIndex: 1 }}>

        {/* Header */}
        <div className="reveal-drop" style={{ textAlign: 'center', marginBottom: 64 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 20, padding: '6px 18px' }}>
              <span style={{ fontSize: 13 }}>🎬</span>
              <span style={{ color: '#c8a727', fontSize: 13, fontWeight: 700, fontFamily: 'Plus Jakarta Sans, sans-serif', letterSpacing: '0.05em' }}>STUDIO VIDÉO</span>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 20, padding: '6px 14px' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#4ade80', display: 'inline-block', boxShadow: '0 0 6px #4ade80', animation: 'pulse-dot 2s ease-in-out infinite' }} />
              <span style={{ color: '#4ade80', fontSize: 12, fontWeight: 800, fontFamily: 'Plus Jakarta Sans, sans-serif', letterSpacing: '0.08em' }}>NOUVEAU</span>
            </div>
          </div>
          <h2 style={{ fontFamily: 'Fraunces, serif', fontWeight: 200, fontStyle: 'italic', fontSize: 'clamp(48px, 7vw, 82px)', color: '#fff', margin: '0 0 22px', lineHeight: 1.05, letterSpacing: '-2px' }}>
            Des hassanats.<br /><span style={{ color: '#c8a727' }}>Pour ta communauté.</span>
          </h2>
          <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 'clamp(16px, 1.8vw, 20px)', color: 'rgba(255,255,255,0.52)', maxWidth: 600, margin: '0 auto 20px', lineHeight: 1.8 }}>
            Le contenu islamique explose sur TikTok et YouTube. Crée tes vidéos en quelques clics — et poste. Chaque partage peut être une sadaqa jariya : une bonne action qui continue de porter ses fruits tant que quelqu'un la regarde.
          </p>
          <p style={{ fontFamily: 'Cormorant Garamond, serif', fontStyle: 'italic', fontSize: 'clamp(18px, 2vw, 22px)', color: 'rgba(200,167,39,0.65)', maxWidth: 520, margin: '0 auto', lineHeight: 1.7 }}>
            « Celui qui guide vers le bien obtient la même récompense que celui qui le fait. » — Sahih Muslim
          </p>
        </div>

        {/* Main layout: phones + stats */}
        <div className="studio-viral-layout" style={{ display: 'flex', gap: 48, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', marginBottom: 64 }}>

          {/* Phone mockups */}
          <div className="reveal-zoom studio-viral-phones" style={{ display: 'flex', gap: 28, alignItems: 'flex-end' }}>
            {phones.map((p, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, transform: i === 0 ? 'rotate(-3deg)' : 'rotate(2.5deg) translateY(18px)', flexShrink: 0 }}>
                {/* Views badge — ABOVE phone */}
                <div style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', borderRadius: 20, padding: '5px 14px', boxShadow: '0 4px 16px rgba(200,167,39,0.45)', whiteSpace: 'nowrap' }}>
                  <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12, color: '#fff', fontWeight: 900 }}>👁 {p.views} vues</span>
                </div>
                {/* Phone frame */}
                <div style={{ width: 188, background: 'linear-gradient(145deg,#1c1c1c,#0c0c0c)', borderRadius: 38, padding: '10px 7px 10px', boxShadow: '0 28px 72px rgba(0,0,0,0.85), 0 0 0 1.5px rgba(255,255,255,0.09), inset 0 1px 0 rgba(255,255,255,0.07)', position: 'relative' }}>
                  {/* Dynamic island */}
                  <div style={{ width: 72, height: 10, background: '#000', borderRadius: 20, margin: '0 auto 6px', border: '1px solid rgba(255,255,255,0.05)' }} />
                  {/* Screen — pure black like studio output */}
                  <div style={{ borderRadius: 28, overflow: 'hidden', height: 336, background: '#000', position: 'relative', display: 'flex', flexDirection: 'column' }}>
                    {/* TikTok top bar */}
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '10px 0 6px', position: 'relative', zIndex: 3 }}>
                      <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 9, color: 'rgba(255,255,255,0.6)', fontWeight: 600 }}>Pour toi</span>
                    </div>
                    {/* CENTER — Arabic subtitle (studio output, verset qui défile) */}
                    {(function () {
                      const v = VERSE_REEL[(reelIdx + i) % VERSE_REEL.length];
                      return (
                        <div key={reelIdx} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 14px', gap: 8, animation: 'verseSwap 3.4s ease-in-out' }}>
                          <div style={{ fontFamily: '"Amiri", serif', fontSize: 20, color: '#e6c84a', direction: 'rtl', textAlign: 'center', lineHeight: 1.8, }}>{v.arabic}</div>
                          <div style={{ width: 32, height: 1, background: 'rgba(200,167,39,0.3)' }} />
                          <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 9, color: 'rgba(255,255,255,0.55)', textAlign: 'center', margin: 0, lineHeight: 1.5, fontStyle: 'italic' }}>{v.fr}</p>
                          <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 8, color: 'rgba(200,167,39,0.5)', margin: 0, fontWeight: 700 }}>{v.ref}</p>
                        </div>
                      );
                    })()}
                    {/* Bottom gradient */}
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 130, background: 'linear-gradient(to top,rgba(0,0,0,0.95) 0%,transparent 100%)', zIndex: 2 }} />
                    {/* Right-side TikTok actions */}
                    <div style={{ position: 'absolute', right: 7, bottom: 68, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, zIndex: 3 }}>
                      {[['❤️',p.likes],['💬',p.comments],['↪️',p.shares]].map(([icon,val]) => (
                        <div key={icon} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                          <span style={{ fontSize: 18 }}>{icon}</span>
                          <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 8, color: '#fff', fontWeight: 700 }}>{val}</span>
                        </div>
                      ))}
                    </div>
                    {/* Bottom user row */}
                    <div style={{ position: 'absolute', bottom: 14, left: 10, right: 46, zIndex: 3 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                        <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'linear-gradient(135deg,#c8a727,#6b3f0a)', border: '1.5px solid #fff', flexShrink: 0 }} />
                        <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 9, color: '#fff', fontWeight: 800 }}>{p.user}</span>
                        <div style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 4, padding: '1px 6px', marginLeft: 2, border: '1px solid rgba(255,255,255,0.3)' }}>
                          <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 7, color: '#fff', fontWeight: 700 }}>+ Suivre</span>
                        </div>
                      </div>
                      <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 8, color: 'rgba(255,255,255,0.5)', margin: 0 }}>{p.tag}</p>
                    </div>
                    {/* Progress bar */}
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 2, background: 'rgba(255,255,255,0.08)', zIndex: 4 }}>
                      <div style={{ width: i===0?'38%':'61%', height: '100%', background: 'rgba(255,255,255,0.5)' }} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Stats column */}
          <div className="reveal-stagger studio-viral-stats" style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 340 }}>
            {stats.map((s, i) => (
              <div key={i} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,167,39,0.15)', borderRadius: 16, padding: '20px 24px', display: 'flex', gap: 16, alignItems: 'center' }}>
                <span style={{ fontSize: 28 }}>{s.icon}</span>
                <div>
                  <div style={{ fontFamily: 'Cinzel, serif', fontSize: 28, color: '#c8a727', fontWeight: 700, lineHeight: 1, letterSpacing: '0.04em' }}>{s.value}</div>
                  <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 13, color: 'rgba(255,255,255,0.5)', marginTop: 4, lineHeight: 1.4 }}>{s.label}</div>
                </div>
              </div>
            ))}

            {/* Reach block */}
            <div style={{ background: 'linear-gradient(135deg,rgba(200,167,39,0.1),rgba(200,167,39,0.04))', border: '1px solid rgba(200,167,39,0.28)', borderRadius: 16, padding: '20px 20px' }}>
              <div style={{ fontFamily: 'Cinzel, sans-serif', fontSize: 28, color: '#e6c84a', fontWeight: 700, lineHeight: 1, marginBottom: 4 }}>847M</div>
              <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12, fontWeight: 700, color: 'rgba(200,167,39,0.7)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>🔥 vues #islam sur TikTok en 2024</div>
              <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12.5, color: 'rgba(255,255,255,0.55)', margin: 0, lineHeight: 1.7 }}>
                Le contenu islamique est l'un des plus partagés sur les réseaux. Chaque vidéo que tu crées peut toucher des milliers de personnes.
              </p>
            </div>

            {/* Sadaqa jariya block */}
            <div style={{ background: 'rgba(200,167,39,0.05)', border: '1px solid rgba(200,167,39,0.16)', borderRadius: 16, padding: '18px 20px' }}>
              <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12, fontWeight: 800, color: '#c8a727', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>🤲 Sadaqa Jariya numérique</div>
              <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12.5, color: 'rgba(255,255,255,0.58)', margin: 0, lineHeight: 1.7 }}>
                Chaque vue est une bonne action qui perdure. Une adoration qui continue même quand tu dors — tant que la vidéo tourne.
              </p>
            </div>

            {/* Clarté prix — Gratuit vs Pro */}
            <div style={{ display: 'flex', gap: 10 }}>
              <div style={{ flex: 1, background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.22)', borderRadius: 14, padding: '14px 14px' }}>
                <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 11, fontWeight: 800, color: '#4ade80', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>Gratuit</div>
                <div style={{ fontFamily: 'Cinzel, serif', fontSize: 22, color: '#fff', fontWeight: 700, lineHeight: 1 }}>0€</div>
                <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 11.5, color: 'rgba(255,255,255,0.55)', margin: '8px 0 0', lineHeight: 1.6 }}>Aperçu illimité · <strong style={{ color: '#fff' }}>1 vidéo</strong> à télécharger</p>
              </div>
              <div style={{ flex: 1, background: 'linear-gradient(135deg,rgba(200,167,39,0.14),rgba(200,167,39,0.05))', border: '1px solid rgba(200,167,39,0.4)', borderRadius: 14, padding: '14px 14px', position: 'relative' }}>
                <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 11, fontWeight: 800, color: '#e6c84a', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>Pro ✦</div>
                <div style={{ fontFamily: 'Cinzel, serif', fontSize: 22, color: '#e6c84a', fontWeight: 700, lineHeight: 1 }}>{PRO_ANNUAL}<span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', fontWeight: 400 }}>/an</span></div>
                <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 11.5, color: 'rgba(255,255,255,0.6)', margin: '8px 0 0', lineHeight: 1.6 }}>Vidéos <strong style={{ color: '#fff' }}>illimitées</strong> · tous les jeux Pro</p>
              </div>
            </div>

            <button onClick={() => navigate('studio')} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '15px 24px', borderRadius: 12, fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif', boxShadow: '0 4px 20px rgba(200,167,39,0.35)', transition: 'all 0.2s', textAlign: 'center' }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 28px rgba(200,167,39,0.5)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 4px 20px rgba(200,167,39,0.35)'; }}>
              🎬 Créer ma première vidéo →
            </button>
            <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12, color: 'rgba(255,255,255,0.45)', textAlign: 'center', margin: '2px 0 0' }}>
              ✓ Aperçu gratuit, sans compte · ✓ sans carte bancaire
            </p>
          </div>
        </div>

        {/* Bottom social proof bar */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 36, display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          {['TikTok • #islamfr', 'YouTube • #coranfrancais', 'Instagram • #rappelislamique', 'Facebook • #musulmansfrancophones'].map((tag) => (
            <div key={tag} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: '7px 16px' }}>
              <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>📌 {tag}</span>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}

/* ─── FAQ ─── */
function FaqSection() {
  const [open, setOpen] = React.useState(null);

  const faqs = [
    {
      q: 'Est-ce vraiment gratuit ? Sans carte bancaire ?',
      a: HM_TASTE ? 'Oui, sans limite de durée et sans carte bancaire. Le compte gratuit te donne Al-Fâtiha à jouer sans limite, le verset du jour, le 1er verset de chaque sourate, trois invocations, et quelques manches de Quiz et de Blind Test pour goûter. Pro se teste 7 jours gratuitement, et si tu restes mais que ça ne te convient pas, tu es remboursé sous 14 jours.' : 'Oui, sans limite de durée et sans carte bancaire. Le compte gratuit te donne Al-Fâtiha et Al-Ikhlâs à jouer sans limite, l’écoute et le mot-à-mot de toutes les sourates, et une partie de Quiz et une de Blind Test chaque jour. Et si le Pro ne te convient pas, tu es remboursé sous 14 jours. Tu passes à Pro seulement si tu veux tout, sans limite.'
    },
    {
      q: 'Je ne suis pas bon(ne) en islam — c\'est fait pour moi ?',
      a: 'Absolument. Le Blind Test et le Quiz s\'adaptent à tous les niveaux. Les questions vont du très accessible au plus avancé. C\'est même là que le jeu est le plus utile : tu apprends sans pression, à ton rythme, en t\'amusant.'
    },
    {
      q: 'Est-ce que je peux résilier quand je veux ?',
      a: 'Oui, sans condition. Que tu sois en annuel ou en mensuel, l\'abonnement se résilie en un clic depuis ton profil. Aucun engagement, aucune pénalité : tu gardes l\'accès jusqu\'à la fin de la période déjà payée, puis retour au compte gratuit. Et si tu changes d\'avis dans les 14 jours, on te rembourse intégralement, sans justification.'
    },
    {
      q: 'Annuel ou mensuel — lequel choisir ?',
      a: 'L\'annuel, sauf si tu veux vraiment tester mois par mois. Le mensuel à ' + PRO_MONTHLY + ' revient à ' + PRO_YEAR_AT_MONTHLY + ' sur une année complète ; l\'annuel est à ' + PRO_ANNUAL + '. Tu économises ' + PRO_SAVE + ', soit ' + PRO_DISCOUNT + ' — c\'est ' + PRO_EQ_MONTH + ' par mois, ou ' + PRO_PER_DAY + ' par jour. Concrètement : le prix d\'un café par mois pour tout le site, toute l\'année. Et apprendre sa religion ne se fait pas en trois semaines : le savoir se construit par petites doses régulières, l\'annuel est simplement le format honnête pour ça.'
    },
    {
      q: 'Est-ce que ça vaut vraiment le coup au quotidien ?',
      a: 'La vraie question n\'est pas le prix, c\'est l\'usage. Un peu chaque jour — dans les transports, après le fajr, avant de dormir — suffit à progresser. Le mot-à-mot change ta prière : tu récites déjà cinq fois par jour, autant comprendre ce que tu dis. Le Blind Test grave les sourates dans ta mémoire sans effort. Le Studio te permet de créer des vidéos de récitation à partager — et chaque partage peut devenir une sadaqa jariya, une aumône qui continue de te rapporter même après ta mort. « La recherche du savoir est une obligation pour tout musulman » (Ibn Majah) : ici, cette obligation devient une habitude qu\'on n\'a pas envie d\'arrêter.'
    },
    {
      q: 'Les vidéos générées sont-elles fiables islamiquement ?',
      a: 'Les versets proviennent directement de l\'API Al-Quran Cloud, source reconnue. Les traductions françaises utilisées sont soigneusement sélectionnées. Si tu constates une erreur, tu peux nous le signaler directement — nous corrigeons rapidement.'
    },
    {
      q: 'Combien ça coûte, et pourquoi pas gratuit à 100% ?',
      a: 'L\'abonnement est à ' + PRO_ANNUAL + '/an — soit ' + PRO_EQ_MONTH + '/mois, ou ' + PRO_PER_DAY + ' par jour. Une formule mensuelle à ' + PRO_MONTHLY + '/mois existe aussi, mais elle revient à ' + PRO_YEAR_AT_MONTHLY + ' sur l\'année : l\'annuel te fait économiser ' + PRO_SAVE + '. L\'hébergement, les API et le développement continu ont un coût réel : cet abonnement nous permet de maintenir la plateforme, d\'ajouter du contenu régulièrement et de ne dépendre d\'aucune publicité. Un tarif volontairement accessible — moins d\'un café par mois — pour que l\'apprentissage islamique reste à la portée de tous.'
    },
  ];

  return (
    <section style={{ padding: '100px 24px 80px', background: 'transparent' }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        {/* Header */}
        <div className="reveal-blur" style={{ textAlign: 'center', marginBottom: 56 }}>
          <span style={{ display: 'inline-block', background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 20, padding: '5px 16px', fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12, color: 'rgba(200,167,39,0.9)', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 18 }}>
            Questions fréquentes
          </span>
          <h2 style={{ fontFamily: 'Cinzel, serif', fontSize: 'clamp(24px,3.5vw,36px)', color: '#f0ede6', lineHeight: 1.25 }}>
            Tu as des questions ?<br />
            <span style={{ color: '#c8a727' }}>On a les réponses.</span>
          </h2>
        </div>

        {/* Accordion */}
        <div className="reveal-blur" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {faqs.map(function(faq, i) {
            const isOpen = open === i;
            return (
              <div key={i}
                onClick={function() { setOpen(isOpen ? null : i); }}
                style={{
                  background: isOpen ? 'rgba(200,167,39,0.06)' : 'rgba(255,255,255,0.02)',
                  border: isOpen ? '1px solid rgba(200,167,39,0.3)' : '1px solid rgba(255,255,255,0.07)',
                  borderRadius: 14,
                  padding: '20px 24px',
                  cursor: 'pointer',
                  transition: 'background 0.3s, border-color 0.3s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                  <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 15, fontWeight: 600, color: isOpen ? '#e6c84a' : '#f0ede6', transition: 'color 0.3s', lineHeight: 1.4 }}>
                    {faq.q}
                  </span>
                  <span style={{ fontSize: 18, color: 'rgba(200,167,39,0.7)', flexShrink: 0, transform: isOpen ? 'rotate(45deg)' : 'rotate(0deg)', transition: 'transform 0.3s', display: 'inline-block' }}>+</span>
                </div>
                {isOpen && (
                  <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 14, color: 'rgba(240,237,230,0.6)', lineHeight: 1.7, marginTop: 14, borderTop: '1px solid rgba(200,167,39,0.12)', paddingTop: 14 }}>
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Still have questions */}
        <div className="reveal-blur" style={{ textAlign: 'center', marginTop: 48 }}>
          <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 14, color: 'rgba(240,237,230,0.4)' }}>
            Autre question ?{' '}
            <a href="mailto:contact.heritagemusulman@gmail.com" style={{ color: 'rgba(200,167,39,0.7)', textDecoration: 'none', borderBottom: '1px solid rgba(200,167,39,0.3)' }}>
              Écris-nous
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}

/* ─── Témoignages (preuve sociale réelle) ─── */
function Testimonials() {
  const reviews = [
    { t: "Incroyable site, j'aime beaucoup les blind tests : ils me permettent d'apprendre les sourates que je ne connaissais pas, ou de mieux apprendre celles que je connais.", n: 'Fatima' },
    { t: 'Site très instructif et amusant, surtout les blind tests !!', n: 'Ahmed' },
    { t: 'Je le recommande, tout est complet et très bien expliqué.', n: 'Yacine' },
    { t: "J'aime beaucoup le site, il m'aide beaucoup.", n: 'Amadou' },
    { t: 'Très bon site instructif, il m\'aide beaucoup à l\'apprentissage.', n: 'Mathis' },
    { t: 'Bon site, fluide et très bien pour l\'apprentissage.', n: 'Haitam' },
    { t: 'Ta plateforme est magnifique.', n: 'Mohtar' },
    { t: "Il est vraiment pas mal, j'aime bien.", n: 'Albash' },
  ];
  return (
    <section style={{ padding: '70px 24px 60px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto', textAlign: 'center' }}>
        <h2 style={{ fontFamily: 'Playfair Display, serif', fontWeight: 900, fontSize: 'clamp(24px,4vw,40px)', color: '#fff', letterSpacing: '-0.5px', marginBottom: 10 }}>
          Ils apprennent déjà avec <span style={{ color: '#c8a727' }}>Héritage Musulman</span>
        </h2>
        <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 15, color: 'rgba(255,255,255,0.5)', marginBottom: 40 }}>
          Rejoins <strong style={{ color: '#e6c84a' }}>{MEMBERS_COUNT} musulmans</strong> qui révisent leur Deen en s'amusant.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, textAlign: 'left' }}>
          {reviews.map((r, i) => (
            <div key={i} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(200,167,39,0.18)', borderRadius: 16, padding: '22px 22px 18px' }}>
              <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 14.5, color: 'rgba(255,255,255,0.82)', lineHeight: 1.6, margin: '0 0 14px' }}>« {r.t} »</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#1f6f4a,#0b1a11)', border: '1.5px solid rgba(200,167,39,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: 15, color: '#e6c84a' }}>{r.n[0]}</div>
                <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 13.5, fontWeight: 700, color: '#fff' }}>{r.n}</span>
                <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 11, color: 'rgba(74,222,128,0.8)', marginLeft: 'auto' }}>✓ Membre</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SoftPaywall({ navigate }) {
  const { user, openAuth, openQuickCheckout, isPro } = useAuth();
  if (isPro) return null;
  return (
    <section style={{
      padding: '80px 24px 100px',
      background: 'transparent',
      textAlign: 'center',
      position: 'relative', overflow: 'hidden'
    }}>
      <div className="reveal-flip" style={{ maxWidth: 640, margin: '0 auto', position: 'relative', zIndex: 1 }}>

        <h2 style={{
          fontFamily: 'Playfair Display, serif', fontWeight: 900,
          fontSize: 'clamp(26px,4.5vw,44px)', color: '#fff',
          letterSpacing: '-0.5px', lineHeight: 1.15, marginBottom: 16
        }}>
          Connais vraiment ta religion.<br />
          <span style={{ color: '#c8a727' }}>Pas juste les bases.</span>
        </h2>

        <p style={{ fontSize: 16, color: 'rgba(255,255,255,0.6)', lineHeight: 1.8, marginBottom: 32, maxWidth: 540, margin: '0 auto 32px' }}>
          Débloque tous les niveaux du Quiz, les 114 sourates du Blind Test
          et le Juz 'Amma complet, mot à mot.
        </p>

        {/* Value stack */}
        <div className="soft-paywall-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 36, textAlign: 'left' }}>
          {[
            { icon: '📖', title: 'Comprendre le Coran', desc: "Al-Fâtiha et le Juz 'Amma, mot à mot" },
            { icon: '🧠', title: 'Quiz illimités', desc: 'Tous niveaux, toutes catégories' },
            { icon: '🎵', title: 'Blind test complet', desc: '114 sourates à reconnaître' },
            { icon: '📅', title: 'Nouveau contenu', desc: 'Ajouté régulièrement incha\'Allah' },
          ].map((item) => (
            <div key={item.title} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(200,167,39,0.15)', borderRadius: 14, padding: '14px 16px', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <span style={{ fontSize: 22, flexShrink: 0 }}>{item.icon}</span>
              <div>
                <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 13, fontWeight: 700, color: '#fff', marginBottom: 2 }}>{item.title}</div>
                <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>{item.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Ce que l'abonnement change concrètement, avant d'annoncer le prix */}
        <div style={{ marginBottom: 32 }}>
          <ProWhyGrid />
        </div>

        <div style={{ maxWidth: 420, margin: '0 auto 18px' }}><PromoCountdown /></div>
        {/* Price anchor */}
        <div className="soft-paywall-price-row" style={{ marginBottom: 10, display:'flex', alignItems:'baseline', justifyContent:'center', flexWrap:'wrap', gap:6 }}>
          <span className="price-strike-new" style={{ fontFamily: 'Playfair Display, serif', fontSize: 38, fontWeight: 900, color: '#c8a727' }}>{PRO_ANNUAL}</span>
          <span className="price-strike-label" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 14, color: 'rgba(255,255,255,0.4)' }}>/an</span>
          <span className="price-strike-label" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 12, color: 'rgba(255,255,255,0.35)', flexBasis:'100%', textAlign:'center' }}>soit {PRO_EQ_MONTH}/mois — {PRO_PER_DAY} par jour</span>
        </div>
        <div style={{ marginBottom: 24 }}>
          <ProSavings />
        </div>

        {/* CTA buttons */}
        <div className="soft-paywall-btns" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
          <button onClick={() => openQuickCheckout()} style={{
            background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
            border: 'none', color: '#fff', padding: '18px 44px', borderRadius: 14,
            fontSize: 16.5, fontWeight: 800, cursor: 'pointer',
            boxShadow: '0 6px 32px rgba(200,167,39,0.45)',
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            width: 'auto', maxWidth: '100%', whiteSpace: 'nowrap',
            margin: '0 auto',
            transition: 'all 0.2s',
            letterSpacing: '0.02em'
          }}
          onMouseEnter={(e) => {e.currentTarget.style.boxShadow='0 8px 40px rgba(200,167,39,0.65)';e.currentTarget.style.transform='translateY(-2px)';}}
          onMouseLeave={(e) => {e.currentTarget.style.boxShadow='0 6px 32px rgba(200,167,39,0.45)';e.currentTarget.style.transform='translateY(0)';}}>
            🔓 Débloquer l'accès — {PRO_ANNUAL}/an
          </button>
          <div style={{ background:'rgba(74,222,128,0.08)', border:'1px solid rgba(74,222,128,0.22)', borderRadius:10, padding:'8px 14px', display:'flex', alignItems:'center', justifyContent:'center', gap:6, flexWrap:'wrap' }}>
            <span style={{ color:'#4ade80', fontSize:14, flexShrink:0 }}>✓</span>

            <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, fontWeight:700, color:'rgba(255,255,255,0.72)' }}>{HM_REFUND_LONG}</span>
          </div>
          <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11, color:'rgba(255,255,255,0.25)', marginTop:8, textAlign:'center' }}>
            {PRO_PER_DAY} par jour — moins qu'un café par mois, pour un savoir qui te suit toute ta vie · 🔒 Paiement sécurisé
          </div>
        </div>
      </div>
    </section>);
}

/* ─── Start / Découverte Page ─── */
function StartPage({ navigate }) {
  const { openAuth, user, isPro, openQuickCheckout } = useAuth();
  const firstName = user && user.displayName ? user.displayName.split(' ')[0] : null;
  const [bottomVis, setBottomVis] = React.useState(false);
  const bottomRef = React.useRef(null);

  React.useEffect(function() {
    if (!bottomRef.current) return;
    var obs = new IntersectionObserver(function(entries) {
      if (entries[0].isIntersecting) { setBottomVis(true); obs.disconnect(); }
    }, { threshold: 0.15 });
    obs.observe(bottomRef.current);
    return function() { obs.disconnect(); };
  }, []);

  const ACTS = [
    {
      icon: '📖', tag: 'NOUVEAU', tagColor: '#c8a727', tagRgb: '200,167,39',
      title: 'Comprends le Coran',
      desc: 'Apprends le Coran mot à mot, verset par verset, avec audio et phonétique. Quelques dizaines de mots suffisent à saisir une grande partie du Coran — comprends enfin ce que tu récites dans ta prière.',
      free: [HM_TASTE ? 'Al-Fâtiha en entier' : 'Al-Fâtiha et Al-Ikhlâs en entier', 'Le verset du jour, chaque jour'],
      pro: ["Al-Fâtiha et tout le Juz 'Amma — 38 sourates, 571 versets", 'Nouvelles sourates régulièrement', 'Suivi de progression complet'],
      cta: '📖 Essayer Comprendre le Coran', page: 'comprendre',
    },
    {
      icon: '🎵', tag: 'POPULAIRE', tagColor: '#4ade80', tagRgb: '74,222,128',
      title: 'Blind Test Coran',
      desc: 'Reconnais les sourates à l\'oreille. Un format addictif qui grave les versets dans ta mémoire — sans effort, en jouant.',
      free: [HM_TASTE ? '2 manches pour goûter' : 'Une partie par jour', 'Les 3 niveaux, les 114 sourates', 'Score en temps réel'],
      pro: ['Parties illimitées', 'Enchaîne les niveaux sans attendre'],
      cta: '🎵 Essayer le Blind Test', page: 'blind-test',
    },
    {
      icon: '🧠', tag: 'ENRICHISSANT', tagColor: '#4ade80', tagRgb: '74,222,128',
      title: 'Quiz Islamiques',
      desc: '740 questions sur 8 thèmes — dont une catégorie Coran entière. Trois niveaux, et un mode Mélange qui ne repose jamais deux fois la même question.',
      free: [HM_TASTE ? '2 questions pour goûter' : 'Une partie par jour', 'Les 3 niveaux, les 8 thèmes', 'Score sauvegardé'],
      pro: ['Quiz illimités', '740 questions sans attendre le lendemain'],
      cta: '🧠 Essayer le Quiz', page: 'quiz',
    },
  ];

  return (
    <div style={{ minHeight:'100vh', background:'linear-gradient(160deg,#030e08 0%,#040f0a 60%,#071209 100%)', color:'#f0ede6', overflowX:'hidden' }}>
      <Navbar navigate={navigate} />

      {/* ── Ambient glows ── */}
      <div style={{ position:'fixed', inset:0, pointerEvents:'none', zIndex:0 }}>
        <div style={{ position:'absolute', top:'8%', left:'10%', width:500, height:500, background:'radial-gradient(circle,rgba(200,167,39,0.07) 0%,transparent 70%)', animation:'spGlowPulse 4s ease-in-out infinite' }} />
        <div style={{ position:'absolute', top:'40%', right:'5%', width:400, height:400, background:'radial-gradient(circle,rgba(74,222,128,0.05) 0%,transparent 70%)', animation:'spGlowPulse 5s ease-in-out infinite 1.5s' }} />
        <div style={{ position:'absolute', bottom:'15%', left:'20%', width:350, height:350, background:'radial-gradient(circle,rgba(167,139,250,0.05) 0%,transparent 70%)', animation:'spGlowPulse 6s ease-in-out infinite 3s' }} />
      </div>

      {/* ── Hero ── */}
      <div style={{ position:'relative', zIndex:1, textAlign:'center', padding:'clamp(90px,15vw,130px) 20px 64px' }}>

        {/* Badge */}
        <div className="sp-1" style={{ display:'inline-flex', alignItems:'center', gap:8, background:'rgba(200,167,39,0.09)', border:'1px solid rgba(200,167,39,0.25)', borderRadius:100, padding:'7px 20px', marginBottom:36 }}>
          <span style={{ width:6, height:6, borderRadius:'50%', background:'#c8a727', animation:'spGlowPulse 2s infinite', flexShrink:0, display:'inline-block' }} />
          <span style={{ fontSize:11.5, color:'rgba(200,167,39,0.9)', fontFamily:'Plus Jakarta Sans,sans-serif', fontWeight:700, letterSpacing:'0.1em', textTransform:'uppercase' }}>Plateforme islamique 100% francophone</span>
        </div>

        {/* Titre principal */}
        <div className="sp-2" style={{ maxWidth:780, margin:'0 auto 10px' }}>
          <h1 style={{ fontFamily:'Cinzel,serif', fontSize:'clamp(28px,5vw,60px)', color:'#f0ede6', fontWeight:700, lineHeight:1.15, margin:0 }}>
            Trois façons de renforcer<br />
            <span style={{ position:'relative', display:'inline-block' }}>
              <span style={{ color:'#c8a727' }}>ta foi.</span>
              {/* Underline animée */}
              <span style={{ position:'absolute', bottom:-4, left:0, height:2, background:'linear-gradient(90deg,#c8a727,#e6c84a)', borderRadius:2, animation:'spLineGrow 0.9s cubic-bezier(0.16,1,0.3,1) 0.8s both', width:'100%' }} />
            </span>
          </h1>
        </div>

        {/* Sous-titre — adapté selon état user */}
        {user && isPro ? (
          <p className="sp-3" style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:'clamp(15px,1.8vw,18px)', color:'rgba(240,237,230,0.48)', maxWidth:520, margin:'22px auto 40px', lineHeight:1.8 }}>
            {firstName ? <><strong style={{color:'rgba(200,167,39,0.8)'}}>{firstName}</strong>, </> : ''}<strong style={{color:'rgba(240,237,230,0.7)'}}>accès complet débloqué.</strong> Quiz, Blind Test et Studio t'attendent — sans limite.
          </p>
        ) : user && !isPro ? (
          <p className="sp-3" style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:'clamp(15px,1.8vw,18px)', color:'rgba(240,237,230,0.48)', maxWidth:540, margin:'22px auto 40px', lineHeight:1.8 }}>
            {firstName ? <>Content de te revoir <strong style={{color:'rgba(200,167,39,0.8)'}}>{firstName}</strong> 👋</> : 'Content de te revoir 👋'} <strong style={{color:'rgba(240,237,230,0.7)'}}>On continue à apprendre ?</strong> Choisis une activité et lance-toi.
          </p>
        ) : (
          <p className="sp-3" style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:'clamp(15px,1.8vw,18px)', color:'rgba(240,237,230,0.48)', maxWidth:520, margin:'22px auto 40px', lineHeight:1.8 }}>
            Comprendre le Coran · Blind Test · Quiz — <strong style={{ color:'rgba(240,237,230,0.7)', fontWeight:600 }}>tout est gratuit pour commencer.</strong>
          </p>
        )}

        {/* CTA — jouer d'abord (gratuit + inscrit non-Pro), upsell discret ensuite */}
        {!isPro ? (
          <div className="sp-4" style={{ display:'flex', flexDirection:'column', gap:12, width:'100%', maxWidth:460, margin:'0 auto' }}>
            <button onClick={function(){ navigate('blind-test'); }}
              style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border:'none', color: '#fff', padding:'17px 24px', borderRadius:14, fontSize:16, fontWeight:800, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', boxShadow:'0 6px 28px rgba(200,167,39,0.42)', transition:'all 0.2s', letterSpacing:'-0.1px', width:'100%' }}
              onMouseEnter={function(e){ e.currentTarget.style.transform='scale(1.03)'; e.currentTarget.style.boxShadow='0 8px 36px rgba(200,167,39,0.6)'; }}
              onMouseLeave={function(e){ e.currentTarget.style.transform='scale(1)'; e.currentTarget.style.boxShadow='0 6px 28px rgba(200,167,39,0.42)'; }}>
              🎵 Jouer au Blind Test
            </button>
            <div style={{ display:'flex', gap:12 }}>
              <button onClick={function(){ navigate('quiz'); }}
                style={{ flex:1, background:'rgba(255,255,255,0.05)', border:'1.5px solid rgba(74,222,128,0.3)', color:'#fff', padding:'15px 16px', borderRadius:13, fontSize:15, fontWeight:700, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', transition:'all 0.2s' }}
                onMouseEnter={function(e){ e.currentTarget.style.background='rgba(74,222,128,0.12)'; }}
                onMouseLeave={function(e){ e.currentTarget.style.background='rgba(255,255,255,0.05)'; }}>
                🧠 Quiz
              </button>
            </div>
            {user ? (
              <>
                <p style={{ marginTop:4, fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, color:'rgba(240,237,230,0.4)', textAlign:'center', lineHeight:1.6 }}>
                  Niveau Débutant gratuit · rejoue autant que tu veux 🎯
                </p>
                {/* upsell discret — sous les boutons, jamais en barrage */}
                <div onClick={function(){ openQuickCheckout(); }} style={{ cursor:'pointer', background:'rgba(200,167,39,0.07)', border:'1px solid rgba(200,167,39,0.22)', borderRadius:12, padding:'12px 16px', display:'flex', alignItems:'center', justifyContent:'center', gap:8, marginTop:2 }}>
                  <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, color:'rgba(240,237,230,0.6)' }}>
                    🔓 Tous les niveaux, 114 sourates & le Juz 'Amma — <strong style={{ color:'#e6c84a' }}>{PRO_ANNUAL}/an</strong> →
                  </span>
                </div>
              </>
            ) : (
              <>
                <p style={{ marginTop:4, fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, color:'rgba(240,237,230,0.4)', textAlign:'center', lineHeight:1.6 }}>
                  {HM_TASTE ? 'Compte gratuit · sans carte · Al-Fâtiha offerte' : '100% gratuit · sans carte · 1 partie offerte chaque jour'}
                </p>
                <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, color:'rgba(240,237,230,0.3)', textAlign:'center' }}>
                  Déjà un compte ? <span onClick={openAuth} style={{ color:'#c8a727', cursor:'pointer', textDecoration:'underline' }}>Se connecter</span>
                </p>
              </>
            )}
          </div>
        ) : null}
      </div>

      {/* ── Séparateur titre section ── */}
      <div style={{ position:'relative', zIndex:1, textAlign:'center', marginBottom:8 }}>
        <p style={{ fontFamily:'Cinzel,serif', fontSize:10.5, color:'rgba(200,167,39,0.45)', letterSpacing:'0.18em', textTransform:'uppercase' }}>◆ Les activités</p>
      </div>

      {/* ── Activity cards ── */}
      <div style={{ position:'relative', zIndex:1, maxWidth:1140, margin:'0 auto', padding:'16px 20px 88px', display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))', gap:26 }}>
        {ACTS.map(function(act, idx) {
          return (
            <div key={act.title} className={'sp-card sp-card-'+idx} style={{ background:'linear-gradient(160deg,rgba(255,255,255,0.025) 0%,rgba(255,255,255,0.01) 100%)', border:'1px solid rgba('+act.tagRgb+',0.2)', borderRadius:24, padding:'34px 28px', display:'flex', flexDirection:'column', position:'relative', overflow:'hidden', boxShadow:'0 4px 32px rgba(0,0,0,0.4)' }}>

              {/* Ambient glow coin */}
              <div style={{ position:'absolute', top:-50, right:-50, width:160, height:160, background:'radial-gradient(circle,rgba('+act.tagRgb+',0.12) 0%,transparent 70%)', pointerEvents:'none', animation:'spGlowPulse '+(3+idx)+'s ease-in-out infinite' }} />
              {/* Bottom glow */}
              <div style={{ position:'absolute', bottom:-30, left:-30, width:100, height:100, background:'radial-gradient(circle,rgba('+act.tagRgb+',0.07) 0%,transparent 70%)', pointerEvents:'none' }} />

              {/* Tag */}
              {act.tag && <span style={{ display:'inline-block', fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:10, fontWeight:800, letterSpacing:'0.13em', color:act.tagColor, background:'rgba('+act.tagRgb+',0.1)', border:'1px solid rgba('+act.tagRgb+',0.25)', borderRadius:6, padding:'3px 10px', marginBottom:22, alignSelf:'flex-start' }}>{act.tag}</span>}

              {/* Icon */}
              <div style={{ fontSize:38, marginBottom:14, lineHeight:1 }}>{act.icon}</div>

              {/* Title */}
              <h2 style={{ fontFamily:'Cinzel,serif', fontSize:20, color:'#f0ede6', marginBottom:12, fontWeight:600, lineHeight:1.3 }}>{act.title}</h2>

              {/* Desc */}
              <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13.5, color:'rgba(240,237,230,0.48)', lineHeight:1.8, marginBottom:28, flexGrow:1 }}>{act.desc}</p>

              {/* Pro block (Pro users only) */}
              {isPro ? (
                <div style={{ background:'rgba('+act.tagRgb+',0.07)', border:'1px solid rgba('+act.tagRgb+',0.22)', borderRadius:12, padding:'16px 18px', marginBottom:24 }}>
                  <div style={{ marginBottom:12 }}>
                    <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:10, fontWeight:800, color:act.tagColor, letterSpacing:'0.12em', textTransform:'uppercase' }}>✦ Ton abonnement Pro — accès complet</span>
                  </div>
                  {act.pro.map(function(p) {
                    return (
                      <div key={p} style={{ display:'flex', alignItems:'center', gap:9, marginBottom:8 }}>
                        <span style={{ color:act.tagColor, fontSize:12, flexShrink:0, fontWeight:700 }}>✦</span>
                        <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, color:'rgba(240,237,230,0.82)' }}>{p}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Free block */}
                  <div style={{ background:'rgba(255,255,255,0.03)', borderRadius:12, padding:'16px 18px', marginBottom:16 }}>
                    <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:10, fontWeight:800, color:'rgba(240,237,230,0.25)', letterSpacing:'0.12em', textTransform:'uppercase', marginBottom:12 }}>GRATUIT — dès l'inscription</div>
                    {act.free.map(function(f) {
                      return (
                        <div key={f} style={{ display:'flex', alignItems:'center', gap:9, marginBottom:8 }}>
                          <span style={{ color:'#4ade80', fontSize:12, flexShrink:0, fontWeight:700 }}>✓</span>
                          <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, color:'rgba(240,237,230,0.55)' }}>{f}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Pro block */}
                  <div style={{ background:'rgba('+act.tagRgb+',0.05)', border:'1px solid rgba('+act.tagRgb+',0.15)', borderRadius:12, padding:'16px 18px', marginBottom:24 }}>
                    <div style={{ marginBottom:12, display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                      <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:10, fontWeight:800, color:act.tagColor, letterSpacing:'0.12em', textTransform:'uppercase' }}>✦ PRO — {PRO_ANNUAL}/an</span>
                      
                    </div>
                    {act.pro.map(function(p) {
                      return (
                        <div key={p} style={{ display:'flex', alignItems:'center', gap:9, marginBottom:8 }}>
                          <span style={{ color:act.tagColor, fontSize:12, flexShrink:0, fontWeight:700 }}>✦</span>
                          <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, color:'rgba(240,237,230,0.72)' }}>{p}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* CTA */}
              <button onClick={function(){ navigate(act.page); }}
                style={{ background:'rgba('+act.tagRgb+',0.1)', border:'1.5px solid rgba('+act.tagRgb+',0.32)', color:act.tagColor, padding:'14px', borderRadius:12, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', width:'100%', transition:'all 0.2s', letterSpacing:'-0.1px' }}
                onMouseEnter={function(e){ e.currentTarget.style.background='rgba('+act.tagRgb+',0.22)'; e.currentTarget.style.transform='scale(1.02)'; }}
                onMouseLeave={function(e){ e.currentTarget.style.background='rgba('+act.tagRgb+',0.1)'; e.currentTarget.style.transform='scale(1)'; }}>
                {isPro ? '✦ Commencer →' : act.cta + ' →'}
              </button>
            </div>
          );
        })}
      </div>

      {/* ── Section bas — Tout débloquer ── */}
      <div ref={bottomRef} style={{ position:'relative', zIndex:1, background:'linear-gradient(180deg,rgba(200,167,39,0.05) 0%,rgba(200,167,39,0.02) 100%)', borderTop:'1px solid rgba(200,167,39,0.12)', padding:'80px 24px 90px', textAlign:'center' }}>
        <div className={bottomVis ? 'sp-bottom' : ''} style={{ maxWidth:740, margin:'0 auto', opacity: bottomVis ? undefined : 0 }}>
          {isPro ? (
            <div style={{ marginBottom:48 }}>
              <p style={{ fontFamily:'Cinzel,serif', fontSize:11, color:'rgba(200,167,39,0.5)', letterSpacing:'0.18em', textTransform:'uppercase', marginBottom:18 }}>◆ Accès Pro actif</p>
              <h2 style={{ fontFamily:'Cinzel,serif', fontSize:'clamp(22px,4vw,40px)', color:'#f0ede6', marginBottom:16, lineHeight:1.2 }}>
                Tout est débloqué.<br />
                <span style={{ color:'#c8a727' }}>Explore librement.</span>
              </h2>
              <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:16, color:'rgba(240,237,230,0.43)', lineHeight:1.8, maxWidth:420, margin:'0 auto' }}>
                Comprendre, Blind Test, Quiz — tout est à toi, sans limite.
              </p>
            </div>
          ) : (
            <>
              {/* Rappel : pourquoi apprendre sa religion ne peut pas attendre */}
              <p style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:'clamp(16px,2vw,19px)', fontStyle:'italic', color:'rgba(240,237,230,0.6)', maxWidth:520, margin:'0 auto 28px', lineHeight:1.7 }}>
                « La recherche du savoir est une obligation pour tout musulman. » — Chaque jour sans apprendre est un jour qui ne reviendra pas.
              </p>

              <p style={{ fontFamily:'Cinzel,serif', fontSize:11, color:'rgba(200,167,39,0.5)', letterSpacing:'0.18em', textTransform:'uppercase', marginBottom:18 }}>◆ Accès complet</p>
              <h2 style={{ fontFamily:'Cinzel,serif', fontSize:'clamp(24px,4.5vw,46px)', color:'#f0ede6', marginBottom:16, lineHeight:1.2 }}>
                Un abonnement.<br />
                <span style={{ color:'#c8a727' }}>Trois activités. Sans limite.</span>
              </h2>
              <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:16, color:'rgba(240,237,230,0.43)', lineHeight:1.8, maxWidth:460, margin:'0 auto 24px' }}>
                Comprends les sourates de ta prière, puis tout le Juz ‘Amma. {HM_SUPPORT}
              </p>

              {/* PRIX — gros, central, mis en valeur */}
              <div style={{ background:'linear-gradient(160deg,rgba(200,167,39,0.1) 0%,rgba(200,167,39,0.03) 100%)', border:'1.5px solid rgba(200,167,39,0.35)', borderRadius:24, padding:'36px 28px', maxWidth:480, margin:'0 auto 16px', boxShadow:'0 8px 50px rgba(200,167,39,0.12)' }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:10, flexWrap:'wrap' }}>
                  <span style={{ fontFamily:'Playfair Display,serif', fontSize:40, fontWeight:900, color:'#c8a727' }}>{PRO_ANNUAL}/an</span>
                </div>
                <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, color:'rgba(240,237,230,0.55)', marginTop:8, marginBottom:10, fontWeight:700 }}>
                  soit {PRO_EQ_MONTH}/mois — {PRO_PER_DAY} par jour
                </p>
                <ProSavings />
                <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13, color:'rgba(240,237,230,0.5)', marginTop:16, lineHeight:1.6 }}>
                  Moins cher qu'un kebab par mois — pour un savoir qui te suit toute ta vie.
                </p>
                <div style={{ display:'flex', flexWrap:'wrap', gap:10, justifyContent:'center', marginTop:18 }}>
                  {['✓ ' + PRO_TRIAL_DAYS + ' jours gratuits', '✓ ' + HM_REFUND_LONG, '✓ Sans publicité'].map(function(t) {
                    return (
                      <span key={t} style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, fontWeight:600, color:'#7bc99a', background:'rgba(74,222,128,0.08)', border:'1px solid rgba(74,222,128,0.25)', borderRadius:20, padding:'5px 12px' }}>{t}</span>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(155px,1fr))', gap:14, maxWidth:720, margin:'0 auto 52px' }}>
            {[['🎵','Blind Test illimité'],['🧠','Quiz tous niveaux'],['📖','Juz \'Amma complet mot à mot'],['📱','Mobile & tablette'],['🆕','Nouveautés régulières'],['🕌','Soutien communauté FR']].map(function(item,i) {
              return (
                <div key={item[1]} className="sp-feat" style={{ background:'rgba(200,167,39,0.05)', border:'1px solid rgba(200,167,39,0.14)', borderRadius:16, padding:'20px 12px', textAlign:'center', animation:'spCardIn 0.6s cubic-bezier(0.16,1,0.3,1) '+(bottomVis ? (0.05+i*0.08)+'s' : '9999s')+' both' }}>
                  <div style={{ fontSize:26, marginBottom:10 }}>{item[0]}</div>
                  <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, color:'rgba(240,237,230,0.62)', fontWeight:500, lineHeight:1.5 }}>{item[1]}</div>
                </div>
              );
            })}
          </div>

          {isPro ? (
            <button onClick={function(){ navigate('blind-test'); }}
              style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border:'none', color: '#fff', padding:'17px 56px', borderRadius:15, fontSize:16.5, fontWeight:800, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', boxShadow:'0 8px 36px rgba(200,167,39,0.45)', marginBottom:16, transition:'all 0.2s' }}
              onMouseEnter={function(e){ e.currentTarget.style.transform='scale(1.04)'; }}
              onMouseLeave={function(e){ e.currentTarget.style.transform='scale(1)'; }}>
              ✦ Commencer une activité →
            </button>
          ) : (
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
              <div style={{ display:'inline-flex', alignItems:'center', gap:7, background:'rgba(74,222,128,0.1)', border:'1px solid rgba(74,222,128,0.3)', borderRadius:30, padding:'6px 18px', marginBottom:18 }}>
                <span style={{ fontSize:13 }}>✓</span>
                <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, fontWeight:800, color:'#7bc99a', letterSpacing:'0.06em' }}>{HM_REFUND_LONG}</span>
              </div>
              <button onClick={function(){ openQuickCheckout(); }}
                style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border:'none', color: '#fff', padding:'20px 60px', borderRadius:16, fontSize:18, fontWeight:800, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', boxShadow:'0 10px 44px rgba(200,167,39,0.55)', marginBottom:14, transition:'all 0.2s', display:'inline-block', maxWidth:'100%' }}
                onMouseEnter={function(e){ e.currentTarget.style.transform='scale(1.04)'; e.currentTarget.style.boxShadow='0 12px 56px rgba(200,167,39,0.75)'; }}
                onMouseLeave={function(e){ e.currentTarget.style.transform='scale(1)'; e.currentTarget.style.boxShadow='0 10px 44px rgba(200,167,39,0.55)'; }}>
                {user ? '🔓 Débloquer l\'accès complet →' : 'Accéder à l\'offre →'}
              </button>
              <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12.5, color:'rgba(240,237,230,0.35)', margin:'0 0 4px' }}>
                {PRO_TRIAL_DAYS} jours gratuits, puis {PRO_ANNUAL}/an.
              </p>
            </div>
          )}
          <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, color:'rgba(240,237,230,0.2)' }}>
            {isPro ? 'Accès illimité · Comprendre · Quiz · Blind Test' : user ? 'Moins d\'un café par mois' : 'Sans carte bancaire pour démarrer · 100% en français'}
          </p>
        </div>
      </div>

      <Footer navigate={navigate} />
    </div>
  );
}

/* ─── Footer ─── */
function Footer({ navigate }) {
  navigate = navigate || function(){};
  const socials = [
  { name: 'TikTok', icon:
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.28 6.28 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.78a4.85 4.85 0 01-1.01-.09z" />
      </svg>
  },
  { name: 'Instagram', icon:
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
  },
  { name: 'YouTube', icon:
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
  }];


  return (
    <footer style={{
      background: 'linear-gradient(180deg, rgba(3,17,10,0) 0%, rgba(4,22,13,0.9) 100%)',
      padding: '56px 24px 32px',
      color: 'rgba(255,255,255,0.7)'
    }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: 40,
          justifyContent: 'space-between', marginBottom: 48
        }}>
          {/* Brand */}
          <div>
            <div style={{ marginBottom: 16 }}>
              <CrescentLogo size={140} />
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.7, maxWidth: 260 }}>
              La plateforme islamique francophone pour apprendre, jouer et progresser dans ta foi.
            </p>
            <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
              {socials.map((s) =>
              <a key={s.name} href="#" style={{
                width: 38, height: 38, borderRadius: 10,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'rgba(255,255,255,0.7)',
                textDecoration: 'none',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {e.currentTarget.style.background = 'rgba(200,167,39,0.2)';e.currentTarget.style.color = '#c8a727';e.currentTarget.style.borderColor = 'rgba(200,167,39,0.4)';}}
              onMouseLeave={(e) => {e.currentTarget.style.background = 'rgba(255,255,255,0.08)';e.currentTarget.style.color = 'rgba(255,255,255,0.7)';e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)';}}>
                  {s.icon}
                </a>
              )}
            </div>
          </div>

          {/* Links */}
          <div style={{ display: 'flex', gap: 48, flexWrap: 'wrap' }}>
            <div>
              <p style={{ color: '#fff', fontWeight: 700, fontSize: 13, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Contenu</p>
              {['Comprendre le Coran', 'Blind test Coran', 'Quiz islamiques', 'Studio vidéo'].map((l) =>
              <a key={l} href="#" style={{ display: 'block', color: 'rgba(255,255,255,0.55)', textDecoration: 'none', fontSize: 14, marginBottom: 10, transition: 'color 0.2s' }}
              onMouseEnter={(e) => e.target.style.color = '#c8a727'}
              onMouseLeave={(e) => e.target.style.color = 'rgba(255,255,255,0.55)'}>{l}</a>
              )}
            </div>
            <div>
              <p style={{ color: '#fff', fontWeight: 700, fontSize: 13, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Légal</p>
              {[
                { label:'Mentions légales',            page:'mentions-legales' },
                { label:'Politique de confidentialité', page:'confidentialite' },
                { label:'CGV',                          page:'cgu' },
                { label:'Contact',                      page:null, href:'mailto:contact.heritagemusulman@gmail.com' },
              ].map(function(l) {
                return (
                  <a key={l.label}
                    href={l.href || '#'}
                    onClick={l.page ? function(e){ e.preventDefault(); navigate(l.page); window.scrollTo(0,0); } : undefined}
                    style={{ display:'block', color:'rgba(255,255,255,0.55)', textDecoration:'none', fontSize:14, marginBottom:10, transition:'color 0.2s', cursor:'pointer' }}
                    onMouseEnter={function(e){ e.target.style.color='#c8a727'; }}
                    onMouseLeave={function(e){ e.target.style.color='rgba(255,255,255,0.55)'; }}>
                    {l.label}
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        <div style={{
          borderTop: '1px solid rgba(255,255,255,0.08)',
          paddingTop: 24,
          display: 'flex', flexWrap: 'wrap', gap: 16,
          justifyContent: 'space-between', alignItems: 'center'
        }}>
          <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>
            © 2026 Héritage Musulman. Tous droits réservés.
          </p>
          <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>
            Fait avec <span style={{ color: '#c8a727' }}>✦</span> pour la communauté francophone
          </p>
        </div>
      </div>
    </footer>);

}

/* ─── Blind Test Page ─── */
const SURAHS = [
{ n: 1, ar: 'الفاتحة', fr: 'Al-Fatiha', a: 7 }, { n: 2, ar: 'البقرة', fr: 'Al-Baqara', a: 286 }, { n: 3, ar: 'آل عمران', fr: 'Al-Imran', a: 200 },
{ n: 4, ar: 'النساء', fr: 'An-Nisa', a: 176 }, { n: 5, ar: 'المائدة', fr: 'Al-Maida', a: 120 }, { n: 6, ar: 'الأنعام', fr: 'Al-Anam', a: 165 },
{ n: 7, ar: 'الأعراف', fr: 'Al-Araf', a: 206 }, { n: 8, ar: 'الأنفال', fr: 'Al-Anfal', a: 75 }, { n: 9, ar: 'التوبة', fr: 'At-Tawba', a: 129 },
{ n: 10, ar: 'يونس', fr: 'Yunus', a: 109 }, { n: 11, ar: 'هود', fr: 'Hud', a: 123 }, { n: 12, ar: 'يوسف', fr: 'Yusuf', a: 111 },
{ n: 13, ar: 'الرعد', fr: 'Ar-Rad', a: 43 }, { n: 14, ar: 'إبراهيم', fr: 'Ibrahim', a: 52 }, { n: 15, ar: 'الحجر', fr: 'Al-Hijr', a: 99 },
{ n: 16, ar: 'النحل', fr: 'An-Nahl', a: 128 }, { n: 17, ar: 'الإسراء', fr: 'Al-Isra', a: 111 }, { n: 18, ar: 'الكهف', fr: 'Al-Kahf', a: 110 },
{ n: 19, ar: 'مريم', fr: 'Maryam', a: 98 }, { n: 20, ar: 'طه', fr: 'Ta-Ha', a: 135 }, { n: 21, ar: 'الأنبياء', fr: 'Al-Anbiya', a: 112 },
{ n: 22, ar: 'الحج', fr: 'Al-Hajj', a: 78 }, { n: 23, ar: 'المؤمنون', fr: 'Al-Muminun', a: 118 }, { n: 24, ar: 'النور', fr: 'An-Nur', a: 64 },
{ n: 25, ar: 'الفرقان', fr: 'Al-Furqan', a: 77 }, { n: 26, ar: 'الشعراء', fr: 'Ash-Shuara', a: 227 }, { n: 27, ar: 'النمل', fr: 'An-Naml', a: 93 },
{ n: 28, ar: 'القصص', fr: 'Al-Qasas', a: 88 }, { n: 29, ar: 'العنكبوت', fr: 'Al-Ankabut', a: 69 }, { n: 30, ar: 'الروم', fr: 'Ar-Rum', a: 60 },
{ n: 31, ar: 'لقمان', fr: 'Luqman', a: 34 }, { n: 32, ar: 'السجدة', fr: 'As-Sajda', a: 30 }, { n: 33, ar: 'الأحزاب', fr: 'Al-Ahzab', a: 73 },
{ n: 34, ar: 'سبأ', fr: 'Saba', a: 54 }, { n: 35, ar: 'فاطر', fr: 'Fatir', a: 45 }, { n: 36, ar: 'يس', fr: 'Ya-Sin', a: 83 },
{ n: 37, ar: 'الصافات', fr: 'As-Saffat', a: 182 }, { n: 38, ar: 'ص', fr: 'Sad', a: 88 }, { n: 39, ar: 'الزمر', fr: 'Az-Zumar', a: 75 },
{ n: 40, ar: 'غافر', fr: 'Ghafir', a: 85 }, { n: 41, ar: 'فصلت', fr: 'Fussilat', a: 54 }, { n: 42, ar: 'الشورى', fr: 'Ash-Shura', a: 53 },
{ n: 43, ar: 'الزخرف', fr: 'Az-Zukhruf', a: 89 }, { n: 44, ar: 'الدخان', fr: 'Ad-Dukhan', a: 59 }, { n: 45, ar: 'الجاثية', fr: 'Al-Jathiya', a: 37 },
{ n: 46, ar: 'الأحقاف', fr: 'Al-Ahqaf', a: 35 }, { n: 47, ar: 'محمد', fr: 'Muhammad', a: 38 }, { n: 48, ar: 'الفتح', fr: 'Al-Fath', a: 29 },
{ n: 49, ar: 'الحجرات', fr: 'Al-Hujurat', a: 18 }, { n: 50, ar: 'ق', fr: 'Qaf', a: 45 }, { n: 51, ar: 'الذاريات', fr: 'Adh-Dhariyat', a: 60 },
{ n: 52, ar: 'الطور', fr: 'At-Tur', a: 49 }, { n: 53, ar: 'النجم', fr: 'An-Najm', a: 62 }, { n: 54, ar: 'القمر', fr: 'Al-Qamar', a: 55 },
{ n: 55, ar: 'الرحمن', fr: 'Ar-Rahman', a: 78 }, { n: 56, ar: 'الواقعة', fr: 'Al-Waqia', a: 96 }, { n: 57, ar: 'الحديد', fr: 'Al-Hadid', a: 29 },
{ n: 58, ar: 'المجادلة', fr: 'Al-Mujadila', a: 22 }, { n: 59, ar: 'الحشر', fr: 'Al-Hashr', a: 24 }, { n: 60, ar: 'الممتحنة', fr: 'Al-Mumtahana', a: 13 },
{ n: 61, ar: 'الصف', fr: 'As-Saff', a: 14 }, { n: 62, ar: 'الجمعة', fr: 'Al-Jumua', a: 11 }, { n: 63, ar: 'المنافقون', fr: 'Al-Munafiqun', a: 11 },
{ n: 64, ar: 'التغابن', fr: 'At-Taghabun', a: 18 }, { n: 65, ar: 'الطلاق', fr: 'At-Talaq', a: 12 }, { n: 66, ar: 'التحريم', fr: 'At-Tahrim', a: 12 },
{ n: 67, ar: 'الملك', fr: 'Al-Mulk', a: 30 }, { n: 68, ar: 'القلم', fr: 'Al-Qalam', a: 52 }, { n: 69, ar: 'الحاقة', fr: 'Al-Haqqa', a: 52 },
{ n: 70, ar: 'المعارج', fr: 'Al-Maarij', a: 44 }, { n: 71, ar: 'نوح', fr: 'Nuh', a: 28 }, { n: 72, ar: 'الجن', fr: 'Al-Jinn', a: 28 },
{ n: 73, ar: 'المزمل', fr: 'Al-Muzzammil', a: 20 }, { n: 74, ar: 'المدثر', fr: 'Al-Muddaththir', a: 56 }, { n: 75, ar: 'القيامة', fr: 'Al-Qiyama', a: 40 },
{ n: 76, ar: 'الإنسان', fr: 'Al-Insan', a: 31 }, { n: 77, ar: 'المرسلات', fr: 'Al-Mursalat', a: 50 }, { n: 78, ar: 'النبأ', fr: 'An-Naba', a: 40 },
{ n: 79, ar: 'النازعات', fr: 'An-Naziat', a: 46 }, { n: 80, ar: 'عبس', fr: 'Abasa', a: 42 }, { n: 81, ar: 'التكوير', fr: 'At-Takwir', a: 29 },
{ n: 82, ar: 'الانفطار', fr: 'Al-Infitar', a: 19 }, { n: 83, ar: 'المطففين', fr: 'Al-Mutaffifin', a: 36 }, { n: 84, ar: 'الانشقاق', fr: 'Al-Inshiqaq', a: 25 },
{ n: 85, ar: 'البروج', fr: 'Al-Buruj', a: 22 }, { n: 86, ar: 'الطارق', fr: 'At-Tariq', a: 17 }, { n: 87, ar: 'الأعلى', fr: 'Al-Ala', a: 19 },
{ n: 88, ar: 'الغاشية', fr: 'Al-Ghashiya', a: 26 }, { n: 89, ar: 'الفجر', fr: 'Al-Fajr', a: 30 }, { n: 90, ar: 'البلد', fr: 'Al-Balad', a: 20 },
{ n: 91, ar: 'الشمس', fr: 'Ash-Shams', a: 15 }, { n: 92, ar: 'الليل', fr: 'Al-Layl', a: 21 }, { n: 93, ar: 'الضحى', fr: 'Ad-Duha', a: 11 },
{ n: 94, ar: 'الشرح', fr: 'Ash-Sharh', a: 8 }, { n: 95, ar: 'التين', fr: 'At-Tin', a: 8 }, { n: 96, ar: 'العلق', fr: 'Al-Alaq', a: 19 },
{ n: 97, ar: 'القدر', fr: 'Al-Qadr', a: 5 }, { n: 98, ar: 'البينة', fr: 'Al-Bayyina', a: 8 }, { n: 99, ar: 'الزلزلة', fr: 'Az-Zalzala', a: 8 },
{ n: 100, ar: 'العاديات', fr: 'Al-Adiyat', a: 11 }, { n: 101, ar: 'القارعة', fr: 'Al-Qaria', a: 11 }, { n: 102, ar: 'التكاثر', fr: 'At-Takathur', a: 8 },
{ n: 103, ar: 'العصر', fr: 'Al-Asr', a: 3 }, { n: 104, ar: 'الهمزة', fr: 'Al-Humaza', a: 9 }, { n: 105, ar: 'الفيل', fr: 'Al-Fil', a: 5 },
{ n: 106, ar: 'قريش', fr: 'Quraysh', a: 4 }, { n: 107, ar: 'الماعون', fr: 'Al-Maun', a: 7 }, { n: 108, ar: 'الكوثر', fr: 'Al-Kawthar', a: 3 },
{ n: 109, ar: 'الكافرون', fr: 'Al-Kafirun', a: 6 }, { n: 110, ar: 'النصر', fr: 'An-Nasr', a: 3 }, { n: 111, ar: 'المسد', fr: 'Al-Masad', a: 5 },
{ n: 112, ar: 'الإخلاص', fr: 'Al-Ikhlas', a: 4 }, { n: 113, ar: 'الفلق', fr: 'Al-Falaq', a: 5 }, { n: 114, ar: 'الناس', fr: 'An-Nas', a: 6 }];


const RECITERS = [
{ id: 'Alafasy_128kbps', name: 'Mishary Alafasy' },
{ id: 'Abdurrahmaan_As-Sudais_192kbps', name: 'Abdurrahman As-Sudais' },
{ id: 'Saood_ash-Shuraym_128kbps', name: 'Saoud Ash-Shuraym' },
{ id: 'Yasser_Ad-Dussary_128kbps', name: 'Yasser Al Dossari' },
{ id: 'Abdul_Basit_Murattal_192kbps', name: 'Abdul Basit' },
{ id: 'Husary_128kbps', name: 'Mahmoud Al-Husary' },
{ id: 'Nasser_Alqatami_128kbps', name: 'Nasser Al-Qatami' },
{ id: 'MaherAlMuaiqly128kbps', name: 'Maher Al-Muaiqly' }];


function rnd(min, max) {return Math.floor(Math.random() * (max - min + 1)) + min;}
function pad3(n) {return String(n).padStart(3, '0');}

const DEBUTANT_NBS = new Set([1, 94, 97, 102, 103, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]);
const DIFF_POOLS = {
  debutant: SURAHS.filter((s) => DEBUTANT_NBS.has(s.n)), // 15 sourates choisies
  amateur: SURAHS.filter((s) => s.n >= 36), // 79 sourates
  avance: SURAHS // toutes
};

function BlindTestPage({ navigate }) {
  const { user, isPro, legacy, trialing } = useAuth();
  const [state, setState] = React.useState('idle');
  const [difficulty, setDifficulty] = React.useState(null);
  const [question, setQuestion] = React.useState(null);
  const [chosen, setChosen] = React.useState(null);
  const [score, setScore] = React.useState({ ok: 0, total: 0 });
  const [streak, setStreak] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [verseText, setVerseText] = React.useState(null);
  const [reciterId, setReciterId] = React.useState(null);
  const [sessionCount, setSessionCount] = React.useState(0); // questions répondues
  const [sessionOk, setSessionOk] = React.useState(0); // bonnes réponses session
  // Chaque manche : l'écran remonte quand le verset arrive, puis descend vers
  // « Suivant » dès qu'on a répondu (24/11/2026, comme les quiz).
  const btNextRef = React.useRef(null);
  React.useEffect(function () { if (question) { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {} } }, [question]);
  React.useEffect(function () {
    if (state !== 'answered') return;
    const t = setTimeout(function () { if (btNextRef.current) { try { btNextRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} } }, 160);
    return function () { clearTimeout(t); };
  }, [state]);
  const [showProGate, setShowProGate] = React.useState(false);
  const [showGuestGate, setShowGuestGate] = React.useState(false);
  // App : inscrit depuis l'écran « compte » après sa manche d'essai, on enchaîne
  // directement sur la manche suivante.
  const gateAuthRef = React.useRef(false);
  React.useEffect(function () {
    if (user && gateAuthRef.current) { gateAuthRef.current = false; setShowGuestGate(false); goNextOrBilan(); }
  }, [user]);
  const audioRef = React.useRef(null);

  /* Une partie par jour pour qui ne paie pas — mais sur les 114 sourates et les
     trois niveaux. Les comptes d'avant la refonte gardent leur Débutant
     illimité : c'est ce qu'ils avaient, on ne le leur reprend pas. */
  const btLegacyFree = legacy && difficulty === 'debutant';
  const btQuotaSpent = !isPro && !btLegacyFree && (HM_TASTE ? hmTasteOver('bt') : hmQuotaUsed('blindtest') >= 1);

  const SESSION_SIZE = 10;
  const NEXT_DIFF = { debutant: 'amateur', amateur: 'avance', avance: null };

  React.useEffect(() => () => {if (audioRef.current) audioRef.current.pause();}, []);

  function buildQuestion(diff, fallbackId) {
    const pool = DIFF_POOLS[diff];
    const surahIdx = rnd(0, pool.length - 1);
    const surah = pool[surahIdx];
    const ayah = rnd(1, surah.a);
    const effectiveId = fallbackId !== undefined ? fallbackId : reciterId;
    const reciter = effectiveId ? RECITERS.find((r) => r.id === effectiveId) : RECITERS[rnd(0, RECITERS.length - 1)];

    const wrongSet = new Set([surah.n]);
    while (wrongSet.size < 3) wrongSet.add(pool[rnd(0, pool.length - 1)].n);
    const choices = [...wrongSet].
    filter((n) => n !== surah.n).slice(0, 2).
    map((n) => SURAHS.find((s) => s.n === n)).
    concat(surah).
    sort(() => Math.random() - 0.5);

    const url = `https://everyayah.com/data/${reciter.id}/${pad3(surah.n)}${pad3(ayah)}.mp3`;
    return { surah, ayah, reciter, choices, url };
  }

  async function fetchVerse(surahN, ayahN) {
    try {
      const res = await fetch(`https://api.alquran.cloud/v1/ayah/${surahN}:${ayahN}/editions/quran-simple,fr.hamidullah`);
      const data = await res.json();
      if (data.code === 200) {
        setVerseText({ ar: data.data[0].text, fr: data.data[1].text });
      }
    } catch (e) {/* silently fail */}
  }

  function launch(retry) {
    const retryCount = retry || 0;
    if (audioRef.current) {audioRef.current.pause();audioRef.current = null;}
    // After 3 failures, fall back to Alafasy (always available) to avoid infinite loop
    const fallback = retryCount >= 3 ? 'Alafasy_128kbps' : undefined;
    const q = buildQuestion(difficulty, fallback);
    setQuestion(q);
    setChosen(null);
    setVerseText(null);
    setState('loading');
    setIsPlaying(false);
    fetchVerse(q.surah.n, q.ayah);

    const audio = new Audio(q.url);
    audioRef.current = audio;
    audio.oncanplay = () => {setState('playing');audio.play();setIsPlaying(true);};
    audio.onplay = () => setIsPlaying(true);
    audio.onpause = () => setIsPlaying(false);
    audio.onended = () => setIsPlaying(false);
    audio.onerror = () => launch(retryCount + 1);
    audio.load();
  }

  function togglePlay() {
    if (!audioRef.current) return;
    if (isPlaying) {audioRef.current.pause();} else
    {audioRef.current.play();}
  }

  function answer(choice) {
    if (state !== 'playing') return;
    if (!user) hmAppTrialTake('bt');
    if (HM_TASTE && !isPro && !btLegacyFree) hmTasteTake('bt');
    const correct = choice.n === question.surah.n;
    setChosen(choice.n);
    setState('answered');
    setScore((s) => ({ ok: s.ok + (correct ? 1 : 0), total: s.total + 1 }));
    setStreak((s) => correct ? s + 1 : 0);
    setSessionCount((c) => c + 1);
    setSessionOk((c) => c + (correct ? 1 : 0));
    if (audioRef.current) audioRef.current.pause();
  }

  function goNextOrBilan() {
    // Invité : une manche pour goûter, la suivante demande un compte.
    if (!user) {
      gateAuthRef.current = true;
      setShowGuestGate(true);
      return;
    }
    // Site : manches offertes jouées → le mur, en pleine partie.
    if (HM_TASTE && !isPro && !btLegacyFree && hmTasteOver('bt')) { setShowProGate(true); return; }
    // Session complète → on laisse vivre la victoire, puis upsell Pro au pic
    if (sessionCount + 1 >= SESSION_SIZE) {
      const finalOk = Math.min(sessionOk, SESSION_SIZE); // already updated by answer()
      if (user && difficulty) {
        const key = 'blindtest_score_' + difficulty;
        const prev = localStorage.getItem(key);
        const prevData = prev ? JSON.parse(prev) : null;
        if (!prevData || finalOk > prevData.correct) {
          localStorage.setItem(key, JSON.stringify({ correct: finalOk, total: SESSION_SIZE }));
          hmSyncScore(key, { correct: finalOk, total: SESSION_SIZE });
        }
      }
      hmPlayedMark('bt');
      setState('bilan');
      // Upsell au moment fort : la partie finie, on propose Pro aux non-abonnés.
      // Plafonné à 1 fois par session de navigation — au-delà, l'utilisateur
      // ferme par réflexe et la relance ne convertit plus (cécité publicitaire).
      if (!isPro && hmCanShowProGate('blindtest')) {
        setTimeout(function () {
          setShowProGate(true);
          window.dispatchEvent(new CustomEvent('heritage:pro-popup'));
        }, 1600);
      }
    } else {
      launch();
    }
  }

  function continueLevel() {
    if (btQuotaSpent) { setShowProGate(true); return; }
    if (!isPro && !btLegacyFree) hmQuotaTake('blindtest');
    if (trialing && user) hmTrialRecord(user.uid, 'bt');
    setSessionCount(0);setSessionOk(0);
    setState('loading');
    launch();
  }

  function goNextLevel() {
    const next = NEXT_DIFF[difficulty];
    /* Le niveau suivant n'est jamais du Débutant : le régime hérité ne
       s'applique pas, la partie est décomptée. */
    if (!isPro && (HM_TASTE ? hmTasteOver('bt') : hmQuotaUsed('blindtest') >= 1)) { setShowProGate(true); return; }
    if (!isPro) hmQuotaTake('blindtest');
    if (trialing && user) hmTrialRecord(user.uid, 'bt');
    setDifficulty(next);
    setSessionCount(0);setSessionOk(0);
    setState('loading');
    if (audioRef.current) {audioRef.current.pause();audioRef.current = null;}
    const q = buildQuestion(next);
    setQuestion(q);setChosen(null);setVerseText(null);setIsPlaying(false);
    fetchVerse(q.surah.n, q.ayah);
    const audio = new Audio(q.url);
    audioRef.current = audio;
    audio.oncanplay = () => {setState('playing');audio.play();setIsPlaying(true);};
    audio.onplay = () => setIsPlaying(true);
    audio.onpause = () => setIsPlaying(false);
    audio.onended = () => setIsPlaying(false);
    audio.onerror = () => launch(1);
    audio.load();
  }

  const correct = chosen !== null && question && chosen === question.surah.n;

  const DIFF_LABELS = {
    debutant: { label: 'Débutant(e)', desc: 'Sourates courtes (Juz Amma)', color: '#4ade80' },
    amateur: { label: 'Amateur', desc: 'Sourates moyennes', color: '#c8a727' },
    avance: { label: 'Avancé(e)', desc: 'Tout le Coran', color: '#f87171' }
  };

  const scoreColor = sessionOk >= 8 ? '#4ade80' : sessionOk >= 5 ? '#e6c84a' : '#f87171';
  const diffColors = { debutant: '#4ade80', amateur: '#c8a727', avance: '#f87171' };
  const diffIcons  = { debutant: '🌱', amateur: '⭐', avance: '🔥' };
  const btStart = () => { if (!difficulty) return; if (btQuotaSpent) { setShowProGate(true); return; } if (!isPro && !btLegacyFree) hmQuotaTake('blindtest'); if (trialing && user) hmTrialRecord(user.uid, 'bt'); launch(); };

  return (
    <div className="fade-up" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: HM_APPUI ? '6px 18px 40px' : '90px 20px 80px', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>

      {showProGate && <ProGateModal reason={btQuotaSpent ? (HM_TASTE ? 'taste-blindtest' : 'quota-blindtest') : null} onClose={function(){ setShowProGate(false); }} navigate={navigate} />}
      {showGuestGate && <GuestGateModal context="blindtest" onClose={function(){ setShowGuestGate(false); }} />}

      {/* ── Bouton Retour ── */}
      {HM_APPUI ? (
        <div style={{ width: '100%', maxWidth: 560 }}><AppBack onClick={() => { if (audioRef.current) audioRef.current.pause(); navigate('home'); }} /></div>
      ) : (
      <button onClick={() => { if (audioRef.current) audioRef.current.pause(); navigate('home'); }} className="hm-fixed-back" style={{
        position: 'fixed', top: 20, left: 20, zIndex: 200,
        background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
        color: '#fff', padding: '10px 18px', borderRadius: 12,
        fontSize: 15, fontWeight: 700, cursor: 'pointer', backdropFilter: 'blur(8px)',
        fontFamily: 'Plus Jakarta Sans, sans-serif'
      }}>← Retour</button>
      )}

      {/* ── Score live ── */}
      {score.total > 0 &&
        <div className="hm-fixed-score" style={{ position: 'fixed', top: 20, right: 20, zIndex: 200, display: 'flex', gap: 8 }}>
          <div style={{ background: 'rgba(200,167,39,0.15)', border: '1px solid rgba(200,167,39,0.3)', borderRadius: 10, padding: '7px 14px', color: '#c8a727', fontSize: 13, fontWeight: 700, backdropFilter: 'blur(8px)' }}>
            {score.ok}/{score.total}
          </div>
          {streak >= 2 && <div style={{ background: 'rgba(255,140,0,0.15)', border: '1px solid rgba(255,140,0,0.3)', borderRadius: 10, padding: '7px 14px', color: '#ff9632', fontSize: 13, fontWeight: 700 }}>🔥 {streak}</div>}
        </div>
      }

      {/* ── En-tête ── */}
      {HM_APPUI ? (state === 'idle' && <div style={{ width: '100%', maxWidth: 560 }}><AppHead eyebrow="Blind Test Coran" title="Reconnais la sourate" gold="à l'écoute." sub="Un verset est récité : à toi de dire de quelle sourate il vient." /></div>) : (
      <div style={{ textAlign: 'center', marginBottom: 48, maxWidth: 560 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 20, padding: '5px 16px', marginBottom: 20 }}>
          <span style={{ fontSize: 14 }}>🎵</span>
          <span style={{ color: '#c8a727', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Reconnaissance de sourates</span>
        </div>
        <h1 style={{ fontSize: 'clamp(36px,8vw,72px)', fontWeight: 900, letterSpacing: '-2px', lineHeight: 1.0, margin: '0 0 14px', color: '#fff' }}>
          Écoute &amp; <span style={{ color: '#c8a727' }}>Devine</span>
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 15, margin: 0, lineHeight: 1.6 }}>
          Un extrait du Coran est joué — retrouve de quelle sourate il s'agit
        </p>
      </div>
      )}

      <div style={{ width: '100%', maxWidth: 560 }}>

        {/* ════════════ ÉCRAN IDLE ════════════ */}
        {state === 'idle' && HM_APPUI && <AppBlindIdle difficulty={difficulty} setDifficulty={setDifficulty} reciterId={reciterId} setReciterId={setReciterId} onLaunch={btStart} isPro={isPro} />}
        {state === 'idle' && !HM_APPUI &&
          <div>
            {/* Explication rapide */}
            <div style={{ display: 'flex', gap: 12, marginBottom: 36 }}>
              {[
                { icon: '🎧', title: 'Écoute', desc: 'Un verset est récité' },
                { icon: '💭', title: 'Réfléchis', desc: 'De quelle sourate ?' },
                { icon: '✓', title: 'Réponds', desc: 'Choisis parmi 3 options' },
              ].map((s, i) => (
                <div key={i} style={{ flex: 1, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: '16px 12px', textAlign: 'center' }}>
                  <div style={{ fontSize: 22, marginBottom: 6 }}>{s.icon}</div>
                  <div style={{ color: '#fff', fontWeight: 700, fontSize: 13, marginBottom: 3 }}>{s.title}</div>
                  <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>{s.desc}</div>
                </div>
              ))}
            </div>

            {/* Niveau */}
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 12 }}>Choisir ton niveau</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 32 }}>
              {Object.entries(DIFF_LABELS).map(([key, val]) => {
                /* Plus aucun niveau verrouillé : on montre l'Avancé au lieu de
                   laisser deviner qu'il existe. C'est la partie du jour qui est
                   comptée, pas le niveau. */
                const locked = false;
                return (
                <button key={key} onClick={() => { if (locked) { setShowProGate(true); return; } setDifficulty(key); }} style={{
                  width: '100%', padding: '16px 20px', borderRadius: 14,
                  background: locked ? 'rgba(255,255,255,0.02)' : difficulty === key ? `rgba(${key==='debutant'?'74,222,128':key==='amateur'?'200,167,39':'248,113,113'},0.1)` : 'rgba(255,255,255,0.03)',
                  border: locked ? '1.5px solid rgba(255,255,255,0.06)' : difficulty === key ? `2px solid ${val.color}` : '1.5px solid rgba(255,255,255,0.08)',
                  cursor: 'pointer', transition: 'all 0.2s',
                  display: 'flex', alignItems: 'center', gap: 14,
                  opacity: locked ? 0.6 : 1
                }}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: locked ? 'rgba(255,255,255,0.06)' : `${val.color}18`, border: `1px solid ${locked ? 'rgba(255,255,255,0.1)' : val.color+'44'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>
                    {locked ? '🔒' : diffIcons[key]}
                  </div>
                  <div style={{ textAlign: 'left', flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: locked ? 'rgba(255,255,255,0.4)' : difficulty === key ? val.color : '#fff' }}>{val.label}</div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>{locked ? 'Réservé aux abonnés Pro' : val.desc}</div>
                  </div>
                  {locked
                    ? <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.25)', color: 'rgba(200,167,39,0.7)', flexShrink: 0 }}>Pro</span>
                    : difficulty === key && <div style={{ width: 22, height: 22, borderRadius: '50%', background: val.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', fontWeight: 900 }}>✓</div>
                  }
                </button>
                );
              })}
            </div>

            {/* Récitateur */}
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 12 }}>Récitateur</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 36 }}>
              {[{ id: null, name: 'Aléatoire', sub: 'Surprise à chaque verset' }, ...RECITERS.map(r => ({ id: r.id, name: r.name, sub: 'Récitateur choisi' }))].map((r) => (
                <button key={r.id ?? 'random'} onClick={() => setReciterId(r.id)} style={{
                  padding: '12px 14px', borderRadius: 12,
                  background: reciterId === r.id ? 'rgba(200,167,39,0.1)' : 'rgba(255,255,255,0.03)',
                  border: reciterId === r.id ? '1.5px solid rgba(200,167,39,0.45)' : '1.5px solid rgba(255,255,255,0.08)',
                  cursor: 'pointer', transition: 'all 0.2s', textAlign: 'left'
                }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: reciterId === r.id ? '#c8a727' : '#fff', marginBottom: 2 }}>{r.id === null ? '🎲 ' : '🎙 '}{r.name}</div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>{r.sub}</div>
                </button>
              ))}
            </div>

            <button onClick={btStart} style={{
              width: '100%', padding: '18px', borderRadius: 14, fontSize: 17, fontWeight: 800,
              background: difficulty ? 'linear-gradient(135deg,#a8801a,#6d4f08)' : 'rgba(255,255,255,0.06)',
              border: 'none', color: difficulty ? '#fff' : 'rgba(255,255,255,0.25)',
              cursor: difficulty ? 'pointer' : 'default', letterSpacing: '-0.2px',
              boxShadow: difficulty ? '0 4px 28px rgba(160,130,25,0.35)' : 'none', transition: 'all 0.2s'
            }}
            onMouseEnter={(e) => { if (difficulty) e.currentTarget.style.transform = 'scale(1.02)'; }}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}>
              {difficulty ? '▶ Lancer la session' : 'Choisis un niveau pour commencer'}
            </button>
            {difficulty && (
              <p style={{ textAlign: 'center', marginTop: 10, fontSize: 12, color: 'rgba(255,255,255,0.25)' }}>
                {isPro
                  ? '✦ Session illimitée · Accès Pro complet'
                  : (HM_TASTE ? '2 manches offertes · Pro : parties illimitées' : '1 partie gratuite par jour · Pro : parties illimitées')}
              </p>
            )}
          </div>
        }

        {/* ════════════ CHARGEMENT ════════════ */}
        {state === 'loading' &&
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', border: '3px solid rgba(200,167,39,0.15)', borderTopColor: '#c8a727', margin: '0 auto 20px', animation: 'spin 0.9s linear infinite' }} />
            <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 14 }}>Chargement du verset…</p>
          </div>
        }

        {/* ════════════ BILAN ════════════ */}
        {state === 'bilan' &&
          <div style={{ textAlign: 'center' }}>
            <div style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${scoreColor}33`, borderRadius: 24, padding: '36px 28px', marginBottom: 24 }}>
              <div style={{ fontSize: 88, fontWeight: 900, lineHeight: 1, color: scoreColor }}>
                {sessionOk}<span style={{ fontSize: 44, color: 'rgba(255,255,255,0.2)' }}>/{SESSION_SIZE}</span>
              </div>
              <p style={{ fontSize: 22, fontWeight: 800, marginTop: 12, color: scoreColor }}>
                {sessionOk === SESSION_SIZE ? '🏆 Parfait !' : sessionOk >= 8 ? '⭐ Excellent !' : sessionOk >= 6 ? '👍 Bien joué !' : sessionOk >= 4 ? '💪 Pas mal !' : '📖 Continue à pratiquer'}
              </p>
              <div style={{ margin: '20px auto 0', maxWidth: 300, height: 8, background: 'rgba(255,255,255,0.06)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${sessionOk/SESSION_SIZE*100}%`, background: `linear-gradient(90deg,${scoreColor}88,${scoreColor})`, borderRadius: 4, transition: 'width 1s ease' }} />
              </div>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 18, flexWrap: 'wrap' }}>
                {Array.from({ length: SESSION_SIZE }).map((_, i) => (
                  <div key={i} style={{ width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, background: i < sessionOk ? `${scoreColor}18` : 'rgba(255,255,255,0.04)', border: `1.5px solid ${i < sessionOk ? scoreColor : 'rgba(255,255,255,0.1)'}`, color: i < sessionOk ? scoreColor : 'transparent' }}>✓</div>
                ))}
              </div>
            </div>
            <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 13, marginBottom: 20 }}>
              Niveau : <span style={{ color: diffColors[difficulty], fontWeight: 700 }}>{{ debutant:'Débutant(e)', amateur:'Amateur', avance:'Avancé(e)' }[difficulty]}</span>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {NEXT_DIFF[difficulty] && sessionOk >= 6 &&
                <button onClick={goNextLevel} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '16px', borderRadius: 12, fontSize: 16, fontWeight: 800, cursor: 'pointer', transition: 'all 0.2s' }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}>
                  ✦ Niveau suivant : {{ debutant:'Amateur', amateur:'Avancé(e)' }[difficulty]}
                </button>
              }
              <button onClick={continueLevel} style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', padding: '14px', borderRadius: 12, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}>
                🔄 Rejouer ce niveau
              </button>
              <button onClick={() => { setSessionCount(0); setSessionOk(0); setScore({ ok:0, total:0 }); setState('idle'); }} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.28)', fontSize: 13, cursor: 'pointer', padding: '8px' }}>
                Changer de niveau ou de récitateur
              </button>
            </div>
          </div>
        }

        {/* ════════════ JEU ════════════ */}
        {(state === 'playing' || state === 'answered') && question &&
          <>
            {/* Barre progression */}
            <div style={{ display: 'flex', gap: 5, marginBottom: 28 }}>
              {Array.from({ length: SESSION_SIZE }).map((_, i) => (
                <div key={i} style={{ flex: 1, height: 5, borderRadius: 3, background: i < sessionCount ? '#c8a727' : 'rgba(255,255,255,0.1)', transition: 'background 0.3s' }} />
              ))}
            </div>

            {/* Carte lecteur */}
            <div style={{ background: 'linear-gradient(135deg,rgba(200,167,39,0.08) 0%,rgba(26,92,53,0.1) 100%)', border: '1px solid rgba(200,167,39,0.2)', borderRadius: 22, padding: '28px 24px', marginBottom: 20, textAlign: 'center' }}>
              {/* Pastille sur sa propre ligne : en inline-flex, elle se collait à
                  gauche du bouton lecture et décentrait toute la carte. */}
              <div style={{ display: 'flex', width: 'fit-content', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.05)', borderRadius: 20, padding: '5px 14px', margin: '0 auto 24px' }}>
                <span style={{ fontSize: 13 }}>🎙</span>
                <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13 }}>{question.reciter.name}</span>
                <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: 12 }}>· verset {question.ayah}</span>
              </div>

              {/* Bouton play */}
              <div style={{ position: 'relative', display: 'inline-block', marginBottom: verseText ? 24 : 8 }}>
                {isPlaying && <div style={{ position: 'absolute', inset: -8, borderRadius: '50%', background: 'rgba(200,167,39,0.15)', animation: 'pulse 1.5s ease-in-out infinite' }} />}
                <button onClick={togglePlay} style={{
                  width: 96, height: 96, borderRadius: '50%', position: 'relative',
                  background: isPlaying ? 'linear-gradient(135deg,#a8891f,#c4a83a)' : 'rgba(200,167,39,0.12)',
                  border: isPlaying ? 'none' : '2px solid rgba(200,167,39,0.4)',
                  color: '#f5edd8', fontSize: 32, cursor: 'pointer',
                  boxShadow: isPlaying ? '0 0 40px rgba(200,167,39,0.5)' : 'none',
                  transition: 'all 0.25s', display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  {isPlaying ? '⏸' : '▶'}
                </button>
              </div>
              <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 12, margin: verseText ? '0 0 0' : '8px 0 0' }}>
                {isPlaying ? 'En cours de lecture…' : 'Appuie pour écouter'}
              </p>

              {/* Texte du verset */}
              {verseText && (
                <div style={{ marginTop: 20, paddingTop: 20, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                  <p style={{ fontFamily: 'serif', fontSize: 'clamp(18px,4vw,24px)', color: 'rgba(255,248,220,0.9)', lineHeight: 2, direction: 'rtl', margin: '0 0 12px' }}>{verseText.ar}</p>
                  <p style={{ color: 'rgba(255,255,255,0.38)', fontSize: 13, lineHeight: 1.6, margin: 0, fontStyle: 'italic' }}>{verseText.fr}</p>
                </div>
              )}
            </div>

            {/* Question */}
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', textAlign: 'center', marginBottom: 14 }}>
              De quelle sourate s'agit-il ?
            </p>

            {/* Choix */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 8 }}>
              {question.choices.map((choice) => {
                const isCorrect = choice.n === question.surah.n;
                const isChosen  = chosen === choice.n;
                let bg = 'rgba(255,255,255,0.04)', border = '1.5px solid rgba(255,255,255,0.09)', color = 'rgba(255,255,255,0.85)';
                if (state === 'answered') {
                  if (isCorrect) { bg = 'rgba(34,197,94,0.12)'; border = '1.5px solid rgba(34,197,94,0.45)'; color = '#4ade80'; }
                  else if (isChosen) { bg = 'rgba(239,68,68,0.12)'; border = '1.5px solid rgba(239,68,68,0.4)'; color = '#f87171'; }
                }
                return (
                  <button key={choice.n} onClick={() => answer(choice)} disabled={state === 'answered'} style={{
                    width: '100%', background: bg, border, color,
                    padding: '16px 20px', borderRadius: 14, fontSize: 15, fontWeight: 600,
                    cursor: state === 'answered' ? 'default' : 'pointer', transition: 'all 0.18s',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                  }}
                  onMouseEnter={(e) => { if (state === 'playing') e.currentTarget.style.background = 'rgba(255,255,255,0.09)'; }}
                  onMouseLeave={(e) => { if (state === 'playing') e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}>
                    <span>{choice.fr}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontFamily: 'serif', fontSize: 17, opacity: 0.65 }}>{choice.ar}</span>
                      {state === 'answered' && isCorrect && <span style={{ fontSize: 16 }}>✓</span>}
                      {state === 'answered' && isChosen && !isCorrect && <span style={{ fontSize: 16 }}>✗</span>}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Feedback */}
            {state === 'answered' &&
              <div style={{ textAlign: 'center', marginTop: 24, padding: '20px', background: correct ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)', border: `1px solid ${correct ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`, borderRadius: 16 }}>
                <p style={{ fontSize: 20, fontWeight: 800, color: correct ? '#4ade80' : '#f87171', marginBottom: correct ? 16 : 6 }}>
                  {correct ? '✓ Bonne réponse !' : '✗ Mauvaise réponse'}
                </p>
                {!correct && <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 14, marginBottom: 16 }}>C'était <strong style={{ color: '#c8a727' }}>{question.surah.fr}</strong> ({question.surah.ar})</p>}
                <button onClick={goNextOrBilan} ref={btNextRef} style={{
                  background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none',
                  color: '#fff', padding: '13px 32px', borderRadius: 12, fontSize: 15,
                  fontWeight: 800, cursor: 'pointer', transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.03)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}>
                  {sessionCount + 1 >= SESSION_SIZE ? '📊 Voir le bilan' : `Suivant (${sessionCount + 1}/${SESSION_SIZE}) →`}
                </button>
              </div>
            }
          </>
        }
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } } @keyframes pulse { 0%,100% { transform: scale(1); opacity: 0.6; } 50% { transform: scale(1.15); opacity: 0.2; } }`}</style>
    </div>
  );
}


/* ─── Quiz Page (category selector) ─── */
function QuizPage({ navigate }) {
  const LEVELS = [
    { id: 'debutant', label: 'Débutant',  icon: '🌱', desc: "Notions fondamentales de l'islam", color: '#4ade80' },
    { id: 'amateur',  label: 'Amateur',   icon: '⭐', desc: 'Connaissance intermédiaire',       color: '#60a5fa' },
    { id: 'avance',   label: 'Avancé',    icon: '🔥', desc: 'Savoir approfondi et détaillé',   color: '#fb923c' }
  ];

  const [cats, setCats]           = React.useState(null);
  const [scores, setScores]       = React.useState({});
  const [levelModal, setLevelModal] = React.useState(null);
  const [showProGate, setShowProGate] = React.useState(false);
  const { user, openAuth, isPro, legacy, trialing } = useAuth();
  /* Une partie par jour, tous niveaux. Avant, le Débutant était illimité et le
     reste invisible : personne ne touchait le mur, donc personne ne payait. */
  const quizQuotaSpent = !isPro && (HM_TASTE ? hmTasteOver('quiz') : hmQuotaUsed('quiz') >= 1);

  React.useEffect(() => {
    fetch('./questions.json').then(r => r.json()).then(raw => {
      const data = quizWithMelange(raw);
      setCats(data);
      const stored = {};
      Object.keys(data).forEach(k => {
        const ls = {};
        ['debutant','amateur','avance'].forEach(lv => {
          const s = localStorage.getItem('quiz_score_' + k + '_' + lv);
          if (s !== null) ls[lv] = JSON.parse(s);
        });
        if (Object.keys(ls).length) stored[k] = ls;
      });
      setScores(stored);
    });
  }, []);

  const handleClick = (key, cat) => {
    // Invités : on laisse goûter (le gate inscription arrive après quelques questions)
    setLevelModal({ key, cat });
  };

  const HOW = [
    { icon: '🎯', title: 'Choisis',   desc: 'Sélectionne une catégorie et ton niveau de difficulté' },
    { icon: '💡', title: 'Réponds',   desc: '10 questions tirées aléatoirement, une bonne réponse par question' },
    { icon: '📈', title: 'Progresse', desc: 'Ton meilleur score est sauvegardé dans ton profil' },
  ];

  return (
    <React.Fragment>
    {HM_APPUI ? <AppQuizHome cats={cats} scores={scores} onPick={handleClick} isPro={isPro} user={user} openAuth={openAuth} navigate={navigate} /> : (
    <div className="fade-up" style={{ minHeight: '100vh', paddingBottom: 80, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>

      {/* ── Header ── */}
      <div style={{ textAlign: 'center', padding: '90px 20px 48px', maxWidth: 560, margin: '0 auto' }}>
        <button onClick={() => navigate('home')} className="hm-fixed-back" style={{
          position: 'fixed', top: 20, left: 20, zIndex: 200,
          background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
          color: '#fff', padding: '10px 18px', borderRadius: 12,
          fontSize: 15, fontWeight: 700, cursor: 'pointer', backdropFilter: 'blur(8px)',
          fontFamily: 'Plus Jakarta Sans, sans-serif'
        }}>← Retour</button>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 20, padding: '5px 16px', marginBottom: 20 }}>
          <span style={{ fontSize: 14 }}>🧠</span>
          <span style={{ color: '#c8a727', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Quiz Islamiques</span>
        </div>

        <h1 style={{ fontSize: 'clamp(36px,8vw,72px)', fontWeight: 900, letterSpacing: '-2px', lineHeight: 1.0, margin: '0 0 14px', color: '#fff' }}>
          Teste tes <span style={{ color: '#c8a727' }}>connaissances</span>
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 15, margin: '0 0 16px', lineHeight: 1.6 }}>
          {cats ? Object.keys(cats).length : 8} catégories · 3 niveaux
        </p>
        {isPro ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: 'rgba(200,167,39,0.08)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 12, padding: '8px 18px' }}>
            <span style={{ fontSize: 13 }}>✦</span>
            <span style={{ color: '#c8a727', fontSize: 12, fontWeight: 700 }}>Accès complet · 3 niveaux · questions illimitées</span>
          </div>
        ) : (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', borderRadius: 12, padding: '8px 18px' }}>
            <span style={{ fontSize: 13 }}>🌱</span>
            <span style={{ color: 'rgba(74,222,128,0.85)', fontSize: 12, fontWeight: 700 }}>{HM_TASTE ? '2 questions offertes pour goûter' : 'Gratuit : 1 partie par jour, tous niveaux'}</span>
            <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: 12 }}>·</span>
            <span style={{ color: 'rgba(200,167,39,0.7)', fontSize: 12, fontWeight: 700 }}>Pro : illimité</span>
          </div>
        )}
      </div>

      <div style={{ maxWidth: 780, margin: '0 auto', padding: '0 20px' }}>

        {/* ── Comment ça marche ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 14, marginBottom: 52 }}>
          {HOW.map((h, i) => (
            <div key={i} style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, padding: '20px 16px', textAlign: 'center' }}>
              <div style={{ fontSize: 28, marginBottom: 8 }}>{h.icon}</div>
              <div style={{ fontWeight: 800, fontSize: 14, color: '#fff', marginBottom: 6 }}>{h.title}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.38)', lineHeight: 1.5 }}>{h.desc}</div>
            </div>
          ))}
        </div>

        {/* ── Categories ── */}
        {!cats
          ? <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.35)', paddingTop: 60 }}>Chargement…</div>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {Object.entries(cats).map(([key, cat]) => {
                const catScores  = scores[key] || {};
                const done       = Object.values(catScores).filter(Boolean).length;
                const bestPct    = done ? Math.round(Object.values(catScores).reduce((a, s) => a + s.correct / s.total, 0) / done * 100) : null;
                return (
                  <button key={key} onClick={() => handleClick(key, cat)}
                    style={{ background: 'rgba(255,255,255,0.025)', border: `1.5px solid ${cat.color}28`, borderRadius: 20, padding: '22px 24px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 20, textAlign: 'left', transition: 'all 0.22s', position: 'relative', overflow: 'hidden', fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                    onMouseEnter={e => { e.currentTarget.style.background = `${cat.color}0d`; e.currentTarget.style.borderColor = `${cat.color}55`; e.currentTarget.style.transform = 'translateY(-2px)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.025)'; e.currentTarget.style.borderColor = `${cat.color}28`; e.currentTarget.style.transform = 'translateY(0)'; }}>

                    {/* Glow blob */}
                    <div style={{ position: 'absolute', top: -30, right: -30, width: 120, height: 120, borderRadius: '50%', background: `radial-gradient(circle, ${cat.color}18 0%, transparent 70%)`, pointerEvents: 'none' }} />

                    {/* Icon */}
                    <div style={{ width: 58, height: 58, borderRadius: 16, flexShrink: 0, background: `${cat.color}18`, border: `1.5px solid ${cat.color}38`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>
                      {cat.icon}
                    </div>

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}>
                        <span style={{ fontWeight: 800, fontSize: 17, color: '#fff' }}>{cat.title}</span>
                        {done > 0 && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: `${cat.color}22`, border: `1px solid ${cat.color}44`, color: cat.color }}>{done}/3 joués</span>}
                      </div>
                      <div style={{ color: 'rgba(255,255,255,0.38)', fontSize: 13, marginBottom: done > 0 ? 10 : 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                        {isPro ? (
                          <>
                            <span>3 niveaux · questions illimitées</span>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 6, background: 'rgba(200,167,39,0.12)', border: '1px solid rgba(200,167,39,0.3)', color: '#c8a727' }}>✦ Pro</span>
                          </>
                        ) : (
                          <>
                            <span>3 niveaux · 10 questions gratuites</span>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 6, background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.25)', color: 'rgba(74,222,128,0.8)' }}>🌱 Gratuit</span>
                          </>
                        )}
                      </div>
                      {done > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {LEVELS.map(lv => {
                            const sc = catScores[lv.id];
                            return (
                              <span key={lv.id} style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 8, background: sc ? `${lv.color}18` : 'rgba(255,255,255,0.05)', border: `1px solid ${sc ? lv.color + '44' : 'rgba(255,255,255,0.08)'}`, color: sc ? lv.color : 'rgba(255,255,255,0.22)' }}>
                                {lv.icon} {sc ? `${sc.correct}/${sc.total}` : lv.label}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Arrow (jouable, même invité) */}
                    <div style={{ fontSize: 20, color: cat.color, flexShrink: 0, marginRight: 4 }}>
                      ›
                    </div>
                  </button>
                );
              })}
            </div>
        }

        {/* ── Not logged in note ── */}
        {!user && (
          <div style={{ marginTop: 32, textAlign: 'center', color: 'rgba(255,255,255,0.35)', fontSize: 13 }}>
            Choisis une catégorie et joue tout de suite 🎯 — <span onClick={openAuth} style={{ color: '#c8a727', cursor: 'pointer', textDecoration: 'underline' }}>crée ton compte gratuit</span> pour sauvegarder ton score.
          </div>
        )}
      </div>

    </div>
    )}
      {/* ── Level modal — outside fade-up to avoid transform breaking position:fixed ── */}
      {showProGate && <ProGateModal reason={quizQuotaSpent ? (HM_TASTE ? 'taste-quiz' : 'quota-quiz') : null} onClose={function(){ setShowProGate(false); setLevelModal(null); }} navigate={navigate} />}
      {levelModal && cats && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.82)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={() => setLevelModal(null)}>
          <div style={{ background: 'linear-gradient(160deg,#0d1f13 0%,#060f08 100%)', border: `1.5px solid ${levelModal.cat.color}44`, borderRadius: 24, padding: '36px 28px', maxWidth: 420, width: '100%' }} onClick={e => e.stopPropagation()}>
            <div style={{ textAlign: 'center', marginBottom: 28 }}>
              <div style={{ fontSize: 44, marginBottom: 10 }}>{levelModal.cat.icon}</div>
              <h3 style={{ color: levelModal.cat.color, fontSize: 22, fontWeight: 900, margin: '0 0 6px' }}>{levelModal.cat.title}</h3>
              <p style={{ color: 'rgba(255,255,255,0.38)', fontSize: 14, margin: 0 }}>Choisis ton niveau de difficulté</p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              {LEVELS.map(lv => {
                const sc = (scores[levelModal.key] || {})[lv.id];
                /* Les comptes d'avant la refonte gardent leur Débutant
                   illimité ; pour tous, les niveaux supérieurs s'ouvrent dans
                   la limite d'une partie par jour. */
                const freeByLegacy = legacy && lv.id === 'debutant';
                const locked = quizQuotaSpent && !freeByLegacy;
                return (
                  <button key={lv.id}
                    onClick={function() {
                      if (locked) { setLevelModal(null); setShowProGate(true); return; }
                      /* Le prélèvement se fait dans QuizCategoryPage, la page
                         qui joue : sinon un lien direct le contournait. */
                      setLevelModal(null);
                      navigate('quiz-' + levelModal.key + '-' + lv.id);
                    }}
                    style={{ background: locked ? 'rgba(255,255,255,0.03)' : `${lv.color}0d`, border: `1.5px solid ${locked ? 'rgba(255,255,255,0.08)' : lv.color + '2a'}`, borderRadius: 14, padding: '15px 18px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', transition: 'all 0.18s', fontFamily: 'Plus Jakarta Sans, sans-serif', opacity: locked ? 0.6 : 1 }}
                    onMouseEnter={e => { if (!locked) { e.currentTarget.style.background = `${lv.color}1e`; e.currentTarget.style.borderColor = `${lv.color}66`; } }}
                    onMouseLeave={e => { if (!locked) { e.currentTarget.style.background = `${lv.color}0d`; e.currentTarget.style.borderColor = `${lv.color}2a`; } }}>
                    <div style={{ width: 40, height: 40, borderRadius: 10, background: `${lv.color}18`, border: `1px solid ${lv.color}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>{locked ? '⏳' : lv.icon}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: locked ? 'rgba(255,255,255,0.4)' : lv.color, fontWeight: 800, fontSize: 15, marginBottom: 2 }}>{lv.label}</div>
                      <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12 }}>{locked ? (HM_TASTE ? 'Questions offertes jouées · continue avec Pro' : 'Ta partie du jour est faite — revient dans ' + hmQuotaResetIn()) : lv.desc + ' · 10 questions'}</div>
                    </div>
                    {locked
                      ? <span style={{ fontSize: 11, fontWeight: 700, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 8, padding: '3px 8px', color: 'rgba(200,167,39,0.7)', flexShrink: 0 }}>Demain</span>
                      : sc
                        ? <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div style={{ color: lv.color, fontWeight: 800, fontSize: 15 }}>{sc.correct}/{sc.total}</div>
                            <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11 }}>meilleur</div>
                          </div>
                        : <span style={{ color: lv.color, opacity: 0.5, fontSize: 18 }}>›</span>
                    }
                  </button>
                );
              })}
            </div>
            {!isPro && <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, color:'rgba(200,167,39,0.5)', textAlign:'center', marginBottom:12 }}>{HM_TASTE ? '2 questions offertes · illimité avec Pro' : '1 partie gratuite par jour · illimité avec Pro'}</p>}
            <button onClick={() => setLevelModal(null)} style={{ display: 'block', width: '100%', background: 'none', border: 'none', color: 'rgba(255,255,255,0.28)', fontSize: 13, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif', paddingTop: 4 }}>Annuler</button>
          </div>
        </div>
      )}
    </React.Fragment>
  );
}

/* ─── Quiz Category Page ─── */
/* Catégorie « Mélange » — assemblée à la volée, absente de questions.json.

   Les catégories thématiques plafonnent à une vingtaine de questions par niveau ;
   à 10 questions par partie, la deuxième partie en répétait déjà la moitié, et
   mémoriser les questions déjà vues n'y change rien quand le stock est trop
   petit. En puisant dans toutes les catégories à la fois, le même contenu offre
   un réservoir de plusieurs centaines de questions par niveau — sans qu'il
   faille en écrire une seule de plus.

   Les identifiants sont déjà uniques d'une catégorie à l'autre (voir la
   normalisation `<catégorie>-<niveau>-<n>`), donc le suivi des questions vues
   fonctionne sans préfixe supplémentaire. */
const QUIZ_MELANGE_KEY = 'melange';
function quizBuildMelange(data) {
  const all = [];
  Object.keys(data).forEach(function (k) {
    if (k === QUIZ_MELANGE_KEY) return;
    (data[k].questions || []).forEach(function (q) { all.push(q); });
  });
  return { title: 'Mélange', icon: '🎲', color: '#e6c84a', free: false, questions: all };
}
// Place le Mélange en tête : c'est le mode au réservoir le plus profond.
function quizWithMelange(data) {
  const out = {};
  out[QUIZ_MELANGE_KEY] = quizBuildMelange(data);
  Object.keys(data).forEach(function (k) { if (k !== QUIZ_MELANGE_KEY) out[k] = data[k]; });
  return out;
}

/* Mélange de Fisher-Yates.
   `sort(() => Math.random() - 0.5)` — utilisé ici auparavant — n'est pas un
   mélange uniforme : le comparateur est incohérent, et les implémentations de
   tri laissent une partie des éléments proches de leur position d'origine. Les
   mêmes questions revenaient donc plus souvent que le hasard ne l'exige. */
function quizShuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

/* Tire `size` questions en évitant celles déjà posées.
   Avant, chaque partie retirait au hasard dans tout le niveau : avec ~20
   questions par catégorie et 10 par partie, la deuxième partie en répétait la
   moitié — le contenu paraissait épuisé bien avant de l'être. On mémorise donc
   les identifiants déjà vus et on puise d'abord dans le reste. Quand le stock
   est épuisé, on repart à zéro : un nouveau tour complet plutôt qu'un blocage. */
function quizPickQuestions(pool, size, seenKey) {
  if (!pool.length) return [];
  let seen = [];
  try {
    const raw = localStorage.getItem(seenKey);
    if (raw) seen = JSON.parse(raw) || [];
  } catch (e) {}
  const seenSet = {};
  seen.forEach(function (id) { seenSet[id] = 1; });

  let fresh = pool.filter(function (q) { return !seenSet[q.id]; });
  let picked;
  if (fresh.length >= size) {
    picked = quizShuffle(fresh).slice(0, size);
  } else {
    // Reste moins d'une partie complète : on prend tout l'inédit, on complète
    // avec du déjà-vu, et on remet le compteur à zéro pour le tour suivant.
    const filler = quizShuffle(pool.filter(function (q) { return seenSet[q.id]; }))
      .slice(0, size - fresh.length);
    picked = quizShuffle(fresh.concat(filler));
    seen = [];
  }
  try {
    const next = seen.concat(picked.map(function (q) { return q.id; }));
    localStorage.setItem(seenKey, JSON.stringify(next));
  } catch (e) {}
  return picked;
}

function QuizCategoryPage({ catKey, level, navigate }) {
  const { user, openAuth, isPro, legacy, trialing } = useAuth();
  const [quotaGate, setQuotaGate] = React.useState(false);
  /* La limite quotidienne se prélève ICI, dans la page qui joue réellement.
     Elle était prélevée dans la modale de choix du niveau : il suffisait donc
     d'ouvrir #quiz-coran-avance directement, ou de cliquer « Rejouer » en fin
     de partie, pour jouer sans limite. La limite était en pratique fictive. */
  const quizFreeByLegacy = legacy && (level || 'debutant') === 'debutant';
  const quizTake = React.useCallback(function () {
    if (isPro || quizFreeByLegacy) {
      if (trialing && user) hmTrialRecord(user.uid, 'quiz');
      return true;
    }
    if (HM_TASTE) {
      if (hmTasteOver('quiz')) { setQuotaGate(true); return false; }
      return true;
    }
    if (hmQuotaUsed('quiz') >= 1) { setQuotaGate(true); return false; }
    hmQuotaTake('quiz');
    return true;
  }, [isPro, quizFreeByLegacy, trialing, user]);
  const QUIZ_SIZE = 10;
  const LABELS = ['A', 'B', 'C', 'D'];
  const [showGuestGate, setShowGuestGate] = React.useState(false);
  const gateAuthRef = React.useRef(false);
  React.useEffect(function () {
    if (user && gateAuthRef.current) { gateAuthRef.current = false; setShowGuestGate(false); next(); }
  }, [user]);
  const LEVEL_META = {
    debutant: { label: 'Débutant', icon: '🌱', color: '#4ade80' },
    amateur:  { label: 'Amateur',  icon: '⭐', color: '#60a5fa' },
    avance:   { label: 'Avancé',   icon: '🔥', color: '#fb923c' }
  };
  const lvMeta     = LEVEL_META[level] || LEVEL_META.debutant;
  const storageKey = 'quiz_score_' + catKey + '_' + (level || 'debutant');
  // Questions déjà posées dans cette catégorie/niveau — cf. quizPickQuestions.
  const seenKey    = 'quiz_seen_' + catKey + '_' + (level || 'debutant');

  const started = React.useRef(false);
  React.useEffect(function () {
    if (started.current) return;
    started.current = true;
    quizTake();
  }, [quizTake]);

  const [cat, setCat]         = React.useState(null);
  const [questions, setQs]    = React.useState([]);
  const [current, setCurrent] = React.useState(0);
  const [chosen, setChosen]   = React.useState(null);
  const [answered, setAnswered] = React.useState(false);
  const [score, setScore]     = React.useState(0);
  const [done, setDone]       = React.useState(false);
  // Début de partie : la 1re question s'affiche en haut de l'écran.
  React.useEffect(function () { if (questions.length) hmScrollTop(); }, [questions.length]);

  React.useEffect(() => {
    fetch('./questions.json').then(r => r.json()).then(raw => {
      const data = quizWithMelange(raw);
      const c = data[catKey];
      if (!c) { navigate('quiz'); return; }
      setCat(c);
      const filtered = (c.questions || []).filter(q => q.level === (level || 'debutant'));
      setQs(quizPickQuestions(filtered, QUIZ_SIZE, seenKey));
    });
  }, [catKey, level]);

  // Après une réponse, l'écran descend seul jusqu'au bouton « Question
  // suivante » (sur mobile il est sous la ligne de flottaison) ; à la question
  // suivante, il remonte sur l'énoncé.
  const nextBtnRef = React.useRef(null);
  const pick = idx => {
    if (answered) return;
    if (!user) hmAppTrialTake('quiz');
    if (HM_TASTE && !isPro && !quizFreeByLegacy) hmTasteTake('quiz');
    setChosen(idx);
    setAnswered(true);
    if (idx === questions[current].correct) setScore(s => s + 1);
    setTimeout(function () {
      const el = nextBtnRef.current;
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 160);
  };

  const next = () => {
    // Invité : une question pour goûter, la suivante demande un compte.
    if (!user && current + 1 < questions.length) {
      gateAuthRef.current = true;
      setShowGuestGate(true);
      return;
    }
    // Site : questions offertes jouées → le mur, en plein quiz.
    if (HM_TASTE && !isPro && !quizFreeByLegacy && hmTasteOver('quiz') && current + 1 < questions.length) { setQuotaGate(true); return; }
    if (current + 1 >= questions.length) {
      const newScore = Math.min(score, questions.length);
      if (user) {
        const prev = localStorage.getItem(storageKey);
        const prevData = prev ? JSON.parse(prev) : null;
        if (!prevData || newScore > prevData.correct) {
          localStorage.setItem(storageKey, JSON.stringify({ correct: newScore, total: questions.length }));
          hmSyncScore(storageKey, { correct: newScore, total: questions.length });
        }
      }
      window.dispatchEvent(new CustomEvent('heritage:pro-popup'));
      hmPlayedMark('quiz');
      setDone(true);
      hmScrollTop();
    } else {
      setCurrent(c => c + 1);
      setChosen(null);
      setAnswered(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  /* Quota épuisé : on n'affiche pas la partie du tout. Laisser jouer puis
     bloquer à la fin serait pire que de bloquer tout de suite. */
  if (quotaGate) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <ProGateModal reason={HM_TASTE ? 'taste-quiz' : 'quota-quiz'} navigate={navigate} onClose={function () { navigate('quiz'); }} onDone={function () { setQuotaGate(false); }} />
    </div>
  );

  if (!cat || questions.length === 0) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.4)' }}>Chargement…</div>
  );

  /* ── Bilan ── */
  if (done) {
    const finalScore = Math.min(score, questions.length);
    const pct   = Math.round(finalScore / questions.length * 100);
    const medal = pct >= 80 ? '🏆' : pct >= 50 ? '⭐' : '📖';
    const msg   = pct >= 80 ? 'Masha Allah !' : pct >= 50 ? 'Bien joué !' : 'Continue à apprendre !';
    const sub   = pct >= 80 ? 'Excellent résultat, tu maîtrises bien ce sujet.' : pct >= 50 ? 'Tu progresses, continue comme ça !' : 'Chaque question te rapproche de la maîtrise.';
    const glowColor = pct >= 80 ? '#4ade80' : pct >= 50 ? '#60a5fa' : '#fb923c';
    const replay = () => {
      if (!quizTake()) return;
      setCurrent(0); setChosen(null); setAnswered(false); setScore(0); setDone(false);
      const filtered = (cat.questions || []).filter(q => q.level === (level || 'debutant'));
      setQs([...filtered].sort(() => Math.random() - 0.5).slice(0, QUIZ_SIZE));
    };
    return (
      <div className="fade-up" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
        <div style={{ maxWidth: 480, width: '100%', textAlign: 'center' }}>
          {/* Medal */}
          <div style={{ fontSize: 72, marginBottom: 8, filter: `drop-shadow(0 0 24px ${glowColor}66)` }}>{medal}</div>
          <h2 style={{ fontSize: 32, fontWeight: 900, color: '#fff', margin: '0 0 8px' }}>{msg}</h2>
          <p style={{ color: 'rgba(255,255,255,0.42)', fontSize: 15, marginBottom: 32, lineHeight: 1.5 }}>{sub}</p>

          {/* Score ring */}
          <div style={{ position: 'relative', width: 160, height: 160, margin: '0 auto 32px' }}>
            <svg width="160" height="160" style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="80" cy="80" r="68" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="10" />
              <circle cx="80" cy="80" r="68" fill="none" stroke={glowColor} strokeWidth="10"
                strokeDasharray={`${2 * Math.PI * 68}`}
                strokeDashoffset={`${2 * Math.PI * 68 * (1 - pct / 100)}`}
                strokeLinecap="round"
                style={{ filter: `drop-shadow(0 0 8px ${glowColor}88)`, transition: 'stroke-dashoffset 1s ease' }} />
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: 38, fontWeight: 900, color: glowColor, lineHeight: 1 }}>{finalScore}</span>
              <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)' }}>sur {questions.length}</span>
            </div>
          </div>

          {/* Category + level */}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginBottom: 28 }}>
            <span style={{ fontSize: 13, fontWeight: 700, padding: '4px 14px', borderRadius: 20, background: `${cat.color}18`, border: `1px solid ${cat.color}44`, color: cat.color }}>{cat.icon} {cat.title}</span>
            <span style={{ fontSize: 13, fontWeight: 700, padding: '4px 14px', borderRadius: 20, background: `${lvMeta.color}18`, border: `1px solid ${lvMeta.color}44`, color: lvMeta.color }}>{lvMeta.icon} {lvMeta.label}</span>
          </div>

          {/* Invité : pousse l'inscription au moment du score (pic d'intérêt) */}
          {!user && (
            <div style={{ background: 'linear-gradient(160deg, rgba(200,167,39,0.12), rgba(200,167,39,0.04))', border: '1.5px solid rgba(200,167,39,0.4)', borderRadius: 18, padding: '20px 22px', marginBottom: 28, textAlign: 'center' }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 6 }}>💾 Sauvegarde ce score de {finalScore}/{questions.length}</div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', marginBottom: 16, lineHeight: 1.5 }}>Crée ton compte gratuit pour garder ta progression et débloquer <strong style={{ color: '#c8a727' }}>toutes les catégories</strong>. 10 secondes.</div>
              <button onClick={openAuth} style={{ width: '100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '14px', borderRadius: 12, fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif', boxShadow: '0 4px 20px rgba(200,167,39,0.35)' }}>
                Créer mon compte gratuit →
              </button>
            </div>
          )}

          {/* Buttons */}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button onClick={replay} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#f5edd8', padding: '14px 30px', borderRadius: 14, fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              🔄 Rejouer
            </button>
            <button onClick={() => navigate('quiz')} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.75)', padding: '14px 30px', borderRadius: 14, fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              ← Catégories
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── Quiz in progress ── */
  const q         = questions[current];
  const isCorrect = idx => idx === q.correct;
  const progress  = questions.length > 0 ? (current + (answered ? 1 : 0)) / questions.length : 0;

  return (
    <div className="fade-up" style={{ minHeight: '100vh', fontFamily: 'Plus Jakarta Sans, sans-serif', paddingBottom: 60 }}>
      {showGuestGate && <GuestGateModal context="quiz" onClose={function(){ setShowGuestGate(false); }} />}

      {/* ── Top bar ── */}
      <div style={{ position: 'sticky', top: 0, zIndex: 50, background: 'rgba(5,14,8,0.92)', backdropFilter: 'blur(14px)', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '14px 20px' }}>
        <div style={{ maxWidth: 680, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 14 }}>
          <button onClick={() => navigate('quiz')} style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: '7px 14px', borderRadius: 10, flexShrink: 0, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>←</button>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,0.35)', marginBottom: 6 }}>
              <span>{cat.icon} {cat.title} · {lvMeta.icon} {lvMeta.label}</span>
              <span style={{ color: '#4ade80', fontWeight: 700 }}>✓ {score}</span>
            </div>
            <div style={{ height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
              <div style={{ height: '100%', borderRadius: 2, background: `linear-gradient(90deg,${cat.color}99,${cat.color})`, width: (progress * 100) + '%', transition: 'width 0.4s ease' }} />
            </div>
          </div>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'rgba(255,255,255,0.55)', flexShrink: 0 }}>
            {current + 1}<span style={{ color: 'rgba(255,255,255,0.22)', fontWeight: 400 }}>/{questions.length}</span>
          </div>
        </div>
        {/* Dot indicators */}
        <div style={{ maxWidth: 680, margin: '8px auto 0', display: 'flex', gap: 5 }}>
          {Array.from({ length: questions.length }).map((_, i) => (
            <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i < current ? cat.color : i === current ? `${cat.color}66` : 'rgba(255,255,255,0.08)', transition: 'background 0.3s' }} />
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 680, margin: '0 auto', padding: '32px 20px 0' }}>

        {/* ── Question card ── */}
        <div style={{ background: `linear-gradient(160deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.015) 100%)`, border: `1.5px solid ${cat.color}28`, borderRadius: 22, padding: '30px 28px', marginBottom: 22, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -20, right: -20, width: 100, height: 100, borderRadius: '50%', background: `radial-gradient(circle, ${cat.color}18 0%, transparent 70%)`, pointerEvents: 'none' }} />
          <div style={{ fontSize: 11, fontWeight: 800, color: cat.color, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 14, opacity: 0.7 }}>
            Question {current + 1}
          </div>
          <p style={{ color: '#fff', fontSize: 'clamp(17px,3.5vw,21px)', fontWeight: 700, lineHeight: 1.55, margin: 0 }}>
            {q.q}
          </p>
        </div>

        {/* ── Choices ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {q.choices.map((choice, idx) => {
            let bg     = 'rgba(255,255,255,0.04)';
            let border = '1.5px solid rgba(255,255,255,0.09)';
            let color  = 'rgba(255,255,255,0.82)';
            let labelBg = 'rgba(255,255,255,0.08)';
            let labelColor = 'rgba(255,255,255,0.45)';

            if (answered) {
              if (isCorrect(idx)) {
                bg = 'rgba(34,197,94,0.10)'; border = '1.5px solid rgba(34,197,94,0.42)'; color = '#4ade80';
                labelBg = 'rgba(34,197,94,0.22)'; labelColor = '#4ade80';
              } else if (idx === chosen) {
                bg = 'rgba(239,68,68,0.10)'; border = '1.5px solid rgba(239,68,68,0.42)'; color = '#f87171';
                labelBg = 'rgba(239,68,68,0.22)'; labelColor = '#f87171';
              }
            }
            return (
              <button key={idx} onClick={() => pick(idx)} disabled={answered}
                style={{ width: '100%', background: bg, border, color, padding: '15px 18px', borderRadius: 14, fontSize: 15, fontWeight: 600, cursor: answered ? 'default' : 'pointer', textAlign: 'left', transition: 'all 0.18s', display: 'flex', alignItems: 'center', gap: 14, fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                onMouseEnter={e => { if (!answered) { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; } }}
                onMouseLeave={e => { if (!answered) { e.currentTarget.style.background = bg; e.currentTarget.style.borderColor = border.replace('1.5px solid ',''); } }}>
                <div style={{ width: 30, height: 30, borderRadius: 8, background: labelBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: labelColor, flexShrink: 0, transition: 'all 0.18s' }}>
                  {answered && isCorrect(idx) ? '✓' : answered && idx === chosen && !isCorrect(idx) ? '✗' : LABELS[idx]}
                </div>
                <span style={{ flex: 1 }}>{choice}</span>
              </button>
            );
          })}
        </div>

        {/* ── Explication + Next ── */}
        {answered && (
          <div style={{ marginTop: 22 }}>
            <div style={{ background: isCorrect(chosen) ? 'rgba(34,197,94,0.07)' : 'rgba(239,68,68,0.07)', border: `1.5px solid ${isCorrect(chosen) ? 'rgba(34,197,94,0.28)' : 'rgba(239,68,68,0.28)'}`, borderRadius: 16, padding: '18px 22px', marginBottom: 18 }}>
              <p style={{ fontSize: 16, fontWeight: 800, color: isCorrect(chosen) ? '#4ade80' : '#f87171', margin: '0 0 8px' }}>
                {isCorrect(chosen) ? '✓ Bonne réponse !' : '✗ Mauvaise réponse'}
              </p>
              <p style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14, lineHeight: 1.65, margin: 0 }}>
                {q.explication}
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <button onClick={next} ref={nextBtnRef}
                style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#f5edd8', padding: '15px 40px', borderRadius: 14, fontSize: 16, fontWeight: 800, cursor: 'pointer', transition: 'transform 0.18s', fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.04)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}>
                {current + 1 >= questions.length ? '📊 Voir mon bilan' : `Question suivante  ${current + 2}/${questions.length} →`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


/* ─── Canvas text helper ─── */
function wrapCanvasText(ctx, text, maxWidth, font) {
  ctx.font = font;
  var words = text.split(' '),lines = [],cur = '';
  for (var i = 0; i < words.length; i++) {
    var test = cur ? cur + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxWidth && cur) {lines.push(cur);cur = words[i];} else
    cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

/* ─── Verse boundary detector (silence-based) ─── */
function detectVerseBoundaries(audioBuffer, verseCount) {
  if (verseCount <= 1) return [0];
  const data = audioBuffer.getChannelData(0);
  const sr = audioBuffer.sampleRate;
  const winSize = Math.floor(sr * 0.05); // 50 ms windows
  const totalWin = Math.floor(data.length / winSize);

  // RMS per window
  const rms = new Float32Array(totalWin);
  for (let w = 0; w < totalWin; w++) {
    let sum = 0;
    const off = w * winSize;
    for (let i = 0; i < winSize; i++) {const s = data[off + i];sum += s * s;}
    rms[w] = Math.sqrt(sum / winSize);
  }

  // Find silence region centres (RMS < threshold for ≥ 4 consecutive windows = 200ms)
  const threshold = 0.015;
  const minWin = 4;
  const silenceCentres = [];
  let silStart = -1;
  for (let w = 0; w <= totalWin; w++) {
    const quiet = w < totalWin && rms[w] < threshold;
    if (quiet) {if (silStart === -1) silStart = w;} else
    {
      if (silStart !== -1 && w - silStart >= minWin) {
        silenceCentres.push(Math.floor((silStart + w) / 2) * winSize / sr);
      }
      silStart = -1;
    }
  }

  // Pick verseCount-1 boundaries closest to even-split targets
  const dur = audioBuffer.duration;
  const boundaries = [0];
  for (let i = 1; i < verseCount; i++) {
    const target = dur / verseCount * i;
    let best = target; // fallback: even split
    let bestDist = Infinity;
    for (let j = 0; j < silenceCentres.length; j++) {
      const d = Math.abs(silenceCentres[j] - target);
      if (d < bestDist) {bestDist = d;best = silenceCentres[j];}
    }
    boundaries.push(best);
  }
  return boundaries; // seconds from start, one per verse
}

/* ─── Procedural animated backgrounds (no external assets) ─── */
const BG_PRESETS = [
  { id: 'black',   label: 'Noir',        emoji: '⬛' },
  { id: 'emerald', label: 'Émeraude',    emoji: '🟢' },
  { id: 'night',   label: 'Nuit étoilée', emoji: '🌌' },
  { id: 'stars',   label: 'Particules',  emoji: '✨' },
  { id: 'bokeh',   label: 'Bokeh doré',  emoji: '🟡' },
  { id: 'sunset',  label: 'Coucher',     emoji: '🌅' },
  { id: 'kaaba',   label: 'Spirituel',   emoji: '🕋' },
];
function drawProceduralBg(ctx, W, H, type, t, particlesRef) {
  // base fills
  function grad(stops) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    stops.forEach(function(s){ g.addColorStop(s[0], s[1]); });
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // seed particles once per dims
  if ((type === 'stars' || type === 'night' || type === 'bokeh' || type === 'kaaba') && !particlesRef.current) {
    const n = type === 'bokeh' ? 26 : 90;
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push({ x: Math.random()*W, y: Math.random()*H, r: (type==='bokeh'? 18+Math.random()*60 : 1+Math.random()*2.4), s: 6+Math.random()*22, ph: Math.random()*Math.PI*2 });
    }
    particlesRef.current = arr;
  }
  if (type === 'black') { ctx.fillStyle = '#000'; ctx.fillRect(0,0,W,H); return; }
  if (type === 'emerald') {
    grad([[0,'#021a0d'],[0.55,'#063d20'],[1,'#021109']]);
    const r = ctx.createRadialGradient(W/2, H*0.34, 0, W/2, H*0.34, H*0.5);
    r.addColorStop(0,'rgba(60,180,110,0.18)'); r.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = r; ctx.fillRect(0,0,W,H); return;
  }
  if (type === 'sunset') {
    grad([[0,'#1a0b2e'],[0.45,'#4a1942'],[0.75,'#9c3d2e'],[1,'#e08a3c']]);
    const r = ctx.createRadialGradient(W/2, H*0.82, 0, W/2, H*0.82, H*0.45);
    r.addColorStop(0,'rgba(255,200,120,0.5)'); r.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = r; ctx.fillRect(0,0,W,H); return;
  }
  if (type === 'night') {
    grad([[0,'#060f26'],[0.6,'#0a1838'],[1,'#03060f']]);
    const ps = particlesRef.current || [];
    ctx.save();
    ps.forEach(function(p){
      const tw = 0.4 + 0.6*Math.abs(Math.sin(t*0.8 + p.ph));
      ctx.globalAlpha = tw; ctx.fillStyle = '#dfe8ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r*0.8, 0, Math.PI*2); ctx.fill();
    });
    ctx.restore(); return;
  }
  if (type === 'stars') {
    ctx.fillStyle = '#000'; ctx.fillRect(0,0,W,H);
    const ps = particlesRef.current || [];
    ctx.save(); ctx.fillStyle = 'rgba(200,167,39,0.9)';
    ps.forEach(function(p){
      const y = (p.y - t*p.s) % H; const yy = y < 0 ? y + H : y;
      ctx.globalAlpha = 0.3 + 0.7*Math.abs(Math.sin(t + p.ph));
      ctx.beginPath(); ctx.arc(p.x, yy, p.r, 0, Math.PI*2); ctx.fill();
    });
    ctx.restore(); return;
  }
  if (type === 'bokeh') {
    grad([[0,'#0a0f0a'],[0.5,'#13180d'],[1,'#080a06']]);
    const ps = particlesRef.current || [];
    ctx.save();
    ps.forEach(function(p){
      const yy = ((p.y - t*p.s*0.4) % (H+200)+ (H+200)) % (H+200) - 100;
      const g = ctx.createRadialGradient(p.x, yy, 0, p.x, yy, p.r);
      g.addColorStop(0,'rgba(230,200,90,0.22)'); g.addColorStop(1,'rgba(230,200,90,0)');
      ctx.globalAlpha = 0.4 + 0.4*Math.sin(t*0.5 + p.ph);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, yy, p.r, 0, Math.PI*2); ctx.fill();
    });
    ctx.restore(); return;
  }
  if (type === 'kaaba') {
    grad([[0,'#0b0b14'],[0.5,'#1a1426'],[1,'#070710']]);
    const r = ctx.createRadialGradient(W/2, H*0.5, 0, W/2, H*0.5, H*0.55);
    r.addColorStop(0,'rgba(200,167,39,0.14)'); r.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = r; ctx.fillRect(0,0,W,H);
    const ps = particlesRef.current || [];
    ctx.save(); ctx.fillStyle = 'rgba(230,200,90,0.8)';
    ps.forEach(function(p){
      const yy = ((p.y - t*p.s*0.5) % H + H) % H;
      ctx.globalAlpha = 0.25 + 0.5*Math.abs(Math.sin(t*0.7 + p.ph));
      ctx.beginPath(); ctx.arc(p.x, yy, p.r*0.7, 0, Math.PI*2); ctx.fill();
    });
    ctx.restore(); return;
  }
  ctx.fillStyle = '#000'; ctx.fillRect(0,0,W,H);
}

/* ─── Fast text+watermark blit (uses pre-computed lines from cache) ─── */
function drawTextAndWatermark(ctx, W, H, s, fadeAlpha, cache) {
  const fa = fadeAlpha == null ? 1 : fadeAlpha;
  const showAr = s.textMode !== 'french';
  const showFr = s.textMode !== 'arabic';
  const COL = { white: '#fff', gold: '#e6c84a', outline: '#fff' };
  const fillCol = COL[s.textColor] || '#fff';
  const fontId = s.fontId || 'Amiri';
  const fScale = s.fontScale || 1;
  const arSz = Math.round(W * 0.052 * fScale);
  const arFont = 'bold ' + arSz + 'px "' + fontId + '", "Amiri", serif';
  const arLines = (cache && cache.arLines) || [];
  const arLH = arSz * 1.65, arTH = arLines.length * arLH;
  const frSz = Math.round(W * 0.036 * fScale);
  const frFont = frSz + 'px "Plus Jakarta Sans", sans-serif';
  const frLines = (cache && cache.frLines) || [];
  const frLH = frSz * 1.5, frTH = frLines.length * frLH;
  const gap = (showAr && showFr) ? frSz * 2.1 : 0;
  const blockH = arTH + gap + frTH;
  const textPos = s.textPos || 'center';
  let topY;
  if (textPos === 'top') topY = H * 0.16;
  else if (textPos === 'bottom') topY = H * 0.80 - blockH;
  else topY = H / 2 - blockH / 2;
  const paint = function(line, x, yy, font, isAr) {
    ctx.font = font;
    if (s.textColor === 'outline') {
      ctx.lineWidth = Math.round((isAr ? arSz : frSz) * 0.14);
      ctx.strokeStyle = 'rgba(0,0,0,0.92)'; ctx.lineJoin = 'round';
      ctx.strokeText(line, x, yy);
    }
    ctx.fillStyle = fillCol;
    ctx.fillText(line, x, yy); ctx.fillText(line, x, yy);
  };
  if (showAr && arLines.length) {
    ctx.save(); ctx.globalAlpha = fa;
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = W*0.018; ctx.shadowOffsetY = 2;
    let y = topY;
    arLines.forEach(function(line) { paint(line, W/2, y + arSz, arFont, true); y += arLH; });
    ctx.restore();
  }
  if (showFr && frLines.length) {
    ctx.save(); ctx.globalAlpha = fa * 0.92;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = W*0.014; ctx.shadowOffsetY = 2;
    let fy = topY + arTH + gap;
    frLines.forEach(function(line) { paint(line, W/2, fy, frFont, false); fy += frLH; });
    ctx.restore();
  }
  if (s.watermark) {
    ctx.save(); ctx.globalAlpha = 0.6;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 8;
    ctx.font = '600 ' + Math.round(W * 0.026) + 'px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(s.watermark, W / 2, H - H * 0.035);
    ctx.restore();
  }
}

/* ─── Render a single studio frame (used by live preview AND offline export) ─── */
function renderStudioFrame(ctx, W, H, s, t, particles, fadeAlpha, bgVideo, bgImg) {
  ctx.clearRect(0, 0, W, H);
  if (s.bgType === 'video' && bgVideo && bgVideo.readyState >= 2) {
    const sc = Math.max(W / bgVideo.videoWidth, H / bgVideo.videoHeight);
    ctx.drawImage(bgVideo, (W - bgVideo.videoWidth * sc) / 2, (H - bgVideo.videoHeight * sc) / 2, bgVideo.videoWidth * sc, bgVideo.videoHeight * sc);
    ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(0, 0, W, H);
  } else if (s.bgType === 'image' && bgImg && bgImg.complete && bgImg.naturalWidth) {
    const sc = Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight);
    ctx.drawImage(bgImg, (W - bgImg.naturalWidth * sc) / 2, (H - bgImg.naturalHeight * sc) / 2, bgImg.naturalWidth * sc, bgImg.naturalHeight * sc);
    ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(0, 0, W, H);
  } else {
    drawProceduralBg(ctx, W, H, s.bgType, t, particles);
  }
  const vg = ctx.createRadialGradient(W/2, H/2, H*0.25, W/2, H/2, H*0.72);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,0,0.45)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (s.verse) {
    const fa = fadeAlpha == null ? 1 : fadeAlpha;
    const showAr = s.textMode !== 'french';
    const showFr = s.textMode !== 'arabic';
    const COL = { white: '#fff', gold: '#e6c84a', outline: '#fff' };
    const fillCol = COL[s.textColor] || '#fff';
    const fontId = s.fontId || 'Amiri';
    const fScale = s.fontScale || 1;
    const arSz = Math.round(W * 0.052 * fScale);
    const arFont = 'bold ' + arSz + 'px "' + fontId + '", "Amiri", serif';
    const arLines = showAr ? wrapCanvasText(ctx, s.verse.ar || '', W - W*0.12, arFont) : [];
    const arLH = arSz * 1.65, arTH = arLines.length * arLH;
    const frSz = Math.round(W * 0.036 * fScale);
    const frFont = frSz + 'px "Plus Jakarta Sans", sans-serif';
    const frLines = showFr ? wrapCanvasText(ctx, s.verse.fr || '', W - W*0.14, frFont) : [];
    const frLH = frSz * 1.5, frTH = frLines.length * frLH;
    const gap = (showAr && showFr) ? frSz * 2.1 : 0;
    const blockH = arTH + gap + frTH;
    const textPos = s.textPos || 'center';
    let topY;
    if (textPos === 'top') topY = H * 0.16;
    else if (textPos === 'bottom') topY = H * 0.80 - blockH;
    else topY = H / 2 - blockH / 2;
    const paint = function(line, x, yy, font, isAr) {
      ctx.font = font;
      if (s.textColor === 'outline') {
        ctx.lineWidth = Math.round((isAr ? arSz : frSz) * 0.14);
        ctx.strokeStyle = 'rgba(0,0,0,0.92)'; ctx.lineJoin = 'round';
        ctx.strokeText(line, x, yy);
      }
      ctx.fillStyle = fillCol;
      ctx.fillText(line, x, yy); ctx.fillText(line, x, yy);
    };
    if (showAr) {
      ctx.save(); ctx.globalAlpha = fa;
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = W*0.018; ctx.shadowOffsetY = 2;
      let y = topY;
      arLines.forEach(function(line) { paint(line, W/2, y + arSz, arFont, true); y += arLH; });
      ctx.restore();
    }
    if (showFr) {
      ctx.save(); ctx.globalAlpha = fa * 0.92;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = W*0.014; ctx.shadowOffsetY = 2;
      let fy = topY + arTH + gap;
      frLines.forEach(function(line) { paint(line, W/2, fy, frFont, false); fy += frLH; });
      ctx.restore();
    }
  } else if (s.loading != null) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = Math.round(W * 0.04) + 'px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(s.loading ? 'Chargement…' : 'Aperçu de la vidéo', W / 2, H / 2);
  }
  if (s.watermark) {
    ctx.save(); ctx.globalAlpha = 0.6;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 8;
    ctx.font = '600 ' + Math.round(W * 0.026) + 'px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(s.watermark, W / 2, H - H * 0.035);
    ctx.restore();
  }
}

/* ─── Video Creator Page ─── */
function VideoCreatorPage({ navigate }) {
  const FONT_OPTIONS = [
  { id: 'Amiri', label: 'Amiri' },
  { id: 'Scheherazade New', label: 'Scheherazade' },
  { id: 'Noto Naskh Arabic', label: 'Noto Naskh' },
  { id: 'Lateef', label: 'Lateef' },
  { id: 'Reem Kufi', label: 'Reem Kufi' },
  { id: 'Aref Ruqaa', label: 'Aref Ruqaa' },
  { id: 'Markazi Text', label: 'Markazi Text' },
  { id: 'Cairo', label: 'Cairo' },
  { id: 'serif', label: 'Classique' }];


  const [surahNum, setSurahNum] = React.useState(1);
  const [ayahNum, setAyahNum] = React.useState(1);
  const [verseCount, setVerseCount] = React.useState(3);
  const [reciterId, setReciterId] = React.useState('Alafasy_128kbps');
  const [fontId, setFontId] = React.useState('Amiri');
  const [bgType, setBgType] = React.useState('black');
  const [verseData, setVerseData] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isCreating, setIsCreating] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusMsg, setStatusMsg] = React.useState('');
  const [downloadUrl, setDownloadUrl] = React.useState(null);
  const [isPreviewLoading, setIsPreviewLoading] = React.useState(false);
  const [customMp3, setCustomMp3] = React.useState(null); // { url, name }
  const [mp3Timestamps, setMp3Timestamps] = React.useState(null); // array of seconds, one per verse
  const [isMarking, setIsMarking] = React.useState(false);
  const [markingIndex, setMarkingIndex] = React.useState(0);
  const [markingTexts, setMarkingTexts] = React.useState([]);
  const [step, setStep] = React.useState(1); // wizard: 1=config, 2=audio, 3=export
  const [audioMode, setAudioMode] = React.useState('auto'); // 'auto' | 'custom'
  const [markingCountdown, setMarkingCountdown] = React.useState(null); // null | 3 | 2 | 1
  const [showProGate, setShowProGate] = React.useState(false);
  const [showGuestGate, setShowGuestGate] = React.useState(false);
  // ── New studio options ──
  const [aspect, setAspect] = React.useState('9:16');      // 9:16 | 1:1 | 16:9
  const [textMode, setTextMode] = React.useState('both');  // both | arabic | french
  const [textColor, setTextColor] = React.useState('white');// white | gold | outline
  const [fontScale, setFontScale] = React.useState(1);     // 0.8 – 1.3
  const [textPos, setTextPos] = React.useState('center');  // top | center | bottom
  const [watermark, setWatermark] = React.useState('');
  const [exportFormat, setExportFormat] = React.useState('mp4'); // detected at export
  const [freeDlUsed, setFreeDlUsed] = React.useState(false);
  const { isPro, user } = useAuth();

  // À chaque changement d'étape du wizard, remonter en haut de page
  React.useEffect(function () {
    try { window.scrollTo(0, 0); } catch (e) {}
  }, [step]);

  // Track free download usage per logged-in user
  React.useEffect(function () {
    if (user && !isPro) {
      try { setFreeDlUsed(localStorage.getItem('hm_free_dl_' + user.uid) === '1'); } catch (e) {}
    } else {
      setFreeDlUsed(false);
    }
  }, [user, isPro]);

  const triggerFreeDownload = function () {
    if (!downloadUrl) return;
    if (!user) { setShowGuestGate(true); return; }
    try { localStorage.setItem('hm_free_dl_' + user.uid, '1'); } catch (e) {}
    setFreeDlUsed(true);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = 'recitation-' + surah.fr + '-' + ayahNum + '-' + verseCount + 'v.' + exportFormat;
    document.body.appendChild(a); a.click(); a.remove();
  };

  const DIMS = { '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080] };
  const cw = DIMS[aspect][0], ch = DIMS[aspect][1];
  const particlesRef = React.useRef(null);

  const canvasRef = React.useRef(null);
  const audioRef = React.useRef(null);
  const bgVideoRef = React.useRef(null);
  const bgImgRef = React.useRef(null);
  const animRef = React.useRef(null);
  const recorderRef = React.useRef(null);
  const previewRef = React.useRef(null);
  const chunksRef = React.useRef([]);
  const bgUrlRef = React.useRef(null);
  const customMp3UrlRef = React.useRef(null);
  const markingRef = React.useRef(null); // { actx, src, startTime, count }
  const genAudioRef = React.useRef(null); // playback during video generation
  const cvDataRef = React.useRef({ verse: null, bgType: 'black', fontId: 'Amiri', surahName: '', ayahNum: 1, loading: false });

  // Stop ALL audio on unmount (user navigates away)
  React.useEffect(function () {
    return function () {
      // Stop preview audio
      if (previewRef.current) {
        if (previewRef.current.stopExtra) previewRef.current.stopExtra();
        try { previewRef.current.stop(); } catch (e) {}
        previewRef.current = null;
      }
      // Stop calibration audio
      if (markingRef.current) {
        try { if (markingRef.current.src) markingRef.current.src.stop(); } catch (e) {}
        try { markingRef.current.actx.close(); } catch (e) {}
        markingRef.current = null;
      }
      // Stop generation playback audio
      if (genAudioRef.current) {
        try { genAudioRef.current.stop(); } catch (e) {}
        genAudioRef.current = null;
      }
      // Stop the HTML audio element used by preview
      if (audioRef.current) {
        try { audioRef.current.pause(); audioRef.current.removeAttribute('src'); audioRef.current.load(); } catch (e) {}
      }
      // Cancel any active recorder
      if (recorderRef.current) {
        try { if (recorderRef.current.state !== 'inactive') recorderRef.current.stop(); } catch (e) {}
        recorderRef.current = null;
      }
      // Stop RAF loop
      if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    };
  }, []);
  const fadeRef = React.useRef({ alpha: 1, prevVerse: null }); // for verse fade transitions

  const surah = SURAHS.find((s) => s.n === surahNum) || SURAHS[0];
  const maxAyah = surah.a;
  const maxVerseCount = maxAyah - ayahNum + 1;

  // Load Arabic fonts once
  React.useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Scheherazade+New:wght@400;700&family=Noto+Naskh+Arabic:wght@400;700&family=Lateef:wght@400;700&family=Reem+Kufi:wght@400;700&family=Aref+Ruqaa:wght@400;700&family=Markazi+Text:wght@400;700&family=Cairo:wght@400;700&display=swap';
    document.head.appendChild(link);
    return () => {try {document.head.removeChild(link);} catch (e) {}};
  }, []);

  // Reset ayah on surah change
  React.useEffect(() => {if (ayahNum > maxAyah) setAyahNum(1);}, [surahNum]);
  // Clamp verseCount
  React.useEffect(() => {if (verseCount > maxVerseCount) setVerseCount(Math.max(1, maxVerseCount));}, [ayahNum, surahNum]);
  // Sync canvas data ref with current state
  React.useEffect(() => {
    cvDataRef.current = Object.assign({}, cvDataRef.current, { verse: verseData, bgType, fontId, surahName: surah.fr, ayahNum, loading, textMode, textColor, fontScale, textPos, watermark });
  }, [verseData, bgType, fontId, surah, ayahNum, loading, textMode, textColor, fontScale, textPos, watermark]);

  // Resize canvas when aspect ratio changes (render loop reads canvas.width/height each frame)
  React.useEffect(() => {
    if (canvasRef.current) { canvasRef.current.width = cw; canvasRef.current.height = ch; }
    particlesRef.current = null; // re-seed particles for new dims
  }, [aspect, cw, ch]);

  // Invalidate existing download when any setting that affects output changes
  React.useEffect(() => {
    if (downloadUrl) { try { URL.revokeObjectURL(downloadUrl); } catch (e) {} setDownloadUrl(null); }
  }, [surahNum, ayahNum, verseCount, reciterId, fontId, bgType, audioMode, customMp3, aspect, textMode, textColor, fontScale, textPos, watermark, mp3Timestamps]);


  // Fetch preview verse
  React.useEffect(() => {
    setLoading(true);
    setVerseData(null);
    fetch('https://api.alquran.cloud/v1/ayah/' + surahNum + ':' + ayahNum + '/editions/quran-simple,fr.hamidullah').
    then((r) => r.json()).
    then((d) => {if (d.code === 200) setVerseData({ ar: d.data[0].text, fr: d.data[1].text });}).
    catch(() => {}).
    finally(() => setLoading(false));
  }, [surahNum, ayahNum]);

  // Canvas loop — runs ONCE, reads canvasRef.current on EVERY frame so it follows canvas across step changes
  React.useEffect(() => {
    function render() {
      const canvas = canvasRef.current;
      if (!canvas) { animRef.current = requestAnimationFrame(render); return; }
      const ctx = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height;
      const cd = cvDataRef.current;
      if (cd.verse !== fadeRef.current.prevVerse) { fadeRef.current.alpha = 0; fadeRef.current.prevVerse = cd.verse; }
      if (fadeRef.current.alpha < 1) fadeRef.current.alpha = Math.min(1, fadeRef.current.alpha + 0.045);
      renderStudioFrame(ctx, W, H, cd, performance.now() / 1000, particlesRef, fadeRef.current.alpha, bgVideoRef.current, bgImgRef.current);
      animRef.current = requestAnimationFrame(render);
    }
    render();
    return function () {if (animRef.current) cancelAnimationFrame(animRef.current);};
  }, []);

  const getAudioUrl = function (sNum, aNum) {
    return 'https://everyayah.com/data/' + reciterId + '/' + String(sNum).padStart(3, '0') + String(aNum).padStart(3, '0') + '.mp3';
  };

  const stopPreview = function () {
    if (previewRef.current) {
      if (previewRef.current.stopExtra) previewRef.current.stopExtra();
      previewRef.current.stop();
      previewRef.current = null;
    }
  };

  const startPreview = async function () {
    stopPreview();
    setIsPreviewLoading(true);
    let stopped = false;
    const audio = audioRef.current;
    if (!audio) { setIsPreviewLoading(false); return; }
    const timeouts = [];
    previewRef.current = {
      stop: function () {
        stopped = true;
        timeouts.forEach(clearTimeout);
        try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) {}
        setIsPlaying(false); setIsPreviewLoading(false);
      },
      stopExtra: function () { timeouts.forEach(clearTimeout); }
    };

    const actualCount = Math.min(verseCount, maxAyah - ayahNum + 1);
    const vNums = Array.from({ length: actualCount }, function (_, i) { return ayahNum + i; });

    // Fetch verse texts in parallel
    const texts = await Promise.all(vNums.map(function (vNum) {
      return fetch('https://api.alquran.cloud/v1/ayah/' + surahNum + ':' + vNum + '/editions/quran-simple,fr.hamidullah')
        .then(function (r) { return r.json(); })
        .then(function (d) { return d.code === 200 ? { ar: d.data[0].text, fr: d.data[1].text } : { ar: '', fr: '' }; })
        .catch(function () { return { ar: '', fr: '' }; });
    }));
    if (stopped) return;

    // ── Custom MP3 path ──
    if (customMp3 && customMp3.url) {
      // Get boundaries: prefer manual, else auto-detect via Web Audio decode
      let boundaries = mp3Timestamps && mp3Timestamps.length === actualCount ? mp3Timestamps : null;
      if (!boundaries) {
        try {
          const actx = new (window.AudioContext || window.webkitAudioContext)();
          const ab = await fetch(customMp3.url).then(function (r) { return r.arrayBuffer(); });
          const buf = await actx.decodeAudioData(ab);
          boundaries = detectVerseBoundaries(buf, actualCount);
          actx.close().catch(function () {});
        } catch (e) { boundaries = vNums.map(function (_, i) { return i * 3; }); }
      }
      if (stopped) return;
      setIsPreviewLoading(false);
      setIsPlaying(true);
      audio.src = customMp3.url;
      audio.onended = function () { if (!stopped) { setIsPlaying(false); } };
      texts.forEach(function (t, i) {
        const delayMs = boundaries[i] * 1000;
        if (delayMs < 20) {
          cvDataRef.current = Object.assign({}, cvDataRef.current, { verse: t, ayahNum: vNums[i], loading: false });
        } else {
          timeouts.push(setTimeout(function () {
            if (!stopped) cvDataRef.current = Object.assign({}, cvDataRef.current, { verse: t, ayahNum: vNums[i], loading: false });
          }, delayMs));
        }
      });
      try { await audio.play(); } catch (e) { setIsPlaying(false); setIsPreviewLoading(false); }
      return;
    }

    // ── Auto reciter path: play each verse sequentially via HTMLAudioElement ──
    setIsPreviewLoading(false);
    setIsPlaying(true);
    cvDataRef.current = Object.assign({}, cvDataRef.current, { verse: null, loading: false });

    for (let i = 0; i < vNums.length; i++) {
      if (stopped) break;
      cvDataRef.current = Object.assign({}, cvDataRef.current, { verse: texts[i], ayahNum: vNums[i], loading: false });
      audio.src = getAudioUrl(surahNum, vNums[i]);
      try {
        await new Promise(function (resolve) {
          audio.onended = resolve;
          audio.onerror = resolve;
          const p = audio.play();
          if (p && p.catch) p.catch(resolve);
        });
      } catch (e) { break; }
    }

    if (!stopped) setIsPlaying(false);
    previewRef.current = null;
  };

  const handleBgUpload = function (e) {
    const file = e.target.files[0];if (!file) return;
    if (bgUrlRef.current) URL.revokeObjectURL(bgUrlRef.current);
    const url = URL.createObjectURL(file);bgUrlRef.current = url;
    if (file.type.startsWith('video/')) {
      setBgType('video');
      if (bgVideoRef.current) {bgVideoRef.current.src = url;bgVideoRef.current.loop = true;bgVideoRef.current.muted = true;bgVideoRef.current.play().catch(function () {});}
    } else {
      const img = new Image();img.onload = function () {bgImgRef.current = img;};img.src = url;
      setBgType('image');
    }
  };

  const handleMp3Upload = function (e) {
    const file = e.target.files[0];if (!file) return;
    if (customMp3UrlRef.current) URL.revokeObjectURL(customMp3UrlRef.current);
    const url = URL.createObjectURL(file);
    customMp3UrlRef.current = url;
    setCustomMp3({ url: url, name: file.name });
  };

  // One-click templates: combo of background + font + color + position
  const TEMPLATES = [
    { id: 'emouvant',  name: 'Émouvant',  emoji: '💚', bg: 'emerald', font: 'Amiri',          color: 'white',   pos: 'center' },
    { id: 'nuit',      name: 'Nuit',      emoji: '🌙', bg: 'night',   font: 'Scheherazade New',color: 'white',   pos: 'center' },
    { id: 'energique', name: 'Énergique', emoji: '🔥', bg: 'sunset',  font: 'Reem Kufi',       color: 'gold',    pos: 'bottom' },
    { id: 'minimal',   name: 'Minimal',   emoji: '⚪', bg: 'black',   font: 'Aref Ruqaa',      color: 'white',   pos: 'center' },
    { id: 'sacre',     name: 'Sacré',     emoji: '🕋', bg: 'kaaba',   font: 'Amiri',           color: 'gold',    pos: 'center' },
    { id: 'doré',      name: 'Doré',      emoji: '✨', bg: 'bokeh',   font: 'Cairo',           color: 'gold',    pos: 'center' },
  ];
  const applyTemplate = function (tpl) {
    setBgType(tpl.bg); setFontId(tpl.font); setTextColor(tpl.color); setTextPos(tpl.pos);
  };

  const clearCustomMp3 = function () {
    if (customMp3UrlRef.current) {URL.revokeObjectURL(customMp3UrlRef.current);customMp3UrlRef.current = null;}
    setCustomMp3(null);
    setMp3Timestamps(null);
    setIsMarking(false);
    if (markingRef.current) {try {markingRef.current.src.stop();} catch (e) {}markingRef.current.actx.close().catch(function () {});markingRef.current = null;}
  };

  const stopMarkingSession = function () {
    if (markingRef.current) {
      try {if (markingRef.current.src) markingRef.current.src.stop();} catch (e) {}
      markingRef.current.actx.close().catch(function () {});
      markingRef.current = null;
    }
    setIsMarking(false);
    setMarkingCountdown(null);
  };

  const startMarking = async function () {
    stopPreview();
    stopMarkingSession();
    setMp3Timestamps(null);
    const actualCount = Math.min(verseCount, maxAyah - ayahNum + 1);
    if (!customMp3 || !customMp3.url || actualCount < 1) return;

    // Fetch all verse texts in parallel
    const textFetches = Array.from({ length: actualCount }, function (_, i) {
      const vNum = ayahNum + i;
      return fetch('https://api.alquran.cloud/v1/ayah/' + surahNum + ':' + vNum + '/editions/quran-simple,fr.hamidullah').
      then(function (r) {return r.json();}).
      then(function (d) {return d.code === 200 ? { ar: d.data[0].text, fr: d.data[1].text, vNum: vNum } : { ar: '', fr: '', vNum: vNum };}).
      catch(function () {return { ar: '', fr: '', vNum: vNum };});
    });

    const [mp3ArrayBuf, ...texts] = await Promise.all([
    fetch(customMp3.url).then(function (r) {return r.arrayBuffer();}),
    ...textFetches]
    );

    const actx = new (window.AudioContext || window.webkitAudioContext)();
    await actx.resume();
    const mp3Buf = await actx.decodeAudioData(mp3ArrayBuf);

    // Store decoded audio in ref with pending flag — useEffect will start it after countdown
    markingRef.current = { actx, mp3Buf, count: actualCount, pending: true, src: null, startTime: null };

    // Show overlay + kick off countdown via state (useEffect drives the ticks)
    setMarkingTexts(texts);
    setMp3Timestamps([0]);
    setMarkingIndex(1);
    setIsMarking(true);
    setMarkingCountdown(3);
  };

  // Countdown ticker — each tick is a proper React state update driven by useEffect
  React.useEffect(function () {
    if (markingCountdown === null) return;

    if (markingCountdown > 0) {
      const t = setTimeout(function () {
        setMarkingCountdown(function (c) { return c - 1; });
      }, 1000);
      return function () { clearTimeout(t); };
    }

    // markingCountdown === 0 → "Go!" shown for 600ms then start audio
    const t = setTimeout(function () {
      setMarkingCountdown(null);
      if (!markingRef.current || !markingRef.current.pending) return;
      var m = markingRef.current;
      var src = m.actx.createBufferSource();
      src.buffer = m.mp3Buf;
      src.connect(m.actx.destination);
      var startTime = m.actx.currentTime;
      markingRef.current = { actx: m.actx, src: src, startTime: startTime, count: m.count };
      src.onended = function () { setIsMarking(false); markingRef.current = null; };
      src.start(0);
    }, 600);
    return function () { clearTimeout(t); };
  }, [markingCountdown]);

  const markNext = function () {
    if (!markingRef.current || !isMarking) return;
    const { actx, startTime, count } = markingRef.current;
    const t = actx.currentTime - startTime;
    setMp3Timestamps(function (prev) {return prev ? [...prev, t] : [0, t];});
    setMarkingIndex(function (prev) {
      const next = prev + 1;
      if (next >= count) {
        // All verses marked — stop audio
        setTimeout(stopMarkingSession, 300);
      }
      return next;
    });
  };

  // Spacebar listener for calibration — much more precise than mouse click
  React.useEffect(function () {
    if (!isMarking) return;
    function onKey(e) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (!markingRef.current) return;
        const { actx, startTime, count } = markingRef.current;
        const t = actx.currentTime - startTime;
        setMp3Timestamps(function (prev) { return prev ? [...prev, t] : [0, t]; });
        setMarkingIndex(function (prev) {
          const next = prev + 1;
          if (next >= count) setTimeout(stopMarkingSession, 300);
          return next;
        });
      }
    }
    window.addEventListener('keydown', onKey);
    return function () { window.removeEventListener('keydown', onKey); };
  }, [isMarking]);

  // Build the audio plan (concat each verse, return concatenated AudioBuffer + per-verse start times)
  const buildAudioPlan = async function (actx) {
    const actualCount = Math.min(verseCount, maxAyah - ayahNum + 1);
    const verses = await Promise.all(Array.from({ length: actualCount }, async function (_, i) {
      const vNum = ayahNum + i;
      try {
        const res = await fetch('https://api.alquran.cloud/v1/ayah/' + surahNum + ':' + vNum + '/editions/quran-simple,fr.hamidullah');
        const d = await res.json();
        return d.code === 200 ? { ar: d.data[0].text, fr: d.data[1].text, ayah: vNum } : { ar: '', fr: '', ayah: vNum };
      } catch (e) { return { ar: '', fr: '', ayah: vNum }; }
    }));

    // Custom MP3 path: single buffer, boundaries from calibration or auto-detect
    if (customMp3 && customMp3.url) {
      const ab = await fetch(customMp3.url).then(function (r) { return r.arrayBuffer(); });
      const buf = await actx.decodeAudioData(ab);
      const boundaries = (mp3Timestamps && mp3Timestamps.length === verses.length)
        ? mp3Timestamps.slice() : detectVerseBoundaries(buf, verses.length);
      return { verses: verses, audioBuf: buf, starts: boundaries, totalDur: buf.duration };
    }

    // Auto reciter path: fetch each verse mp3, concat into one AudioBuffer
    const bufs = await Promise.all(verses.map(function (v) {
      return fetch(getAudioUrl(surahNum, v.ayah))
        .then(function (r) { return r.arrayBuffer(); })
        .then(function (b) { return actx.decodeAudioData(b); })
        .catch(function () { return null; });
    }));
    const sr = (bufs.find(function (b) { return b; }) || { sampleRate: 44100 }).sampleRate;
    const channels = Math.max.apply(null, bufs.map(function (b) { return b ? b.numberOfChannels : 1; }));
    const starts = []; let cursor = 0;
    bufs.forEach(function (b) { starts.push(cursor); if (b) cursor += b.duration; });
    const totalSamples = Math.ceil(cursor * sr);
    const out = actx.createBuffer(channels, totalSamples, sr);
    for (let i = 0; i < bufs.length; i++) {
      const b = bufs[i]; if (!b) continue;
      const offsetSamples = Math.floor(starts[i] * sr);
      for (let c = 0; c < channels; c++) {
        const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
        out.getChannelData(c).set(src, offsetSamples);
      }
    }
    return { verses: verses, audioBuf: out, starts: starts, totalDur: cursor };
  };

  // ── Offline encoder via WebCodecs + mp4-muxer ──
  const createVideoOffline = async function () {
    if (!window.VideoEncoder || !window.AudioEncoder) return false;
    /* mp4-muxer n'est utile qu'ici : chargé au premier export plutôt qu'à
       chaque visite de l'accueil. */
    if (!window.Mp4Muxer) {
      try { await hmLoadScript('https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.5/build/mp4-muxer.min.js'); }
      catch (e) { return false; }
      if (!window.Mp4Muxer) return false;
    }
    // Drop FPS aggressively for static content — text is stationary, eyes won't notice.
    // Animated bgs need more frames; static ones can run at 4 fps with no visual loss.
    const ANIMATED_BG_FPS = { stars: 1, night: 1, kaaba: 1, bokeh: 1, video: 1 };
    const FPS = ANIMATED_BG_FPS[bgType] ? 15 : 4;
    const W = cw, H = ch;
    const supportH264 = await VideoEncoder.isConfigSupported({ codec: 'avc1.42E01F', width: W, height: H, bitrate: 4_000_000, framerate: FPS }).then(function (r) { return r && r.supported; }).catch(function () { return false; });
    if (!supportH264) return false;

    setStatusMsg('Chargement des versets…');
    setProgress(2);
    const actx = new (window.OfflineAudioContext || window.AudioContext)(2, 44100 * 2, 44100); // throwaway just for decode
    let plan;
    try { plan = await buildAudioPlan(actx); } catch (e) { return false; }
    if (!plan || !plan.audioBuf || plan.totalDur < 0.1) return false;

    // ── Play audio during generation using the AudioContext created at user click ──
    try {
      const slot = genAudioRef.current;
      if (slot && slot.ctx && !slot.started) {
        try { await slot.ctx.resume(); } catch(e){}
        const psrc = slot.ctx.createBufferSource();
        psrc.buffer = plan.audioBuf;
        psrc.connect(slot.ctx.destination);
        slot.src = psrc; slot.started = true;
        psrc.onended = function(){
          try { slot.ctx.close(); } catch(e){}
          if (genAudioRef.current === slot) genAudioRef.current = null;
        };
        psrc.start(0);
      }
    } catch (e) {}

    const totalFrames = Math.ceil(plan.totalDur * FPS);
    setProgress(10);

    // Muxer
    const muxer = new window.Mp4Muxer.Muxer({
      target: new window.Mp4Muxer.ArrayBufferTarget(),
      video: { codec: 'avc', width: W, height: H, frameRate: FPS },
      audio: { codec: 'aac', sampleRate: plan.audioBuf.sampleRate, numberOfChannels: Math.min(2, plan.audioBuf.numberOfChannels) },
      fastStart: 'in-memory',
    });

    const videoEncoder = new VideoEncoder({
      output: function (chunk, meta) { muxer.addVideoChunk(chunk, meta); },
      error: function (e) { console.error('VideoEncoder error', e); },
    });
    videoEncoder.configure({ codec: 'avc1.42E01F', width: W, height: H, bitrate: 4_000_000, framerate: FPS, latencyMode: 'realtime', avc: { format: 'avc' } });

    const audioEncoder = new AudioEncoder({
      output: function (chunk, meta) { muxer.addAudioChunk(chunk, meta); },
      error: function (e) { console.error('AudioEncoder error', e); },
    });
    const audioChannels = Math.min(2, plan.audioBuf.numberOfChannels);
    audioEncoder.configure({ codec: 'mp4a.40.2', sampleRate: plan.audioBuf.sampleRate, numberOfChannels: audioChannels, bitrate: 128_000 });

    // ── Render video frames offline ──
    setStatusMsg('Rendu vidéo…');
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const ctx = off.getContext('2d', { alpha: false });
    const particles = { current: null };
    const baseSettings = { bgType, fontId, textMode, textColor, fontScale, textPos, watermark };
    const FADE_DURATION = 0.4; // seconds

    // Pre-render static backgrounds once (huge speedup for non-animated bg types)
    const ANIMATED_BG = { stars: 1, night: 1, kaaba: 1, bokeh: 1, video: 1 };
    const isAnimatedBg = ANIMATED_BG[bgType] === 1;
    let bgCache = null;
    if (!isAnimatedBg) {
      bgCache = document.createElement('canvas');
      bgCache.width = W; bgCache.height = H;
      const bctx = bgCache.getContext('2d', { alpha: false });
      // Draw bg + vignette into cache using a no-text settings object
      renderStudioFrame(bctx, W, H, { bgType: bgType, verse: null, loading: null }, 0, { current: null }, 1, null, bgImgRef.current);
    }

    // Pre-compute per-verse text layouts to avoid wrapCanvasText on every frame
    const TEXT_CACHE = plan.verses.map(function (v) {
      const tmp = document.createElement('canvas').getContext('2d');
      const showAr = textMode !== 'french';
      const showFr = textMode !== 'arabic';
      const arSz = Math.round(W * 0.052 * fontScale);
      const arFont = 'bold ' + arSz + 'px "' + fontId + '", "Amiri", serif';
      const frSz = Math.round(W * 0.036 * fontScale);
      const frFont = frSz + 'px "Plus Jakarta Sans", sans-serif';
      return {
        arLines: showAr ? wrapCanvasText(tmp, v.ar || '', W - W*0.12, arFont) : [],
        frLines: showFr ? wrapCanvasText(tmp, v.fr || '', W - W*0.14, frFont) : [],
      };
    });

    let lastYield = performance.now();
    let lastFrameKey = '';
    for (let f = 0; f < totalFrames; f++) {
      const t = f / FPS;
      let vIdx = 0;
      for (let i = plan.starts.length - 1; i >= 0; i--) { if (t >= plan.starts[i]) { vIdx = i; break; } }
      const verse = plan.verses[vIdx];
      const tInto = t - plan.starts[vIdx];
      const fade = Math.min(1, tInto / FADE_DURATION);
      // Skip redraw if static bg + settled fade + same verse — canvas already correct
      const fadeBucket = fade >= 1 ? 'S' : Math.round(fade * 20);
      const frameKey = vIdx + ':' + fadeBucket;
      const needsRedraw = isAnimatedBg || frameKey !== lastFrameKey;
      if (needsRedraw) {
        if (bgCache) {
          ctx.drawImage(bgCache, 0, 0);
          drawTextAndWatermark(ctx, W, H, Object.assign({}, baseSettings, { verse: { ar: verse.ar, fr: verse.fr }, ayahNum: verse.ayah }), fade, TEXT_CACHE[vIdx]);
        } else {
          const settings = Object.assign({}, baseSettings, { verse: { ar: verse.ar, fr: verse.fr }, ayahNum: verse.ayah, loading: null });
          renderStudioFrame(ctx, W, H, settings, t, particles, fade, null, bgImgRef.current);
        }
        lastFrameKey = frameKey;
      }
      const frame = new VideoFrame(off, { timestamp: Math.round(t * 1_000_000), duration: Math.round(1_000_000 / FPS) });
      videoEncoder.encode(frame, { keyFrame: f % (FPS * 2) === 0 });
      frame.close();
      if (videoEncoder.encodeQueueSize > 24) {
        await new Promise(function (r) { setTimeout(r, 0); });
      }
      const now = performance.now();
      if (now - lastYield > 120) {
        const pct = Math.round((f / totalFrames) * 100);
        setProgress(10 + Math.round((f / totalFrames) * 70));
        setStatusMsg('Encodage… ' + pct + '%');
        await new Promise(function (r) { setTimeout(r, 0); });
        lastYield = performance.now();
      }
    }

    setStatusMsg('Encodage audio…');
    setProgress(82);
    // Feed audio in 1-second chunks
    const sr = plan.audioBuf.sampleRate;
    const chunkFrames = sr * 5; // 5s chunks — fewer encode calls
    const numFrames = plan.audioBuf.length;
    // Interleave channels into Float32 planar packed
    for (let pos = 0; pos < numFrames; pos += chunkFrames) {
      const size = Math.min(chunkFrames, numFrames - pos);
      const planar = new Float32Array(size * audioChannels);
      for (let c = 0; c < audioChannels; c++) {
        planar.set(plan.audioBuf.getChannelData(c).subarray(pos, pos + size), c * size);
      }
      const ad = new AudioData({
        format: 'f32-planar',
        sampleRate: sr,
        numberOfFrames: size,
        numberOfChannels: audioChannels,
        timestamp: Math.round((pos / sr) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(ad);
      ad.close();
      if (audioEncoder.encodeQueueSize > 8) {
        await new Promise(function (r) { setTimeout(r, 1); });
      }
    }

    setStatusMsg('Finalisation…');
    setProgress(95);
    await videoEncoder.flush();
    await audioEncoder.flush();
    muxer.finalize();
    const buf = muxer.target.buffer;
    const blob = new Blob([buf], { type: 'video/mp4' });
    setExportFormat('mp4');
    setDownloadUrl(URL.createObjectURL(blob));
    setIsCreating(false); setProgress(0); setStatusMsg('');
    try { actx.close && actx.close(); } catch (e) {}
    return true;
  };

  // ── Realtime fallback (MediaRecorder) for browsers without WebCodecs ──
  const createVideoRealtime = async function () {
    const actx = new (window.AudioContext || window.webkitAudioContext)();
    actx.resume().catch(function () {});
    const audioDest = actx.createMediaStreamDestination();
    const canvas = canvasRef.current;
    const actualCount = Math.min(verseCount, maxAyah - ayahNum + 1);
    setStatusMsg('Chargement des versets…');
    const verses = await Promise.all(Array.from({ length: actualCount }, async function (_, i) {
      const vNum = ayahNum + i;
      try {
        const res = await fetch('https://api.alquran.cloud/v1/ayah/' + surahNum + ':' + vNum + '/editions/quran-simple,fr.hamidullah');
        const d = await res.json();
        return d.code === 200 ? { ar: d.data[0].text, fr: d.data[1].text, ayah: vNum } : { ar: '', fr: '', ayah: vNum };
      } catch (e) { return { ar: '', fr: '', ayah: vNum }; }
    }));
    setProgress(25);
    setStatusMsg('Enregistrement…');
    const cvStream = canvas.captureStream(30);
    const tracks = cvStream.getVideoTracks().slice();
    audioDest.stream.getAudioTracks().forEach(function (t) { tracks.push(t); });
    const finalStream = new MediaStream(tracks);
    const MP4_TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=h264', 'video/mp4'];
    const WEBM_TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    let mime = '', isMp4 = false;
    for (const m of MP4_TYPES) { if (MediaRecorder.isTypeSupported(m)) { mime = m; isMp4 = true; break; } }
    if (!mime) for (const m of WEBM_TYPES) { if (MediaRecorder.isTypeSupported(m)) { mime = m; break; } }
    const outType = isMp4 ? 'video/mp4' : 'video/webm';
    setExportFormat(isMp4 ? 'mp4' : 'webm');
    const rec = new MediaRecorder(finalStream, { mimeType: mime, videoBitsPerSecond: 8000000 });
    chunksRef.current = [];
    rec.ondataavailable = function (ev) { if (ev.data.size > 0) chunksRef.current.push(ev.data); };
    rec.onstop = function () {
      const blob = new Blob(chunksRef.current, { type: outType });
      setDownloadUrl(URL.createObjectURL(blob));
      setIsCreating(false); setProgress(0); setStatusMsg('');
      actx.close().catch(function () {});
    };
    recorderRef.current = rec;
    rec.start(100);
    if (customMp3 && customMp3.url) {
      try {
        const mp3ArrayBuf = await fetch(customMp3.url).then(function (r) { return r.arrayBuffer(); });
        const mp3Buf = await actx.decodeAudioData(mp3ArrayBuf);
        const boundaries = mp3Timestamps && mp3Timestamps.length === verses.length ? mp3Timestamps : detectVerseBoundaries(mp3Buf, verses.length);
        setProgress(50);
        verses.forEach(function (v, i) {
          const delayMs = boundaries[i] * 1000;
          const apply = function () {
            cvDataRef.current = Object.assign({}, cvDataRef.current, { verse: { ar: v.ar, fr: v.fr }, ayahNum: v.ayah });
            setProgress(50 + Math.round((i + 1) / verses.length * 50));
            setStatusMsg('Verset ' + (i + 1) + ' / ' + verses.length + '…');
          };
          if (delayMs < 20) apply(); else setTimeout(apply, delayMs);
        });
        await new Promise(function (resolve) {
          const src = actx.createBufferSource();
          src.buffer = mp3Buf;
          src.connect(audioDest); src.connect(actx.destination);
          src.onended = resolve; src.start(0);
        });
      } catch (e) { setStatusMsg('Erreur MP3'); }
      rec.stop();
      return;
    }
    const audioPending = verses.map(function (v) {
      return fetch(getAudioUrl(surahNum, v.ayah)).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return actx.decodeAudioData(b); }).catch(function () { return null; });
    });
    for (let i = 0; i < verses.length; i++) {
      const v = verses[i];
      cvDataRef.current = Object.assign({}, cvDataRef.current, { verse: { ar: v.ar, fr: v.fr }, ayahNum: v.ayah });
      setStatusMsg('Verset ' + (i + 1) + ' / ' + verses.length + '…');
      const audioBuf = await audioPending[i];
      if (audioBuf) {
        await new Promise(function (resolve) {
          const src = actx.createBufferSource();
          src.buffer = audioBuf;
          src.connect(audioDest); src.connect(actx.destination);
          src.onended = resolve; src.start(0);
        });
      }
      setProgress(25 + Math.round((i + 1) / verses.length * 75));
    }
    rec.stop();
  };

  const createVideoAuto = async function () {
    if (isCreating) return;
    setIsCreating(true); setProgress(0); setDownloadUrl(null);
    setStatusMsg('Préparation…');

    // Create playback AudioContext SYNCHRONOUSLY within user gesture so autoplay isn't blocked.
    // Stored in ref; createVideoOffline picks it up later when plan is ready.
    try {
      if (genAudioRef.current) { try { genAudioRef.current.stop(); } catch(e){} }
      const pactx = new (window.AudioContext || window.webkitAudioContext)();
      try { pactx.resume(); } catch(e){}
      genAudioRef.current = { ctx: pactx, src: null, started: false, stop: function(){ try { if(this.src) this.src.stop(); } catch(e){} try { pactx.close(); } catch(e){} genAudioRef.current = null; } };
    } catch (e) {}

    try {
      const ok = await createVideoOffline();
      if (ok) return;
    } catch (e) { console.warn('Offline encode failed, falling back to realtime', e); }
    // Fallback realtime
    setStatusMsg('Mode compatible — enregistrement en temps réel…');
    try { await createVideoRealtime(); } catch (e) {
      setStatusMsg('Erreur génération');
      setIsCreating(false); setProgress(0);
    }
  };

  const selStyle = { width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 10, color: '#fff', padding: '10px 14px', fontSize: 14, cursor: 'pointer', outline: 'none', fontFamily: 'Plus Jakarta Sans,sans-serif', WebkitAppearance: 'none', appearance: 'none' };
  const panelStyle = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 20 };
  const secLabel = { color: 'rgba(255,255,255,0.42)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', margin: '0 0 14px' };
  const fieldLabel = { color: 'rgba(255,255,255,0.36)', fontSize: 12, display: 'block', marginBottom: 6 };
  const optBtn = function (active) {return { background: active ? 'rgba(200,167,39,0.14)' : 'rgba(255,255,255,0.03)', border: active ? '1px solid rgba(200,167,39,0.38)' : '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '9px 14px', cursor: 'pointer', color: active ? '#c8a727' : 'rgba(255,255,255,0.65)', fontSize: 13, fontWeight: 600, textAlign: 'left', transition: 'all 0.15s', fontFamily: 'Plus Jakarta Sans,sans-serif' };};
  const smallBtn = { background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, color: '#fff', padding: '9px 13px', cursor: 'pointer', fontSize: 15, fontFamily: 'Plus Jakarta Sans,sans-serif' };

  const actualCount = Math.min(verseCount, maxAyah - ayahNum + 1);
  const calibrated = mp3Timestamps && mp3Timestamps.length === actualCount;

  const STEP_LABELS = ['Configuration', 'Audio', 'Aperçu & Export'];

  const btnPrimary = { background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#f5edd8', padding: '13px 32px', borderRadius: 12, fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', transition: 'transform 0.15s' };
  const btnSecondary = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.75)', padding: '12px 24px', borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif' };

  return (
    <div className="fade-up" style={{ minHeight: '100vh', paddingBottom: 80, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>

      {/* Fixed back button */}
      <button onClick={() => navigate('home')} className="hm-fixed-back" style={{ position: 'fixed', top: 20, left: 20, zIndex: 300, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '10px 18px', borderRadius: 12, fontSize: 15, fontWeight: 700, cursor: 'pointer', backdropFilter: 'blur(8px)', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>← Retour</button>

      {/* Hidden elements */}
      <audio ref={audioRef} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onEnded={() => setIsPlaying(false)} />
      <video ref={bgVideoRef} style={{ display: 'none' }} muted loop playsInline />

      {/* ── Header ── */}
      <div style={{ textAlign: 'center', padding: '90px 20px 40px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 20, padding: '5px 16px', marginBottom: 16 }}>
          <span style={{ fontSize: 14 }}>🎬</span>
          <span style={{ color: '#c8a727', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Studio Vidéo</span>
        </div>
        <h1 style={{ fontSize: 'clamp(32px,6vw,56px)', fontWeight: 900, letterSpacing: '-1.5px', lineHeight: 1.05, margin: '0 0 12px', color: '#fff' }}>
          Crée ta <span style={{ color: '#c8a727' }}>vidéo</span> coran
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.42)', fontSize: 14, margin: 0 }}>Prête pour TikTok & Instagram Reels</p>
      </div>

      {/* ── Stepper ── */}
      <div style={{ maxWidth: 560, margin: '0 auto 36px', padding: '0 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
          {STEP_LABELS.map((lbl, i) => {
            const s = i + 1;
            const done = step > s;
            const active = step === s;
            return (
              <React.Fragment key={s}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1 }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, transition: 'all 0.25s', background: done ? '#a8801a' : active ? 'rgba(200,167,39,0.18)' : 'rgba(255,255,255,0.06)', border: done ? 'none' : active ? '2px solid #c8a727' : '1.5px solid rgba(255,255,255,0.12)', color: done ? '#fff' : active ? '#c8a727' : 'rgba(255,255,255,0.3)', cursor: done ? 'pointer' : 'default' }}
                    onClick={() => { if (done) setStep(s); }}>
                    {done ? '✓' : s}
                  </div>
                  <span className="studio-stepper-label" style={{ fontSize: 11, fontWeight: 600, color: active ? '#c8a727' : done ? 'rgba(200,167,39,0.7)' : 'rgba(255,255,255,0.25)', whiteSpace: 'nowrap' }}>{lbl}</span>
                </div>
                {i < 2 && <div style={{ flex: 1, height: 2, background: done ? '#c8a727' : 'rgba(255,255,255,0.08)', marginBottom: 22, transition: 'background 0.3s' }} />}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      <div style={{ maxWidth: 1060, margin: '0 auto', padding: '0 16px' }}>

        {/* ══════════════════════════════════════
            ÉTAPE 1 — Configuration (2-col)
        ══════════════════════════════════════ */}
        {step === 1 && (
          <div className="studio-step1-grid" style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 28, alignItems: 'start' }}>

            {/* Step header spanning full width */}
            <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#fff', flexShrink: 0 }}>1</div>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff', letterSpacing: '-0.3px' }}>Configuration de la vidéo</span>
              <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.07)' }} />
            </div>

            {/* LEFT — Config panels */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* Templates 1-clic */}
              <div style={panelStyle}>
                <p style={secLabel}>⚡ Styles rapides</p>
                <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, margin: '0 0 12px', lineHeight: 1.5 }}>1 clic = fond + police + couleur assortis</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7 }}>
                  {TEMPLATES.map(tpl => {
                    const on = bgType === tpl.bg && fontId === tpl.font && textColor === tpl.color && textPos === tpl.pos;
                    return (
                      <button key={tpl.id} onClick={() => applyTemplate(tpl)} style={{ ...optBtn(on), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '10px 4px', textAlign: 'center' }}>
                        <span style={{ fontSize: 18, lineHeight: 1 }}>{tpl.emoji}</span>
                        <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1 }}>{tpl.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sourate & Versets */}
              <div style={panelStyle}>
                <p style={secLabel}>📖 Sourate & Versets</p>
                <label style={fieldLabel}>Sourate</label>
                <div style={{ position: 'relative', marginBottom: 14 }}>
                  <select value={surahNum} onChange={e => setSurahNum(Number(e.target.value))} style={selStyle}>
                    {SURAHS.map(s => <option key={s.n} value={s.n} style={{ background: '#061a0c' }}>{s.n}. {s.fr} — {s.ar}</option>)}
                  </select>
                  <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.3)', pointerEvents: 'none', fontSize: 11 }}>▼</span>
                </div>
                <label style={fieldLabel}>Verset de départ (1–{maxAyah})</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <button onClick={() => setAyahNum(a => Math.max(1, a - 1))} style={smallBtn}>−</button>
                  <input type="number" min={1} max={maxAyah} value={ayahNum} onChange={e => setAyahNum(Math.min(maxAyah, Math.max(1, Number(e.target.value))))} style={{ ...selStyle, width: 70, textAlign: 'center' }} />
                  <button onClick={() => setAyahNum(a => Math.min(maxAyah, a + 1))} style={smallBtn}>+</button>
                </div>
                <label style={fieldLabel}>Nombre de versets (1–{maxVerseCount})</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button onClick={() => setVerseCount(v => Math.max(1, v - 1))} style={smallBtn}>−</button>
                  <input type="number" min={1} max={maxVerseCount} value={verseCount} onChange={e => setVerseCount(Math.min(maxVerseCount, Math.max(1, Number(e.target.value) || 1)))} style={{ ...selStyle, width: 80, textAlign: 'center' }} />
                  <button onClick={() => setVerseCount(v => Math.min(maxVerseCount, v + 1))} style={smallBtn}>+</button>
                  <button onClick={() => setVerseCount(maxVerseCount)} style={{ ...smallBtn, fontSize: 12, padding: '9px 10px', color: 'rgba(200,167,39,0.7)', borderColor: 'rgba(200,167,39,0.2)' }}>Tout</button>
                </div>
                {verseCount > 1 && <p style={{ color: 'rgba(200,167,39,0.6)', fontSize: 12, margin: '10px 0 0' }}>Versets {ayahNum} → {Math.min(ayahNum + verseCount - 1, maxAyah)} · {surah.fr}</p>}
              </div>

              {/* Police */}
              <div style={panelStyle}>
                <p style={secLabel}>✍️ Police arabe</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                  {FONT_OPTIONS.map(f => (
                    <button key={f.id} onClick={() => setFontId(f.id)} style={{ ...optBtn(fontId === f.id), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '8px 6px', textAlign: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1 }}>{f.label}</span>
                      <span style={{ fontFamily: `"${f.id}", serif`, fontSize: 16, opacity: 0.8, direction: 'rtl', lineHeight: 1.2 }}>بسم الله</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Arrière-plan */}
              <div style={panelStyle}>
                <p style={secLabel}>🖼 Arrière-plan</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7, marginBottom: 8 }}>
                  {BG_PRESETS.map(b => (
                    <button key={b.id} onClick={() => setBgType(b.id)} style={{ ...optBtn(bgType === b.id), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '10px 4px', textAlign: 'center' }}>
                      <span style={{ fontSize: 18, lineHeight: 1 }}>{b.emoji}</span>
                      <span style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.1 }}>{b.label}</span>
                    </button>
                  ))}
                </div>
                <label style={{ ...optBtn(bgType === 'video' || bgType === 'image'), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                  📁 Importer ma vidéo / image
                  <input type="file" accept="video/*,image/*" onChange={handleBgUpload} style={{ display: 'none' }} />
                </label>
              </div>

              {/* Format */}
              <div style={panelStyle}>
                <p style={secLabel}>📐 Format</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7 }}>
                  {[['9:16','TikTok / Reels'],['1:1','Post carré'],['16:9','YouTube']].map(a => (
                    <button key={a[0]} onClick={() => setAspect(a[0])} style={{ ...optBtn(aspect === a[0]), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '10px 4px', textAlign: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 800, lineHeight: 1 }}>{a[0]}</span>
                      <span style={{ fontSize: 9, opacity: 0.7, lineHeight: 1.1 }}>{a[1]}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Police */}
              <div style={panelStyle}>
                <p style={secLabel}>✍️ Police arabe</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                  {FONT_OPTIONS.map(f => (
                    <button key={f.id} onClick={() => setFontId(f.id)} style={{ ...optBtn(fontId === f.id), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '8px 6px', textAlign: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1 }}>{f.label}</span>
                      <span style={{ fontFamily: `"${f.id}", serif`, fontSize: 16, opacity: 0.8, direction: 'rtl', lineHeight: 1.2 }}>بسم الله</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Texte */}
              <div style={panelStyle}>
                <p style={secLabel}>🔤 Texte affiché</p>
                <label style={fieldLabel}>Contenu</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7, marginBottom: 14 }}>
                  {[['both','Arabe + FR'],['arabic','Arabe seul'],['french','FR seul']].map(m => (
                    <button key={m[0]} onClick={() => setTextMode(m[0])} style={{ ...optBtn(textMode === m[0]), padding: '9px 4px', textAlign: 'center', fontSize: 11 }}>{m[1]}</button>
                  ))}
                </div>
                <label style={fieldLabel}>Couleur</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7, marginBottom: 14 }}>
                  {[['white','Blanc'],['gold','Doré'],['outline','Contour']].map(c => (
                    <button key={c[0]} onClick={() => setTextColor(c[0])} style={{ ...optBtn(textColor === c[0]), padding: '9px 4px', textAlign: 'center', fontSize: 11 }}>{c[1]}</button>
                  ))}
                </div>
                <label style={fieldLabel}>Position</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7, marginBottom: 14 }}>
                  {[['top','Haut'],['center','Centre'],['bottom','Bas']].map(p => (
                    <button key={p[0]} onClick={() => setTextPos(p[0])} style={{ ...optBtn(textPos === p[0]), padding: '9px 4px', textAlign: 'center', fontSize: 11 }}>{p[1]}</button>
                  ))}
                </div>
                <label style={fieldLabel}>Taille du texte — {Math.round(fontScale*100)}%</label>
                <input type="range" min={0.8} max={1.3} step={0.05} value={fontScale} onChange={e => setFontScale(Number(e.target.value))} style={{ width: '100%', accentColor: '#c8a727' }} />
              </div>

              {/* Watermark */}
              <div style={panelStyle}>
                <p style={secLabel}>🏷 Ta signature (option)</p>
                <input type="text" value={watermark} maxLength={30} onChange={e => setWatermark(e.target.value)} placeholder="@ton_pseudo" style={selStyle} />
                <p style={{ color: 'rgba(255,255,255,0.28)', fontSize: 11, margin: '8px 0 0' }}>Affichée en bas de la vidéo.</p>
              </div>

            </div>

            {/* RIGHT — Live preview (sticky) */}
            <div className="studio-preview-sticky" style={{ position: 'sticky', top: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', margin: 0 }}>Aperçu en direct</p>
              <div style={{ background: '#000', borderRadius: 18, overflow: 'hidden', boxShadow: '0 16px 48px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.07)' }}>
                <canvas ref={canvasRef} className="studio-canvas-preview" width={cw} height={ch} style={{ display: 'block', height: aspect === '16:9' ? 'auto' : '74vh', width: aspect === '16:9' ? 'min(100%,520px)' : 'auto', maxHeight: 660, maxWidth: '100%' }} />
              </div>
              <p style={{ color: 'rgba(255,255,255,0.2)', fontSize: 11, margin: 0, textAlign: 'center' }}>Format {aspect} · {cw}×{ch} HD</p>
              <button onClick={() => setStep(2)} style={{ ...btnPrimary, padding: '13px 48px' }} onMouseEnter={e => e.currentTarget.style.transform='scale(1.03)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
                Suivant — Choisir l'audio →
              </button>
            </div>

          </div>
        )}

        {/* ══════════════════════════════════════
            ÉTAPE 2 — Audio
        ══════════════════════════════════════ */}
        {step === 2 && (
          <div className="studio-step2" style={{ maxWidth: 560, margin: '0 auto' }}>

            {/* Step header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#fff', flexShrink: 0 }}>2</div>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff', letterSpacing: '-0.3px' }}>Choix de l'audio</span>
              <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.07)' }} />
            </div>

            {/* Mode toggle */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 28 }}>
              {[
                { id: 'auto', icon: '🎙', title: 'Récitation automatique', desc: 'Choisis un récitateur parmi notre sélection' },
                { id: 'custom', icon: '🎵', title: 'Importer mon audio', desc: 'Utilise ta propre récitation MP3' }
              ].map(m => (
                <button key={m.id} onClick={() => setAudioMode(m.id)} style={{ background: audioMode === m.id ? 'rgba(200,167,39,0.10)' : 'rgba(255,255,255,0.03)', border: audioMode === m.id ? '2px solid rgba(200,167,39,0.5)' : '1.5px solid rgba(255,255,255,0.09)', borderRadius: 16, padding: '18px 16px', cursor: 'pointer', textAlign: 'left', transition: 'all 0.18s', fontFamily: 'Plus Jakarta Sans,sans-serif' }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>{m.icon}</div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: audioMode === m.id ? '#c8a727' : '#fff', marginBottom: 4 }}>{m.title}</div>
                  <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', lineHeight: 1.4 }}>{m.desc}</div>
                </button>
              ))}
            </div>

            {/* Auto récitateur */}
            {audioMode === 'auto' && (
              <div style={panelStyle}>
                <p style={secLabel}>Récitateur</p>
                {(() => {
                  const RECITER_DESC = {
                    'Alafasy_128kbps': 'Koweït · Classique',
                    'Abdurrahmaan_As-Sudais_192kbps': 'Médine · Majestueux',
                    'Saood_ash-Shuraym_128kbps': 'Médine · Puissant',
                    'Yasser_Ad-Dussary_128kbps': 'Arabie · Émouvant',
                    'Abdul_Basit_Murattal_192kbps': 'Égypte · Traditionnel',
                    'Husary_128kbps': 'Égypte · Tarteel',
                    'Nasser_Alqatami_128kbps': 'Koweït · Melodieux',
                    'MaherAlMuaiqly128kbps': 'Médine · Energique',
                  };
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      {RECITERS.map(r => (
                        <button key={r.id} onClick={() => setReciterId(r.id)} style={{ ...optBtn(reciterId === r.id), display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: '10px 12px' }}>
                          <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>🎙 {r.name}</span>
                          <span style={{ fontSize: 11, color: reciterId === r.id ? 'rgba(200,167,39,0.65)' : 'rgba(255,255,255,0.35)', lineHeight: 1.2, fontWeight: 400 }}>{RECITER_DESC[r.id] || ''}</span>
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Custom MP3 */}
            {audioMode === 'custom' && (
              <div style={panelStyle}>
                <p style={secLabel}>Ta récitation MP3</p>

                {!customMp3 ? (
                  <label style={{ display: 'block', cursor: 'pointer' }}>
                    <div style={{ border: '2px dashed rgba(200,167,39,0.3)', borderRadius: 14, padding: '32px 20px', textAlign: 'center', background: 'rgba(200,167,39,0.03)', transition: 'all 0.2s' }}
                      onMouseEnter={e => e.currentTarget.style.borderColor='rgba(200,167,39,0.55)'}
                      onMouseLeave={e => e.currentTarget.style.borderColor='rgba(200,167,39,0.3)'}>
                      <div style={{ fontSize: 36, marginBottom: 10 }}>🎙</div>
                      <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: 600, margin: '0 0 6px' }}>Clique ou glisse ton fichier ici</p>
                      <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 12, margin: 0 }}>MP3, M4A, AAC, WAV</p>
                    </div>
                    <input type="file" accept="audio/*" onChange={handleMp3Upload} style={{ display: 'none' }} />
                  </label>
                ) : (
                  <div>
                    {/* File loaded */}
                    <div style={{ background: 'rgba(200,167,39,0.07)', border: '1px solid rgba(200,167,39,0.2)', borderRadius: 12, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                      <span style={{ fontSize: 22 }}>🎵</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ color: '#c8a727', fontSize: 13, fontWeight: 700, margin: '0 0 2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{customMp3.name}</p>
                        <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, margin: 0 }}>Audio chargé</p>
                      </div>
                      <button onClick={clearCustomMp3} style={{ background: 'none', border: 'none', color: 'rgba(255,100,100,0.6)', cursor: 'pointer', fontSize: 18 }}>✕</button>
                    </div>

                    {/* Calibration status */}
                    {calibrated ? (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(74,222,128,0.07)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 10, padding: '10px 14px', marginBottom: 10 }}>
                          <span>✅</span>
                          <span style={{ color: '#4ade80', fontSize: 13, fontWeight: 700 }}>Synchronisation calibrée — {mp3Timestamps.length} versets</span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                          {mp3Timestamps.map((t, i) => {
                            const m = Math.floor(t/60), s = (t%60).toFixed(1);
                            return <span key={i} style={{ background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 6, padding: '3px 8px', fontSize: 11, color: 'rgba(74,222,128,0.8)', fontFamily: 'monospace' }}>V{i+1} {m>0?m+'m':''}{s}s</span>;
                          })}
                        </div>
                        <button onClick={startMarking} style={{ width: '100%', ...optBtn(false), textAlign: 'center' }}>🔄 Re-calibrer</button>
                      </div>
                    ) : (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.18)', borderRadius: 10, padding: '12px 14px', marginBottom: 12 }}>
                          <span style={{ flexShrink: 0 }}>✨</span>
                          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12.5, lineHeight: 1.5 }}><strong style={{ color: '#4ade80' }}>Synchro automatique activée.</strong> Les versets s'affichent tout seuls — tu peux générer direct. Pour un calage parfait, calibre à la main (optionnel).</span>
                        </div>
                        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '14px 16px', marginBottom: 14 }}>
                          <p style={{ color: 'rgba(255,255,255,0.5)', fontWeight: 700, fontSize: 12, margin: '0 0 8px' }}>Calibration manuelle — 3 étapes</p>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {['Ton audio se lance automatiquement', 'Appuie sur ESPACE dès que chaque verset commence', 'La synchro est sauvegardée pour ta vidéo'].map((t, i) => (
                              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 20, height: 20, borderRadius: '50%', background: 'rgba(200,167,39,0.15)', border: '1px solid rgba(200,167,39,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#c8a727', fontWeight: 700, flexShrink: 0 }}>{i+1}</div>
                                <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13 }}>{t}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <button onClick={startMarking} style={{ ...optBtn(false), width: '100%', padding: '13px 0', textAlign: 'center' }}>
                          🎯 Calibrer manuellement (optionnel)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 28 }}>
              <button onClick={() => setStep(1)} style={btnSecondary}>← Retour</button>
              <button onClick={() => setStep(3)}
                style={btnPrimary}
                onMouseEnter={e => e.currentTarget.style.transform='scale(1.03)'}
                onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
                Suivant — Aperçu & Export →
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════
            ÉTAPE 3 — Aperçu & Export
        ══════════════════════════════════════ */}
        {step === 3 && (
          <div>
            {/* Step header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#fff', flexShrink: 0 }}>3</div>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff', letterSpacing: '-0.3px' }}>Aperçu & Export</span>
              <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.07)' }} />
            </div>

            {/* 2-col grid desktop / 1-col mobile */}
            <div className="studio-step3-grid" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 32, alignItems: 'start' }}>

              {/* LEFT — Canvas sticky */}
              <div className="studio-step3-canvas" style={{ position: 'sticky', top: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div style={{ background: '#000', borderRadius: 20, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.07)' }}>
                  <canvas ref={canvasRef} width={cw} height={ch} style={{ display: 'block', height: aspect === '16:9' ? 'auto' : '62vh', width: aspect === '16:9' ? 'min(100%,480px)' : 'auto', maxHeight: 620, maxWidth: '100%' }} />
                </div>
                <p style={{ color: 'rgba(255,255,255,0.2)', fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', margin: 0 }}>{aspect} · {cw}×{ch} HD</p>
              </div>

              {/* RIGHT — Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                {/* Summary — 3 compact info rows */}
                <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden' }}>
                  {[
                    { icon: '📖', label: 'Sourate', value: `${surah.fr} · V${ayahNum}${verseCount>1?' → '+Math.min(ayahNum+verseCount-1,maxAyah):''}  (${verseCount} verset${verseCount>1?'s':''})`, color: '#c8a727' },
                    { icon: '🎙', label: 'Audio', value: audioMode === 'auto' ? (RECITERS.find(r=>r.id===reciterId)?.name||reciterId) : (customMp3?.name||'MP3 importé'), color: '#60a5fa' },
                    { icon: '📐', label: 'Format', value: `${aspect} · ${cw}×${ch}`, color: 'rgba(255,255,255,0.6)' },
                    { icon: '🖼', label: 'Fond', value: (BG_PRESETS.find(b=>b.id===bgType)?.label) || (bgType==='video'?'Vidéo importée':bgType==='image'?'Image importée':bgType), color: 'rgba(255,255,255,0.6)' },
                    { icon: '✍️', label: 'Police', value: FONT_OPTIONS.find(f=>f.id===fontId)?.label||fontId, color: 'rgba(255,255,255,0.6)' },
                  ].filter(Boolean).map((row, i, arr) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: i < arr.length-1 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                      <span style={{ fontSize: 16, width: 22, textAlign: 'center', flexShrink: 0 }}>{row.icon}</span>
                      <span style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, fontWeight: 700, width: 46, flexShrink: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{row.label}</span>
                      <span style={{ color: row.color, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.value}</span>
                    </div>
                  ))}
                </div>

                {/* Preview */}
                {!isCreating && (
                  <button onClick={isPlaying ? stopPreview : startPreview} disabled={isPreviewLoading}
                    style={{ background: isPlaying ? 'rgba(200,167,39,0.12)' : 'rgba(255,255,255,0.04)', border: `1.5px solid ${isPlaying ? 'rgba(200,167,39,0.4)' : 'rgba(255,255,255,0.12)'}`, borderRadius: 12, padding: '14px', cursor: isPreviewLoading ? 'wait' : 'pointer', color: isPlaying ? '#c8a727' : 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: 600, fontFamily: 'Plus Jakarta Sans,sans-serif', opacity: isPreviewLoading ? 0.5 : 1, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <span style={{ fontSize: 16 }}>{isPreviewLoading ? '⏳' : isPlaying ? '⏹' : '▶'}</span>
                    {isPreviewLoading ? 'Chargement…' : isPlaying ? 'Arrêter l\'aperçu' : 'Écouter l\'aperçu'}
                  </button>
                )}

                {/* Create video CTA */}
                <div>
                  {!isCreating && !downloadUrl ? (
                    <button onClick={createVideoAuto}
                      style={{ width: '100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '17px', borderRadius: 14, fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', letterSpacing: 0.2, boxShadow: '0 6px 28px rgba(200,167,39,0.3)', transition: 'transform 0.15s, box-shadow 0.15s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
                      onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; e.currentTarget.style.boxShadow='0 10px 36px rgba(200,167,39,0.4)'; }}
                      onMouseLeave={e => { e.currentTarget.style.transform=''; e.currentTarget.style.boxShadow='0 6px 28px rgba(200,167,39,0.3)'; }}>
                      <span style={{ fontSize: 18 }}>🎬</span>
                      Générer la vidéo · {verseCount} verset{verseCount>1?'s':''}
                    </button>
                  ) : isCreating ? (
                    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,0.4)', marginBottom: 10 }}>
                        <span>🎬 Génération en cours…</span>
                        <span style={{ color: '#c8a727', fontWeight: 700 }}>{progress}%</span>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 6, height: 6, overflow: 'hidden', marginBottom: 10 }}>
                        <div style={{ height: '100%', width: progress+'%', background: 'linear-gradient(90deg,#a8891f,#c4a83a)', borderRadius: 6, transition: 'width 0.4s' }} />
                      </div>
                      <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12, textAlign: 'center', margin: 0 }}>{statusMsg}</p>
                    </div>
                  ) : null}

                  {downloadUrl && (
                    isPro ? (
                      <a href={downloadUrl} download={`recitation-${surah.fr}-${ayahNum}-${verseCount}v.${exportFormat}`}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, background: 'linear-gradient(135deg,#22c55e,#16a34a)', border: 'none', color: '#fff', padding: '14px', borderRadius: 12, fontSize: 15, fontWeight: 700, textAlign: 'center', textDecoration: 'none', fontFamily: 'Plus Jakarta Sans,sans-serif', boxShadow: '0 6px 24px rgba(34,197,94,0.3)' }}>
                        <span>⬇</span> Télécharger ma vidéo (.{exportFormat})
                      </a>
                    ) : !user ? (
                      <button onClick={function(){ setShowGuestGate(true); }}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', marginTop: 12, background: 'rgba(200,167,39,0.10)', border: '1.5px solid rgba(200,167,39,0.35)', color: '#c8a727', padding: '14px', borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif' }}>
                        👤 Crée ton compte gratuit pour télécharger
                      </button>
                    ) : !freeDlUsed ? (
                      <div style={{ marginTop: 12 }}>
                        <button onClick={triggerFreeDownload}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', background: 'linear-gradient(135deg,#22c55e,#16a34a)', border: 'none', color: '#fff', padding: '14px', borderRadius: 12, fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', boxShadow: '0 6px 24px rgba(34,197,94,0.3)' }}>
                          <span>⬇</span> Télécharger ma vidéo gratuite (.{exportFormat})
                        </button>
                        <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, textAlign: 'center', margin: '8px 0 0' }}>1 téléchargement offert · puis Pro pour vidéos illimitées</p>
                      </div>
                    ) : (
                      <div style={{ marginTop: 12 }}>
                        <button onClick={function(){ setShowProGate(true); }}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', background: 'rgba(200,167,39,0.10)', border: '1.5px solid rgba(200,167,39,0.35)', color: '#c8a727', padding: '14px', borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif' }}>
                          🔒 Téléchargement gratuit utilisé — passer Pro
                        </button>
                        <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, textAlign: 'center', margin: '8px 0 0' }}>Tu as déjà utilisé ton téléchargement offert. Pro = vidéos illimitées.</p>
                      </div>
                    )
                  )}
                  {showProGate && <ProGateModal onClose={function(){ setShowProGate(false); }} navigate={navigate} />}
                  {showGuestGate && <GuestGateModal context="studio" onClose={function(){ setShowGuestGate(false); }} />}
                </div>

                {/* Back */}
                <button onClick={() => setStep(2)} style={{ ...btnSecondary, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  ← Modifier l'audio
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════
          CALIBRATION OVERLAY (full-screen)
      ══════════════════════════════════════ */}
      {isMarking && markingTexts.length > 0 && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.96)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'Plus Jakarta Sans,sans-serif' }}>

          {/* Progress dots */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 32 }}>
            {markingTexts.map((_, i) => (
              <div key={i} style={{ width: i < markingIndex ? 24 : 8, height: 8, borderRadius: 4, background: i < markingIndex ? '#c8a727' : i === markingIndex ? 'rgba(200,167,39,0.4)' : 'rgba(255,255,255,0.12)', transition: 'all 0.25s' }} />
            ))}
          </div>

          {markingCountdown !== null ? (
            /* ── COUNTDOWN phase ── */
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <div style={{ fontSize: markingCountdown === 0 ? 64 : 96, fontWeight: 900, color: markingCountdown === 0 ? '#4ade80' : '#c8a727', lineHeight: 1, transition: 'all 0.2s', fontFamily: 'Plus Jakarta Sans,sans-serif', }}>
                {markingCountdown === 0 ? 'Go !' : markingCountdown}
              </div>
              <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 14, margin: 0, textAlign: 'center' }}>
                {markingCountdown === 0 ? 'L\'audio démarre…' : 'Prépare-toi à marquer les versets'}
              </p>
            </div>
          ) : (
            /* ── MARKING phase ── */
            <React.Fragment>
              <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13, marginBottom: 8, textAlign: 'center' }}>
                Écoute l'audio — appuie sur ESPACE dès que tu entends le verset
              </p>
              <p style={{ color: '#c8a727', fontWeight: 700, fontSize: 15, marginBottom: 28, textAlign: 'center' }}>
                Verset {markingIndex} / {markingTexts.length}
              </p>

              {/* Current verse */}
              {markingTexts[markingIndex] && (
                <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(200,167,39,0.2)', borderRadius: 16, padding: '24px 28px', maxWidth: 500, width: '100%', textAlign: 'center', marginBottom: 36 }}>
                  <p style={{ fontFamily: '"Amiri", serif', fontSize: 22, color: '#e6c84a', margin: '0 0 10px', direction: 'rtl', lineHeight: 1.7 }}>{markingTexts[markingIndex].ar}</p>
                  {markingTexts[markingIndex].fr && <p style={{ color: 'rgba(255,255,255,0.38)', fontSize: 13, margin: 0, fontStyle: 'italic', lineHeight: 1.5 }}>{markingTexts[markingIndex].fr.substring(0, 80)}{markingTexts[markingIndex].fr.length > 80 ? '…' : ''}</p>}
                </div>
              )}

              {markingIndex < markingTexts.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                  {/* Giant spacebar button */}
                  <button onClick={markNext}
                    style={{ background: 'rgba(200,167,39,0.12)', border: '2px solid rgba(200,167,39,0.5)', borderRadius: 16, padding: '18px 0', width: 260, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', transition: 'all 0.1s', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}
                    onMouseDown={e => e.currentTarget.style.transform='scale(0.96)'}
                    onMouseUp={e => e.currentTarget.style.transform='scale(1)'}
                    onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
                    <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', fontWeight: 600 }}>Appuie sur</span>
                    <span style={{ fontSize: 22, color: '#c8a727', fontWeight: 900, letterSpacing: 2 }}>ESPACE</span>
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.25)' }}>ou clique ici</span>
                  </button>
                </div>
              ) : (
                <p style={{ color: '#4ade80', fontSize: 15, fontWeight: 700 }}>✅ Tous les versets marqués !</p>
              )}
            </React.Fragment>
          )}

          <button onClick={stopMarkingSession} style={{ marginTop: 24, background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(255,255,255,0.3)', fontSize: 13, padding: '9px 20px', cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif' }}>
            Annuler la calibration
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── Legal shared styles ─── */
var LS = {
  h2:  { fontFamily:'Cinzel,serif', fontSize:16, color:'#c8a727', margin:'44px 0 14px', paddingBottom:10, borderBottom:'1px solid rgba(200,167,39,0.18)', letterSpacing:'0.04em' },
  h3:  { fontSize:14, fontWeight:700, color:'rgba(240,237,230,0.9)', margin:'24px 0 8px', fontFamily:'Plus Jakarta Sans,sans-serif' },
  p:   { marginBottom:14, color:'rgba(240,237,230,0.6)', lineHeight:1.9, fontSize:14, fontFamily:'Plus Jakarta Sans,sans-serif' },
  ul:  { paddingLeft:22, marginBottom:16 },
  li:  { marginBottom:8, color:'rgba(240,237,230,0.6)', lineHeight:1.75, fontSize:14, fontFamily:'Plus Jakarta Sans,sans-serif' },
  note:{ background:'rgba(200,167,39,0.07)', border:'1px solid rgba(200,167,39,0.22)', borderRadius:10, padding:'14px 18px', marginBottom:20, fontSize:13, color:'rgba(200,167,39,0.85)', lineHeight:1.75, fontFamily:'Plus Jakarta Sans,sans-serif' },
  tag: { display:'inline-block', background:'rgba(200,167,39,0.1)', border:'1px solid rgba(200,167,39,0.2)', borderRadius:6, padding:'2px 9px', fontSize:12, color:'rgba(200,167,39,0.8)', marginRight:6, fontFamily:'Plus Jakarta Sans,sans-serif' },
};

/* ─── Legal layout wrapper ─── */
function LegalLayout({ navigate, title, date, children }) {
  React.useEffect(function() { window.scrollTo(0,0); }, []);
  return (
    <div style={{ minHeight:'100vh', background: HM_APPUI ? 'transparent' : '#030d06', color:'#f0ede6' }}>
      <Navbar navigate={navigate} />
      <div style={{ maxWidth:780, margin:'0 auto', padding: HM_APPUI ? '14px 24px 80px' : '120px 24px 80px' }}>
        <button onClick={function(){ navigate('home'); }}
          style={{ background:'none', border:'none', color:'rgba(200,167,39,0.65)', cursor:'pointer', fontSize:14, marginBottom: HM_APPUI ? 28 : 44, padding:0, display:'flex', alignItems:'center', gap:8, fontFamily:'Plus Jakarta Sans,sans-serif' }}>
          ← Retour à l'accueil
        </button>
        <div style={{ display:'flex', alignItems:'center', gap:14, marginBottom:6 }}>
          <div style={{ width:3, height:38, background:'linear-gradient(180deg,#c8a727,#a8891f)', borderRadius:2, flexShrink:0 }}/>
          <h1 style={{ fontFamily:'Cinzel,serif', fontSize:'clamp(20px,3.5vw,30px)', color:'#f0ede6', margin:0, lineHeight:1.2 }}>{title}</h1>
        </div>
        <p style={{ color:'rgba(240,237,230,0.28)', fontSize:12, marginBottom:52, marginLeft:17, fontFamily:'Plus Jakarta Sans,sans-serif' }}>Dernière mise à jour : {date || 'mai 2026'}</p>
        {children}
      </div>
    </div>
  );
}

/* ─── Payment Success Page ─── */
function PaymentSuccessPage({ navigate }) {
  const { user, isPro } = useAuth();
  const [tick, setTick] = React.useState(0);
  const [proConfirmed, setProConfirmed] = React.useState(false);
  const [checkDot, setCheckDot] = React.useState(0);

  // Option A — nouvel utilisateur non-connecté
  const [prefillEmail, setPrefillEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [setupLoading, setSetupLoading] = React.useState(false);
  const [setupError, setSetupError] = React.useState('');
  const [resetSent, setResetSent] = React.useState(false);

  // Récupérer l'email depuis le session_id Stripe
  React.useEffect(function() {
    if (user) return;
    var psid = new URLSearchParams(window.location.search).get('psid');
    if (!psid) return;
    fetch(HM_API + '/api/session-email?sid=' + psid)
      .then(function(r){ return r.json(); })
      .then(function(d){ if (d.email) setPrefillEmail(d.email); })
      .catch(function(){});
  }, []);

  // Conversion Purchase — avec le montant réel de la session Stripe.
  // Dédoublonné par session_id : cette page est rechargeable et bookmarkable,
  // sans ce garde-fou un simple F5 gonflerait les conversions déclarées.
  React.useEffect(function () {
    var psid = new URLSearchParams(window.location.search).get('psid');
    if (!psid || !window.hmPixel) return;
    var key = 'hm_purchase_tracked_' + psid;
    try { if (sessionStorage.getItem(key)) return; } catch (e) {}
    fetch(HM_API + '/api/session-email?sid=' + psid)
      .then(function (r) { return r.json(); })
      .then(function (d) {
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
        window.hmPixel.track('Purchase', {
          value: typeof d.amount === 'number' ? d.amount : 29.99,
          currency: d.currency || 'EUR',
          /* Identifiant de transaction transmis a Google : le garde-fou
             sessionStorage ci-dessus ne vaut que pour cet onglet, alors qu'un
             lien de succes rouvert ailleurs recompterait la vente. Google
             dedoublonne, lui, sur cet identifiant. */
          transaction_id: psid,
        });
      })
      .catch(function () {});
  }, []);

  // Pulse animation tick
  React.useEffect(function () {
    var t = setInterval(function () { setTick(function (n) { return n + 1; }); }, 40);
    return function () { clearInterval(t); };
  }, []);

  // Confirm Pro from Firestore — poll until isPro true (max 30s)
  React.useEffect(function () {
    if (isPro) { setProConfirmed(true); return; }
    if (!user || !window._db) return;
    var attempts = 0;
    var maxAttempts = 15;
    var interval = setInterval(function () {
      attempts++;
      window._db.collection('users').doc(user.uid).get().then(function (doc) {
        if (doc.exists && doc.data().isPro === true) {
          setProConfirmed(true);
          clearInterval(interval);
        } else if (attempts >= maxAttempts) {
          setProConfirmed(true);
          clearInterval(interval);
        }
      }).catch(function () {
        if (attempts >= maxAttempts) { setProConfirmed(true); clearInterval(interval); }
      });
    }, 2000);
    return function () { clearInterval(interval); };
  }, [user, isPro]);

  // Animated dots while waiting
  React.useEffect(function () {
    if (proConfirmed) return;
    var t = setInterval(function () { setCheckDot(function (n) { return (n + 1) % 4; }); }, 500);
    return function () { clearInterval(t); };
  }, [proConfirmed]);

  async function handleSetupAccount(e) {
    e.preventDefault();
    if (!prefillEmail || !password) return;
    setSetupLoading(true);
    setSetupError('');
    try {
      // Essayer connexion d'abord (compte existant)
      await window._auth.signInWithEmailAndPassword(prefillEmail, password);
      // Connecté → isPro arrivera via Firestore polling
    } catch(loginErr) {
      var noAccount = loginErr.code === 'auth/user-not-found' || loginErr.code === 'auth/invalid-credential';
      var wrongPwd = loginErr.code === 'auth/wrong-password' || loginErr.code === 'auth/invalid-login-credentials';
      if (noAccount) {
        // Nouveau compte → créer
        try {
          await window._auth.createUserWithEmailAndPassword(prefillEmail, password);
        } catch(createErr) {
          if (createErr.code === 'auth/email-already-in-use') {
            // Compte créé par webhook sans mot de passe → reset
            try { await window._auth.sendPasswordResetEmail(prefillEmail); setResetSent(true); }
            catch(e3) { setSetupError('Erreur : ' + e3.message); }
          } else {
            setSetupError(createErr.message);
          }
        }
      } else if (wrongPwd) {
        setSetupError('Mot de passe incorrect. Utilise ton mot de passe habituel ou réinitialise-le ci-dessous.');
      } else {
        setSetupError(loginErr.message);
      }
    }
    setSetupLoading(false);
  }

  async function handleResetPassword() {
    if (!prefillEmail) { setSetupError('Entre ton email d\'abord.'); return; }
    try {
      await window._auth.sendPasswordResetEmail(prefillEmail);
      setResetSent(true);
    } catch(e) { setSetupError('Erreur : ' + e.message); }
  }

  var ring = 'conic-gradient(#c8a727 ' + Math.min(360, tick * 6) + 'deg, rgba(255,255,255,0.06) 0deg)';

  var perks = [
    { icon: '📖', label: 'Les 38 sourates de Comprendre' },
    { icon: '🎵', label: 'Blind Test sans limite' },
    { icon: '🧠', label: 'Quiz sans limite' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(160deg,#050e08 0%,#040a06 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 20px', fontFamily: 'Plus Jakarta Sans, sans-serif', position: 'relative', overflow: 'hidden' }}>

      {/* Background glow */}
      <div style={{ position: 'absolute', top: '20%', left: '50%', transform: 'translateX(-50%)', width: 500, height: 500, borderRadius: '50%', background: 'radial-gradient(circle, rgba(200,167,39,0.07) 0%, transparent 70%)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: '-10%', left: '-10%', width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(74,222,128,0.04) 0%, transparent 70%)', pointerEvents: 'none' }} />

      {/* Spinning ring + check */}
      <div style={{ position: 'relative', marginBottom: 36 }}>
        <div style={{ width: 120, height: 120, borderRadius: '50%', background: ring, padding: 4, boxSizing: 'border-box' }}>
          <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: '#050e08', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="52" height="52" viewBox="0 0 52 52" fill="none">
              <circle cx="26" cy="26" r="25" stroke="rgba(200,167,39,0.3)" strokeWidth="1.5" fill="rgba(200,167,39,0.08)" />
              <path d="M14 27L22 35L38 18" stroke="#c8a727" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"
                strokeDasharray="38" strokeDashoffset={Math.max(0, 38 - tick * 1.2)} />
            </svg>
          </div>
        </div>
        {[[-44,-18],[44,-10],[-28,52],[38,48],[0,-50]].map(function([x,y],i){
          return <div key={i} style={{ position:'absolute', top:'50%', left:'50%', transform:`translate(${x}px,${y}px)`, fontSize: 14 + (i%2)*4, opacity: tick > 20 ? 1 : 0, transition: 'opacity 0.4s' }}>✦</div>;
        })}
      </div>

      {/* Title */}
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: 3, color: '#c8a727', textTransform: 'uppercase', marginBottom: 12 }}>Paiement confirmé</div>
        <h1 style={{ fontSize: 'clamp(28px,6vw,42px)', fontWeight: 900, color: '#fff', margin: '0 0 14px', lineHeight: 1.15 }}>
          Bienvenue dans<br /><span style={{ color: '#c8a727' }}>Héritage Pro 🌙</span>
        </h1>
        <p style={{ fontSize: 15, color: 'rgba(255,255,255,0.45)', maxWidth: 400, margin: '0 auto', lineHeight: 1.6 }}>
          Ton abonnement Pro est actif. Toutes les fonctionnalités sont débloquées.
        </p>
      </div>

      {/* Perks */}
      <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,167,39,0.18)', borderRadius: 20, padding: '24px 28px', maxWidth: 380, width: '100%', marginTop: 24, marginBottom: 28 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'rgba(200,167,39,0.7)', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 16 }}>Accès débloqué</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {perks.map(function(p, i) {
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 34, height: 34, borderRadius: 9, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{p.icon}</div>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.82)' }}>{p.label}</span>
                <span style={{ marginLeft: 'auto', fontSize: 13, color: '#4ade80' }}>✓</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Option A — Nouveau compte si non connecté */}
      {!user && !resetSent && (
        <div style={{ background: 'rgba(200,167,39,0.06)', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 18, padding: '24px 24px', maxWidth: 380, width: '100%', marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#c8a727', marginBottom: 6 }}>🔑 Accède à ton espace Pro</div>
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', marginBottom: 16, lineHeight: 1.5 }}>
            Entre l'email utilisé lors du paiement et ton mot de passe. Pas encore de compte ? Il sera créé automatiquement.
          </p>
          <form onSubmit={handleSetupAccount} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input type="email" value={prefillEmail} onChange={function(e){ setPrefillEmail(e.target.value); }} placeholder="Email utilisé lors du paiement"
              required style={{ padding: '11px 14px', borderRadius: 10, border: '1px solid rgba(200,167,39,0.3)', background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 14, fontFamily: 'Plus Jakarta Sans,sans-serif', outline: 'none', width: '100%', boxSizing: 'border-box' }} />
            <input type="password" value={password} onChange={function(e){ setPassword(e.target.value); }} placeholder="Ton mot de passe (6 car. min.)"
              required minLength="6" style={{ padding: '11px 14px', borderRadius: 10, border: '1px solid rgba(200,167,39,0.3)', background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 14, fontFamily: 'Plus Jakarta Sans,sans-serif', outline: 'none', width: '100%', boxSizing: 'border-box' }} />
            {setupError && (
              <div>
                <p style={{ color: '#f87171', fontSize: 12, margin: '0 0 4px' }}>{setupError}</p>
                <button type="button" onClick={handleResetPassword}
                  style={{ background: 'none', border: 'none', color: 'rgba(200,167,39,0.7)', fontSize: 12, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', textDecoration: 'underline', padding: 0 }}>
                  Réinitialiser mon mot de passe →
                </button>
              </div>
            )}
            <button type="submit" disabled={setupLoading}
              style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '13px', borderRadius: 10, fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif' }}>
              {setupLoading ? 'Connexion...' : 'Accéder à mon espace Pro →'}
            </button>
          </form>
        </div>
      )}

      {/* Email reset envoyé */}
      {resetSent && (
        <div style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 14, padding: '18px 20px', maxWidth: 380, width: '100%', marginBottom: 20, textAlign: 'center' }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>📬</div>
          <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.75)', lineHeight: 1.6, margin: 0, fontFamily: 'Plus Jakarta Sans,sans-serif' }}>
            Un email a été envoyé à <strong style={{ color: '#c8a727' }}>{prefillEmail}</strong> pour créer ton mot de passe. Vérifie ta boîte mail puis reviens te connecter.
          </p>
        </div>
      )}

      {/* CTA — si connecté */}
      {user && (!proConfirmed ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 44, height: 44, border: '3px solid rgba(200,167,39,0.25)', borderTopColor: '#c8a727', borderRadius: '50%', animation: 'spin 0.9s linear infinite' }} />
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
            {'Activation en cours' + '.'.repeat(checkDot)}
          </p>
        </div>
      ) : (
        <button onClick={function(){ navigate('home'); }} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '16px 40px', borderRadius: 14, fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif', boxShadow: '0 8px 32px rgba(200,167,39,0.35)', transition: 'all 0.2s' }}
          onMouseEnter={function(e){ e.currentTarget.style.transform='translateY(-2px)'; }}
          onMouseLeave={function(e){ e.currentTarget.style.transform='translateY(0)'; }}>
          Découvrir mes fonctionnalités →
        </button>
      ))}

      {/* Lien accueil si non connecté */}
      {!user && (
        <button onClick={function(){ navigate('home'); }} style={{ marginTop: 12, background: 'none', border: 'none', color: 'rgba(255,255,255,0.2)', fontSize: 12, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', textDecoration: 'underline' }}>
          Retour à l'accueil
        </button>
      )}

      <p style={{ marginTop: 16, fontSize: 11, color: 'rgba(255,255,255,0.18)', textAlign: 'center', maxWidth: 320 }}>
        Un reçu Stripe a été envoyé à ton adresse e-mail. Gestion de l'abonnement dans ton profil.
      </p>
    </div>
  );
}

/* ─── Mentions légales ─── */
function MentionsLegalesPage({ navigate }) {
  return (
    <LegalLayout navigate={navigate} title="Mentions légales" date="décembre 2026">
      <h2 style={LS.h2}>1. Éditeur du site</h2>
      <p style={LS.p}>Le site <strong>heritage-musulman.com</strong> et l'application iPhone <strong>Héritage Musulman</strong> sont édités par :</p>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Nom :</strong> Ayoub Rachidi</li>
        <li style={LS.li}><strong>Forme juridique :</strong> Entrepreneur individuel</li>
        <li style={LS.li}><strong>SIREN :</strong> 104 818 786</li>
        <li style={LS.li}><strong>Code APE :</strong> 62.01Z (Programmation informatique)</li>
        <li style={LS.li}><strong>Immatriculation RNE :</strong> 11 mai 2026</li>
        <li style={LS.li}><strong>Adresse :</strong> 25 Quai Maréchal de Lattre de Tassigny, 34200 Sète, France</li>
        <li style={LS.li}><strong>Email :</strong> contact.heritagemusulman@gmail.com</li>
      </ul>

      <h2 style={LS.h2}>2. Directeur de la publication</h2>
      <p style={LS.p}>Ayoub Rachidi, en qualité d'éditeur du site.</p>

      <h2 style={LS.h2}>3. Hébergement</h2>
      <p style={LS.p}>Le site est hébergé par :</p>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Société :</strong> Vercel Inc.</li>
        <li style={LS.li}><strong>Adresse :</strong> 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis</li>
        <li style={LS.li}><strong>Site :</strong> www.vercel.com</li>
      </ul>

      <h2 style={LS.h2}>4. Propriété intellectuelle</h2>
      <p style={LS.p}>
        L'ensemble des contenus présents sur ce site (textes, quiz, interface, vidéos générées, code source, logo) est protégé par le droit d'auteur et constitue la propriété exclusive de l'éditeur, sauf mention contraire.
      </p>
      <p style={LS.p}>
        Les versets coraniques proviennent de l'API Al-Quran Cloud (api.alquran.cloud), source ouverte et libre d'accès. Toute reproduction ou exploitation commerciale du contenu éditorial sans autorisation préalable écrite est interdite.
      </p>

      <h2 style={LS.h2}>5. Limitation de responsabilité</h2>
      <p style={LS.p}>
        L'éditeur s'efforce d'assurer l'exactitude des informations publiées mais ne saurait garantir leur exhaustivité. Il ne peut être tenu responsable des dommages directs ou indirects résultant de l'utilisation du site, d'une interruption de service ou d'une erreur de contenu.
      </p>

      <h2 style={LS.h2}>6. Liens hypertextes</h2>
      <p style={LS.p}>
        Le site peut contenir des liens vers des sites tiers. L'éditeur n'exerce aucun contrôle sur ces sites et décline toute responsabilité quant à leur contenu.
      </p>

      <h2 style={LS.h2}>7. Droit applicable</h2>
      <p style={LS.p}>
        Les présentes mentions légales sont soumises au droit français. Tout litige relatif à leur interprétation sera de la compétence exclusive des tribunaux français.
      </p>
    </LegalLayout>
  );
}

/* ─── CGU ─── */
function CguPage({ navigate }) {
  return (
    <LegalLayout navigate={navigate} title="Conditions Générales d'Utilisation">

      <h2 style={LS.h2}>Article 1 — Objet et acceptation</h2>
      <p style={LS.p}>
        Les présentes Conditions Générales d'Utilisation (CGU) régissent l'accès et l'utilisation du site <strong>heritage-musulman.fr</strong> et de l'ensemble de ses services. En créant un compte ou en utilisant le site, l'utilisateur accepte sans réserve les présentes CGU.
      </p>

      <h2 style={LS.h2}>Article 2 — Description du service</h2>
      <p style={LS.p}>Héritage Musulman est une plateforme d'apprentissage islamique francophone proposant :</p>
      <ul style={LS.ul}>
        <li style={LS.li}><span style={LS.tag}>Gratuit</span> Blind Test Coran — aperçu limité</li>
        <li style={LS.li}><span style={LS.tag}>Gratuit</span> Quiz islamiques — aperçu limité</li>
        <li style={LS.li}><span style={LS.tag}>Pro</span> Accès illimité à l'ensemble des contenus</li>
        <li style={LS.li}><span style={LS.tag}>Pro</span> Studio Vidéo — création de contenus islamiques</li>
      </ul>

      <h2 style={LS.h2}>Article 3 — Inscription et compte utilisateur</h2>
      <p style={LS.p}>
        La création d'un compte nécessite la fourniture d'une adresse email valide. L'utilisateur est seul responsable de la confidentialité de ses identifiants et de toutes les actions effectuées depuis son compte. Toute utilisation frauduleuse devra être signalée immédiatement à contact.heritagemusulman@gmail.com.
      </p>
      <p style={LS.p}>
        L'éditeur se réserve le droit de refuser l'inscription ou de supprimer un compte ne respectant pas les présentes CGU.
      </p>

      <h2 style={LS.h2}>Article 4 — Abonnement Pro et facturation</h2>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Tarif :</strong> 29,99 € TTC par an (soit 2,50 €/mois) ou 7,90 € TTC par mois. Tarif annuel réduit à 14,99 € TTC pour les visiteurs de Côte d'Ivoire, du Sénégal, du Mali, de Guinée, du Burkina Faso, du Cameroun, du Bénin, du Togo et du Niger.</li>
        <li style={LS.li}><strong>Facturation :</strong> mensuelle, automatique à la date anniversaire d'inscription</li>
        <li style={LS.li}><strong>Paiement :</strong> sécurisé via Stripe (carte bancaire)</li>
        <li style={LS.li}><strong>Résiliation :</strong> possible à tout moment depuis le profil utilisateur, sans frais. L'accès Pro reste actif jusqu'à la fin de la période en cours.</li>
      </ul>

      <h2 style={LS.h2}>Article 5 — Droit de rétractation</h2>
      <p style={LS.p}>
        Conformément aux articles L221-18 et suivants du Code de la consommation, l'utilisateur dispose d'un délai de <strong>14 jours</strong> à compter de la souscription pour exercer son droit de rétractation, sans avoir à motiver sa décision. Il lui suffit d'en faire la demande à contact.heritagemusulman@gmail.com : le remboursement intégral intervient dans les 14 jours suivant la demande, par le moyen de paiement utilisé lors de la souscription.
      </p>

      <h2 style={LS.h2}>Article 6 — Obligations de l'utilisateur</h2>
      <p style={LS.p}>L'utilisateur s'engage à :</p>
      <ul style={LS.ul}>
        <li style={LS.li}>Ne pas partager ses identifiants ou son accès avec des tiers</li>
        <li style={LS.li}>Ne pas extraire, copier ou redistribuer le contenu de la plateforme</li>
        <li style={LS.li}>Ne pas utiliser le service à des fins illicites, frauduleuses ou contraires à l'ordre public</li>
        <li style={LS.li}>Ne pas tenter de contourner les restrictions d'accès (compte Free vs Pro)</li>
        <li style={LS.li}>Fournir des informations exactes lors de l'inscription</li>
      </ul>

      <h2 style={LS.h2}>Article 7 — Propriété intellectuelle</h2>
      <p style={LS.p}>
        L'ensemble des contenus du site (quiz, interface, code, vidéos, textes éditoriaux) est la propriété exclusive de l'éditeur et protégé par le droit d'auteur français. Toute reproduction, même partielle, sans autorisation écrite préalable est interdite et constitue une contrefaçon.
      </p>
      <p style={LS.p}>
        Les versets coraniques utilisés proviennent de sources libres de droits (API Al-Quran Cloud).
      </p>

      <h2 style={LS.h2}>Article 8 — Suspension et résiliation du compte</h2>
      <p style={LS.p}>
        L'éditeur se réserve le droit de suspendre ou supprimer, sans préavis ni remboursement, tout compte ayant violé les présentes CGU. L'utilisateur peut supprimer son propre compte à tout moment depuis son profil.
      </p>

      <h2 style={LS.h2}>Article 9 — Limitation de responsabilité</h2>
      <p style={LS.p}>
        L'éditeur ne saurait être tenu responsable des interruptions de service, pertes de données, erreurs de contenu ou dommages indirects résultant de l'utilisation de la plateforme. La disponibilité du service est assurée dans la mesure du possible mais non garantie à 100 %.
      </p>

      <h2 style={LS.h2}>Article 10 — Modification des CGU</h2>
      <p style={LS.p}>
        L'éditeur se réserve le droit de modifier les présentes CGU à tout moment. Les utilisateurs seront informés par email de toute modification substantielle. La poursuite de l'utilisation du service après notification vaut acceptation des nouvelles CGU.
      </p>

      <h2 style={LS.h2}>Article 11 — Droit applicable et juridiction</h2>
      <p style={LS.p}>
        Les présentes CGU sont soumises au droit français. En cas de litige, et après tentative de résolution amiable, les tribunaux français seront seuls compétents.
      </p>
    </LegalLayout>
  );
}

/* Retirer son accord doit être aussi simple que le donner (règle CNIL) : on
   oublie le choix, on efface les cookies posés par les pixels, et le bandeau
   revient au rechargement. */
function hmCookieReset() {
  try { localStorage.removeItem('hm_cookie_consent'); } catch (e) {}
  var host = window.location.hostname.replace(/^www\./, '');
  document.cookie.split(';').forEach(function (c) {
    var n = c.split('=')[0].trim();
    if (!/^(_fb|_gcl|_ga|_tt|tt)/.test(n)) return;
    ['', '; domain=' + host, '; domain=.' + host].forEach(function (d) { document.cookie = n + '=; Max-Age=0; path=/' + d; });
  });
  window.location.reload();
}

/* ─── Politique de confidentialité ─── */
function PolitiqueConfidentialitePage({ navigate }) {
  var tableStyle = { width:'100%', borderCollapse:'collapse', marginBottom:20, fontSize:13, fontFamily:'Plus Jakarta Sans,sans-serif' };
  var thStyle    = { background:'rgba(200,167,39,0.1)', color:'rgba(200,167,39,0.85)', padding:'10px 8px', textAlign:'left', borderBottom:'1px solid rgba(200,167,39,0.2)', fontWeight:700 };
  var tdStyle    = { padding:'10px 8px', color:'rgba(240,237,230,0.6)', borderBottom:'1px solid rgba(255,255,255,0.05)', verticalAlign:'top', lineHeight:1.6 };

  return (
    <LegalLayout navigate={navigate} title="Politique de confidentialité" date="décembre 2026">

      <p style={LS.p}>
        La protection de vos données personnelles est une priorité. Cette politique décrit comment <strong>Héritage Musulman</strong> collecte, utilise et protège vos données, conformément au Règlement Général sur la Protection des Données (RGPD — UE 2016/679) et à la loi Informatique et Libertés.
      </p>

      <h2 style={LS.h2}>1. Responsable du traitement</h2>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Identité :</strong> Ayoub Rachidi — Entrepreneur individuel</li>
        <li style={LS.li}><strong>SIREN :</strong> 104 818 786</li>
        <li style={LS.li}><strong>Email :</strong> contact.heritagemusulman@gmail.com</li>
      </ul>

      <h2 style={LS.h2}>2. Données collectées</h2>
      <p style={LS.p}>Nous collectons uniquement les données utiles au fonctionnement et à l'amélioration du service :</p>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Compte :</strong> adresse email, identifiant unique (UID généré par Firebase), et votre prénom ou nom si vous l'indiquez ou si Google ou Apple nous le transmet</li>
        <li style={LS.li}><strong>Progression :</strong> mots appris, sourates, scores, invocations, série, objectif choisi et réglage du rappel. Elle est gardée sur votre appareil et, une fois connecté, sur votre compte, pour la retrouver partout</li>
        <li style={LS.li}><strong>Utilisation :</strong> écrans ouverts et étapes franchies, comptés sur votre compte{HM_NATIVE ? '' : ', et lien ou publicité par lequel vous êtes arrivé'}</li>
        <li style={LS.li}><strong>Mesure anonyme :</strong> nombre d'appareils qui atteignent chaque étape (ouverture, première leçon, offre). C'est un total par jour, sans identifiant ni lien avec vous ou votre compte</li>
        <li style={LS.li}><strong>Paiement :</strong> {HM_NATIVE ? 'géré intégralement par Apple. Nous recevons seulement l’état de votre abonnement (formule et dates), jamais vos données bancaires' : 'géré intégralement par Stripe (et PayPal si vous le choisissez) — nous ne stockons aucune donnée bancaire. Le pays de connexion, déduit de l’adresse IP, sert à afficher le bon prix et reste attaché au paiement'}</li>
      </ul>
      <p style={LS.p}>
        Nous ne collectons <strong>pas</strong> : numéro de téléphone, date de naissance, localisation précise, données sensibles (origine ethnique, convictions religieuses).
      </p>

      <h2 style={LS.h2}>3. Finalités et bases légales du traitement</h2>
      <div style={{ overflowX: 'auto' }}><table style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Donnée</th>
            <th style={thStyle}>Finalité</th>
            <th style={thStyle}>Base légale</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={tdStyle}>Adresse email, prénom</td>
            <td style={tdStyle}>Authentification, emails liés au compte et au paiement</td>
            <td style={tdStyle}>Exécution du contrat</td>
          </tr>
          <tr>
            <td style={tdStyle}>Adresse email, prénom</td>
            <td style={tdStyle}>Conseils après l'inscription et email du vendredi, avec un lien d'arrêt dans chacun</td>
            <td style={tdStyle}>Intérêt légitime</td>
          </tr>
          <tr>
            <td style={tdStyle}>Adresse email</td>
            <td style={tdStyle}>Rappel quotidien par email, désactivé par défaut</td>
            <td style={tdStyle}>Consentement</td>
          </tr>
          <tr>
            <td style={tdStyle}>Progression</td>
            <td style={tdStyle}>Sauvegarde et suivi de votre apprentissage</td>
            <td style={tdStyle}>Exécution du contrat</td>
          </tr>
          <tr>
            <td style={tdStyle}>Utilisation</td>
            <td style={tdStyle}>Comprendre ce qui marche et améliorer le service</td>
            <td style={tdStyle}>Intérêt légitime</td>
          </tr>
          <tr>
            <td style={tdStyle}>UID Firebase</td>
            <td style={tdStyle}>Gestion et sécurité du compte</td>
            <td style={tdStyle}>Exécution du contrat</td>
          </tr>
          <tr>
            <td style={tdStyle}>Données de paiement</td>
            <td style={tdStyle}>Facturation abonnement Pro</td>
            <td style={tdStyle}>Exécution du contrat + obligation légale</td>
          </tr>
          {!HM_NATIVE && (
            <tr>
              <td style={tdStyle}>Cookies publicitaires</td>
              <td style={tdStyle}>Savoir quelles publicités amènent des visiteurs</td>
              <td style={tdStyle}>Consentement</td>
            </tr>
          )}
        </tbody>
      </table></div>

      <h2 style={LS.h2}>4. Durée de conservation</h2>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Compte et progression :</strong> tant que le compte existe. Le supprimer depuis votre profil les efface immédiatement</li>
        <li style={LS.li}><strong>{HM_NATIVE ? 'Historique d’abonnement' : 'Données de paiement (Stripe)'} :</strong> jusqu'à 10 ans (obligations comptables françaises)</li>
        <li style={LS.li}><strong>Emails transactionnels :</strong> 1 an</li>
      </ul>

      <h2 style={LS.h2}>5. Sous-traitants et destinataires</h2>
      <div style={{ overflowX: 'auto' }}><table style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Sous-traitant</th>
            <th style={thStyle}>Rôle</th>
            <th style={thStyle}>Localisation</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={tdStyle}>Google Firebase</td>
            <td style={tdStyle}>Authentification, base de données</td>
            <td style={tdStyle}>États-Unis / UE</td>
          </tr>
          {HM_NATIVE ? (
            <>
              <tr>
                <td style={tdStyle}>Apple</td>
                <td style={tdStyle}>Paiement dans l’app</td>
                <td style={tdStyle}>États-Unis / UE</td>
              </tr>
              <tr>
                <td style={tdStyle}>RevenueCat</td>
                <td style={tdStyle}>Suivi de l’abonnement</td>
                <td style={tdStyle}>États-Unis</td>
              </tr>
            </>
          ) : (
            <tr>
              <td style={tdStyle}>Stripe</td>
              <td style={tdStyle}>Traitement des paiements</td>
              <td style={tdStyle}>États-Unis / UE</td>
            </tr>
          )}
          <tr>
            <td style={tdStyle}>Vercel Inc.</td>
            <td style={tdStyle}>{HM_NATIVE ? 'Hébergement des services' : 'Hébergement du site, mesure d’audience sans cookie'}</td>
            <td style={tdStyle}>États-Unis</td>
          </tr>
          <tr>
            <td style={tdStyle}>Brevo</td>
            <td style={tdStyle}>Envoi des emails</td>
            <td style={tdStyle}>France / UE</td>
          </tr>
          {!HM_NATIVE && (
            <tr>
              <td style={tdStyle}>Meta, Google Ads, TikTok</td>
              <td style={tdStyle}>Mesure des publicités, seulement avec votre accord</td>
              <td style={tdStyle}>Irlande, avec transferts hors UE</td>
            </tr>
          )}
        </tbody>
      </table></div>

      <h2 style={LS.h2}>6. Transferts hors Union Européenne</h2>
      <p style={LS.p}>
        Google Firebase, {HM_NATIVE ? 'RevenueCat' : 'Stripe'} et Vercel sont établis aux États-Unis. Ces transferts sont encadrés par les <strong>Clauses Contractuelles Types (CCT)</strong> approuvées par la Commission européenne, garantissant un niveau de protection adéquat de vos données.
      </p>

      <h2 style={LS.h2}>7. Vos droits (RGPD)</h2>
      <p style={LS.p}>Conformément aux articles 15 à 22 du RGPD, vous disposez des droits suivants :</p>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Accès</strong> — obtenir une copie de vos données personnelles</li>
        <li style={LS.li}><strong>Rectification</strong> — corriger des données inexactes</li>
        <li style={LS.li}><strong>Effacement</strong> — demander la suppression de vos données (« droit à l'oubli »)</li>
        <li style={LS.li}><strong>Limitation</strong> — restreindre le traitement dans certains cas</li>
        <li style={LS.li}><strong>Portabilité</strong> — recevoir vos données dans un format structuré</li>
        <li style={LS.li}><strong>Opposition</strong> — vous opposer à un traitement basé sur l'intérêt légitime</li>
      </ul>
      <p style={LS.p}>
        Pour exercer ces droits : <strong>contact.heritagemusulman@gmail.com</strong>. Réponse garantie sous 30 jours. Une pièce d'identité pourra être demandée.
      </p>

      <h2 style={LS.h2}>8. Sécurité</h2>
      <p style={LS.p}>
        Vos données sont protégées par les mécanismes de sécurité de Google Firebase (chiffrement TLS en transit, chiffrement au repos). L'accès aux données est restreint au strict nécessaire.
      </p>

      <h2 style={LS.h2}>9. Cookies et traceurs</h2>
      {HM_NATIVE ? (
        <p style={LS.p}>L'application n'utilise aucun cookie publicitaire et aucun traceur. Votre session et votre progression sont simplement gardées sur l'appareil.</p>
      ) : (
        <>
          <ul style={LS.ul}>
            <li style={LS.li}><strong>Nécessaires</strong> — session (Firebase Auth), paiement (Stripe), préférences et progression gardées dans le navigateur. Le site ne fonctionne pas sans eux.</li>
            <li style={LS.li}><strong>Mesure d'audience</strong> — Vercel Web Analytics, sans cookie : des statistiques de visite anonymes.</li>
            <li style={LS.li}><strong>Publicité, seulement si vous acceptez</strong> — Meta, Google Ads et TikTok, pour savoir quelles publicités amènent des visiteurs. Si vous refusez, aucun n'est chargé.</li>
          </ul>
          <button onClick={hmCookieReset} style={{ background: 'none', border: '1px solid rgba(200,167,39,0.4)', borderRadius: 10, color: '#c8a727', padding: '11px 18px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', margin: '2px 0 8px' }}>
            Modifier mon choix
          </button>
        </>
      )}

      <h2 style={LS.h2}>10. Réclamations</h2>
      <p style={LS.p}>
        Si vous estimez que le traitement de vos données ne respecte pas la réglementation, vous pouvez introduire une réclamation auprès de la <strong>CNIL</strong> (Commission Nationale de l'Informatique et des Libertés) : <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" style={{ color:'#c8a727' }}>www.cnil.fr</a>
      </p>

      <h2 style={LS.h2}>11. Modifications</h2>
      <p style={LS.p}>
        Cette politique peut être mise à jour. En cas de modification substantielle, vous serez informé par email. La version en vigueur est celle affichée sur cette page avec sa date de mise à jour.
      </p>
    </LegalLayout>
  );
}

/* App : l'abonnement est vendu par Apple. Cette page y remplace les CGV du site,
   dont les prix, Stripe et le remboursement par e-mail n'ont pas cours ici, et
   qu'Apple n'accepte pas dans une app (règle 3.1.1). */
function AppTermsPage({ navigate }) {
  const a = { color: '#c8a727' };
  return (
    <LegalLayout navigate={navigate} title="Conditions de l’abonnement" date="décembre 2026">
      <p style={LS.p}>Ces conditions concernent l’abonnement <strong>Héritage Pro</strong> pris dans l’app iPhone.</p>

      <h2 style={LS.h2}>1. Éditeur</h2>
      <p style={LS.p}>Ayoub Rachidi, entrepreneur individuel, SIREN 104&nbsp;818&nbsp;786. Contact : <strong>contact.heritagemusulman@gmail.com</strong>.</p>

      <h2 style={LS.h2}>2. Ce que donne Héritage Pro</h2>
      <p style={LS.p}>Toutes les sourates de « Comprendre le Coran », les {INV_N} invocations du Coran, tous les quiz et les Blind Tests, sans limite.</p>

      <h2 style={LS.h2}>3. Prix, essai et renouvellement</h2>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Prix :</strong> celui que l’App Store affiche dans ton pays avant de confirmer, taxes comprises. Deux formules : un an ou un mois.</li>
        <li style={LS.li}><strong>Essai gratuit :</strong> quand il est proposé, il dure 7 jours, sur la formule annuelle, une seule fois par compte Apple. Résilié au moins 24 heures avant la fin, il ne coûte rien.</li>
        <li style={LS.li}><strong>Paiement :</strong> débité sur ton compte Apple à la confirmation de l’achat, ou à la fin de l’essai.</li>
        <li style={LS.li}><strong>Renouvellement :</strong> automatique à la fin de chaque période, sauf résiliation au moins 24 heures avant.</li>
      </ul>

      <h2 style={LS.h2}>4. Accès</h2>
      <p style={LS.p}>Le Pro s’ouvre dès que l’App Store confirme l’achat, et il suit ton compte Héritage. Nouveau téléphone ? Connecte-toi, ou touche « Restaurer » dans la fenêtre Héritage Pro.</p>

      <h2 style={LS.h2}>5. Résiliation</h2>
      <p style={LS.p}>Dans Réglages › ton nom › Abonnements. Le Pro reste ouvert jusqu’à la fin de la période déjà payée.</p>

      <h2 style={LS.h2}>6. Remboursement</h2>
      <p style={LS.p}>L’achat passe par Apple, qui étudie les demandes de remboursement : <a href="https://reportaproblem.apple.com" target="_blank" rel="noopener noreferrer" style={a}>reportaproblem.apple.com</a>.</p>

      <h2 style={LS.h2}>7. Utilisation de l’app</h2>
      <p style={LS.p}>L’app est fournie sous le <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener noreferrer" style={a}>contrat de licence standard d’Apple (EULA)</a>.</p>

      <h2 style={LS.h2}>8. Une question, un litige</h2>
      <p style={LS.p}>Écris à <strong>contact.heritagemusulman@gmail.com</strong> : une solution amiable est toujours recherchée d’abord. À défaut, le droit français s’applique et les tribunaux français sont compétents.</p>
    </LegalLayout>
  );
}

/* App : `subscription` et `start` sont des pages du site, avec ses prix. Aucun
   lien n'y mène dans l'app ; si une adresse y arrive, on montre l'offre Apple. */
function AppOfferRedirect({ navigate }) {
  const { isPro, openPaywall } = useAuth();
  React.useEffect(function () {
    navigate(isPro ? 'profile' : 'home');
    if (!isPro) openPaywall('abonnement');
  }, []);
  return <div style={{ minHeight: '100vh' }} />;
}

/* ─── CGV Page ─── */
function CGVPage({ navigate }) {
  if (HM_NATIVE) return <AppTermsPage navigate={navigate} />;
  return (
    <LegalLayout navigate={navigate} title="Conditions Générales de Vente" date="décembre 2026">
      <p style={LS.p}>Les présentes CGV régissent l'achat de l'abonnement Héritage Pro sur <strong>heritage-musulman.com</strong>. Un abonnement pris dans l'application iPhone est vendu par Apple : son prix, son paiement, sa résiliation et son remboursement suivent les conditions de l'App Store.</p>

      <h2 style={LS.h2}>1. Vendeur</h2>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Nom :</strong> Ayoub Rachidi</li>
        <li style={LS.li}><strong>Forme juridique :</strong> Entrepreneur individuel</li>
        <li style={LS.li}><strong>SIREN :</strong> 104 818 786</li>
        <li style={LS.li}><strong>Code APE :</strong> 62.01Z</li>
        <li style={LS.li}><strong>Adresse :</strong> 25 Quai Maréchal de Lattre de Tassigny, 34200 Sète, France</li>
        <li style={LS.li}><strong>Email :</strong> contact.heritagemusulman@gmail.com</li>
      </ul>

      <h2 style={LS.h2}>2. Produit et prix</h2>
      <p style={LS.p}>L'abonnement <strong>Héritage Pro</strong> donne accès à l'intégralité de la plateforme : toutes les sourates de « Comprendre le Coran », les {INV_N} invocations du Coran, tous les niveaux de quiz, le Blind Test sans limite et le Studio Vidéo.</p>
      <ul style={LS.ul}>
        <li style={LS.li}><strong>Prix :</strong> 29,99 € TTC / an (soit 2,50 €/mois) ou 7,90 € TTC / mois. Tarif annuel réduit à 14,99 € TTC / an pour les visiteurs de Côte d'Ivoire, du Sénégal, du Mali, de Guinée, du Burkina Faso, du Cameroun, du Bénin, du Togo et du Niger.</li>
        <li style={LS.li}><strong>Essai gratuit :</strong> 7 jours, sur la formule annuelle payée par carte, une seule fois par personne. La carte est enregistrée et rien n'est prélevé pendant l'essai. Un email vous prévient avant la fin. Sans résiliation d'ici là, l'abonnement annuel commence et son prix est prélevé.</li>
        <li style={LS.li}><strong>Facturation :</strong> par carte, d'avance, chaque année ou chaque mois selon la formule, reconduite automatiquement. Par PayPal, paiement unique pour 365 ou 30 jours, sans reconduction.</li>
        <li style={LS.li}><strong>Paiement :</strong> carte bancaire, Apple Pay, Google Pay ou PayPal, via Stripe (sécurisé, certifié PCI DSS)</li>
        <li style={LS.li}><strong>TVA :</strong> non applicable — entrepreneur individuel (art. 293 B CGI)</li>
      </ul>

      <h2 style={LS.h2}>3. Accès au service</h2>
      <p style={LS.p}>L'accès Pro est activé dès que Stripe confirme le paiement, ou le début de l'essai gratuit. Il est lié à votre compte et non transférable.</p>

      <h2 style={LS.h2}>4. Rétractation</h2>
      <p style={LS.p}>Vous disposez de <strong>14 jours</strong> à compter de la souscription pour vous rétracter, sans avoir à vous justifier. Il suffit d'écrire à <strong>contact.heritagemusulman@gmail.com</strong> : le remboursement est intégral, sur le moyen de paiement utilisé, dans les 14 jours suivant la demande.</p>

      <h2 style={LS.h2}>5. Résiliation</h2>
      <p style={LS.p}>Vous pouvez résilier votre abonnement à tout moment, sans frais, depuis votre espace <strong>Profil</strong> sur le site. Pendant l'essai gratuit, rien n'est alors prélevé. Ensuite, la résiliation prend effet à la fin de la période déjà payée, et vous conservez l'accès Pro jusqu'à cette date. En dehors du droit de rétractation (article 4), aucun remboursement partiel n'est effectué.</p>

      <h2 style={LS.h2}>6. Renouvellement et résiliation par le vendeur</h2>
      <p style={LS.p}>L'abonnement payé par carte est renouvelé automatiquement à chaque échéance, un an ou un mois selon la formule. L'accès payé par PayPal s'arrête de lui-même à la fin de la durée achetée. Si un prélèvement échoue, il peut être présenté de nouveau ; s'il échoue définitivement, l'accès Pro est fermé. Le vendeur se réserve le droit de suspendre un compte en cas de violation des présentes CGV ou d'utilisation abusive de la plateforme.</p>

      <h2 style={LS.h2}>7. Responsabilité</h2>
      <p style={LS.p}>La plateforme est fournie « en l'état ». Le vendeur s'engage à maintenir un niveau de disponibilité raisonnable mais ne peut garantir un accès ininterrompu. En cas d'interruption prolongée (plus de 72h), un avoir pourra être accordé sur demande.</p>

      <h2 style={LS.h2}>8. Litiges</h2>
      <p style={LS.p}>En cas de litige, une solution amiable sera recherchée en priorité via <strong>contact.heritagemusulman@gmail.com</strong>. À défaut, vous pouvez recourir gratuitement à un médiateur de la consommation (article L612-1 du Code de la consommation) ou saisir les tribunaux français. Le droit français est applicable.</p>
    </LegalLayout>
  );
}

/* ─── Bannière RGPD ─── */
function RgpdBanner({ onAccept, onDecline }) {
  const [visible, setVisible] = React.useState(false);
  const barRef = React.useRef(null);

  React.useEffect(function() {
    var consent = localStorage.getItem('hm_cookie_consent');
    if (!consent) setVisible(true);
  }, []);

  /* Le bandeau publie sa hauteur reelle, et le hero lui reserve exactement
     cette place — le temps qu'il soit la. Avant, le hero etait rapetisse en
     permanence pour un bandeau qui disparait au premier clic, sur toutes les
     visites suivantes comprises. */
  React.useEffect(function () {
    const root = document.documentElement;
    if (!visible) {
      root.classList.remove('has-cookiebar');
      root.style.removeProperty('--cookiebar');
      return;
    }
    const measure = function () {
      const el = barRef.current;
      if (!el) return;
      root.style.setProperty('--cookiebar', Math.ceil(el.getBoundingClientRect().height) + 'px');
      root.classList.add('has-cookiebar');
    };
    measure();
    window.addEventListener('resize', measure);
    return function () {
      window.removeEventListener('resize', measure);
      root.classList.remove('has-cookiebar');
      root.style.removeProperty('--cookiebar');
    };
  }, [visible]);

  if (!visible) return null;

  function accept() {
    localStorage.setItem('hm_cookie_consent', 'accepted');
    setVisible(false);
    if (onAccept) onAccept();
  }
  function decline() {
    localStorage.setItem('hm_cookie_consent', 'declined');
    setVisible(false);
    if (onDecline) onDecline();
  }

  return (
    <div ref={barRef} style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 99998,
      background: 'rgba(3,12,7,0.97)', backdropFilter: 'blur(16px)',
      borderTop: '1px solid rgba(200,167,39,0.2)',
      padding: '12px 18px',
      display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
      boxShadow: '0 -4px 32px rgba(0,0,0,0.5)',
      fontFamily: 'Plus Jakarta Sans, sans-serif',
    }}>
      <div style={{ flex: 1, minWidth: 240 }}>
        {/* Formulation resserrée : la version longue tenait sur quatre lignes en
            mobile et le bandeau montait à 170 px, soit un quart d'un iPhone SE —
            il recouvrait le bouton principal du hero. Le fond juridique est
            conservé : cookies strictement nécessaires, rien de publicitaire sans
            accord. */}
        <p style={{ margin: 0, fontSize: 12.5, color: 'rgba(255,255,255,0.7)', lineHeight: 1.45 }}>
          🍪 Cookies strictement nécessaires au fonctionnement du site (session, paiement).
          {' '}<span style={{ color: 'rgba(255,255,255,0.45)' }}>Aucun cookie publicitaire sans votre accord.</span>
        </p>
      </div>
      <div style={{ display: 'flex', gap: 10, flexShrink: 0, flexWrap: 'wrap' }}>
        <button onClick={decline} style={{
          background: 'transparent', border: '1px solid rgba(255,255,255,0.2)',
          color: 'rgba(255,255,255,0.55)', padding: '9px 16px', borderRadius: 8,
          fontSize: 13, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif',
          transition: 'all 0.2s'
        }}
        onMouseEnter={e => e.currentTarget.style.borderColor='rgba(255,255,255,0.4)'}
        onMouseLeave={e => e.currentTarget.style.borderColor='rgba(255,255,255,0.2)'}>
          Refuser
        </button>
        <button onClick={accept} style={{
          background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
          border: 'none', color: '#fff', padding: '8px 22px', borderRadius: 8,
          fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif',
          boxShadow: '0 2px 12px rgba(200,167,39,0.35)', transition: 'all 0.2s'
        }}
        onMouseEnter={e => e.currentTarget.style.transform='translateY(-1px)'}
        onMouseLeave={e => e.currentTarget.style.transform='translateY(0)'}>
          Accepter
        </button>
      </div>
    </div>
  );
}

/* ─── 404 Page ─── */
function NotFoundPage({ navigate }) {
  return (
    <div style={{ minHeight: '100vh', background: '#030d06', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'Plus Jakarta Sans, sans-serif', textAlign: 'center' }}>
      <div style={{ fontSize: 64, marginBottom: 16, opacity: 0.4 }}>🕌</div>
      <div style={{ fontFamily: 'Cinzel, serif', fontSize: 'clamp(60px,12vw,120px)', fontWeight: 700, color: 'rgba(200,167,39,0.2)', lineHeight: 1, marginBottom: 8 }}>404</div>
      <h1 style={{ fontFamily: 'Fraunces, serif', fontWeight: 200, fontStyle: 'italic', fontSize: 'clamp(24px,4vw,40px)', color: '#fff', margin: '0 0 12px', letterSpacing: '-0.5px' }}>
        Cette page n'existe pas
      </h1>
      <p style={{ fontSize: 15, color: 'rgba(255,255,255,0.4)', maxWidth: 360, lineHeight: 1.7, margin: '0 0 36px' }}>
        La page que tu cherches a peut-être été déplacée ou n'existe plus. Retourne à l'accueil.
      </p>
      <button onClick={() => navigate('home')} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '14px 36px', borderRadius: 12, fontSize: 15, fontWeight: 800, cursor: 'pointer', boxShadow: '0 4px 20px rgba(200,167,39,0.3)', transition: 'all 0.2s' }}
        onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; e.currentTarget.style.boxShadow='0 8px 28px rgba(200,167,39,0.45)'; }}
        onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; e.currentTarget.style.boxShadow='0 4px 20px rgba(200,167,39,0.3)'; }}>
        ← Retour à l'accueil
      </button>
    </div>
  );
}

/* ─── Post Activity Popup (affiché une seule fois après une activité gratuite) ─── */
function ExitIntentPopup({ navigate }) {
  const { user, openAuth, isPro, openQuickCheckout } = useAuth();
  const [show, setShow] = React.useState(false);
  const STORAGE_KEY = 'heritage_pro_popup_shown';

  React.useEffect(function() {
    if (isPro) return;
    function onActivity() {
      if (localStorage.getItem(STORAGE_KEY)) return;
      setTimeout(function() {
        if (!localStorage.getItem(STORAGE_KEY)) setShow(true);
      }, 5000);
    }
    window.addEventListener('heritage:pro-popup', onActivity);
    return function() { window.removeEventListener('heritage:pro-popup', onActivity); };
  }, [isPro]);

  function close() {
    localStorage.setItem(STORAGE_KEY, '1');
    setShow(false);
  }

  if (!show || isPro) return null;

  // alignItems:center sur un overlay non défilable rognait le popup sur les
  // écrans courts (bas hors de portée). flex-start + margin:auto centre quand
  // ça tient et laisse défiler quand ça déborde.

  return (
    <ModalPortal><div onClick={function(e){ if(e.target===e.currentTarget) close(); }}
      style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.82)', backdropFilter:'blur(8px)', zIndex:10001, display:'flex', alignItems:'flex-start', justifyContent:'center', padding:20, overflowY:'auto', WebkitOverflowScrolling:'touch' }}>
      <div className="pro-popup-inner" style={{ background:'linear-gradient(160deg,rgba(15,35,18,0.98),rgba(8,20,10,0.98))', border:'1px solid rgba(200,167,39,0.3)', borderRadius:24, padding:'32px 28px', maxWidth:420, width:'100%', margin:'auto', textAlign:'center', boxShadow:'0 40px 80px rgba(0,0,0,0.7)', position:'relative' }}>
        <button onClick={close} style={{ position:'absolute', top:14, right:16, background:'none', border:'none', color:'rgba(255,255,255,0.3)', fontSize:20, cursor:'pointer', lineHeight:1 }}>✕</button>
        <div style={{ fontSize:44, marginBottom:16 }}>🕌</div>
        <h2 style={{ fontFamily:'Playfair Display,serif', fontWeight:900, fontSize:24, color:'#fff', marginBottom:10, lineHeight:1.2 }}>
          Tu as vu l'aperçu gratuit.
        </h2>
        <p style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:14, color:'rgba(255,255,255,0.5)', lineHeight:1.7, marginBottom:8 }}>
          Les <strong style={{color:'#fff'}}>38 sourates</strong> de Comprendre, le Quiz et le Blind Test sans limite t'attendent. La plateforme islamique <strong style={{color:'#fff'}}>100% en français</strong> la plus complète.
        </p>
        <div style={{ marginBottom:20 }}>
          <span style={{ fontFamily:'Playfair Display,serif', fontSize:26, fontWeight:900, color:'#c8a727' }}>{PRO_ANNUAL}/an</span>
          <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11, color:'rgba(200,167,39,0.6)', marginTop:2, marginBottom:8 }}>soit {PRO_EQ_MONTH}/mois — {PRO_PER_DAY} par jour</div>
          <ProSavings />
        </div>
        <button onClick={function(){ close(); openQuickCheckout(); }}
          style={{ width:'100%', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border:'none', color: '#fff', padding:'15px', borderRadius:12, fontSize:15, fontWeight:800, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', boxShadow:'0 4px 20px rgba(200,167,39,0.4)', marginBottom:10 }}>
          🔓 Débloquer l'accès complet
        </button>
        <div style={{ background:'rgba(74,222,128,0.08)', border:'1px solid rgba(74,222,128,0.22)', borderRadius:10, padding:'7px 12px', margin:'8px 0 10px', display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
          <span style={{ color:'#4ade80', fontSize:13, flexShrink:0 }}>✓</span>
          <span style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:11, fontWeight:700, color:'rgba(255,255,255,0.70)' }}>{HM_REFUND_LONG}</span>
        </div>
        <button onClick={close}
          style={{ background:'none', border:'none', color:'rgba(255,255,255,0.2)', fontSize:12, cursor:'pointer', fontFamily:'Plus Jakarta Sans,sans-serif', textDecoration:'underline' }}>
          Pas maintenant
        </button>
      </div>
    </div></ModalPortal>
  );
}

/* ─── Sticky Upgrade Banner (non-Pro logged-in users) ─── */
function StickyUpgradeBanner({ navigate }) {
  const { user, isPro, paidPro, trialing, trialLeft, openQuickCheckout } = useAuth();
  const [visible, setVisible] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(function() {
    if (paidPro || !user || dismissed) return;
    var onScroll = function() {
      setVisible(window.scrollY > 400);
    };
    window.addEventListener('scroll', onScroll);
    return function() { window.removeEventListener('scroll', onScroll); };
  }, [isPro, user, dismissed]);

  /* L'essai s'affiche, il ne se subit pas : un accès complet qui s'épuise sans
     jamais se montrer ne pousse personne à s'abonner — la personne découvre la
     perte le jour où elle est déjà partie. */
  if (!user || paidPro || dismissed || !visible) return null;

  /* Le dernier jour ne se signale pas comme les autres. Un compteur qui passe
     de « 2 jours » à « dernier jour » dans la même typographie discrète ne se
     remarque pas — or c'est le seul moment où la personne peut encore agir
     avant de perdre l'accès. Le bandeau vire à l'ambre et dit ce qui se ferme. */
  const urgent = trialing && trialLeft === 1;
  const bilan = trialing && user ? hmTrialSummaryText(hmTrialSummary(user.uid)) : '';

  return (
    <div className="sticky-upgrade-banner" style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 999,
      background: urgent ? 'linear-gradient(180deg, #2e2008 0%, #1a1305 100%)' : 'linear-gradient(180deg, #102a18 0%, #0b1d11 100%)',
      borderTop: '1.5px solid ' + (urgent ? 'rgba(245,183,49,0.75)' : 'rgba(200,167,39,0.5)'),
      borderRadius: '18px 18px 0 0',
      padding: '13px 16px calc(13px + env(safe-area-inset-bottom, 0px))',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      boxShadow: '0 -10px 48px rgba(0,0,0,0.7)',
      maxWidth: '100vw', boxSizing: 'border-box', overflow: 'hidden'
    }}>
      {/* liseré doré lumineux en haut */}
      <div style={{ position:'absolute', top:-1, left:'10%', right:'10%', height:2, background:'linear-gradient(90deg,transparent,#e6c84a,transparent)', borderRadius:2 }} />

      <div style={{ display:'flex', alignItems:'center', gap:12, flex:1, minWidth:0 }}>
        <div style={{ minWidth:0 }}>
          <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:13.5, fontWeight:800, color:'#fff', lineHeight:1.2, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
            {trialing
              ? (urgent
                  ? <>Dernier jour <span style={{ color:'#f5b731' }}>d'accès complet</span></>
                  : <>Essai — <span style={{ color:'#f5d76e' }}>{trialLeft} jours restants</span></>)
              : <>Débloque <span style={{ color:'#f5d76e' }}>tout l'accès</span></>}
          </div>
          <div style={{ fontFamily:'Plus Jakarta Sans,sans-serif', fontSize:12, color:'rgba(255,255,255,0.6)', marginTop:2, whiteSpace:'nowrap', display:'flex', alignItems:'center', gap:6, overflow:'hidden', textOverflow:'ellipsis', minWidth:0 }}>
            {urgent
              ? <span style={{ color:'rgba(255,255,255,0.72)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>Demain : Al-Fâtiha seulement</span>
              : bilan
              ? <span style={{ color:'rgba(255,255,255,0.72)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>Déjà {bilan}</span>
              : <>
                  <span><span style={{ color:'#f5d76e', fontWeight:900, fontSize:15 }}>{PRO_ANNUAL}</span> /an</span>
                  <span style={{ fontSize:10, fontWeight:800, color:'#4ade80', background:'rgba(74,222,128,0.14)', border:'1px solid rgba(74,222,128,0.3)', borderRadius:20, padding:'2px 7px' }}>{trialing ? 'pour garder' : PRO_DISCOUNT}</span>
                </>}
          </div>
        </div>
      </div>

      <button onClick={() => openQuickCheckout()} className="sticky-upgrade-banner-btn" style={{
        background: 'linear-gradient(135deg,#a8801a,#6d4f08)',
        border:'none', color: '#fff', padding:'13px 22px', borderRadius:12,
        fontSize:14, fontWeight:900, cursor:'pointer',
        fontFamily:'Plus Jakarta Sans,sans-serif',
        boxShadow:'0 4px 22px rgba(200,167,39,0.55)',
        whiteSpace:'nowrap', flexShrink:0
      }}>
        {trialing ? 'Garder →' : 'Débloquer →'}
      </button>
      <button onClick={() => setDismissed(true)} aria-label="Fermer" style={{
        background:'transparent', border:'none', color:'rgba(255,255,255,0.3)',
        fontSize:17, cursor:'pointer', padding:'4px 4px', flexShrink:0, lineHeight:1
      }}>✕</button>
    </div>
  );
}

/* ─── QuickCheckoutModal — la page de paiement du site ───
   Refaite le 25/12/2026. Stripe, sur trois mois : 167 pages ouvertes, 18
   tentatives, 13 paiements ou essais. Sur un téléphone, l'en-tête, le lien
   mensuel, la frise et les onglets prenaient 400 px : le champ de la carte et
   le bouton Apple Pay / Google Pay arrivaient SOUS le premier écran. Désormais
   trois lignes, puis le formulaire. Tout le reste passe dessous : ne rien
   remettre au-dessus. */
const PAY_WHY_KEY = 'hm_pay_pourquoi_v1';
function payWhyDue() { try { return Date.now() - (+localStorage.getItem(PAY_WHY_KEY) || 0) > 7 * 864e5; } catch (e) { return false; } }

function QuickCheckoutModal({ onClose, initialMethod, initialPlan, planPicked }) {
  const { user } = useAuth();
  const [activeMethod, setActiveMethod] = React.useState(initialMethod || 'card');
  // L'annuel est pré-sélectionné : meilleur pour l'utilisateur (voir PRO_DISCOUNT) et pour
  // la trésorerie (encaissé d'un coup, pas de churn mensuel).
  const [plan, setPlan] = React.useState(initialPlan === 'monthly' || initialPlan === 'annual' ? initialPlan : hmDefaultPlan());
  /* Formule déjà choisie dans la fenêtre Pro → on ne remontre pas les deux
     cartes annuel/mensuel (24/11/2026, choix d'Ayoub) : 3 abandons sur 3 pages
     de paiement ouvertes, sans aucune carte saisie. Un lien discret permet
     encore de changer. Ouvert d'ailleurs (bannière, profil…), le choix reste. */
  const [showPlans, setShowPlans] = React.useState(!planPicked);
  // Essai accordé par le serveur pour cette page (faux pour qui en a déjà eu un).
  const [trialOk, setTrialOk] = React.useState(PRO_TRIAL);
  // PayPal proposé dans le même formulaire que la carte, essai compris : plus d'onglets.
  const [paypalIn, setPaypalIn] = React.useState(false);
  const trialShown = PRO_TRIAL && trialOk && plan === 'annual' && activeMethod === 'card';
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);
  /* Fermeture sans payer : une question, une réponse utile (null | 'q' | la
     raison). Le formulaire reste chargé derrière, on le retrouve tel quel. */
  const [ask, setAsk] = React.useState(null);
  const checkoutRef = React.useRef(null);
  const containerRef = React.useRef(null);
  const wrapRef = React.useRef(null);
  const genRef = React.useRef(0);       // jeton de génération (anti-obsolète)
  const busyRef = React.useRef(false);  // verrou : 1 seule création à la fois

  // Bloquer scroll body
  React.useEffect(function () {
    document.body.style.overflow = 'hidden';
    return function () { document.body.style.overflow = ''; };
  }, []);

  // Lancer checkout au montage
  React.useEffect(function () {
    startCheckout(initialMethod || 'card');
    // Meilleur signal intermédiaire pour l'optimisation publicitaire : depuis
    // qu'un compte est exigé avant le paiement, cet écran n'est atteignable
    // que par un utilisateur connecté — donc à forte intention.
    if (window.hmPixel) {
      window.hmPixel.track('InitiateCheckout', { value: PRO_ANNUAL_NUM, currency: 'EUR' });
    }
    return function () { genRef.current++; destroyCheckout(); };
  }, []);

  function destroyCheckout() {
    if (checkoutRef.current) {
      try { checkoutRef.current.destroy(); } catch (e) {}
      checkoutRef.current = null;
    }
  }
  function goTop() { if (wrapRef.current) wrapRef.current.scrollTop = 0; }

  async function startCheckout(method, planArg) {
    var thePlan = planArg || plan;
    var myGen = ++genRef.current;          // invalide toute création précédente
    setLoading(true);
    setError(null);
    destroyCheckout();
    // attendre qu'une éventuelle création en cours se termine (jamais 2 en //)
    while (busyRef.current) {
      await new Promise(function (r) { setTimeout(r, 30); });
      if (myGen !== genRef.current) return; // supplanté entre-temps
    }
    busyRef.current = true;
    try {
      var stripe = (await hmLoadStripe())('pk_live_51TVoHLCI24S0XRebTf9xPgcK5lOEAiVaWRXMsWii5u9qGzI661YAxmE9o5AyC0jBZLsqIGh3NiyQNe4pXeUdpkoC00zU3o9AOV');
      var res = await fetch(HM_API + '/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // L'email du compte connecté est transmis à Stripe pour être pré-rempli
        // et verrouillé. Sans lui, le webhook accorde `isPro` à l'adresse saisie
        // dans le formulaire Stripe : une faute de frappe créait un second
        // compte Pro et laissait l'utilisateur connecté sans accès, paiement
        // encaissé.
        body: JSON.stringify({ method: method, plan: thePlan, email: (user && user.email) || undefined }),
      });
      var data = await res.json();
      if (data.error) throw new Error(data.error);
      if (myGen !== genRef.current) return;  // supplanté pendant le fetch
      if (method === 'card') {
        if (thePlan === 'annual') setTrialOk(!!data.trial);
        setPaypalIn(!!data.paypal);
      }
      hmFunnel('stripe');
      var checkout = await stripe.initEmbeddedCheckout({ clientSecret: data.clientSecret });
      if (myGen !== genRef.current) {        // supplanté pendant l'init -> on jette
        try { checkout.destroy(); } catch (e) {}
        return;
      }
      destroyCheckout();                     // sécurité : aucune instance résiduelle
      checkoutRef.current = checkout;
      setLoading(false);
      setTimeout(function () {
        if (containerRef.current && checkoutRef.current === checkout) checkout.mount(containerRef.current);
      }, 80);
    } catch (err) {
      if (myGen === genRef.current) {
        hmFunnel('pay', 'erreur');
        setError('Le paiement n’a pas pu s’ouvrir. Vérifie ta connexion, puis réessaie.');
        setLoading(false);
      }
    } finally {
      busyRef.current = false;
    }
  }

  function leave() {
    destroyCheckout();
    onClose();
  }
  function handleClose() {
    if (ask || !checkoutRef.current || !payWhyDue()) { leave(); return; }
    try { localStorage.setItem(PAY_WHY_KEY, String(Date.now())); } catch (e) {}
    hmFunnel('pay', 'quitte');
    goTop();
    setAsk('q');
  }
  function resume() { hmFunnel('pay', 'reprend'); setAsk(null); }

  function switchMethod(m) {
    setAsk(null);
    if (m === activeMethod && !error) return;
    setActiveMethod(m);
    startCheckout(m, plan);
  }

  function switchPlan(p) {
    setAsk(null);
    if (p === plan && !error) return;
    setPlan(p);
    startCheckout(activeMethod, p);
  }
  function otherPlan() { setShowPlans(true); goTop(); switchPlan(plan === 'annual' ? 'monthly' : 'annual'); }

  const F = 'Plus Jakarta Sans,sans-serif';
  const paypal = activeMethod === 'paypal';
  const endDate = hmDateFr(new Date(Date.now() + PRO_TRIAL_DAYS * 864e5));
  // [titre, unité, ligne verte, ligne grise]
  const head = trialShown
    ? ['0 € aujourd’hui', '', 'Puis ' + PRO_ANNUAL + '/an, à partir du ' + endDate, 'Un e-mail te prévient 2 jours avant. Résiliable en 1 clic.'] // « 7 jours gratuits » est déjà écrit en grand par Stripe, juste dessous
    : plan === 'annual'
      ? [PRO_ANNUAL, paypal ? ' pour 1 an' : '/an', 'Soit ' + PRO_EQ_MONTH + '/mois · tu économises ' + PRO_SAVE, paypal ? 'Un seul paiement, sans renouvellement automatique.' : HM_REFUND_LONG + '. Résiliable en 1 clic.']
      : [PRO_MONTHLY, paypal ? ' pour 1 mois' : '/mois', paypal ? 'Un seul paiement, sans renouvellement automatique' : 'Résiliable en 1 clic depuis ton profil', HM_REFUND_LONG + '.'];
  const tab = function (on, c) { return { flex: 1, minWidth: 0, minHeight: 38, padding: '6px 4px', borderRadius: 10, border: on ? '2px solid ' + c : '1px solid #e2e2e2', background: on ? 'rgba(200,167,39,0.08)' : '#fff', color: on ? '#1a1a1a' : '#666', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', fontFamily: F, whiteSpace: 'nowrap' }; };
  const planBtn = function (on) { return { flex: 1, position: 'relative', padding: '7px 6px', borderRadius: 11, border: on ? '2px solid #c8a727' : '1px solid #e2e2e2', background: on ? 'rgba(200,167,39,0.08)' : '#fff', color: on ? '#1a1a1a' : '#555', cursor: 'pointer', fontFamily: F, textAlign: 'center' }; };
  const lien = { background: 'none', border: 'none', color: '#666', fontSize: 13, textDecoration: 'underline', cursor: 'pointer', fontFamily: F, padding: '8px 6px' };
  const gros = { display: 'block', width: '100%', minHeight: 50, background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '12px 18px', borderRadius: 13, fontSize: 15.5, fontWeight: 800, cursor: 'pointer', fontFamily: F };

  /* La question posée en partant, et la réponse à chaque raison. */
  const WHY = [
    ['prix', 'Le prix'],
    ['oubli', trialShown ? 'J’ai peur d’oublier la fin de l’essai' : 'Je ne veux pas m’engager'],
    !paypal && ['carte', 'Je ne veux pas donner ma carte'],
    ['voir', 'Je veux d’abord découvrir'],
  ].filter(Boolean);
  const REP = {
    prix: trialShown
      ? ['Tu ne paies rien aujourd’hui', 'Tu as ' + PRO_TRIAL_DAYS + ' jours pour te faire ton avis. Ensuite, l’annuel revient à ' + PRO_EQ_MONTH + ' par mois.']
      : ['L’annuel est le plus doux', 'Il revient à ' + PRO_EQ_MONTH + ' par mois, pour toute l’année.'],
    oubli: trialShown
      ? ['On te prévient', 'Un e-mail part 2 jours avant la fin. Tu peux même résilier dès aujourd’hui dans ton profil : ton essai continue jusqu’au ' + endDate + ', et rien n’est débité.']
      : paypal
        ? ['Aucun engagement', 'C’est un seul paiement, sans renouvellement automatique : tu n’as rien à résilier.']
        : ['Aucun engagement', 'Tu résilies en 1 clic depuis ton profil. Et avec PayPal, c’est un seul paiement, sans renouvellement.'],
    carte: ['Ta carte ne passe pas par nous', 'Tu la saisis chez Stripe, notre prestataire de paiement. Héritage Musulman ne voit jamais ton numéro. ' + (paypalIn ? 'Tu peux aussi choisir PayPal dans le formulaire.' : 'PayPal marche aussi : un seul paiement pour ' + (plan === 'annual' ? 'l’année' : 'le mois') + ', sans essai.')],
    voir: ['Prends ton temps', 'Al-Fâtiha, le verset du jour et trois invocations restent ouverts.'],
  };

  const rep = ask && REP[ask];

  return (
    <ModalPortal><div ref={wrapRef} onClick={function (e) { if (e.target === e.currentTarget) handleClose(); }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)', backdropFilter: 'blur(12px)', zIndex: 10000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: 'max(8px, env(safe-area-inset-top)) 8px 16px', overflowY: 'auto' }}>
      <div className="checkout-modal" role="dialog" aria-modal="true" aria-label={ask ? 'Paiement non terminé' : 'Paiement'} style={{ background: '#fff', borderRadius: 18, width: '100%', maxWidth: 520, position: 'relative', boxShadow: '0 40px 80px rgba(0,0,0,0.6)', margin: ask ? 'auto 0' : 0, fontFamily: F }}>
        <button onClick={handleClose} aria-label="Fermer" style={{ position: 'absolute', zIndex: 2, top: 9, right: 9, background: 'rgba(0,0,0,0.07)', border: 'none', borderRadius: '50%', width: 36, height: 36, cursor: 'pointer', fontSize: 15, color: '#1a1a1a' }}>✕</button>

        {ask && (
          <div style={{ padding: '20px 18px 16px' }}>
            <h2 style={{ margin: '0 40px 6px 0', fontSize: 21, lineHeight: 1.25, fontWeight: 900, color: '#1a1a1a', fontFamily: F }}>{rep ? rep[0] : <>Rien n’a été débité.<br />Qu’est-ce qui te retient&nbsp;?</>}</h2>
            <p style={{ margin: rep ? '0 0 18px' : '0 0 14px', fontSize: rep ? 15 : 13.5, lineHeight: 1.5, color: rep ? '#444' : '#666' }}>{rep ? rep[1] : 'Ta réponse nous aide à améliorer Héritage.'}</p>
            {!rep && WHY.map(function (w) {
              return <button key={w[0]} onClick={function () { hmFunnel('pay_raison', w[0]); setAsk(w[0]); }} style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 50, padding: '11px 14px', marginBottom: 8, borderRadius: 13, border: '1px solid #e2e2e2', background: '#fff', color: '#1a1a1a', fontSize: 15, fontWeight: 700, textAlign: 'left', cursor: 'pointer', fontFamily: F }}>{w[1]}<span aria-hidden="true" style={{ color: '#c8a727', fontSize: 19 }}>›</span></button>;
            })}
            {rep && <button style={gros} onClick={ask === 'voir' ? leave : resume}>{ask === 'voir' ? 'Continuer' : trialShown ? 'Reprendre mon essai gratuit' : 'Reprendre'}</button>}
            {rep && (
              <div style={{ textAlign: 'center', marginTop: 6 }}>
                {ask === 'prix' && <button style={lien} onClick={otherPlan}>{plan === 'annual' ? 'Voir le mensuel à ' + PRO_MONTHLY : 'Voir l’annuel'}</button>}
                {ask === 'carte' && !paypalIn && !paypal && <button style={lien} onClick={function () { switchMethod('paypal'); }}>Payer avec PayPal</button>}
                {ask === 'voir' && <button style={lien} onClick={resume}>{trialShown ? 'Reprendre mon essai gratuit' : 'Revenir au paiement'}</button>}
              </div>
            )}
          </div>
        )}

        {/* Caché, pas démonté : le formulaire Stripe garde ce qui y a été saisi. */}
        <div style={{ display: ask ? 'none' : 'block' }}>
          <div style={{ padding: '13px 14px 9px' }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#1a1a1a', lineHeight: 1.1, marginRight: 42 }}>{head[0]}<span style={{ fontSize: 13, fontWeight: 700, color: '#555' }}>{head[1]}</span></div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#15803d', lineHeight: 1.35, marginTop: 5 }}>{head[2]}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#555', lineHeight: 1.35, marginTop: 1 }}>{head[3]}</div>
          </div>

          {showPlans && (
            <div style={{ padding: '6px 14px 9px', display: 'flex', gap: 8 }}>
              <button onClick={function () { switchPlan('annual'); }} style={planBtn(plan === 'annual')}>
                <span style={{ position: 'absolute', top: -8, left: '50%', transform: 'translateX(-50%)', background: '#15803d', color: '#fff', fontSize: 9.5, fontWeight: 800, padding: '1px 8px', borderRadius: 20, whiteSpace: 'nowrap' }}>{PRO_DISCOUNT}</span>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 900, lineHeight: 1.2 }}>{PRO_ANNUAL}<span style={{ fontSize: 11, fontWeight: 700 }}>/an</span></span>
                <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#666' }}>soit {PRO_EQ_MONTH}/mois</span>
              </button>
              <button onClick={function () { switchPlan('monthly'); }} style={planBtn(plan === 'monthly')}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 900, lineHeight: 1.2 }}>{PRO_MONTHLY}<span style={{ fontSize: 11, fontWeight: 700 }}>/mois</span></span>
                <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#666' }}>{PRO_YEAR_AT_MONTHLY} sur un an</span>
              </button>
            </div>
          )}

          {!paypalIn && (
            <div style={{ padding: '0 14px', display: 'flex', gap: 8 }}>
              <button onClick={function () { switchMethod('card'); }} style={tab(!paypal, '#c8a727')}>💳 {HM_WALLET ? 'Carte / ' + HM_WALLET : 'Carte bancaire'}</button>
              {/* La durée suit le plan choisi : « 29,99 € · PayPal · 1 mois » laissait
                  croire que PayPal facturait l'année pour un seul mois. */}
              <button onClick={function () { switchMethod('paypal'); }} style={tab(paypal, '#FFC439')}>PayPal · {plan === 'annual' ? '1 an' : '1 mois'}</button>
            </div>
          )}

          {loading && (
            <div style={{ padding: '26px 20px 22px', textAlign: 'center' }}>
              <div style={{ width: 34, height: 34, border: '3px solid #f0e8d0', borderTopColor: '#c8a727', borderRadius: '50%', margin: '0 auto 12px', animation: 'spin 0.8s linear infinite' }} />
              <p style={{ color: '#666', fontSize: 13, margin: 0 }}>Chargement du paiement sécurisé…</p>
            </div>
          )}

          {error && !loading && (
            <div style={{ padding: '26px 20px', textAlign: 'center' }}>
              <p style={{ color: '#dc2626', fontSize: 14, margin: '0 0 14px' }}>{error}</p>
              <button onClick={function () { startCheckout(activeMethod); }} style={{ ...gros, width: 'auto', minHeight: 44, margin: '0 auto', padding: '10px 24px', fontSize: 14 }}>Réessayer</button>
            </div>
          )}

          <div ref={containerRef} />

          {/* Frise de l'essai (02/12/2026) : la peur, c'est « on va me prélever en
              douce ». Elle s'affiche pendant le chargement, puis reste dessous. */}
          {trialShown && (
            <div style={{ margin: '4px 14px 0', padding: '12px 14px', borderRadius: 12, background: 'rgba(22,163,74,0.07)', border: '1px solid rgba(22,163,74,0.25)' }}>
              {[
                ['Aujourd’hui', '0 €, tout Héritage Pro débloqué'],
                ['2 jours avant la fin', 'un e-mail te rappelle la date'],
                ['Le ' + endDate, PRO_ANNUAL + ' pour l’année, seulement si tu gardes Pro'],
              ].map(function (r, i) {
                return (
                  <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: i ? 7 : 0 }}>
                    <span style={{ width: 9, height: 9, boxSizing: 'border-box', borderRadius: '50%', marginTop: 5, flexShrink: 0, background: i === 0 ? '#16a34a' : '#fff', border: '2px solid #16a34a' }} />
                    <span style={{ fontSize: 13, color: '#1a1a1a', lineHeight: 1.4 }}><b>{r[0]}</b> : {r[1]}</span>
                  </div>
                );
              })}
              <div style={{ fontSize: 12, color: '#15803d', fontWeight: 700, marginTop: 9, lineHeight: 1.4 }}>Résiliable en 1 clic depuis ton profil. Rien n’est prélevé si tu arrêtes avant.</div>
            </div>
          )}

          <div style={{ padding: '8px 14px 14px', textAlign: 'center' }}>
            {!showPlans && <button onClick={otherPlan} style={lien}>{plan === 'annual' ? 'Préférer le mensuel (' + PRO_MONTHLY + '/mois)' : 'Préférer l’annuel (' + PRO_EQ_MONTH + '/mois)'}</button>}
            <p style={{ margin: '4px 0 0', color: '#666', fontSize: 12, lineHeight: 1.5 }}>🔒 Paiement sécurisé par Stripe · {HM_REFUND_LONG}</p>
          </div>
        </div>
      </div>
    </div></ModalPortal>
  );
}

/* ═══════════════════════════════════════════════════════════
   COMPRENDRE — « Comprends ce que tu récites »
   Apprentissage des mots du Coran (mot-à-mot) + jeu + progression.
   Donnée mot-à-mot vérifiée. Audio: everyayah (Alafasy).
═══════════════════════════════════════════════════════════ */
const CMP_RECITER = 'Alafasy_128kbps'; // défaut si aucune préférence enregistrée

/* Sourate de la semaine.
   Les 5 sourates gratuites restent jouables sans limite. À elles s'ajoute une
   sourate Pro, la même pour tout le monde, qui change chaque lundi. Un quota
   quotidien n'aurait pas convenu ici : on n'« absorbe » pas une sourate en une
   séance, ses mots s'apprennent sur plusieurs passages. Le rythme hebdomadaire
   colle à l'activité, et il crée un rendez-vous — chaque semaine, quelque chose
   s'ouvre.
   Au passage, il faut 8 mois pour parcourir les 33 sourates ainsi, contre 38
   jours si on en offrait une par jour. */
function cmpWeeklyId(data) {
  // Désactivé le 14/11/2026 (choix d'Ayoub) : seules Al-Fâtiha et Al-Ikhlâs
  // sont jouables en gratuit. Retirer ce return pour rétablir l'offre.
  return null;
  if (!data || !data.surahs) return null;
  const locked = data.surahs.filter(function (s) { return !s.free; }).map(function (s) { return s.id; });
  return hmWeeklyPick(locked);
}
const cmpPad3 = function (n) { return String(n).padStart(3, '0'); };
const cmpAyahAudio = function (surah, ayah, reciterId) {
  return 'https://everyayah.com/data/' + (reciterId || CMP_RECITER) + '/' + cmpPad3(surah) + cmpPad3(ayah) + '.mp3';
};
/* Récitation d'un mot isolé — enregistrements réels du mot-à-mot de quran.com
   (une seule voix, pas le récitateur choisi : ce corpus n'existe que pour elle).
   L'index du mot dans le verset correspond exactement à celui de quran.com, car
   comprendre.json en est extrait (vérifié : 78:40 → 15 mots, 1:7 → 9 mots). */
const cmpWordAudio = function (surah, ayah, pos) {
  return 'https://audio.qurancdn.com/wbw/' + cmpPad3(surah) + '_' + cmpPad3(ayah) + '_' + cmpPad3(pos) + '.mp3';
};
// Un seul lecteur partagé pour les mots : deux mots touchés vite ne se superposent pas.
let cmpWordPlayer = null;
function cmpPlayWord(surah, ayah, pos) {
  if (typeof Audio === 'undefined' || !surah || !ayah || !pos) return;
  try {
    if (!cmpWordPlayer) cmpWordPlayer = new Audio();
    cmpWordPlayer.pause();
    cmpWordPlayer.src = cmpWordAudio(surah, ayah, pos);
    const p = cmpWordPlayer.play();
    if (p && p.catch) p.catch(function () {});
  } catch (e) {}
}
function cmpStopWord() { if (cmpWordPlayer) { try { cmpWordPlayer.pause(); } catch (e) {} } }

/* Récitateur choisi pour « Comprendre ».
   Clé localStorage distincte de la progression (hm_comprendre_v1) : c'est une
   préférence d'écoute, pas un acquis. La mêler à l'état synchronisé sur
   Firestore ferait passer un réglage d'appareil par la fusion cmpMerge, qui
   est conçue pour ne jamais perdre de progression — deux logiques opposées. */
const CMP_RECITER_KEY = 'hm_cmp_reciter';
function cmpLoadReciter() {
  try {
    const saved = localStorage.getItem(CMP_RECITER_KEY);
    if (saved && RECITERS.some(function (r) { return r.id === saved; })) return saved;
  } catch (e) {}
  return CMP_RECITER;
}
function cmpSaveReciter(id) { try { localStorage.setItem(CMP_RECITER_KEY, id); } catch (e) {} }

/* ═══ Données « Comprendre » — chargées à la demande ═══
   Le corpus (38 sourates, 2 337 mots, ~200 Ko — 54 Ko gzippés) vit dans
   /comprendre.json au lieu d'être inliné ici. Deux raisons :
   1. 92-94 % du trafic est mobile. Inliner 200 Ko dans app.js retarderait le
      premier rendu de l'ACCUEIL pour une donnée que seule la page #comprendre
      utilise — exactement le problème que la précompilation esbuild avait résolu.
   2. Ajouter des sourates redevient une modification de données : pas de
      recompilation, pas de bundle qui gonfle à chaque ajout de contenu.
   Sources : texte Uthmani + translittération (quran.com API v4), traduction du
   verset (Hamidullah, via alquran.cloud), fréquences = occurrences réelles
   comptées sur les 77 878 mots du Coran. Aucune donnée saisie de mémoire. */
const CMP_DATA_URL = '/comprendre.json';
let cmpDataCache = null;
let cmpDataPromise = null;
let cmpPhonMap = null;
let cmpVocabSet = null;

function cmpLoadData() {
  if (cmpDataCache) return Promise.resolve(cmpDataCache);
  if (cmpDataPromise) return cmpDataPromise;
  cmpDataPromise = fetch(CMP_DATA_URL)
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) {
      // Index construits une seule fois : refaits à chaque rendu, ils
      // reparcourraient 806 mots pour afficher une jauge.
      const phon = {}, vocab = {};
      d.surahs.forEach(function (s) {
        s.ayahs.forEach(function (a) {
          a.words.forEach(function (w) {
            const n = cmpNorm(w.ar);
            if (w.tr) phon[n] = w.tr;
            vocab[n] = 1;
          });
        });
      });
      cmpPhonMap = phon;
      cmpVocabSet = vocab;
      if (HM_TASTE) d.surahs.forEach(function (s) { if (s.id === 'ikhlas') s.free = false; });
      cmpDataCache = d;
      return d;
    })
    .catch(function (e) { cmpDataPromise = null; throw e; });
  return cmpDataPromise;
}

const CMP_MASTER_THRESHOLD = 2; // bonnes réponses pour "maîtrisé"

/* Normalisation. Retire les diacritiques (les harakat varient d'une source à
   l'autre) et ramène l'alif wasla « ٱ » à l'alif simple « ا » : le corpus
   Uthmani écrit ٱلْحَمْدُ là où une saisie manuelle donne الْحَمْدُ, et sans cette
   passe les deux formes ne se reconnaissaient pas. Écrit en séquences \u :
   les mêmes plages tapées en caractères arabes littéraux se relisent mal. */
const CMP_DIAC = new RegExp('[ؐ-ًؚ-ٰٟۖ-ۭـ]', 'g');
function cmpNorm(s) {
  return (s || '').replace(CMP_DIAC, '').replace(new RegExp('ٱ', 'g'), 'ا').trim();
}
// La translittération est désormais portée par la donnée (champ `tr` de chaque
// mot) au lieu d'une table écrite à la main qui ne couvrait que ~120 mots.
function cmpPhon(ar) { return (cmpPhonMap && cmpPhonMap[cmpNorm(ar)]) || ''; }

// ── Persistance (localStorage) ──
const CMP_KEY = 'hm_comprendre_v1';
function cmpLoad() {
  try {
    const raw = localStorage.getItem(CMP_KEY);
    const o = raw ? JSON.parse(raw) : null;
    // Un état partiel (ancienne version, synchro incomplète) ne doit jamais
    // faire planter l'écran : on complète les champs lus partout.
    if (o && typeof o === 'object') {
      if (!o.words || typeof o.words !== 'object') o.words = {};
      if (!o.best || typeof o.best !== 'object') o.best = {};
      return o;
    }
  } catch (e) {}
  return { xp: 0, streak: 0, lastDay: null, words: {}, best: {}, totalCorrect: 0 };
}
function cmpSave(st) { try { localStorage.setItem(CMP_KEY, JSON.stringify(st)); } catch (e) {} }
// Fusionne deux états (local + compte) sans rien perdre — prend le meilleur de chaque.
function cmpMerge(a, b) {
  a = a || {}; b = b || {};
  const words = {};
  Object.keys(a.words || {}).forEach(function (k) { words[k] = a.words[k]; });
  Object.keys(b.words || {}).forEach(function (k) { words[k] = Math.max(words[k] || 0, b.words[k]); });
  const best = {};
  Object.keys(a.best || {}).forEach(function (k) { best[k] = a.best[k]; });
  Object.keys(b.best || {}).forEach(function (k) { best[k] = Math.max(best[k] || 0, b.best[k]); });
  const aDay = a.lastDay || '', bDay = b.lastDay || '';
  const later = bDay >= aDay ? b : a;
  return {
    xp: Math.max(a.xp || 0, b.xp || 0),
    streak: later.streak || 0,
    lastDay: later.lastDay || null,
    words: words,
    best: best,
    totalCorrect: Math.max(a.totalCorrect || 0, b.totalCorrect || 0),
    plays: Math.max(a.plays || 0, b.plays || 0),
    days: cmpUnion(a.days, b.days),
    daily: cmpUnion(a.daily, b.daily),
    lessons: Object.assign({}, b.lessons, a.lessons),
  };
}

/* ═══ Al-Fâtiha en deux leçons (24/12/2026) ═══
   La 1re leçon comptait quinze étapes (7 versets, 8 questions). Du 10 au 23/12,
   146 inscrits de l'app sont partis au milieu, donc sans jamais voir la suite ni
   l'offre. Leçon 1 = versets 1 à 3 et 4 questions ; leçon 2 = versets 4 à 7. Une
   fois les deux faites, la sourate se rejoue en entier. */
function cmpFatihaStep(st) {
  if (st && st.best && st.best.fatiha) return 0;
  return st && st.lessons && st.lessons.f1 ? 2 : 1;
}
function cmpFatihaPart(fat, step) {
  if (!fat || !step) return fat;
  return Object.assign({}, fat, {
    ayahs: step === 1 ? fat.ayahs.slice(0, 3) : fat.ayahs.slice(3),
    lesson: step, nq: step === 1 ? 4 : 6,
  });
}

/* ═══ Avant-goût d'une sourate Pro (24/12/2026) ═══
   Une sourate fermée ouvrait la fenêtre Pro d'un coup, sans rien montrer. On
   offre maintenant son 1er verset, mot à mot (les deux premiers s'il n'a qu'un
   ou deux mots) ; l'offre arrive quand la personne demande la suite. */
function cmpPreviewOf(s) {
  const k = s.ayahs[0].words.length <= 2 ? 2 : 1;
  const rest = s.ayahs.slice(k);
  return Object.assign({}, s, {
    ayahs: s.ayahs.slice(0, k), preview: true, given: k, teaser: rest[0] || null,
    restV: rest.length, restW: rest.reduce(function (n, a) { return n + a.words.length; }, 0),
  });
}

/* ═══ Le programme personnel (24/12/2026) ═══
   Les sourates de la prière dans l'ordre : ce que la personne fait aujourd'hui,
   ce qui vient demain. Il s'affiche après les questions du début, sur
   l'accueil, dans la fenêtre Pro et pendant l'essai (une sourate par jour). */
const HM_PATH = ['fatiha', 'ikhlas', 'falaq', 'nas', 'kawthar', 'asr'];
const hmDe = function (name) { return (/^[AEIOU]/.test(name) ? 'd’' : 'de ') + name; };
function hmProgram(data, st) {
  if (!data || !data.surahs) return null;
  st = st || cmpLoad();
  const all = {};
  const items = HM_PATH.map(function (id) {
    const s = data.surahs.find(function (x) { return x.id === id; });
    if (!s) return null;
    let n = 0;
    s.ayahs.forEach(function (a) { a.words.forEach(function (w) { all[w.ar] = 1; n += 1; }); });
    const step = id === 'fatiha' ? cmpFatihaStep(st) : 0;
    return { id: id, s: s, name: s.name, fr: s.fr, words: n, free: !!s.free, step: step,
      done: ((st.best || {})[id] || 0) > 0, half: step === 2 };
  }).filter(Boolean);
  const next = items.find(function (i) { return !i.done; }) || null;
  /* Chemin de la prière terminé : la suite est la prochaine sourate du Juz ‘Amma. */
  const after = next ? null : (data.surahs.find(function (s) { return !((st.best || {})[s.id] > 0); }) || null);
  return {
    items: items, next: next, after: after,
    done: items.filter(function (i) { return i.done; }).length,
    words: items.reduce(function (n, i) { return n + i.words; }, 0),
    pct: cmpQuranPct(all, data),
  };
}

/* ═══ Quand l'offre s'ouvre d'elle-même (24/12/2026, « un peu plus ferme ») ═══
   Avant : une seule fois dans la vie du compte. Du 10 au 23/12, 35 des 56 essais
   venaient de cet unique passage, et 22 de personnes revenues un autre jour, à
   qui l'offre n'était plus jamais montrée. Désormais : dès la 1re leçon, puis au
   plus une fois par jour la 1re semaine, puis une fois par semaine. Toujours
   après une réussite, jamais au milieu d'une leçon. */
const HM_OFFER_KEY = 'hm_offre_auto_v2';
function hmOfferState() {
  let o = null, v1 = 0;
  try { o = JSON.parse(localStorage.getItem(HM_OFFER_KEY) || 'null'); } catch (e) {}
  if (o && typeof o === 'object') return o;
  try { v1 = +localStorage.getItem('hm_offre_auto_v1') || 0; } catch (e) {}
  return { first: v1, last: v1, day: v1 ? hmDayOf(v1) : '', n: v1 ? 1 : 0 };
}
function hmDayOf(t) { const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function hmOfferDue() {
  const o = hmOfferState();
  if (!o.last) return true;
  if (o.day === hmDay(0)) return false;
  return Date.now() - o.first < 8 * 86400000 || Date.now() - o.last > 6.5 * 86400000;
}
/* Appelé à chaque fois que l'offre s'affiche, demandée ou non : celui qui vient
   de la voir en touchant une sourate Pro ne la revoit pas dix secondes après. */
function hmOfferSeen() {
  hmEtape('offre_vue');
  const o = hmOfferState(), now = Date.now();
  try { localStorage.setItem(HM_OFFER_KEY, JSON.stringify({ first: o.first || now, last: now, day: hmDay(0), n: (o.n || 0) + 1 })); } catch (e) {}
}
/* Note App Store (app, 1.0.4). 13 avis pour 3 164 téléchargements au 25/12, alors
   qu'Apple classe aussi les apps d'après leurs avis. On la propose sur une réussite,
   à ceux qui reviennent : 3e jour réussi (2e avec Pro). Ce jour-là, elle prend la
   place de l'offre automatique, une seule fois ; jamais les deux ensemble. Au plus
   tous les 60 jours, et iOS décide seul de l'afficher (3 fois par an). */
const HM_NOTE_KEY = 'hm_reussites_v1';
function hmReussite() {
  const j = hmRead(HM_NOTE_KEY, []), d = hmDay(0);
  if (j.indexOf(d) >= 0) return;
  try { localStorage.setItem(HM_NOTE_KEY, JSON.stringify(j.concat(d).slice(-10))); } catch (e) {}
}
function hmNoteDue(isPro) {
  if (!HM_NATIVE || !(window.HMNative && window.HMNative.requestReview)) return false;
  let last = 0;
  try { last = +localStorage.getItem('hm_review_ask_v1') || 0; } catch (e) {}
  if (Date.now() - last < 60 * 86400000) return false;
  const jours = Math.max(hmRead(HM_NOTE_KEY, []).length, Object.keys(cmpLoad().days || {}).length);
  return jours >= (isPro ? 2 : 3);
}
function hmNoteAsk(ms) {
  try { localStorage.setItem('hm_review_ask_v1', String(Date.now())); } catch (e) {}
  hmFunnel('note', 'demande');
  return setTimeout(function () { window.HMNative.requestReview(); }, ms);
}
/* L'offre en une ligne, partout la même : l'essai si la personne y a droit,
   sinon le vrai prix. Dans l'app, c'est celui de l'App Store (jamais du site). */
function hmOfferLine() {
  if (HM_NATIVE) {
    const p = hmStoreCached();
    if (p && p.trialDays) return p.trialDays + ' jours gratuits';
    return p && p.annual ? p.annual + ' par an' : 'Découvrir Héritage Pro';
  }
  return PRO_TRIAL_DAYS + ' jours gratuits, puis ' + PRO_ANNUAL + '/an';
}
/* Jour LOCAL, pas UTC. Avec toISOString, une partie jouée à 0 h 30 à Paris
   comptait pour la veille : la série se cassait chez ceux qui jouent le soir,
   c'est-à-dire précisément ceux qui reviennent chaque jour. */
function hmDay(offset) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  if (offset) d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function cmpTodayStr() { return hmDay(0); }
function hmNextMidnight() { const d = new Date(); d.setHours(24, 0, 0, 0); return d.getTime(); }
/* Série encore vivante : jouée aujourd'hui ou hier. Au-delà elle est cassée ;
   afficher « 🔥 12 » à qui n'est pas venu depuis une semaine serait faux. */
function cmpLiveStreak(st) {
  if (!st || !st.lastDay) return 0;
  return st.lastDay === hmDay(0) || st.lastDay === hmDay(-1) ? (st.streak || 0) : 0;
}
// Union de deux journaux {jour: valeur}, bornée aux 90 derniers jours.
function cmpUnion(a, b) {
  const out = {};
  [a || {}, b || {}].forEach(function (o) { Object.keys(o).forEach(function (k) { out[k] = Math.max(out[k] == null ? -1 : out[k], o[k]); }); });
  const keep = {};
  Object.keys(out).sort().slice(-90).forEach(function (k) { keep[k] = out[k]; });
  return keep;
}

/* ═══ Verset du jour ═══
   La boucle qui manquait (22/11/2026) : 12 % des inscrits revenaient un autre
   jour. Le site promettait une progression longue, mais rien n'attendait la
   personne le lendemain. Désormais, chaque jour, un nouveau verset du Juz
   'Amma : écoute mot à mot, puis 3 à 8 questions, deux minutes. Même verset
   pour tout le monde le même jour (on peut en parler, le partager).
   Il est tiré de TOUT le corpus, sourates Pro comprises : un verset par jour
   n'ouvre pas la sourate, il en donne le goût, et « Toute la sourate » mène
   ensuite à l'offre au moment où l'envie existe.
   Versets d'au moins 3 mots (en dessous, ce n'est plus une séance). Le pas
   premier 211 parcourt tous les versets avant de repasser par le même et
   saute d'une sourate à l'autre au lieu de les dérouler dans l'ordre. */
function cmpDailyPick(data, day) {
  if (!data || !data.surahs) return null;
  const pool = [];
  data.surahs.forEach(function (s) { s.ayahs.forEach(function (a) { if (a.words.length >= 3) pool.push([s, a]); }); });
  if (!pool.length) return null;
  const n = Math.round((Date.parse(day + 'T12:00:00Z') - Date.parse('2026-11-22T12:00:00Z')) / 86400000);
  const idx = (((n * 211) % pool.length) + pool.length) % pool.length;
  const s = pool[idx][0], a = pool[idx][1];
  return { id: 'jour', daily: day, surah: s.surah, name: s.name, fr: s.fr, free: true, parentId: s.id, ayahs: [a] };
}
const CMP_WEEKDAY = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
// Les 7 derniers jours, aujourd'hui à droite : on voit sa semaine d'un coup d'œil.
function CmpWeek({ st, size }) {
  const GOLD = '#e6c84a';
  const sz = size || 30;
  const days = (st && st.days) || {};
  const cells = [];
  for (let i = -6; i <= 0; i++) {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
    const key = hmDay(i);
    const on = !!days[key] || (i === 0 && st && st.lastDay === key) || (i === -1 && st && st.lastDay === key);
    cells.push(
      <div key={key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <div style={{ width: sz, height: sz, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: sz * 0.45, fontWeight: 900,
          background: on ? 'linear-gradient(135deg,#e6c84a,#a8801a)' : 'rgba(255,255,255,0.05)',
          border: i === 0 ? '2px solid ' + (on ? '#f7e08a' : 'rgba(230,200,74,0.6)') : '1px solid ' + (on ? 'transparent' : 'rgba(255,255,255,0.1)'),
          color: on ? '#2a1d02' : 'rgba(240,237,230,0.3)' }}>{on ? '✓' : ''}</div>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: i === 0 ? GOLD : 'rgba(240,237,230,0.4)' }}>{i === 0 ? 'Auj.' : CMP_WEEKDAY[d.getDay()]}</span>
      </div>
    );
  }
  return <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>{cells}</div>;
}

// Carte « Verset du jour » en tête du menu Comprendre.
function CmpDaily({ st, daily, guest, onStart, rappel, onRappel, rappelNotice }) {
  const GOLD = '#e6c84a';
  const today = hmDay(0);
  const done = !!(st.daily && st.daily[today] != null);
  const streak = cmpLiveStreak(st);
  const playedToday = st.lastDay === today;
  const left = hmSplit(useCountdown(hmNextMidnight()));
  const ayah = daily.ayahs[0];
  const msg = done
    ? 'Fait aujourd’hui, bārakallāhu fīk. Nouveau verset dans ' + left.h + ' h ' + pad2(left.m) + '.'
    : streak > 0 && !playedToday
      ? 'Joue aujourd’hui pour garder ta série de ' + streak + ' jour' + (streak > 1 ? 's' : '') + '.'
      : streak > 0
        ? streak + ' jour' + (streak > 1 ? 's' : '') + ' d’affilée · ajoute ton verset du jour.'
        : 'Un nouveau verset chaque jour. Commence ta série aujourd’hui.';
  return (
    <div style={{ background: 'linear-gradient(160deg,rgba(230,200,74,0.13),rgba(255,255,255,0.02))', border: '1px solid rgba(230,200,74,0.45)', borderRadius: 22, padding: '18px 18px 16px', marginBottom: 16, boxShadow: done ? 'none' : '0 8px 30px rgba(168,128,26,0.16)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}>☀️ Verset du jour</div>
          <div style={{ fontSize: 16.5, fontWeight: 900, color: '#f0ede6', marginTop: 3 }}><span translate="no">{daily.name}</span>, verset {ayah.n}</div>
          <div style={{ fontSize: 12.5, color: 'rgba(240,237,230,0.55)' }}>{daily.fr} · {ayah.words.length} mots à comprendre</div>
        </div>
        <div style={{ flexShrink: 0, textAlign: 'center', padding: '8px 12px', borderRadius: 14, background: streak > 0 ? 'rgba(255,138,76,0.14)' : 'rgba(255,255,255,0.04)', border: '1px solid ' + (streak > 0 ? 'rgba(255,138,76,0.4)' : 'rgba(255,255,255,0.1)') }}>
          <div style={{ fontSize: 22, fontWeight: 900, color: streak > 0 ? '#ff8a4c' : 'rgba(240,237,230,0.35)', lineHeight: 1 }}>🔥 {streak}</div>
          <div style={{ fontSize: 10, color: 'rgba(240,237,230,0.5)', marginTop: 3 }}>jour{streak > 1 ? 's' : ''}</div>
        </div>
      </div>
      <CmpWeek st={st} />
      <p style={{ fontSize: 13.5, color: done ? '#4ade80' : '#f0ede6', fontWeight: 700, margin: '14px 0 12px', lineHeight: 1.45 }}>{done ? '✓ ' : ''}{msg}</p>
      <button onClick={onStart} style={done
        ? { width: '100%', padding: '12px', borderRadius: 14, border: '1px solid rgba(230,200,74,0.35)', background: 'rgba(230,200,74,0.06)', color: GOLD, fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }
        : { width: '100%', padding: '15px', borderRadius: 14, border: 'none', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', boxShadow: '0 6px 22px rgba(168,128,26,0.35)', color: '#fff', fontSize: 16, fontWeight: 900, cursor: 'pointer', fontFamily: 'inherit' }}>
        {done ? 'Revoir le verset du jour' : 'Commencer le verset du jour →'}
      </button>
      {!guest && (
        <button onClick={function () { onRappel(!rappel); }} aria-pressed={rappel} style={{ width: '100%', marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: '4px 2px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
          <span style={{ width: 36, height: 21, flexShrink: 0, borderRadius: 999, background: rappel ? '#1f9455' : 'rgba(255,255,255,0.14)', position: 'relative', transition: 'background .2s' }}>
            <span style={{ position: 'absolute', top: 2.5, left: rappel ? 17.5 : 2.5, width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'left .2s' }} />
          </span>
          <span style={{ fontSize: 13, color: 'rgba(240,237,230,0.75)', lineHeight: 1.35 }}>
            {rappel ? 'Rappel activé : un e-mail le matin si tu n’as pas encore joué' : '🔔 M’envoyer un rappel le matin par e-mail'}
          </span>
        </button>
      )}
      {rappelNotice && <p style={{ fontSize: 12, color: rappelNotice === 'on' ? '#4ade80' : 'rgba(240,237,230,0.55)', margin: '6px 0 0' }}>{rappelNotice === 'on' ? '✓ C’est noté : ton verset du jour t’arrivera chaque matin par e-mail.' : 'Rappels arrêtés. Tu peux les réactiver ici quand tu veux.'}</p>}
    </div>
  );
}

function cmpLearnedCount(words) {
  // mots vus correctement au moins une fois (progression visible dès la 1re partie)
  return Object.keys(words || {}).filter(function (k) { return (words[k] || 0) >= 1; }).length;
}
function cmpMasteredCount(words) {
  return Object.keys(words || {}).filter(function (k) { return (words[k] || 0) >= CMP_MASTER_THRESHOLD; }).length;
}
/* ═══ Deux jauges, deux rôles ═══

   L'ancienne jauge visait 300 mots que même un abonné ne pouvait pas atteindre
   (plafond réel : 40 %). Elle annonçait donc au client, à l'instant précis où on
   lui demandait 29,99 €, qu'il resterait à 60 % du chemin. C'était l'argument le
   plus fort du site… contre l'achat.

   `cmpCollectionPct` — avancement dans le corpus proposé. C'est l'OBJECTIF, et
   il est atteignable : un abonné peut terminer le Juz 'Amma. Un but qu'on peut
   finir se paie ; un but plafonné à 40 % ne se paie pas.

   `cmpQuranPct` — part réelle des mots du Coran que l'utilisateur sait lire,
   pondérée par les occurrences réelles (apprendre مِن, 2 763 occurrences, vaut
   bien plus qu'un mot rare — c'est la vérité linguistique). C'est la PREUVE DE
   RENTABILITÉ : elle est calculée sur le corpus, pas promise par le marketing. */

// Ensemble des formes normalisées déjà connues (dédoublonné : deux graphies
// d'un même mot ne doivent pas compter deux fois dans la couverture).
function cmpKnownForms(words) {
  const seen = {};
  Object.keys(words || {}).forEach(function (k) {
    if ((words[k] || 0) >= 1) seen[cmpNorm(k)] = 1;
  });
  return seen;
}

/* Part des mots du Coran entier que l'utilisateur sait lire.
   On garde 2 décimales : les premiers mots appris sont souvent rares (يُولَدْ
   n'apparaît qu'une fois dans tout le Coran), et arrondir à 0,1 affichait
   « tu lis 0 % » juste après une partie gagnée — le joueur en conclut que le
   jeu ne compte pas. cmpFmt se charge de n'afficher les décimales que
   lorsqu'elles apportent quelque chose. */
function cmpQuranPct(words, data) {
  if (!data || !data.freq || !data.quranTotal) return 0;
  const seen = cmpKnownForms(words);
  let hit = 0;
  Object.keys(seen).forEach(function (n) { hit += data.freq[n] || 0; });
  return Math.round(hit / data.quranTotal * 10000) / 100;
}

// Avancement dans le vocabulaire du corpus proposé (0 → 100, atteignable).
function cmpCollectionPct(words) {
  if (!cmpVocabSet) return 0;
  const total = Object.keys(cmpVocabSet).length;
  if (!total) return 0;
  const seen = cmpKnownForms(words);
  let known = 0;
  Object.keys(seen).forEach(function (n) { if (cmpVocabSet[n]) known++; });
  return Math.min(100, Math.round(known / total * 100));
}

/* Affichage d'un pourcentage.
   - séparateur décimal français : « 18.9 % » trahit un chiffre non relu, juste
     à l'endroit où l'on demande de la confiance (et de l'argent) ;
   - précision adaptative : au-dessus de 1 % une décimale suffit (50,9 %), en
     dessous il en faut deux, sinon les débuts de progression s'affichent « 0 % »
     alors que le joueur vient justement de gagner des mots. */
function cmpFmt(n) {
  const v = Number(n) || 0;
  if (v <= 0) return '0';
  // Une progression réelle mais minuscule (un mot qui n'apparaît qu'une fois
  // dans le Coran) ne doit pas s'afficher « 0,00 » : on dit qu'elle est
  // inférieure au seuil plutôt que de la nier.
  if (v < 0.01) return '< 0,01';
  const s = v >= 1 ? v.toFixed(1) : v.toFixed(2);
  return s.replace(/\.0$/, '').replace('.', ',');
}

// Couverture du Coran atteignable en terminant TOUT le corpus — sert à projeter
// « tu es à X %, tu peux atteindre Y % » dans le paywall, avec de vrais chiffres.
function cmpMaxQuranPct(data) {
  if (!data || !data.freq || !data.quranTotal) return 0;
  let tot = 0;
  Object.keys(data.freq).forEach(function (n) { tot += data.freq[n] || 0; });
  return Math.round(tot / data.quranTotal * 1000) / 10;
}
/* Pas de titres religieux (« Hâfiz » = qui a mémorisé tout le Coran, « Savant ») :
   un niveau de jeu ne doit jamais les décerner. */
const CMP_LEVELS = ['Débutant', 'Apprenti', 'Étudiant', 'Connaisseur', 'Assidu', 'Persévérant'];
function cmpLevel(xp) {
  const lv = Math.floor((xp || 0) / 120);
  return { n: lv + 1, title: CMP_LEVELS[Math.min(lv, CMP_LEVELS.length - 1)], inLevel: (xp || 0) % 120, need: 120 };
}
function cmpShuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

// Anneau de progression SVG
function CmpRing({ pct, size, stroke, color, track, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={track || 'rgba(255,255,255,0.08)'} strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct/100)))} style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4,0,0.2,1)', filter: 'drop-shadow(0 0 6px ' + color + '88)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
    </div>
  );
}

/* ═══ Test — « Combien de mots de ta Fâtiha comprends-tu ? » ═══

   Page d'arrivée des vidéos. Le blind test fait des vues mais pas d'inscrits
   parce qu'il donne tout dans la vidéo ; ici, la vidéo ouvre une question —
   « combien de mots comprends-tu ? » — dont la réponse n'existe que sur le site.

   Tout vient de comprendre.json, jamais d'un texte écrit à la main : le mot,
   sa translittération, son sens. Les mauvaises réponses proposées sont de vraies
   gloses d'autres mots du corpus — on n'invente aucun sens, même faux.

   Aucun compte n'est demandé pour passer le test : le score est la récompense,
   et le compte se propose APRÈS, au moment où la personne sait ce qui lui
   manque. Demander l'inscription avant, c'est perdre la moitié des gens au
   premier écran. */
const HM_TEST_KEY = 'hm_test_fatiha_v1';
const HM_TEST_SHARE_URL = 'https://heritage-musulman.com/?utm_source=partage&utm_medium=test&utm_campaign=test_fatiha#test';

function testNormFr(t) {
  return (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function testShuffle(arr) {
  const b = arr.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = b[i]; b[i] = b[j]; b[j] = t;
  }
  return b;
}

/* Une proposition fausse ne doit jamais pouvoir passer pour juste : on écarte
   celles qui contiennent la bonne réponse ou y sont contenues (« C'est Toi
   que » face à « et c'est Toi que »), et celles qui partagent un mot porteur
   de sens (« le chemin » face à « le chemin de »). */
function testCompatible(gloss, right) {
  if (!gloss || gloss === right) return false;
  const g = testNormFr(gloss), r = testNormFr(right);
  if (g.indexOf(r) >= 0 || r.indexOf(g) >= 0) return false;
  const lourds = r.split(/[^a-z]+/).filter(function (x) { return x.length >= 5; });
  return !lourds.some(function (x) { return g.indexOf(x) >= 0; });
}

/* 29 mots dans la Fâtiha, 26 distincts : « le Tout-Miséricordieux », « le
   Très-Miséricordieux » et « sur eux » reviennent deux fois. On ne les
   demande qu'une fois — les redemander gonflerait le score sans rien mesurer. */
function testBuild(data) {
  const fatiha = data.surahs.find(function (x) { return x.surah === 1; });
  if (!fatiha) return [];
  const seen = {};
  const items = [];
  fatiha.ayahs.forEach(function (a, ai) {
    a.words.forEach(function (w, wi) {
      const k = cmpNorm(w.ar);
      if (seen[k]) return;
      seen[k] = 1;
      items.push({ ar: w.ar, tr: w.tr, fr: w.fr, n: ai + 1, at: wi, verse: a.words.map(function (x) { return x.ar; }) });
    });
  });
  const proches = items.map(function (it) { return it.fr; });
  const pool = {};
  data.surahs.forEach(function (x) {
    x.ayahs.forEach(function (a) {
      a.words.forEach(function (w) { if (w.fr && w.fr.length <= 28) pool[w.fr] = 1; });
    });
  });
  /* Le reste du corpus ne doit rien partager avec le vocabulaire de la
     Fâtiha : « suivre le chemin droit » proposé pour « Guide-nous », ou « le
     jour » pour « du Jour », serait une deuxième bonne réponse. */
  const fatihaLourds = {};
  proches.forEach(function (g) { testNormFr(g).split(/[^a-z]+/).forEach(function (x) { if (x.length >= 4) fatihaLourds[x] = 1; }); });
  const corpus = Object.keys(pool).filter(function (g) {
    return !testNormFr(g).split(/[^a-z]+/).some(function (x) { return fatihaLourds[x]; });
  });
  return items.map(function (it) {
    // Une proposition tirée de la Fâtiha elle-même — plausible, donc qui
    // mesure vraiment — et deux tirées du reste du corpus.
    const near = testShuffle(proches.filter(function (g) { return testCompatible(g, it.fr); })).slice(0, 1);
    const far = testShuffle(corpus.filter(function (g) { return testCompatible(g, it.fr) && near.indexOf(g) < 0; })).slice(0, 3 - near.length);
    return Object.assign({}, it, { choices: testShuffle([it.fr].concat(near, far)) });
  });
}

function TestPage({ navigate }) {
  const { user, openAuth } = useAuth();
  const [data, setData] = React.useState(cmpDataCache);
  const [err, setErr] = React.useState(false);
  const [phase, setPhase] = React.useState('intro');
  const [qs, setQs] = React.useState([]);
  const [i, setI] = React.useState(0);
  const [picked, setPicked] = React.useState(null);
  const [answers, setAnswers] = React.useState([]);
  const [shared, setShared] = React.useState('');

  React.useEffect(function () {
    let off = false;
    cmpLoadData().then(function (d) { if (!off) setData(d); }).catch(function () { if (!off) setErr(true); });
    return function () { off = true; };
  }, []);

  function start() {
    if (!data) return;
    if (!user) hmAppTrialTake('test');
    setQs(testBuild(data)); setI(0); setAnswers([]); setPicked(null); setShared('');
    setPhase('play');
    hmScrollTop();
  }

  function answer(choice) {
    if (picked !== null) return;
    const q = qs[i];
    const ok = choice === q.fr;
    setPicked(choice);
    if (ok && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
    const next = answers.concat([ok]);
    /* Une bonne réponse passe vite ; une erreur reste plus longtemps à l'écran,
       le temps de lire le bon sens — c'est là que le test apprend quelque chose. */
    setTimeout(function () {
      setAnswers(next);
      setPicked(null);
      if (i + 1 >= qs.length) {
        const pct = Math.round(next.filter(Boolean).length / qs.length * 100);
        hmWrite(HM_TEST_KEY, { pct: pct, at: Date.now() });
        setPhase('done');
        hmScrollTop();
      } else {
        setI(i + 1);
      }
    }, ok ? 650 : 1400);
  }

  function share(pct) {
    const text = 'J\'ai compris ' + pct + ' % des mots de ma Fâtiha. Et toi ?';
    if (navigator.share) {
      navigator.share({ title: 'Le test de la Fâtiha', text: text, url: HM_TEST_SHARE_URL }).catch(function () {});
      return;
    }
    try {
      navigator.clipboard.writeText(text + ' ' + HM_TEST_SHARE_URL);
      setShared('Lien copié');
    } catch (e) {}
  }

  const GOLD = '#e6c84a';
  const wrap = { minHeight: '100vh', padding: (HM_APPUI ? '10px' : '92px') + ' 18px calc(48px + env(safe-area-inset-bottom, 0px))', fontFamily: 'Plus Jakarta Sans, sans-serif', color: '#f0ede6' };
  const col = { maxWidth: 480, margin: '0 auto' };
  const btnGold = { width: '100%', border: 'none', borderRadius: 16, padding: '18px 22px', fontSize: 17, fontWeight: 900, cursor: 'pointer', fontFamily: 'inherit', color: '#fff', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', boxShadow: '0 8px 28px rgba(168,128,26,0.35), 0 1px 0 rgba(255,255,255,0.22) inset' };
  const btnGhost = { width: '100%', borderRadius: 16, padding: '15px 20px', fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', color: '#f0ede6', background: '#0a1f12', border: '1px solid rgba(200,167,39,0.35)' };

  if (err) return (
    <div style={wrap}><div style={Object.assign({}, col, { textAlign: 'center', paddingTop: 60 })}>
      <p style={{ fontSize: 16, marginBottom: 18 }}>Le test n'a pas pu se charger. Vérifie ta connexion.</p>
      <button style={btnGhost} onClick={function () { window.location.reload(); }}>Réessayer</button>
    </div></div>
  );

  /* ── Accueil du test ── */
  if (phase === 'intro') {
    const v2 = data ? data.surahs[0].ayahs[1].words.map(function (w) { return w.ar; }).join(' ') : '';
    return (
      <div style={wrap}><div className="peek" style={Object.assign({}, col, { textAlign: 'center' })}>
        <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(200,167,39,0.9)', margin: '0 0 16px' }}>◆ Le test de la Fâtiha</p>
        <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 400, fontSize: 'clamp(29px, 8.4vw, 40px)', lineHeight: 1.12, letterSpacing: '-0.02em', margin: '0 0 16px', textWrap: 'balance' }}>
          Tu récites Al-Fâtiha <em style={{ color: GOLD }}>au moins 17 fois par jour.</em>
        </h1>
        <p style={{ fontSize: 18, lineHeight: 1.5, color: 'rgba(240,237,230,0.82)', margin: '0 0 26px' }}>
          Combien de ses mots comprends-tu vraiment&nbsp;?
        </p>
        {v2 && <p dir="rtl" lang="ar" style={{ fontFamily: 'Amiri, Georgia, serif', fontSize: 30, lineHeight: 1.9, color: 'rgba(247,238,203,0.9)', margin: '0 0 24px' }}>{v2}</p>}
        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 26 }}>
          {['26 mots', 'Score immédiat', 'Gratuit'].map(function (t) {
            return <span key={t} style={{ fontSize: 13, fontWeight: 700, padding: '7px 13px', borderRadius: 999, background: '#0a1f12', border: '1px solid rgba(200,167,39,0.25)', color: 'rgba(240,237,230,0.85)' }}>{t}</span>;
          })}
        </div>
        <button style={Object.assign({}, btnGold, { opacity: data ? 1 : 0.6 })} disabled={!data} onClick={start}>
          {data ? 'Commencer le test →' : 'Chargement…'}
        </button>
        <p style={{ fontSize: 12.5, color: 'rgba(240,237,230,0.45)', lineHeight: 1.6, margin: '16px 0 0' }}>
          Ton score s'affiche dès la fin du test.<br />
          17 fois : une Fâtiha par rak'a, 17 rak'at obligatoires par jour.
        </p>
      </div></div>
    );
  }

  /* ── Le test ── */
  if (phase === 'play') {
    const q = qs[i];
    return (
      <div style={wrap}><div style={col}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 22 }}>
          <div style={{ flex: 1, height: 6, borderRadius: 6, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: (i / qs.length * 100) + '%', background: 'linear-gradient(90deg,#c8a727,#e6c84a)', borderRadius: 6, transition: 'width .35s ease' }} />
          </div>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'rgba(240,237,230,0.6)', whiteSpace: 'nowrap' }}>{i + 1} / {qs.length}</span>
        </div>

        <div key={i} className="peek">
          {/* Le verset entier, le mot demandé en or : on teste un mot dans sa
              phrase, comme il est réellement récité, pas isolé. */}
          <p dir="rtl" lang="ar" style={{ fontFamily: 'Amiri, Georgia, serif', fontSize: 21, lineHeight: 2, textAlign: 'center', margin: '0 0 6px', color: 'rgba(240,237,230,0.38)' }}>
            {q.verse.map(function (w, k) {
              return <span key={k} style={k === q.at ? { color: GOLD } : null}>{w}{k < q.verse.length - 1 ? ' ' : ''}</span>;
            })}
          </p>
          <p style={{ fontSize: 11.5, textAlign: 'center', color: 'rgba(240,237,230,0.35)', margin: '0 0 18px', letterSpacing: '0.08em' }}>VERSET {q.n}</p>

          <div style={{ textAlign: 'center', padding: '20px 16px 18px', borderRadius: 20, background: 'linear-gradient(165deg,#0c2415,#06170d)', border: '1px solid rgba(200,167,39,0.28)', marginBottom: 18 }}>
            <div dir="rtl" lang="ar" style={{ fontFamily: 'Amiri, Georgia, serif', fontSize: 'clamp(44px, 14vw, 58px)', lineHeight: 1.5, color: '#f7eecb' }}>{q.ar}</div>
            {q.tr && <div style={{ fontSize: 15, fontStyle: 'italic', color: 'rgba(240,237,230,0.55)', marginTop: 2 }}>{q.tr}</div>}
          </div>

          <p style={{ fontSize: 15, fontWeight: 800, textAlign: 'center', margin: '0 0 12px' }}>Que veut dire ce mot&nbsp;?</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {q.choices.map(function (c) {
              const done = picked !== null;
              const good = done && c === q.fr;
              const bad = done && c === picked && c !== q.fr;
              return (
                <button key={c} onClick={function () { answer(c); }} disabled={done} style={{
                  minHeight: 54, width: '100%', padding: '13px 16px', borderRadius: 14, fontFamily: 'inherit',
                  fontSize: 16, fontWeight: 700, textAlign: 'center', cursor: done ? 'default' : 'pointer',
                  color: good || bad ? '#fff' : '#f0ede6',
                  background: good ? '#15803d' : bad ? '#b4232d' : '#0a1f12',
                  border: '1px solid ' + (good ? '#22c55e' : bad ? '#d9434d' : 'rgba(255,255,255,0.12)'),
                  opacity: done && !good && !bad ? 0.45 : 1,
                  transition: 'background .2s, opacity .2s, color .2s',
                }}>{c}</button>
              );
            })}
          </div>
          <button onClick={function () { answer('__idk'); }} disabled={picked !== null} style={{ display: 'block', margin: '16px auto 0', background: 'none', border: 'none', padding: '10px 14px', color: 'rgba(240,237,230,0.5)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>
            Je ne sais pas
          </button>
        </div>
      </div></div>
    );
  }

  /* ── Résultat ── */
  const total = qs.length;
  const right = answers.filter(Boolean).length;
  const pct = total ? Math.round(right / total * 100) : 0;
  const missed = qs.filter(function (q, k) { return !answers[k]; });
  const verdict = pct >= 85 ? 'Tu comprends presque toute ta Fâtiha.'
    : pct >= 50 ? 'Tu comprends une bonne partie de ta Fâtiha.'
    : 'Tu la récites mieux que tu ne la comprends — comme la plupart des gens.';
  return (
    <div style={wrap}><div className="peek" style={Object.assign({}, col, { textAlign: 'center' })}>
      <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(200,167,39,0.9)', margin: '0 0 18px' }}>◆ Ton résultat</p>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
        <CmpRing pct={pct} size={168} stroke={12} color={GOLD}>
          <span style={{ fontSize: 46, fontWeight: 900, color: GOLD, lineHeight: 1 }}>{pct}<span style={{ fontSize: 22 }}>%</span></span>
          <span style={{ fontSize: 12, color: 'rgba(240,237,230,0.6)', marginTop: 4 }}>de ta Fâtiha</span>
        </CmpRing>
      </div>
      <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 400, fontSize: 'clamp(24px, 6.6vw, 30px)', lineHeight: 1.2, margin: '0 0 8px', textWrap: 'balance' }}>{verdict}</h1>
      <p style={{ fontSize: 15, color: 'rgba(240,237,230,0.6)', margin: '0 0 26px' }}>{right} mots compris sur {total}.</p>

      {/* Le score est libre — c'est lui qu'on partage. Le détail des mots
          manqués, lui, se garde dans un compte : c'est la raison concrète d'en
          créer un, au moment où la personne veut savoir. */}
      {missed.length > 0 && !user && (
        <div style={{ position: 'relative', marginBottom: 22 }}>
          <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, filter: 'blur(7px)', opacity: 0.55, pointerEvents: 'none', userSelect: 'none' }}>
            {missed.slice(0, 4).map(function (q) {
              return (
                <div key={q.ar} style={{ padding: '10px 12px', borderRadius: 12, background: '#0a1f12', border: '1px solid rgba(200,167,39,0.18)', textAlign: 'center' }}>
                  <div dir="rtl" lang="ar" style={{ fontFamily: 'Amiri, Georgia, serif', fontSize: 23, lineHeight: 1.6, color: '#f7eecb' }}>{q.ar}</div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: GOLD }}>{q.fr}</div>
                </div>
              );
            })}
          </div>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
            <p style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.4, margin: 0, textShadow: '0 2px 12px rgba(0,0,0,0.9)' }}>
              {missed.length === 1 ? '1 mot te manque.' : missed.length + ' mots te manquent.'}<br />
              <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(240,237,230,0.8)' }}>Crée ton compte pour les voir et les apprendre.</span>
            </p>
          </div>
        </div>
      )}
      {missed.length > 0 && user && (
        <div style={{ textAlign: 'left', marginBottom: 26 }}>
          <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(240,237,230,0.5)', margin: '0 0 10px', textAlign: 'center' }}>Les mots qui te manquent</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {missed.map(function (q) {
              return (
                <div key={q.ar} style={{ padding: '10px 12px', borderRadius: 12, background: '#0a1f12', border: '1px solid rgba(200,167,39,0.18)', textAlign: 'center' }}>
                  <div dir="rtl" lang="ar" style={{ fontFamily: 'Amiri, Georgia, serif', fontSize: 23, lineHeight: 1.6, color: '#f7eecb' }}>{q.ar}</div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: GOLD, lineHeight: 1.35 }}>{q.fr}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Le compte se propose ICI, quand la personne sait exactement ce qui lui
          manque — pas avant le test. */}
      {user ? (
        <button style={btnGold} onClick={function () { navigate('comprendre'); }}>Apprendre ces mots →</button>
      ) : (
        <>
          <button style={btnGold} onClick={function () { openAuth('signup'); }}>Voir mes mots — créer mon compte →</button>
          <p style={{ fontSize: 12.5, color: 'rgba(240,237,230,0.5)', margin: '10px 0 14px', lineHeight: 1.55 }}>{HM_NATIVE ? 'Gratuit.' : 'Gratuit, sans carte bancaire.'} Tes mots manqués et ta progression gardés.</p>
          <button style={Object.assign({}, btnGhost, { marginBottom: 10 })} onClick={function () { navigate('comprendre'); }}>Apprendre la Fâtiha gratuitement</button>
        </>
      )}
      <button style={Object.assign({}, btnGhost, { marginTop: user ? 12 : 0 })} onClick={function () { share(pct); }}>
        {shared || 'Partager mon score'}
      </button>
      <button onClick={start} style={{ display: 'block', margin: '18px auto 0', background: 'none', border: 'none', color: 'rgba(240,237,230,0.5)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline', padding: 10 }}>
        Refaire le test
      </button>
    </div></div>
  );
}

function ComprendrePage({ navigate }) {
  const { isPro, openAuth, user, openQuickCheckout, trialing, proReady } = useAuth();
  const [st, setSt] = React.useState(cmpLoad);
  const [mode, setMode] = React.useState('hub'); // hub | discover | play | result
  const [sourate, setSourate] = React.useState(null);
  const [reciter, setReciter] = React.useState(cmpLoadReciter);
  // Corpus chargé à la demande (cf. cmpLoadData). `null` = en cours,
  // `false` = échec réseau — les deux méritent un écran distinct, sinon la page
  // reste vide sans que l'utilisateur sache s'il doit attendre ou réessayer.
  const [data, setData] = React.useState(cmpDataCache);
  const [dataErr, setDataErr] = React.useState(false);
  React.useEffect(function () {
    let cancelled = false;
    cmpLoadData().then(function (d) { if (!cancelled) setData(d); })
      .catch(function () { if (!cancelled) setDataErr(true); });
    return function () { cancelled = true; };
  }, []);
  const audioRef = React.useRef(null);
  // playAyah est mémorisé et passé aux écrans enfants : sans ref, il garderait
  // le récitateur figé au montage et changer de voix n'aurait aucun effet.
  const reciterRef = React.useRef(reciter);
  React.useEffect(function () { reciterRef.current = reciter; }, [reciter]);

  const persist = React.useCallback(function (next) { setSt(next); cmpSave(next); }, []);

  const chooseReciter = React.useCallback(function (id) {
    setReciter(id);
    cmpSaveReciter(id);
    // Coupe la lecture en cours : la laisser finir dans l'ancienne voix juste
    // après avoir choisi la nouvelle donne l'impression que le choix a échoué.
    if (audioRef.current) { try { audioRef.current.pause(); } catch (e) {} }
  }, []);

  React.useEffect(function () {
    audioRef.current = typeof Audio !== 'undefined' ? new Audio() : null;
    return function () { if (audioRef.current) { try { audioRef.current.pause(); } catch (e) {} } };
  }, []);
  const playAyah = React.useCallback(function (surah, ayah) {
    if (!audioRef.current) return;
    try { audioRef.current.pause(); audioRef.current.src = cmpAyahAudio(surah, ayah, reciterRef.current); audioRef.current.currentTime = 0; const p = audioRef.current.play(); if (p && p.catch) p.catch(function(){}); } catch (e) {}
  }, []);

  // Synchro compte : charge la progression Firestore et fusionne avec le local (suivi cross-device)
  React.useEffect(function () {
    if (!user || !window._db) return;
    let cancelled = false;
    window._db.collection('users').doc(user.uid).get().then(function (doc) {
      if (cancelled || !doc.exists) return;
      // Lien « Arrêter les rappels » des e-mails : /?rappel=off#comprendre
      if (/[?&]rappel=off/.test(window.location.search)) {
        toggleRappel(false); setRappelNotice(true);
        try { history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (e) {}
      } else if (/[?&]rappel=on/.test(window.location.search)) {
        /* Lien « Recevoir mon verset chaque matin » de l'e-mail d'accueil J+1
           (28/11/2026) : active le rappel en un clic, puis le dit. */
        toggleRappel(true); setRappelNotice('on');
        try { history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (e) {}
      } else {
        const rp = doc.data().rappel;
        setRappel(!!(rp && rp.on));
      }
      const remote = doc.data().comprendre;
      if (!remote) return;
      setSt(function (local) { const merged = cmpMerge(local, remote); cmpSave(merged); return merged; });
    }).catch(function () {});
    return function () { cancelled = true; };
  }, [user]);

  const sourates = (data && data.surahs) || [];
  const mastered = cmpLearnedCount(st.words);
  const pct = cmpCollectionPct(st.words);          // avancement dans le corpus (atteignable)
  const quranPct = cmpQuranPct(st.words, data);    // part réelle du Coran lisible
  const maxQuranPct = cmpMaxQuranPct(data);        // plafond réel en terminant tout
  const lvl = cmpLevel(st.xp);

  const [showGate, setShowGate] = React.useState(false);
  const [showPro, setShowPro] = React.useState(false);
  const weeklyId = cmpWeeklyId(data);
  const todayStr = cmpTodayStr();
  const daily = React.useMemo(function () { return cmpDailyPick(data, todayStr); }, [data, todayStr]);
  /* Rappel quotidien par e-mail : uniquement si la personne l'active elle-même
     (users/{uid}.rappel.on). Le cron n'écrit qu'aux comptes qui l'ont demandé. */
  const [rappel, setRappel] = React.useState(false);
  const [rappelNotice, setRappelNotice] = React.useState(false);
  function toggleRappel(on) {
    setRappel(on);
    if (on) setRappelNotice(false);
    hmFunnel(on ? 'rappel_on' : 'rappel_off', 'cmp');
    if (user && window._db) {
      window._db.collection('users').doc(user.uid).set({ rappel: { on: on, at: Date.now() } }, { merge: true })
        .catch(function (e) { console.warn('[rappel] refusé:', e && e.code); });
    }
  }
  // « Aujourd'hui » (app) ouvre directement le verset du jour.
  React.useEffect(function () {
    if (daily && hmWantDaily) { hmWantDaily = false; openDaily(); }
  }, [daily]);
  // Toute sourate ouverte (menu, verset du jour, après inscription) et tout
  // changement d'étape (découverte → jeu → résultat) repart du haut.
  React.useLayoutEffect(function () { hmScrollTop(); }, [sourate && sourate.surah, mode]);
  // « Aujourd'hui », le programme, une notification ou une inscription ouvre
  // directement une sourate ({ id } ou { surah }).
  const [wantTick, setWantTick] = React.useState(0);
  React.useEffect(function () {
    function on() { setWantTick(function (n) { return n + 1; }); }
    window.addEventListener('hm-open', on);
    return function () { window.removeEventListener('hm-open', on); };
  }, []);
  React.useEffect(function () {
    // Site : un invité peut écouter et lire librement → on ouvre aussi pour lui.
    if (!data || !hmWantOpen || user === undefined) return;
    const w = hmWantOpen;
    const s = (data.surahs || []).find(function (x) { return w.id ? x.id === w.id : x.surah === w.surah; });
    // App sans compte : Al-Fâtiha s'affiche d'elle-même ; une autre sourate montre son 1er verset.
    if (HM_NATIVE && !user && (!s || s.free)) return;
    // Abonné dont le statut n'est pas encore lu : on attend, sinon il verrait un verrou.
    if (s && !s.free && user && !isPro && !proReady) return;
    hmWantOpen = null;
    if (!s) return;
    openSourate(s);
    hmScrollTop();
  }, [data, user, isPro, proReady, wantTick]);
  /* App : la personne a fini la leçon 1 sans compte, a touché « Leçon 2 » et
     s'est inscrite. La leçon 2 s'ouvre toute seule, sans repasser par le menu
     (25/11/2026 : la moitié des inscrits ne jouait jamais). */
  const tasteGateRef = React.useRef(false);
  React.useLayoutEffect(function () {
    if (!HM_NATIVE || !user || !data || !tasteGateRef.current) return;
    tasteGateRef.current = false;
    hmWantOpen = null; // la partie promise passe avant une sourate demandée plus tôt
    setShowGate(false);
    const s = (data.surahs || []).find(function (x) { return x.surah === 1; });
    if (s) { setSourate(cmpFatihaPart(s, cmpFatihaStep(st))); setMode('discover'); hmScrollTop(); }
  }, [user, data]);
  /* Site (28/11/2026) : « Maintenant, joue » sans compte ouvre l'inscription ;
     une fois inscrit, la partie de CETTE sourate démarre seule. Avant, la
     personne retombait sur le menu et 35 % des inscrits ne jouaient jamais. */
  const playAfterAuthRef = React.useRef(null);
  React.useEffect(function () {
    if (!user || !playAfterAuthRef.current) return;
    const s = playAfterAuthRef.current;
    playAfterAuthRef.current = null;
    setShowGate(false);
    setSourate(s); setMode('play'); hmScrollTop();
  }, [user]);
  function openDaily() {
    if (!daily) return;
    hmFunnel('vue', 'verset-jour');
    setSourate(daily); setMode('discover');
    hmScrollTop();
  }
  // Invité : écouter et lire mot à mot, librement. Jouer demande un compte.
  const guestBlocked = !user;

  function openSourate(s) {
    const locked = !s.free && !isPro && s.id !== weeklyId;
    /* 08/12/2026 : la découverte des sourates Pro (audio + sens de chaque mot)
       n'est plus offerte. C'était exactement ce que les gens venaient chercher
       — comprendre — et ils l'avaient sans payer. Al-Fâtiha et le verset du
       jour restent libres pour goûter.
       24/12/2026 : le 1er verset est offert (cmpPreviewOf), la suite est Pro. */
    if (locked) {
      hmFunnel('avant', s.id);
      askedRef.current = false;
      setSourate(cmpPreviewOf(s)); setMode('discover');
      return;
    }
    if (trialing && user && !s.free) hmTrialRecord(user.uid, 'surah', s.id);
    // « Leçon 2 · la suite » passe déjà la leçon découpée : la recouper ne laissait que le verset 7.
    setSourate(s.surah === 1 && !s.lesson ? cmpFatihaPart(s, cmpFatihaStep(st)) : s); setMode('discover');
  }
  /* Fin de l'avant-goût : « la suite » ouvre l'offre. Celui qui repart sans
     l'avoir demandée la voit une fois, si elle est due (hmOfferDue). */
  const askedRef = React.useRef(false);
  function askPro(s) { askedRef.current = true; setShowPro('cmp-sourate-' + s.id); }
  function leaveDiscover() {
    const s = sourate;
    setMode('hub');
    if (s && s.preview && !isPro && !askedRef.current && hmOfferDue()) setShowPro('cmp-sourate-' + s.id);
  }
  // Paiement passé pendant l'avant-goût (site) : la sourate entière s'ouvre.
  React.useEffect(function () { if (isPro && sourate && sourate.preview && !showPro) resumeAfterPro(); }, [isPro]);
  /* Le Pro vient de s'ouvrir : on reprend la sourate là où elle s'arrêtait. */
  function resumeAfterPro() {
    setShowPro(false);
    const cur = sourate && sourates.find(function (x) { return x.id === sourate.id; });
    if (mode === 'discover' && sourate && sourate.preview && cur) {
      setSourate(Object.assign({}, cur, { startAt: sourate.given || 0 }));
      hmScrollTop();
      return;
    }
    const m = /^cmp-sourate-(.+)$/.exec(typeof showPro === 'string' ? showPro : '');
    const p = hmProgram(data, st);
    const s = m ? sourates.find(function (x) { return x.id === m[1]; }) : p && (p.next ? p.next.s : p.after);
    if (s) { setSourate(s.surah === 1 ? cmpFatihaPart(s, cmpFatihaStep(st)) : s); setMode('discover'); hmScrollTop(); }
  }

  // ── enregistre résultat d'une partie ──
  function commitResult(res) {
    hmEtape('lecon_finie');
    const next = JSON.parse(JSON.stringify(st));
    // streak
    const today = cmpTodayStr();
    if (next.lastDay !== today) {
      const y = hmDay(-1);
      next.streak = next.lastDay === y ? (next.streak || 0) + 1 : 1;
      next.lastDay = today;
    }
    next.days = cmpUnion(next.days, { [today]: 1 });
    if (sourate.daily) next.daily = cmpUnion(next.daily, { [sourate.daily]: res.scorePct });
    next.xp = (next.xp || 0) + res.xp;
    next.totalCorrect = (next.totalCorrect || 0) + res.correct;
    res.wordResults.forEach(function (wr) {
      if (wr.correct) next.words[wr.ar] = Math.min(CMP_MASTER_THRESHOLD + 3, (next.words[wr.ar] || 0) + 1);
    });
    // Le verset du jour n'est pas une sourate : il ne fixe pas de record. La
    // leçon 1 d'Al-Fâtiha non plus : la sourate compte comme faite à la leçon 2.
    if (sourate.lesson) next.lessons = Object.assign({}, next.lessons, { ['f' + sourate.lesson]: Date.now() });
    if (!sourate.daily && sourate.lesson !== 1) {
      const prevBest = next.best[sourate.id] || 0;
      if (res.scorePct > prevBest) next.best[sourate.id] = res.scorePct;
    }
    next.plays = (next.plays || 0) + 1;
    persist(next);
    // Sauvegarde sur le compte (suivi + cross-device).
    // NB: nécessite une règle Firestore autorisant l'écriture de son propre doc
    // (hors champs Pro). Si elle est refusée, on le voit en console au lieu
    // d'échouer silencieusement — la progression locale reste intacte.
    if (user && window._db) {
      try {
        window._db.collection('users').doc(user.uid)
          .set({ comprendre: next, comprendreUpdatedAt: Date.now() }, { merge: true })
          .catch(function (e) { console.warn('[comprendre] sauvegarde compte refusée:', e && e.code); });
      } catch (e) { console.warn('[comprendre] sauvegarde compte impossible:', e); }
    }
  }

  const shell = function (children) {
    return (
      <div style={{ minHeight: '100vh', background: HM_APPUI ? 'transparent' : 'radial-gradient(ellipse at 50% 0%, #0a1f12 0%, #050f09 45%, #03070a 100%)', fontFamily: "'Plus Jakarta Sans',sans-serif", paddingBottom: 60 }}>
        <Navbar navigate={navigate} />
        {children}
      </div>
    );
  };

  if (dataErr) {
    return shell(
      <div style={{ maxWidth: 460, margin: '0 auto', padding: '140px 24px 0', textAlign: 'center', color: '#f0ede6' }}>
        <div style={{ fontSize: 40, marginBottom: 14 }}>📖</div>
        <h2 style={{ fontFamily: 'Cinzel,serif', fontSize: 22, margin: '0 0 10px' }}>Contenu indisponible</h2>
        <p style={{ fontSize: 14, color: 'rgba(240,237,230,0.55)', lineHeight: 1.7, marginBottom: 22 }}>
          Les sourates n'ont pas pu être chargées. Vérifie ta connexion et réessaie.
        </p>
        <button onClick={function(){ setDataErr(false); cmpLoadData().then(setData).catch(function(){ setDataErr(true); }); }}
          style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '13px 28px', borderRadius: 12, fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
          Réessayer
        </button>
      </div>
    );
  }

  if (!data) {
    return shell(
      <div style={{ maxWidth: 460, margin: '0 auto', padding: '150px 24px 0', textAlign: 'center' }}>
        <div style={{ width: 40, height: 40, border: '3px solid rgba(200,167,39,0.2)', borderTopColor: '#c8a727', borderRadius: '50%', margin: '0 auto 16px', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ fontSize: 14, color: 'rgba(240,237,230,0.5)', fontFamily: 'inherit' }}>Chargement des sourates…</p>
      </div>
    );
  }

  /* ═══ App sans compte (1.0.4, 25/12/2026) ═══
     La leçon 1 entière, jeu et résultat compris, puis l'offre, puis le compte au
     moment de garder ses mots et d'ouvrir la leçon 2. Avant, le compte était
     demandé juste avant le jeu : environ 6 téléchargements sur 10 s'arrêtaient
     là, sans avoir rien réussi ni vu l'offre. Le site garde sa règle (jouer
     demande un compte). */
  if (HM_NATIVE && !user) {
    const fat = sourates.find(function (x) { return x.surah === 1; });
    if (fat) {
      const cur = sourate && (sourate.preview || sourate.lesson === 1) ? sourate : cmpFatihaPart(fat, 1);
      return shell(
        <>
          {mode === 'play' ? (
            <CmpPlay sourate={cur} st={st} onBack={function () { setMode('discover'); }}
              onFinish={function (res) { commitResult(res); hmAppTrialTake('cmp'); window.__cmpLastRes = res; setMode('result'); }} />
          ) : mode === 'result' ? (
            <CmpResult guest res={window.__cmpLastRes} sourate={cur} st={st} pct={pct} quranPct={quranPct} maxQuranPct={maxQuranPct} sourates={sourates} mastered={mastered} lvl={lvl} isPro={false}
              onReplay={function () { setMode('discover'); }} onHub={function () { navigate('home'); }}
              onPro={function (src) { setShowPro(typeof src === 'string' ? src : true); }}
              onNext={function () {
                tasteGateRef.current = true;
                hmAuthNote = hmKeepNote(mastered);
                openAuth('signup');
              }} />
          ) : (
            <CmpDiscover key={cur.id + (cur.preview ? '-avant' : '')} sourate={cur} playAyah={playAyah} audioRef={audioRef} preview={!!cur.preview}
              onPlay={function () { if (cur.preview) { askPro(cur); return; } setSourate(cur); setMode('play'); }}
              onBack={function () { navigate('home'); }} />
          )}
          {showPro && <CmpProModal src={typeof showPro === 'string' ? showPro : 'cmp'} quranPct={quranPct} maxQuranPct={maxQuranPct} sourates={sourates} mastered={mastered} navigate={navigate} onClose={function () { setShowPro(false); }} onDone={resumeAfterPro} />}
        </>
      );
    }
  }

  return shell(
    <>
      {mode === 'hub' && <CmpHub st={st} pct={pct} quranPct={quranPct} maxQuranPct={maxQuranPct} sourates={sourates} mastered={mastered} lvl={lvl} isPro={isPro} trialing={trialing} guest={!user} onTest={function(){ navigate('test'); }} onSignup={function(){ openAuth('signup'); }} weeklyId={weeklyId} onOpen={openSourate} onBack={function(){ navigate('home'); }} onPro={function(src){ setShowPro(typeof src === 'string' ? src : true); }} reciter={reciter} onReciter={chooseReciter} daily={daily} onDaily={openDaily} rappel={rappel} onRappel={toggleRappel} rappelNotice={rappelNotice} />}
      {mode === 'discover' && sourate && <CmpDiscover key={sourate.id + (sourate.preview ? '-avant' : '') + (sourate.lesson || '') + (sourate.daily || '')} sourate={sourate} playAyah={playAyah} audioRef={audioRef} preview={!!sourate.preview} onPlay={function(){
        if (sourate.preview) { askPro(sourate); return; }
        if (guestBlocked) { playAfterAuthRef.current = sourate; setShowGate(true); return; }
        setMode('play');
      }} onBack={leaveDiscover} />}
      {mode === 'play' && sourate && <CmpPlay sourate={sourate} st={st} onFinish={function(res){ commitResult(res); window.__cmpLastRes = res; setMode('result'); }} onBack={function(){ setMode('hub'); }} />}
      {mode === 'result' && sourate && <CmpResult res={window.__cmpLastRes} sourate={sourate} st={st} pct={pct} quranPct={quranPct} maxQuranPct={maxQuranPct} sourates={sourates} mastered={mastered} lvl={lvl} isPro={isPro} onReplay={function(){ if (guestBlocked) { setShowGate(true); return; } setMode('discover'); }} onHub={function(){ setMode('hub'); }} onPro={function(src){ setShowPro(typeof src === 'string' ? src : true); }} onNext={function(n){ openSourate(n); hmScrollTop(); }} rappel={rappel} onRappel={user ? toggleRappel : null} />}
      {showGate && <GuestGateModal context="comprendre" onClose={function(){ setShowGate(false); }} />}
      {showPro && <CmpProModal src={typeof showPro === 'string' ? showPro : 'cmp'} quranPct={quranPct} maxQuranPct={maxQuranPct} sourates={sourates} mastered={mastered} navigate={navigate} onClose={function(){ setShowPro(false); }} onDone={resumeAfterPro} />}
    </>
  );
}

// ── HUB ──
// ── Modal Pro contextuel « Comprendre » — vendu sur le bénéfice, pas sur le verrou ──
function CmpProModal({ onClose, onDone, navigate, quranPct, maxQuranPct, sourates, mastered, src }) {
  // App : une seule fenêtre, avec les prix de l'App Store (voir AppPaywall).
  if (HM_NATIVE) return <AppPaywall src={src || 'cmp'} onClose={onClose} onDone={onDone} navigate={navigate} />;
  return <WebCmpProModal onClose={onClose} quranPct={quranPct} maxQuranPct={maxQuranPct} sourates={sourates} src={src} />;
}
function WebCmpProModal({ onClose, quranPct, maxQuranPct, sourates, src }) {
  const { openQuickCheckout } = useAuth();
  React.useEffect(function () { hmFunnel('vue', src || 'cmp'); hmOfferSeen(); }, []);
  const asked = /^cmp-sourate-/.test(src || '') ? (sourates || []).find(function (s) { return s.id === src.slice(12); }) : null;
  const [plan, setPlan] = React.useState(hmDefaultPlan());
  const GOLD = '#e6c84a';
  const list = sourates || [];
  const lockedCount = list.filter(function (s) { return !s.free; }).length;
  const lockedVerses = list.filter(function (s) { return !s.free; })
    .reduce(function (n, s) { return n + s.ayahs.length; }, 0);
  React.useEffect(function () {
    document.body.style.overflow = 'hidden';
    return function () { document.body.style.overflow = ''; };
  }, []);
  return (
    <ModalPortal><div onClick={onClose} className="pro-sheet-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', animation: 'overlayFade 0.25s ease-out' }}>
      <div className="pro-modal-card pro-sheet" onClick={function (e) { e.stopPropagation(); }} style={{ background: 'linear-gradient(145deg,#0a1f12,#071510)', border: '1px solid rgba(200,167,39,0.35)', borderRadius: 22, maxWidth: 410, width: '100%', textAlign: 'center', boxShadow: '0 0 80px rgba(200,167,39,0.12), 0 40px 60px rgba(0,0,0,0.6)', animation: 'proPop 0.38s cubic-bezier(0.34,1.56,0.64,1)' }}>
        <div className="pro-modal-scroll" style={{ padding: '30px 26px 14px' }}>
        <h2 style={{ fontFamily: 'Cinzel,serif', fontSize: 22, color: '#f0ede6', margin: '0 0 8px', lineHeight: 1.25 }}>
          {asked ? <>Comprends la suite<br /><span style={{ color: GOLD }} translate="no">{hmDe(asked.name)}.</span></> : <>Comprends les sourates<br /><span style={{ color: GOLD }}>de ta prière.</span></>}
        </h2>
        <p style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 13.5, color: 'rgba(240,237,230,0.7)', margin: '0 0 4px', lineHeight: 1.5 }}>
          <span translate="no">Al-Falaq, An-Nâs, Al-Kawthar, Al-‘Asr</span>… celles que tu récites chaque jour, mot à mot.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, background: 'linear-gradient(135deg,rgba(200,167,39,0.14),rgba(74,222,128,0.08))', border: '1px solid rgba(200,167,39,0.3)', borderRadius: 14, padding: '12px 16px', margin: '14px 0 6px' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 26, fontWeight: 900, color: 'rgba(240,237,230,0.55)', lineHeight: 1 }}>{cmpFmt(quranPct)}%</div>
            <div style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 10.5, color: 'rgba(240,237,230,0.45)', marginTop: 3 }}>tu lis aujourd'hui</div>
          </div>
          <span style={{ color: GOLD, fontSize: 22, fontWeight: 900 }}>→</span>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 32, fontWeight: 900, color: '#4ade80', lineHeight: 1, textShadow: '0 0 16px rgba(74,222,128,0.4)' }}>{cmpFmt(maxQuranPct)}%</div>
            <div style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 10.5, color: 'rgba(240,237,230,0.55)', marginTop: 3 }}>en terminant le Juz 'Amma</div>
          </div>
        </div>
        <p style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 11, color: 'rgba(240,237,230,0.4)', margin: '0 0 18px' }}>
          {lockedCount} sourates de plus · calculé sur les 77 878 mots du Coran
        </p>
        <ProValue skipQuran />
        <div style={{ height: 14 }} />
        <ProPlanPicker plan={plan} setPlan={setPlan} />
        </div>

        {/* Pied collant : le bouton d'achat ne descend jamais sous l'écran. */}
        <div className="pro-modal-footer" style={{ padding: '12px 26px 16px' }}>
          <ProBuyButton plan={plan} onClick={function () { onClose(); openQuickCheckout('card', plan); }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, marginBottom: 10, flexWrap: 'wrap', fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 11, color: 'rgba(240,237,230,0.5)' }}>
            <span>✓ {HM_REFUND}</span><span>🔒 Stripe{HM_WALLET ? ' · ' + HM_WALLET : ''}</span>
          </div>
          <p style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 10.5, color: 'rgba(240,237,230,0.42)', margin: '-2px 0 8px' }}>{HM_SUPPORT}</p>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'rgba(240,237,230,0.32)', fontSize: 13, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif' }}>
            Plus tard
          </button>
        </div>
      </div>
    </div></ModalPortal>
  );
}

function CmpHub({ st, pct, quranPct, maxQuranPct, sourates, mastered, lvl, isPro, trialing, guest, onTest, onSignup, weeklyId, onOpen, onBack, onPro, reciter, onReciter, daily, onDaily, rappel, onRappel, rappelNotice }) {
  const GOLD = '#e6c84a';
  const list = sourates || [];
  const [openReciter, setOpenReciter] = React.useState(false);
  const current = RECITERS.find(function (r) { return r.id === reciter; }) || RECITERS[0];
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: HM_APPUI ? '6px 20px 0' : '90px 20px 0' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(240,237,230,0.5)', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 20 }}>← Accueil</button>

      {/* En-tête */}
      <div style={{ textAlign: 'center', marginBottom: 30 }}>
        <p style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, marginBottom: 12 }}>◆ Comprendre le Coran</p>
        <h1 style={{ fontFamily: 'Cinzel,serif', fontWeight: 700, fontSize: 'clamp(28px,6vw,42px)', color: '#f0ede6', lineHeight: 1.15, margin: '0 0 14px' }}>
          Comprends ce que<br/><span style={{ color: GOLD }}>tu récites.</span>
        </h1>
        <p style={{ fontSize: 15, color: 'rgba(240,237,230,0.55)', lineHeight: 1.7, maxWidth: 460, margin: '0 auto' }}>
          Tu pries en arabe sans tout comprendre ? <strong style={{ color: '#f0ede6' }}>Les mots du Juz 'Amma reviennent dans tout le Coran.</strong> Apprends-les, un verset à la fois.
        </p>
      </div>

      {/* ── Visiteur qui découvre : un accueil, pas un tableau de zéros ──
          La campagne Google envoyait ici : 110 clics, 0 inscrit. Un inconnu
          lisait « 0 % · niveau 1 · 0 mot · 0 XP », puis 32 cadenas, et nulle
          part l'inscription. Le tableau ne s'affiche
          qu'une fois qu'il y a quelque chose à y montrer. */}
      {daily && !(guest && !(st.xp > 0)) && (
        <CmpDaily st={st} daily={daily} guest={guest} onStart={onDaily} rappel={rappel} onRappel={onRappel} rappelNotice={rappelNotice} />
      )}

      {guest && !(st.xp > 0) ? (
        <div style={{ marginBottom: 24 }}>
          <button onClick={function () { const f = list.find(function (x) { return x.surah === 1; }); if (f) onOpen(f); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', padding: '17px 18px', borderRadius: 18, border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', boxShadow: '0 8px 28px rgba(168,128,26,0.35), 0 1px 0 rgba(255,255,255,0.22) inset', marginBottom: 12 }}>
            <span style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 14, background: 'rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, fontWeight: 900, color: '#fff' }}>1</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 16.5, fontWeight: 900, color: '#fff' }}>Commence par <span style={{ whiteSpace: 'nowrap' }}>Al-Fâtiha</span></span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>Écoute-la mot à mot · gratuit, sans compte</span>
            </span>
            <span style={{ fontSize: 22, fontWeight: 900, color: '#fff' }}>→</span>
          </button>
          <button onClick={onTest} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', padding: '15px 18px', borderRadius: 18, cursor: 'pointer', fontFamily: 'inherit', background: '#0a1f12', border: '1px solid rgba(200,167,39,0.35)' }}>
            <span style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 14, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 900, color: GOLD }}>%</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: '#f0ede6', lineHeight: 1.3 }}>Combien de mots de ta Fâtiha comprends-tu&nbsp;?</span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: GOLD }}>Fais le test · score immédiat</span>
            </span>
            <span style={{ fontSize: 20, color: GOLD }}>›</span>
          </button>
          <p style={{ fontSize: 13, color: 'rgba(240,237,230,0.55)', textAlign: 'center', margin: '16px 0 0', lineHeight: 1.6 }}>
            Ton compte gratuit t'ouvre <strong style={{ color: '#f0ede6' }}>{HM_TASTE ? 'Al-Fâtiha' : 'Al-Fâtiha et Al-Ikhlâs'}</strong> en entier et garde ta progression.{' '}
            <button onClick={onSignup} style={{ background: 'none', border: 'none', padding: 0, color: GOLD, fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>Créer mon compte</button>
          </p>
        </div>
      ) : (
        <>
      {/* ── Ce que tu sais déjà lire du Coran ──
          Mis AVANT la progression dans le corpus : c'est le chiffre qui donne du
          sens à l'effort. « J'ai appris 40 mots » ne veut rien dire ; « je lis
          22% des mots du Coran » se comprend immédiatement. */}
      <div style={{ background: 'linear-gradient(135deg,rgba(74,222,128,0.10),rgba(200,167,39,0.06))', border: '1px solid rgba(74,222,128,0.28)', borderRadius: 20, padding: '18px 22px', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 34, fontWeight: 900, color: '#4ade80', lineHeight: 1 }}>{cmpFmt(quranPct)}%</span>
          <span style={{ fontSize: 14, color: '#f0ede6', fontWeight: 700 }}>des mots du Coran, tu les lis déjà</span>
        </div>
        <div style={{ height: 7, background: 'rgba(255,255,255,0.08)', borderRadius: 5, overflow: 'hidden', margin: '12px 0 8px' }}>
          <div style={{ height: '100%', width: Math.min(100, (quranPct / (maxQuranPct || 100)) * 100) + '%', background: 'linear-gradient(90deg,#22a35a,#4ade80)', borderRadius: 5, transition: 'width 0.8s cubic-bezier(0.4,0,0.2,1)' }} />
        </div>
        <div style={{ fontSize: 11.5, color: 'rgba(240,237,230,0.5)' }}>
          Objectif en terminant les {list.length} sourates : <strong style={{ color: '#4ade80' }}>{cmpFmt(maxQuranPct)}%</strong> · calculé sur les 77 878 mots du Coran
        </div>
      </div>

      {/* Tableau de progression */}
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', background: 'linear-gradient(160deg,rgba(200,167,39,0.08),rgba(255,255,255,0.02))', border: '1px solid rgba(200,167,39,0.25)', borderRadius: 22, padding: '22px 24px', marginBottom: 16 }}>
        <CmpRing pct={pct} size={104} stroke={10} color={GOLD}>
          <span style={{ fontSize: 28, fontWeight: 900, color: GOLD, lineHeight: 1 }}>{pct}<span style={{ fontSize: 15 }}>%</span></span>
          <span style={{ fontSize: 9, color: 'rgba(240,237,230,0.5)', letterSpacing: '0.03em', marginTop: 2, textAlign: 'center', lineHeight: 1.15 }}>du vocabulaire<br />Juz 'Amma</span>
        </CmpRing>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, color: 'rgba(240,237,230,0.55)', marginBottom: 4 }}>Niveau {lvl.n} · <span style={{ color: GOLD, fontWeight: 700 }}>{lvl.title}</span></div>
          <div style={{ height: 8, background: 'rgba(255,255,255,0.08)', borderRadius: 5, overflow: 'hidden', marginBottom: 12 }}>
            <div style={{ height: '100%', width: (lvl.inLevel / lvl.need * 100) + '%', background: 'linear-gradient(90deg,#a8891f,' + GOLD + ')', borderRadius: 5, transition: 'width 0.6s' }} />
          </div>
          <div style={{ display: 'flex', gap: 18 }}>
            <div><div style={{ fontSize: 20, fontWeight: 900, color: '#f0ede6' }}>{mastered}</div><div style={{ fontSize: 11, color: 'rgba(240,237,230,0.45)' }}>mots appris</div></div>
            <div><div style={{ fontSize: 20, fontWeight: 900, color: '#ff8a4c' }}>🔥 {cmpLiveStreak(st)}</div><div style={{ fontSize: 11, color: 'rgba(240,237,230,0.45)' }}>jours d'affilée</div></div>
            <div><div style={{ fontSize: 20, fontWeight: 900, color: '#f0ede6' }}>{st.xp || 0}</div><div style={{ fontSize: 11, color: 'rgba(240,237,230,0.45)' }}>XP</div></div>
          </div>
        </div>
      </div>

      {/* L'offre en haut du menu, sous la progression : la même bannière était
          sous les 38 sourates, où aucun mobile n'arrivait. */}
      {!isPro && <CmpHubOffer list={list} maxQuranPct={maxQuranPct} onPro={onPro} />}

        </>
      )}

      {/* Choix du récitateur — replié par défaut : c'est un réglage, il ne doit
          pas concurrencer visuellement le choix de sourate qui est l'action
          principale de cet écran. */}
      <div style={{ marginTop: 4 }}>
        <button onClick={function(){ setOpenReciter(function(v){ return !v; }); }}
          aria-expanded={openReciter}
          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(255,255,255,0.035)', border: '1px solid rgba(200,167,39,0.22)', borderRadius: 14, padding: '13px 16px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
          <span style={{ fontSize: 18, flexShrink: 0 }}>🎙</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(240,237,230,0.42)' }}>Récitateur</span>
            <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, color: '#f0ede6', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{current.name}</span>
          </span>
          <span style={{ color: GOLD, fontSize: 13, flexShrink: 0 }}>{openReciter ? 'Fermer ▲' : 'Changer ▼'}</span>
        </button>

        {openReciter && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 8, marginTop: 8 }}>
            {RECITERS.map(function (r) {
              const active = r.id === current.id;
              return (
                <button key={r.id} onClick={function(){ onReciter(r.id); setOpenReciter(false); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 9, background: active ? 'rgba(200,167,39,0.14)' : 'rgba(255,255,255,0.03)', border: '1px solid ' + (active ? 'rgba(200,167,39,0.55)' : 'rgba(255,255,255,0.09)'), borderRadius: 12, padding: '11px 13px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
                  <span style={{ width: 16, flexShrink: 0, color: GOLD, fontWeight: 900, fontSize: 13 }}>{active ? '✓' : ''}</span>
                  <span style={{ fontSize: 13.5, fontWeight: active ? 800 : 600, color: active ? '#f0ede6' : 'rgba(240,237,230,0.75)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Liste des sourates */}
      <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(240,237,230,0.4)', margin: '24px 0 12px' }}>Choisis une sourate</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {list.map(function (s) {
          const weekly = !s.free && !isPro && s.id === weeklyId;
          const locked = !s.free && !isPro && !weekly;
          const total = s.ayahs.reduce(function (n, a) { return n + a.words.length; }, 0);
          const best = st.best[s.id] || 0;
          const step = s.surah === 1 && st.xp > 0 ? cmpFatihaStep(st) : 0;
          return (
            <button key={s.id} onClick={function(){ onOpen(s); }} style={{ textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16, background: locked ? 'linear-gradient(160deg,rgba(200,167,39,0.05),rgba(255,255,255,0.01))' : 'linear-gradient(160deg,rgba(255,255,255,0.04),rgba(255,255,255,0.015))', border: '1px solid ' + (locked ? 'rgba(200,167,39,0.18)' : 'rgba(200,167,39,0.3)'), borderRadius: 18, padding: '18px 20px', fontFamily: 'inherit', position: 'relative' }}>
              <div style={{ width: 52, height: 52, flexShrink: 0, borderRadius: 14, background: locked ? 'rgba(200,167,39,0.1)' : 'linear-gradient(135deg,#a8801a,#6d4f08)', border: locked ? '1px solid rgba(200,167,39,0.3)' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: locked ? 20 : 22, fontWeight: 900, color: locked ? GOLD : '#fff' }}>{locked ? '🔒' : s.surah}</div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 18, fontWeight: 800, color: '#f0ede6', fontFamily: 'Cinzel,serif' }}>{s.name}</span>
                  {/* Pendant l'essai, la sourate est ouverte mais reste marquée :
                      c'est ce qui apprend à la personne quelle part de ce
                      qu'elle utilise est payante, avant de la perdre. */}
                  {(locked || (trialing && !s.free)) && <span style={{ fontSize: 9, fontWeight: 900, letterSpacing: '0.1em', color: '#fff', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', padding: '2px 8px', borderRadius: 999 }}>{locked ? 'PRO' : 'PRO · ESSAI'}</span>}
                  {/* La sourate offerte cette semaine se signale : sans étiquette,
                      le cadeau passe inaperçu et ne ramène personne lundi. */}
                  {weekly && <span style={{ fontSize: 9, fontWeight: 900, letterSpacing: '0.1em', color: '#fff', background: 'linear-gradient(135deg,#1f9455,#0d5730)', padding: '2px 8px', borderRadius: 999 }}>CETTE SEMAINE</span>}
                </div>
                <div style={{ fontSize: 13, color: 'rgba(240,237,230,0.5)' }}>{s.fr} · {total} mots{best > 0 ? ' · record ' + best + '%' : step ? ' · leçon ' + step + ' sur 2' : locked ? ' · 1er verset offert' : ''}</div>
              </div>
              <span style={{ color: '#e6c84a', fontSize: 22 }}>›</span>
            </button>
          );
        })}
      </div>
      {/* Bannière upsell (non-Pro) — cliquable */}
      {!isPro && guest && !(st.xp > 0) && (
        <button onClick={onPro} style={{ width: '100%', marginTop: 14, padding: '16px 18px', background: 'linear-gradient(135deg,rgba(200,167,39,0.16),rgba(200,167,39,0.06))', border: '1px solid rgba(200,167,39,0.45)', borderRadius: 16, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', boxShadow: '0 4px 24px rgba(200,167,39,0.12)' }}>
          <span style={{ fontSize: 24 }}>🔓</span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 14.5, color: '#f0ede6', fontWeight: 800 }}>Débloque les {list.filter(function(s){return !s.free;}).length} sourates restantes — jusqu'à {cmpFmt(maxQuranPct)}% du Coran</span>
            <span style={{ display: 'block', fontSize: 12, color: GOLD, fontWeight: 700 }}>{hmOfferLine()}</span>
          </span>
          <span style={{ color: GOLD, fontSize: 20 }}>›</span>
        </button>
      )}
    </div>
  );
}

function CmpHubOffer({ list, maxQuranPct, onPro }) {
  React.useEffect(function () { hmFunnel('vue', 'carte-hub'); }, []);
  return (
    <button onClick={function () { hmFunnel('clic', 'carte-hub'); onPro('carte-hub'); }} style={{ width: '100%', marginBottom: 16, padding: '14px 16px', background: 'linear-gradient(135deg,rgba(200,167,39,0.14),rgba(200,167,39,0.05))', border: '1px solid rgba(200,167,39,0.42)', borderRadius: 16, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
      <span style={{ fontSize: 22 }}>🔓</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 14.5, color: '#f0ede6', fontWeight: 800 }}>Débloque les {list.filter(function(s){return !s.free;}).length} autres sourates — jusqu'à {cmpFmt(maxQuranPct)}% du Coran</span>
        <span style={{ display: 'block', fontSize: 12, color: '#e6c84a', fontWeight: 700 }}>{hmOfferLine()}</span>
      </span>
      <span style={{ color: '#e6c84a', fontSize: 20 }}>›</span>
    </button>
  );
}

// ── DÉCOUVERTE (reveal mot-à-mot + audio) ──
/* Les mots apparaissent au rythme de la récitation : la durée réelle du verset
   (connue dès que l'audio charge) est répartie entre ses mots. L'ancien pas fixe
   de 850 ms allait trop vite sur les versets lents et laissait des mots cachés
   après la fin de l'audio sur les versets longs.
   Le mot en cours brille : l'œil suit l'oreille, comme sur un karaoké — c'est ce
   qui fait le lien entre le son récité et le sens. */
function CmpDiscover({ sourate, playAyah, audioRef, onPlay, onBack, preview }) {
  const GOLD = '#e6c84a';
  const [ai, setAi] = React.useState(sourate.startAt || 0);
  const [revealed, setRevealed] = React.useState(0); // nb de mots révélés sur l'ayah courant
  const [playing, setPlaying] = React.useState(false);
  const [auto, setAuto] = React.useState(false);     // lecture continue verset après verset
  const [tapped, setTapped] = React.useState(-1);
  const autoRef = React.useRef(false);
  React.useEffect(function () { autoRef.current = auto; }, [auto]);
  React.useEffect(function () { hmEtape('lecon_ouverte'); }, []);
  const ayah = sourate.ayahs[ai];
  const total = sourate.ayahs.length;
  const last = ai >= total - 1;
  const n = ayah.words.length;
  React.useEffect(function () { if (ai > 0) { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {} } }, [ai]);

  React.useEffect(function () {
    setRevealed(0); setTapped(-1);
    const timers = [];
    let scheduled = false;
    function schedule(step, start) {
      if (scheduled) return;
      scheduled = true;
      for (let i = 0; i < n; i++) {
        (function (k) {
          timers.push(setTimeout(function () { setRevealed(function (r) { return Math.max(r, k + 1); }); }, start + k * step));
        })(i);
      }
    }
    const a = audioRef && audioRef.current;
    cmpStopWord();
    playAyah(sourate.surah, ayah.n);
    // Filet de sécurité : audio bloqué ou réseau lent → on révèle quand même.
    const fallback = setTimeout(function () { schedule(850, 0); }, 1500);
    function onMeta() {
      clearTimeout(fallback);
      const d = a.duration;
      if (!isFinite(d) || d <= 0) { schedule(850, 300); return; }
      // Les récitateurs prolongent la dernière syllabe : on finit à ~88 %.
      schedule(Math.max(260, (d * 1000 * 0.88) / n), 250);
    }
    function onPlayEv() { setPlaying(true); }
    function onPause() { setPlaying(false); }
    function onEnd() {
      setPlaying(false);
      setRevealed(n);
      if (autoRef.current) {
        if (ai < total - 1) timers.push(setTimeout(function () { setAi(function (x) { return Math.min(total - 1, x + 1); }); }, 900));
        else setAuto(false);
      }
    }
    if (a) {
      a.addEventListener('loadedmetadata', onMeta);
      a.addEventListener('play', onPlayEv);
      a.addEventListener('pause', onPause);
      a.addEventListener('ended', onEnd);
      a.addEventListener('error', onPause);
    }
    return function () {
      clearTimeout(fallback);
      timers.forEach(clearTimeout);
      if (a) {
        a.removeEventListener('loadedmetadata', onMeta);
        a.removeEventListener('play', onPlayEv);
        a.removeEventListener('pause', onPause);
        a.removeEventListener('ended', onEnd);
        a.removeEventListener('error', onPause);
      }
    };
  }, [ai]);

  // En quittant l'écran, la récitation s'arrête : elle ne doit pas continuer
  // sous le menu ou sous le jeu.
  React.useEffect(function () {
    return function () {
      cmpStopWord();
      const a = audioRef && audioRef.current;
      if (a) { try { a.pause(); } catch (e) {} }
    };
  }, []);

  function togglePlay() {
    const a = audioRef && audioRef.current;
    if (playing && a) { try { a.pause(); } catch (e) {} setAuto(false); return; }
    cmpStopWord();
    setTapped(-1);
    playAyah(sourate.surah, ayah.n);
    setRevealed(n);
  }
  function toggleAuto() {
    const next = !auto;
    setAuto(next);
    if (next && !playing) {
      cmpStopWord();
      if (revealed >= n && !last) setAi(ai + 1);   // verset déjà écouté → on enchaîne
      else playAyah(sourate.surah, ayah.n);
    }
  }
  function tapWord(i) {
    const a = audioRef && audioRef.current;
    if (a) { try { a.pause(); } catch (e) {} }
    setAuto(false);
    setRevealed(n);
    setTapped(i);
    cmpPlayWord(sourate.surah, ayah.n, i + 1);
  }

  const allRevealed = revealed >= n;
  // Mot qui « sonne » : le dernier révélé pendant la récitation, sinon celui touché.
  const current = playing && !allRevealed ? revealed - 1 : tapped;

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: (HM_APPUI ? '10px' : '72px') + ' 16px calc(96px + var(--cookiebar, 0px) + env(safe-area-inset-bottom, 0px))' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(240,237,230,0.5)', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', padding: '6px 0' }}>← Retour</button>
        <span style={{ fontSize: 13, color: 'rgba(240,237,230,0.5)' }}>{sourate.daily ? <>☀️ Verset du jour · <span translate="no">{sourate.name}</span>, {ayah.n}</> : <><span translate="no">{sourate.name}</span> · verset {sourate.lesson ? ai + 1 : ayah.n}/{preview ? total + sourate.restV : total}</>}</span>
      </div>
      {/* Avancement dans la sourate */}
      <div style={{ height: 4, background: 'rgba(255,255,255,0.07)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: ((ai + (allRevealed ? 1 : 0.5)) / (preview ? total + sourate.restV : total) * 100) + '%', background: 'linear-gradient(90deg,#a8801a,' + GOLD + ')', borderRadius: 4, transition: 'width .6s cubic-bezier(0.4,0,0.2,1)' }} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap', margin: '12px 0 14px' }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: GOLD, margin: 0 }}>
          {preview ? (total > 1 ? '✦ ' + total + ' premiers versets offerts' : '✦ 1er verset offert') : sourate.lesson ? 'Leçon ' + sourate.lesson + ' · écoute & lis' : 'Découverte · écoute & lis'}
        </p>
        <button onClick={toggleAuto} aria-pressed={auto} style={{ fontSize: 12, fontWeight: 800, padding: '6px 12px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', color: auto ? '#06170d' : GOLD, background: auto ? GOLD : 'rgba(200,167,39,0.08)', border: '1px solid rgba(200,167,39,0.45)' }}>
          {auto ? '■ Lecture continue' : '↻ Lecture continue'}
        </button>
      </div>

      {/* Mot-à-mot : RTL, chaque mot avec son sens dessous. Touchable : le mot est récité seul. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', flexDirection: 'row-reverse', justifyContent: 'center', alignContent: 'flex-start', gap: '8px 7px', padding: '4px 0 14px' }}>
        {ayah.words.map(function (w, i) {
          const show = i < revealed;
          const on = i === current;
          return (
            <button key={ai + '-' + i} onClick={function () { tapWord(i); }} aria-label={'Écouter ' + (w.tr || '') + ' : ' + w.fr} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '8px 10px 7px', borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', minWidth: 64,
              background: on ? 'rgba(230,200,74,0.22)' : show ? 'rgba(200,167,39,0.10)' : 'rgba(255,255,255,0.03)',
              border: '1px solid ' + (on ? GOLD : show ? 'rgba(200,167,39,0.4)' : 'rgba(255,255,255,0.06)'),
              boxShadow: on ? '0 0 22px rgba(230,200,74,0.35)' : 'none',
              opacity: show ? 1 : 0.35,
              transform: on ? 'translateY(-2px) scale(1.06)' : show ? 'translateY(0) scale(1)' : 'translateY(8px) scale(0.96)',
              transition: 'all 0.45s cubic-bezier(0.34,1.56,0.64,1)' }}>
              <span lang="ar" style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 'clamp(26px, 7.6vw, 38px)', color: '#f7eecb', lineHeight: 1.25, direction: 'rtl' }}>{w.ar}</span>
              <span style={{ fontSize: 11.5, color: show ? 'rgba(240,237,230,0.55)' : 'transparent', fontStyle: 'italic', fontWeight: 500, transition: 'color 0.4s' }}>{w.tr || cmpPhon(w.ar)}</span>
              <span style={{ fontSize: 13, lineHeight: 1.25, maxWidth: 140, color: show ? GOLD : 'transparent', fontWeight: 600, transition: 'color 0.4s' }}>{w.fr}</span>
            </button>
          );
        })}
      </div>

      {/* Traduction complète quand tout révélé.
          On affiche la traduction publiée du verset (Muhammad Hamidullah), pas
          un recollage des gloses mot-à-mot : celles-ci servent à décomposer, pas
          à traduire — mises bout à bout elles donnent une phrase bancale. Le sens
          du verset vient donc toujours d'une traduction reconnue. */}
      <div style={{ minHeight: 50, textAlign: 'center', opacity: allRevealed ? 1 : 0, transition: 'opacity 0.5s', marginBottom: 12 }}>
        <p style={HM_APPUI
          ? { fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 21, fontWeight: 600, color: '#f0ede6', lineHeight: 1.5, margin: '8px 0 0' }
          : { fontFamily: 'Cormorant Garamond,serif', fontSize: 'clamp(17px, 4.6vw, 20px)', fontStyle: 'italic', color: 'rgba(240,237,230,0.8)', lineHeight: 1.45, margin: 0 }}>
          « {ayah.t || ayah.words.map(function (w) { return w.fr; }).join(' ')} »
        </p>
        {ayah.t && <p style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 10.5, color: 'rgba(240,237,230,0.3)', margin: '6px 0 0' }}>Traduction Muhammad Hamidullah</p>}
        <p style={{ fontSize: 12, color: 'rgba(240,237,230,0.4)', margin: '8px 0 0' }}>Touche un mot pour l'entendre seul.</p>
      </div>

      {/* Avant-goût : la suite est là, on la devine. */}
      {preview && last && sourate.teaser && (
        <button onClick={onPlay} style={{ position: 'relative', display: 'block', width: '100%', overflow: 'hidden', padding: '16px 14px 14px', borderRadius: 18, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center', background: 'linear-gradient(160deg,rgba(230,200,74,0.10),rgba(255,255,255,0.015))', border: '1px solid rgba(230,200,74,0.32)', opacity: allRevealed ? 1 : 0, transition: 'opacity .6s .25s' }}>
          <span aria-hidden="true" style={{ display: 'flex', flexWrap: 'wrap', flexDirection: 'row-reverse', justifyContent: 'center', gap: 8, filter: 'blur(6px)', opacity: 0.75, maxHeight: 74, overflow: 'hidden' }}>
            {sourate.teaser.words.slice(0, 6).map(function (w, k) {
              return <span key={k} style={{ display: 'inline-flex', flexDirection: 'column', gap: 2, padding: '4px 8px' }}><span lang="ar" style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 25, color: '#f7eecb', lineHeight: 1.2, direction: 'rtl' }}>{w.ar}</span><span style={{ fontSize: 11.5, color: GOLD }}>{w.fr}</span></span>;
            })}
          </span>
          <span style={{ display: 'block', marginTop: 10, fontSize: 14.5, fontWeight: 800, color: '#f0ede6' }}>La suite <span translate="no">{hmDe(sourate.name)}</span></span>
          <span style={{ display: 'block', marginTop: 2, fontSize: 12.5, fontWeight: 600, color: 'rgba(240,237,230,0.6)' }}>{sourate.restV} verset{sourate.restV > 1 ? 's' : ''} · {sourate.restW} mots à comprendre</span>
        </button>
      )}

      {/* Contrôles */}
      {/* Barre FIXE, pas sticky : html et body ont overflow-x:hidden, ce qui fait
          du body le conteneur de défilement et rend position:sticky inopérant.
          Sur mobile il fallait descendre pour trouver « Verset suivant ».
          Calée au-dessus du bandeau cookies (--cookiebar) et de la barre iOS. */}
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: HM_APPUI ? 'var(--hm-tab)' : 'var(--cookiebar, 0px)', zIndex: 40, background: 'linear-gradient(0deg,#03070a 70%,rgba(3,7,10,0))', padding: HM_APPUI ? '18px 16px 10px' : '18px 16px calc(14px + env(safe-area-inset-bottom, 0px))' }}>
      <div style={{ maxWidth: 608, margin: '0 auto', display: 'flex', gap: 10 }}>
        <button onClick={togglePlay} aria-label={playing ? 'Pause' : 'Réécouter le verset'} style={{ flexShrink: 0, width: 52, height: 52, borderRadius: '50%', border: '1px solid rgba(200,167,39,0.4)', background: playing ? 'rgba(200,167,39,0.22)' : 'rgba(200,167,39,0.12)', color: GOLD, fontSize: playing ? 18 : 22, cursor: 'pointer' }}>{playing ? '❚❚' : '▶'}</button>
        {ai > 0 && (
          <button onClick={function(){ setAuto(false); setAi(ai - 1); }} aria-label="Verset précédent" style={{ flexShrink: 0, width: 52, height: 52, borderRadius: 16, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.04)', color: 'rgba(240,237,230,0.7)', fontSize: 20, cursor: 'pointer' }}>←</button>
        )}
        {!last ? (
          <button onClick={function(){ setAi(ai + 1); }} style={{ flex: 1, padding: '15px', borderRadius: 16, border: 'none', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>Verset suivant →</button>
        ) : (
          <button onClick={onPlay} style={{ flex: 1, padding: '15px', borderRadius: 16, border: 'none', background: preview ? 'linear-gradient(135deg,#a8801a,#6d4f08)' : 'linear-gradient(135deg,#1f9455,#0d5730)', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
            {preview ? 'Verset suivant →' : '🎮 Maintenant, joue →'}
          </button>
        )}
      </div>
      </div>
    </div>
  );
}

// ── JEU ──
/* Quatre manches qui tournent, chacune entraîne un sens différent :
   - ar2fr  : lire le mot arabe → trouver son sens ;
   - listen : ENTENDRE le mot récité → le reconnaître (c'est ainsi qu'on le
              rencontre dans la prière : à l'oreille, pas à l'écrit) ;
   - fr2ar  : partir du sens → retrouver le mot ;
   - fill   : le mot surligné DANS son verset → son sens (le mot en contexte,
              comme il est réellement récité ; l'ancienne version annonçait ce
              type mais affichait le mot isolé).
   Les mots encore jamais réussis passent en premier : rejouer une sourate fait
   avancer, au lieu de retomber au hasard sur des mots déjà sus. */
const CMP_KINDS = ['ar2fr', 'listen', 'fr2ar', 'fill'];
function cmpBuildQuestions(sourate, known) {
  known = known || {};
  const seen = {};
  let words = [];
  sourate.ayahs.forEach(function (a) {
    a.words.forEach(function (w, wi) {
      if (seen[w.ar]) return;
      seen[w.ar] = 1;
      words.push({ ar: w.ar, fr: w.fr, tr: w.tr, s: sourate.surah, a: a.n, p: wi + 1, at: wi, verse: a.words.map(function (x) { return x.ar; }) });
    });
  });
  /* Leçon courte : pas de question sur le mot « Allah », tout le monde le
     connaît. Quatre questions, quatre vrais apprentissages. */
  if (sourate.lesson === 1) words = words.filter(function (w) { return w.fr !== 'Allah'; });
  /* Les distracteurs viennent de la sourate elle-même quand elle est assez
     riche (plus exigeant : les mots se ressemblent). Les sourates très courtes
     (Al-Kawthar : 10 mots) n'offrent pas 3 mauvaises réponses crédibles — on
     puise alors dans tout le corpus chargé. */
  let pool = words;
  if (words.length < 6 && cmpDataCache) {
    const fseen = {};
    pool = [];
    cmpDataCache.surahs.forEach(function (s) {
      s.ayahs.forEach(function (a) { a.words.forEach(function (w) { if (!fseen[w.fr]) { fseen[w.fr] = 1; pool.push(w); } }); });
    });
  }
  // Tri stable : à connaissance égale, l'ordre mélangé est conservé.
  const ordered = cmpShuffle(words).sort(function (x, y) { return (known[x.ar] || 0) - (known[y.ar] || 0); });
  return ordered.slice(0, Math.min(sourate.nq || 8, words.length)).map(function (w, idx) {
    let kind = CMP_KINDS[idx % CMP_KINDS.length];
    if (kind === 'fill' && w.verse.length < 2) kind = 'ar2fr';
    // Ni deux propositions au même sens, ni deux graphies d'un même mot :
    // sinon deux réponses sont justes et le joueur est puni d'avoir raison.
    const usedFr = {}, usedAr = {};
    usedFr[w.fr] = 1; usedAr[cmpNorm(w.ar)] = 1;
    const distract = [];
    // Toute première leçon : pas « le Tout-Miséricordieux » contre « le Très-Miséricordieux ».
    const twin = sourate.lesson === 1 && /Miséricordieux$/.test(w.fr);
    cmpShuffle(pool).forEach(function (x) {
      if (distract.length >= 3 || (twin && /Miséricordieux$/.test(x.fr))) return;
      const n = cmpNorm(x.ar);
      if (usedFr[x.fr] || usedAr[n]) return;
      usedFr[x.fr] = 1; usedAr[n] = 1;
      distract.push(x);
    });
    const opts = cmpShuffle([w].concat(distract));
    const arabicOpts = kind === 'fr2ar' || kind === 'listen';
    return {
      kind: kind, w: w, ar: w.ar,
      options: opts.map(function (o) { return arabicOpts ? o.ar : o.fr; }),
      answer: arabicOpts ? w.ar : w.fr,
    };
  });
}

function CmpPlay({ sourate, st, onFinish, onBack }) {
  const GOLD = '#e6c84a';
  const GREEN = '#4ade80';
  const RED = '#e8654a';
  const [qs] = React.useState(function () { return cmpBuildQuestions(sourate, st && st.words); });
  const [qi, setQi] = React.useState(0);
  const [picked, setPicked] = React.useState(null);
  const [score, setScore] = React.useState(0);
  const [combo, setCombo] = React.useState(0);
  const [results, setResults] = React.useState([]);
  const [burst, setBurst] = React.useState(null); // {xp, combo, ok}
  const [shake, setShake] = React.useState(false);
  const pendingRef = React.useRef(null);
  const q = qs[qi];
  const w = q.w;
  React.useEffect(function () { if (qi > 0) { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {} } }, [qi]);

  // Manche « écoute » : le mot est récité dès que la question s'affiche.
  React.useEffect(function () {
    if (q.kind !== 'listen') return;
    const t = setTimeout(function () { cmpPlayWord(w.s, w.a, w.p); }, 350);
    return function () { clearTimeout(t); };
  }, [qi]);
  React.useEffect(function () { return function () { cmpStopWord(); if (pendingRef.current) clearTimeout(pendingRef.current); }; }, []);

  // vibration mobile + feedback visuel
  function haptic(ok) {
    if (navigator.vibrate) { try { navigator.vibrate(ok ? [20] : [30, 40, 30]); } catch (e) {} }
  }

  function advance(nr, lastGain) {
    if (qi >= qs.length - 1) {
      const correctCount = nr.filter(function (r) { return r.correct; }).length;
      const scorePct = Math.round(correctCount / nr.length * 100);
      const xp = score + lastGain + (scorePct === 100 ? 20 : 0);
      onFinish({ xp: xp, correct: correctCount, total: nr.length, scorePct: scorePct, wordResults: nr });
    } else {
      setQi(qi + 1); setPicked(null);
    }
  }

  function pick(opt) {
    if (picked != null) return;
    const correct = opt === q.answer;
    setPicked(opt);
    haptic(correct);
    // Le mot juste est récité après chaque réponse : le son se fixe avec le sens.
    cmpPlayWord(w.s, w.a, w.p);
    const nc = correct ? combo + 1 : 0;
    setCombo(nc);
    const gainXp = correct ? 10 + Math.min(10, (nc - 1) * 2) : 0;
    if (correct) {
      setScore(function (s) { return s + gainXp; });
      setBurst({ xp: gainXp, combo: nc, ok: true });
      setTimeout(function () { setBurst(null); }, 900);
    } else {
      setShake(true);
      setTimeout(function () { setShake(false); }, 500);
    }
    const nr = results.concat([{ ar: w.ar, fr: w.fr, tr: w.tr, s: w.s, a: w.a, p: w.p, correct: correct }]);
    setResults(nr);
    // Juste → on enchaîne. Faux → on attend le joueur : il doit avoir le temps
    // de lire et d'entendre la bonne réponse, c'est là qu'il apprend.
    if (correct) pendingRef.current = setTimeout(function () { advance(nr, gainXp); }, 1250);
    else pendingRef.current = { nr: nr };
  }
  function continueAfterMiss() {
    const p = pendingRef.current;
    pendingRef.current = null;
    if (p && p.nr) advance(p.nr, 0);
  }

  const optArabic = q.kind === 'fr2ar' || q.kind === 'listen';
  const ask = q.kind === 'fr2ar' ? 'Quel mot arabe veut dire…'
    : q.kind === 'listen' ? 'Écoute bien : quel mot est récité ?'
    : q.kind === 'fill' ? 'Dans ce verset, que veut dire le mot en or ?'
    : 'Que veut dire ce mot ?';
  const badge = { ar2fr: 'Lecture', listen: 'Écoute', fr2ar: 'Sens → mot', fill: 'Dans le verset' }[q.kind];
  const missed = picked != null && picked !== q.answer;
  const missRef = React.useRef(null);
  // Petits écrans (568 px) : la fiche peut tomber sous le bord, on l'amène à l'écran.
  React.useEffect(function () {
    if (missed && missRef.current && missRef.current.scrollIntoView) {
      try { missRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }
  }, [missed]);

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: HM_APPUI ? '10px 16px 0' : '72px 16px 0', display: 'flex', flexDirection: 'column', minHeight: '100svh', position: 'relative' }}>
      {/* burst XP au centre quand bonne réponse */}
      {burst && (
        <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 50, pointerEvents: 'none', textAlign: 'center', animation: 'cmpBurst 0.9s ease-out forwards' }}>
          <div style={{ fontSize: 64, fontWeight: 900, color: GREEN, textShadow: '0 0 30px rgba(74,222,128,0.8)' }}>+{burst.xp}</div>
          {burst.combo >= 2 && <div style={{ fontSize: 24, fontWeight: 900, color: GOLD, letterSpacing: 2 }}>🔥 COMBO x{burst.combo}</div>}
        </div>
      )}
      <style>{'@keyframes cmpBurst{0%{transform:translate(-50%,-30%) scale(0.5);opacity:0}20%{transform:translate(-50%,-50%) scale(1.15);opacity:1}80%{opacity:1}100%{transform:translate(-50%,-90%) scale(1);opacity:0}}@keyframes cmpShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-10px)}75%{transform:translateX(10px)}}@keyframes cmpPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}@keyframes cmpIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}@keyframes cmpWave{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}'}</style>

      {/* barre top */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
        <button onClick={onBack} aria-label="Quitter la partie" style={{ background: 'none', border: 'none', color: 'rgba(240,237,230,0.5)', fontSize: 20, cursor: 'pointer', padding: 4 }}>✕</button>
        <div style={{ flex: 1, display: 'flex', gap: 4 }}>
          {qs.map(function (_, k) {
            const r = results[k];
            const bg = r ? (r.correct ? GREEN : RED) : k === qi ? 'rgba(230,200,74,0.55)' : 'rgba(255,255,255,0.09)';
            return <div key={k} style={{ flex: 1, height: 8, borderRadius: 5, background: bg, transition: 'background .3s', boxShadow: r && r.correct ? '0 0 8px rgba(74,222,128,0.45)' : 'none' }} />;
          })}
        </div>
        {combo > 1 && (
          <span style={{ fontSize: 15, fontWeight: 900, color: GOLD, padding: '6px 12px', borderRadius: 999, background: 'rgba(230,200,74,0.14)', border: '1px solid rgba(230,200,74,0.4)', animation: 'cmpPulse 0.6s ease-in-out infinite' }}>🔥 x{combo}</span>
        )}
      </div>

      <div key={qi} style={{ animation: 'cmpIn .35s ease-out' }}>
        <div style={{ textAlign: 'center', marginBottom: 12 }}>
          <span style={{ display: 'inline-block', fontSize: 10.5, fontWeight: 900, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD, padding: '4px 10px', borderRadius: 999, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.3)', marginBottom: 8 }}>Manche {qi + 1} · {badge}</span>
          <p style={{ fontSize: 15, fontWeight: 700, color: 'rgba(240,237,230,0.75)', margin: 0 }}>{ask}</p>
        </div>

        {/* L'énoncé, selon la manche */}
        <div style={{ textAlign: 'center', padding: '16px 14px', marginBottom: 14, background: 'linear-gradient(160deg,rgba(200,167,39,0.1),rgba(255,255,255,0.02))', border: '1px solid rgba(200,167,39,0.3)', borderRadius: 22, animation: shake ? 'cmpShake 0.4s ease-in-out' : 'none' }}>
          {q.kind === 'listen' && (
            <button onClick={function () { cmpPlayWord(w.s, w.a, w.p); }} aria-label="Réécouter le mot" style={{ display: 'inline-flex', alignItems: 'center', gap: 12, padding: '14px 22px', borderRadius: 999, border: '1px solid rgba(230,200,74,0.5)', background: 'rgba(230,200,74,0.12)', color: GOLD, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 800 }}>
              <span aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, height: 22 }}>
                {[0, 1, 2, 3, 4].map(function (k) { return <span key={k} style={{ width: 3, height: 22, borderRadius: 2, background: GOLD, animation: 'cmpWave 0.9s ease-in-out ' + (k * 0.12) + 's infinite' }} />; })}
              </span>
              Réécouter
            </button>
          )}
          {q.kind === 'listen' && picked != null && (
            <div lang="ar" style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 44, color: '#f7eecb', direction: 'rtl', lineHeight: 1.3, marginTop: 12 }}>{w.ar}</div>
          )}
          {q.kind === 'fr2ar' && (
            <span style={{ fontFamily: 'Cormorant Garamond,serif', fontSize: 34, fontStyle: 'italic', color: '#f7eecb', lineHeight: 1.2, display: 'block' }}>« {w.fr} »</span>
          )}
          {q.kind === 'ar2fr' && (
            <>
              <span lang="ar" style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 'clamp(40px, 12vw, 54px)', color: '#f7eecb', direction: 'rtl', lineHeight: 1.25, display: 'block' }}>{w.ar}</span>
              {(w.tr || cmpPhon(w.ar)) && <div style={{ marginTop: 8, fontSize: 16, fontStyle: 'italic', color: 'rgba(240,237,230,0.6)' }}>{w.tr || cmpPhon(w.ar)}</div>}
            </>
          )}
          {q.kind === 'fill' && (
            <>
              <p dir="rtl" lang="ar" style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 'clamp(24px, 7vw, 32px)', lineHeight: 1.9, color: 'rgba(240,237,230,0.45)', margin: 0 }}>
                {w.verse.map(function (x, k) {
                  return <span key={k} style={k === w.at ? { color: '#f7eecb', background: 'rgba(230,200,74,0.2)', borderBottom: '2px solid ' + GOLD, borderRadius: 6, padding: '0 6px' } : null}>{x}{k < w.verse.length - 1 ? ' ' : ''}</span>;
                })}
              </p>
              <p style={{ fontSize: 11.5, color: 'rgba(240,237,230,0.38)', margin: '6px 0 0', letterSpacing: '0.06em' }}><span translate="no">{sourate.name}</span> · verset {w.a}{w.tr ? ' · ' : ''}<em style={{ color: 'rgba(240,237,230,0.6)' }}>{w.tr}</em></p>
            </>
          )}
        </div>

        {/* options */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {q.options.map(function (opt, i) {
            const isAns = opt === q.answer;
            const isPick = opt === picked;
            let bg = 'linear-gradient(160deg,rgba(255,255,255,0.05),rgba(255,255,255,0.02))', bd = 'rgba(200,167,39,0.28)', col = '#f0ede6', tf = 'scale(1)';
            if (picked != null) {
              if (isAns) { bg = 'rgba(74,222,128,0.18)'; bd = GREEN; col = '#eafff1'; tf = isPick ? 'scale(1.04)' : 'scale(1)'; }
              else if (isPick) { bg = 'rgba(232,101,74,0.18)'; bd = RED; col = '#ffe9e3'; tf = 'scale(0.96)'; }
              else { bg = 'rgba(255,255,255,0.02)'; bd = 'rgba(255,255,255,0.08)'; tf = 'scale(0.98)'; }
            }
            return (
              <button key={i} onClick={function(){ pick(opt); }} disabled={picked != null}
                style={{ minHeight: 72, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, textAlign: 'center', padding: '10px 8px', borderRadius: 16, background: bg, border: '2px solid ' + bd, color: col, cursor: picked != null ? 'default' : 'pointer', fontFamily: optArabic ? 'Amiri,Georgia,serif' : 'Plus Jakarta Sans,sans-serif', fontSize: optArabic ? 30 : 16, fontWeight: 700, direction: optArabic ? 'rtl' : 'ltr', transition: 'all 0.25s cubic-bezier(0.34,1.56,0.64,1)', position: 'relative', transform: tf, boxShadow: picked != null && isAns ? '0 0 24px rgba(74,222,128,0.4)' : 'none' }}>
                <span lang={optArabic ? 'ar' : undefined} style={{ lineHeight: 1.1 }}>{opt}</span>
                {optArabic && cmpPhon(opt) && <span style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 13, fontStyle: 'italic', fontWeight: 500, color: 'rgba(240,237,230,0.5)', direction: 'ltr' }}>{cmpPhon(opt)}</span>}
                {picked != null && isAns && <span style={{ position: 'absolute', top: 6, right: 8, fontSize: 18, color: GREEN }}>✓</span>}
                {picked != null && isPick && !isAns && <span style={{ position: 'absolute', top: 6, right: 8, fontSize: 18, color: RED }}>✗</span>}
              </button>
            );
          })}
        </div>

        {/* Après une erreur : la fiche du mot, et on attend le joueur. */}
        {missed && (
          /* Fiche et bouton sur UNE ligne : empilés, le bouton « Continuer »
             passait sous le bord de l'écran sur un téléphone de 667 px. */
          <div ref={missRef} style={{ marginTop: 10, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px 8px 10px', borderRadius: 16, background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.3)', animation: 'cmpIn .3s ease-out' }}>
            <button onClick={function () { cmpPlayWord(w.s, w.a, w.p); }} aria-label="Réécouter le mot" style={{ flexShrink: 0, width: 38, height: 38, borderRadius: '50%', border: '1px solid rgba(74,222,128,0.45)', background: 'rgba(74,222,128,0.12)', color: GREEN, fontSize: 14, cursor: 'pointer' }}>▶</button>
            <div style={{ flex: 1, minWidth: 0, textAlign: 'left', lineHeight: 1.25 }}>
              <div style={{ fontSize: 13, color: 'rgba(240,237,230,0.65)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span lang="ar" style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 20, color: '#f7eecb', marginLeft: 6 }}>{w.ar}</span> {w.tr && <em>{w.tr}</em>}</div>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: GREEN }}>= {w.fr}</div>
            </div>
            <button onClick={continueAfterMiss} style={{ flexShrink: 0, padding: '13px 14px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', color: '#fff', fontSize: 14.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
              {qi >= qs.length - 1 ? 'Résultat →' : 'Suivant →'}
            </button>
          </div>
        )}
      </div>

      <div style={{ flex: 1 }} />
      <div style={{ textAlign: 'center', padding: '14px 0 calc(18px + var(--cookiebar, 0px))', fontSize: 14, color: 'rgba(240,237,230,0.4)' }}>
        Question {qi + 1} / {qs.length} · <span style={{ color: GOLD, fontWeight: 700 }}>{score} pts</span>
      </div>
    </div>
  );
}

// ── RÉSULTAT ──
/* Proposé sur l'écran de résultat, une seule fois par appareil : le 27/11, aucun
   des 11 nouveaux inscrits n'avait activé le rappel (il n'existait que dans le
   menu de Comprendre). Même interrupteur que le menu : users/{uid}.rappel.on. */
function CmpRappelAsk({ rappel, onRappel }) {
  const KEY = 'hm_rappel_ask_v1';
  const [hidden, setHidden] = React.useState(function () { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } });
  const [done, setDone] = React.useState(false);
  if (!onRappel) return null;
  if (done) return <p style={{ fontSize: 13.5, color: '#4ade80', fontWeight: 700, margin: '0 0 14px' }}>✓ C’est noté : un e-mail demain si tu n’as pas encore fait ton verset.</p>;
  if (rappel || hidden) return null;
  function close() { try { localStorage.setItem(KEY, '1'); } catch (e) {} setHidden(true); }
  return (
    <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 16, padding: '14px 16px', marginBottom: 14, textAlign: 'left' }}>
      <div style={{ fontSize: 15, fontWeight: 800, color: '#f0ede6', marginBottom: 4 }}>📩 Je te rappelle demain ?</div>
      <div style={{ fontSize: 13, color: 'rgba(240,237,230,0.6)', lineHeight: 1.5, marginBottom: 12 }}>Un e-mail par jour avec ton verset, seulement si tu n’as pas encore joué. Arrêt en un clic.</div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button onClick={function () { onRappel(true); close(); setDone(true); }} style={{ flex: 1, padding: '11px 12px', borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg,#a8801a,#6d4f08)' }}>Oui, rappelle-moi</button>
        <button onClick={close} style={{ padding: '11px 14px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.14)', background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5, color: 'rgba(240,237,230,0.6)' }}>Non merci</button>
      </div>
    </div>
  );
}

function CmpResult({ guest, res, sourate, st, pct, quranPct, maxQuranPct, sourates, mastered, lvl, isPro, onReplay, onHub, onPro, onNext, rappel, onRappel }) {
  useStoreTick();
  const { openPaywall } = useAuth();
  const GOLD = '#e6c84a';
  const GREEN = '#4ade80';
  const list = sourates || [];
  /* L'offre s'ouvre d'elle-même 1,8 s après le score, le temps de voir son
     résultat : dès la 1re leçon, puis selon la cadence de hmOfferDue (une fois
     par jour au plus). Fermer suffit. */
  React.useEffect(function () {
    if (res && res.scorePct >= 80) hmReussite();
    if (isPro) return;
    hmFunnel('vue', 'carte-resultat');
    if ((st.plays || 0) < 1 || !hmOfferDue()) return;
    if (res && res.scorePct >= 80 && hmNoteDue(false)) return; // ce jour-là, la note (effet suivant)
    const src = hmOfferState().n ? 'auto-jour' : 'auto-1re-partie';
    var t = setTimeout(function () {
      if (HM_NATIVE) { hmFunnel('vue', src); openPaywall(src); }
      else onPro(src);
    }, 1800);
    return function () { clearTimeout(t); };
  }, []);
  /* App : note App Store après une partie réussie (hmNoteDue). */
  React.useEffect(function () {
    if (!res || res.scorePct < 80 || !hmNoteDue(isPro)) return;
    const t = hmNoteAsk(2500);
    return function () { clearTimeout(t); };
  }, []);
  if (!res) { return <div style={{ padding: 100, textAlign: 'center', color: '#f0ede6' }}>—</div>; }
  const perfect = res.scorePct === 100;
  const newlyMastered = res.wordResults.filter(function (wr) { return wr.correct && (st.words[wr.ar] || 0) >= CMP_MASTER_THRESHOLD; });
  /* « Sourate suivante » — le parcours comme des niveaux.
     Avant, la fin de partie proposait « Rejouer » : on rejouait la Fâtiha ou on
     partait, sans jamais voir qu'il existe 36 autres sourates. Le 19/11, 28
     inscrits venus d'Instagram ont joué la Fâtiha une fois… et aucun n'a vu
     l'offre. Maintenant le bouton principal mène à la suivante, dans l'ordre de
     la liste : Fâtiha → Al-Ikhlâs (gratuite) → Al-Falaq, dont l'écoute et le sens
     sont offerts, et dont le jeu ouvre l'offre Pro — au moment où l'on a envie
     de continuer, pas sur une bannière. */
  const idx = list.findIndex(function (x) { return x.id === sourate.id; });
  /* 24/12/2026 : la suite est celle du programme (hmProgram). Leçon 1 d'Al-Fâtiha
     → leçon 2 (gratuite) → les sourates de la prière, dans l'ordre → le reste du
     Juz ‘Amma. Une sourate Pro s'ouvre sur son 1er verset offert.
     Après le verset du jour, la suite naturelle est sa sourate entière, sauf
     pour celui qui n'a pas fini Al-Fâtiha : elle est gratuite, et c'est la base. */
  const prog = hmProgram(cmpDataCache, st);
  const progNext = prog ? (prog.next ? prog.next.s : prog.after) : null;
  const fatStep = cmpFatihaStep(st);
  const next = sourate.lesson === 1 || (sourate.daily && fatStep)
    ? cmpFatihaPart(list.find(function (x) { return x.surah === 1; }), sourate.lesson === 1 ? 2 : fatStep)
    : sourate.daily ? (list.find(function (x) { return x.id === sourate.parentId; }) || null)
    : HM_PATH.indexOf(sourate.id) >= 0 ? (progNext && progNext.id !== sourate.id ? progNext : list[idx + 1] || null)
    : idx >= 0 ? list[idx + 1] || null : null;
  const streakNow = cmpLiveStreak(st);
  const nextLocked = !!(next && !next.free && !isPro);
  const nextWords = next ? next.ayahs.reduce(function (n, a) { return n + a.words.length; }, 0) : 0;

  function share() {
    // On partage la couverture réelle du Coran, pas un score interne : c'est le
    // seul chiffre qui veut dire quelque chose pour celui qui reçoit le message.
    const txt = "J'apprends le Coran mot à mot sur Héritage Musulman — je lis déjà " + cmpFmt(quranPct) + " % des mots du Coran. 🌙";
    if (navigator.share) { navigator.share({ text: txt, url: 'https://heritage-musulman.com' }).catch(function(){}); }
    else if (navigator.clipboard) { navigator.clipboard.writeText(txt + ' heritage-musulman.com'); }
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: (HM_APPUI ? '14px' : '76px') + ' 16px calc(40px + var(--cookiebar, 0px))', textAlign: 'center' }}>
      <div style={{ fontSize: 44, marginBottom: 6 }}>{perfect ? '🌟' : res.scorePct >= 60 ? '✨' : '📖'}</div>
      <h2 style={{ fontFamily: 'Cinzel,serif', fontWeight: 700, fontSize: 'clamp(24px, 7vw, 30px)', color: '#f0ede6', margin: '0 0 4px' }}>
        {perfect ? 'Parfait, mâ shâ Allah !' : res.scorePct >= 60 ? 'Bien joué !' : 'Continue, tu progresses'}
      </h2>
      <p style={{ fontSize: 15, color: 'rgba(240,237,230,0.55)', margin: '0 0 18px' }}>{sourate.daily ? '☀️ Verset du jour · ' : ''}<span translate="no">{sourate.name}</span>{sourate.lesson ? ', leçon ' + sourate.lesson : ''} · {res.correct}/{res.total} bonnes réponses</p>

      {/* Verset du jour : la semaine et le rendez-vous de demain, avant tout le reste.
          C'est la raison de revenir ; le reste de l'écran est le même qu'après une sourate. */}
      {sourate.daily && (
        <div style={{ background: 'linear-gradient(160deg,rgba(255,138,76,0.12),rgba(255,255,255,0.02))', border: '1px solid rgba(255,138,76,0.4)', borderRadius: 18, padding: '14px 16px', marginBottom: 14, textAlign: 'left' }}>
          <div style={{ fontSize: 17, fontWeight: 900, color: '#ff8a4c', marginBottom: 10 }}>🔥 {streakNow} jour{streakNow > 1 ? 's' : ''} d’affilée</div>
          <CmpWeek st={st} size={28} />
          <p style={{ fontSize: 13.5, color: '#f0ede6', fontWeight: 700, margin: '12px 0 0', lineHeight: 1.45 }}>Reviens demain : un nouveau verset t’attend. {streakNow >= 3 ? 'Ta régularité, c’est ce qui fait rester les mots.' : 'Un peu chaque jour vaut mieux que beaucoup une fois.'}</p>
        </div>
      )}

      {/* gains */}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginBottom: 12 }}>
        <div style={{ flex: 1, maxWidth: 150, background: 'rgba(200,167,39,0.1)', border: '1px solid rgba(200,167,39,0.3)', borderRadius: 16, padding: '12px 10px' }}>
          <div style={{ fontSize: 26, fontWeight: 900, color: GOLD }}>+{res.xp}</div>
          <div style={{ fontSize: 12, color: 'rgba(240,237,230,0.5)' }}>XP gagnés</div>
        </div>
        <div style={{ flex: 1, maxWidth: 150, background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 16, padding: '12px 10px' }}>
          <div style={{ fontSize: 26, fontWeight: 900, color: GREEN }}>🔥 {streakNow}</div>
          <div style={{ fontSize: 12, color: 'rgba(240,237,230,0.5)' }}>jours d'affilée</div>
        </div>
      </div>

      {HM_NATIVE && <AppRappelAsk />}
      {!HM_NATIVE && !isPro && <CmpRappelAsk rappel={rappel} onRappel={onRappel} />}

      {/* Jauge : ce que ça change vraiment. Le pourcentage de mots du Coran
          lisibles parle de lui-même — « 40 mots appris » ne dit rien. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, background: 'linear-gradient(160deg,rgba(74,222,128,0.09),rgba(255,255,255,0.015))', border: '1px solid rgba(74,222,128,0.28)', borderRadius: 18, padding: '12px 16px', marginBottom: 14 }}>
        <CmpRing pct={Math.min(100, (quranPct / (maxQuranPct || 100)) * 100)} size={68} stroke={8} color={GREEN}>
          <span style={{ fontSize: 16, fontWeight: 900, color: GREEN }}>{cmpFmt(quranPct)}%</span>
        </CmpRing>
        <div style={{ textAlign: 'left' }}>
          <div style={{ fontSize: 15, color: '#f0ede6', fontWeight: 700 }}>Tu lis {cmpFmt(quranPct)}% des mots du Coran</div>
          <div style={{ fontSize: 13, color: 'rgba(240,237,230,0.5)' }}>{mastered} mots appris · niveau {lvl.title}</div>
        </div>
      </div>

      {next && (
        <div style={{ marginBottom: isPro ? 24 : 10 }}>
          <button onClick={function () { onNext(next); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', padding: '15px 18px', borderRadius: 18, border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', boxShadow: '0 8px 28px rgba(168,128,26,0.35), 0 1px 0 rgba(255,255,255,0.22) inset' }}>
            <span style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 14, background: 'rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 900, color: '#fff' }}>{next.surah}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.75)' }}>{next.lesson ? (next.lesson === 2 ? 'Leçon 2 · la suite' : 'Leçon ' + next.lesson) : sourate.daily ? 'Toute la sourate' : 'Sourate suivante'}</span>
              <span translate="no" style={{ display: 'block', fontSize: 18, fontWeight: 900, color: '#fff', lineHeight: 1.25 }}>{next.name}</span>
              <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>{next.lesson ? next.ayahs.length + ' versets' : next.fr} · {nextWords} mots{guest ? ' · compte gratuit' : nextLocked ? ' · 1er verset offert' : ''}</span>
            </span>
            <span style={{ fontSize: 24, fontWeight: 900, color: '#fff' }}>→</span>
          </button>
        </div>
      )}

      {/* L'offre, au moment où l'on vient de réussir — juste sous la suite.
          Elle était tout en bas, après la grille des mots : sur mobile personne
          ne descendait jusque-là (20/11 : 31 joueurs, 7 vues de l'offre). Une
          ligne sobre, pas une fenêtre : on peut l'ignorer et continuer. */}
      {!isPro && (
        <button onClick={function () { hmFunnel('clic', 'carte-resultat'); onPro('carte-resultat'); }} style={{ width: '100%', marginBottom: 24, padding: '12px 16px', background: 'rgba(200,167,39,0.07)', border: '1px solid rgba(200,167,39,0.38)', borderRadius: 16, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20 }}>🔓</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14, color: '#f0ede6', fontWeight: 800 }}>Comprends les sourates de ta prière</span>
            <span style={{ display: 'block', fontSize: 12.5, color: 'rgba(240,237,230,0.6)' }}><span translate="no">Al-Ikhlâs, Al-Falaq, An-Nâs</span>… · <span style={{ color: GOLD, fontWeight: 700 }}>{hmOfferLine()}</span></span>
          </span>
          <span style={{ color: GOLD, fontSize: 20 }}>›</span>
        </button>
      )}

      {/* Les mots de la partie : on les revoit et on les réécoute, ratés d'abord.
          Sans ce récap, la partie se résumait à un score — rien à retenir. */}
      {res.wordResults && res.wordResults[0] && res.wordResults[0].fr && (
        <div style={{ textAlign: 'left', marginBottom: 24 }}>
          <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(240,237,230,0.5)', margin: '0 0 10px', textAlign: 'center' }}>Les mots de cette partie</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {res.wordResults.slice().sort(function (x, y) { return (x.correct ? 1 : 0) - (y.correct ? 1 : 0); }).map(function (wr, k) {
              return (
                <button key={k} onClick={function () { cmpPlayWord(wr.s, wr.a, wr.p); }} aria-label={'Écouter ' + (wr.tr || '') + ' : ' + wr.fr} style={{ position: 'relative', padding: '10px 10px 9px', borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center', background: wr.correct ? 'rgba(74,222,128,0.06)' : 'rgba(232,101,74,0.08)', border: '1px solid ' + (wr.correct ? 'rgba(74,222,128,0.28)' : 'rgba(232,101,74,0.35)') }}>
                  <span style={{ position: 'absolute', top: 6, left: 9, fontSize: 12, fontWeight: 900, color: wr.correct ? GREEN : '#e8654a' }}>{wr.correct ? '✓' : '✗'}</span>
                  <span style={{ position: 'absolute', top: 6, right: 9, fontSize: 11, color: 'rgba(240,237,230,0.4)' }}>▶</span>
                  <span lang="ar" style={{ display: 'block', fontFamily: 'Amiri,Georgia,serif', fontSize: 25, lineHeight: 1.5, color: '#f7eecb', direction: 'rtl' }}>{wr.ar}</span>
                  {wr.tr && <span style={{ display: 'block', fontSize: 11.5, fontStyle: 'italic', color: 'rgba(240,237,230,0.5)' }}>{wr.tr}</span>}
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: GOLD, lineHeight: 1.3 }}>{wr.fr}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <button onClick={onReplay} style={next
          ? { padding: '14px', borderRadius: 16, border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.04)', color: '#f0ede6', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }
          : { padding: '16px', borderRadius: 16, border: 'none', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>{sourate.lesson ? 'Rejouer cette leçon' : sourate.daily ? 'Rejouer ce verset' : 'Rejouer cette sourate'}</button>
        <button onClick={share} style={{ padding: '14px', borderRadius: 16, border: '1px solid rgba(200,167,39,0.4)', background: 'rgba(200,167,39,0.08)', color: '#e6c84a', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>📤 Partager ma progression</button>
        <button onClick={onHub} style={{ padding: '12px', borderRadius: 16, border: 'none', background: 'none', color: 'rgba(240,237,230,0.5)', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>Retour au menu</button>
      </div>
    </div>
  );
}

// ── Section accueil : promo « Comprendre le Coran » ──
function ComprendreSection({ navigate }) {
  const GOLD = '#e6c84a';
  /* Translittérations en dur : cette vitrine s'affiche sur l'ACCUEIL, où le
     corpus (72 Ko) n'est pas chargé — le faire pour quatre mots décoratifs
     annulerait le bénéfice du chargement à la demande. */
  const demo = [
    { ar: 'بِسْمِ', tr: 'bismi', fr: 'Au nom de' },
    { ar: 'اللَّهِ', tr: 'Llâhi', fr: 'Allah' },
    { ar: 'الرَّحْمَٰنِ', tr: 'ar-Rahmâni', fr: 'le Tout-Miséricordieux' },
    { ar: 'الرَّحِيمِ', tr: 'ar-Rahîm', fr: 'le Très-Miséricordieux' },
  ];
  return (
    <section style={{ padding: '80px 24px', position: 'relative', overflow: 'hidden' }}>
      <div className="reveal-scale" style={{ maxWidth: 880, margin: '0 auto', position: 'relative', zIndex: 1, textAlign: 'center' }}>
        <p style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: GOLD, marginBottom: 14, fontFamily: 'Plus Jakarta Sans,sans-serif' }}>◆ Nouveau · Comprendre le Coran</p>
        <h2 style={{ fontFamily: 'Cinzel,serif', fontWeight: 700, fontSize: 'clamp(26px,4.8vw,46px)', color: '#f0ede6', lineHeight: 1.18, margin: '0 0 16px' }}>
          Tu récites l'arabe…<br/><span style={{ color: GOLD }}>sans le comprendre ?</span>
        </h2>
        <p style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 'clamp(15px,1.9vw,18px)', color: 'rgba(240,237,230,0.55)', maxWidth: 560, margin: '0 auto 30px', lineHeight: 1.8 }}>
          Des millions de musulmans prient sans saisir les mots. Pourtant les <strong style={{ color: '#f0ede6' }}>1 277 mots du Juz 'Amma couvrent plus de la moitié de tout le Coran</strong> — ils reviennent, page après page. Apprends-les, un verset à la fois.
        </p>

        {/* Aperçu mot-à-mot Al-Fâtiha */}
        <div style={{ display: 'flex', flexWrap: 'wrap', flexDirection: 'row-reverse', justifyContent: 'center', gap: 12, maxWidth: 620, margin: '0 auto 34px' }}>
          {demo.map(function (w, i) {
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '14px 18px', borderRadius: 16, background: 'linear-gradient(160deg,rgba(200,167,39,0.1),rgba(255,255,255,0.02))', border: '1px solid rgba(200,167,39,0.3)' }}>
                <span style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 38, color: '#f7eecb', lineHeight: 1, direction: 'rtl' }}>{w.ar}</span>
                <span style={{ fontSize: 12, color: 'rgba(240,237,230,0.55)', fontStyle: 'italic', fontWeight: 500 }}>{w.tr}</span>
                <span style={{ fontSize: 13, color: GOLD, fontWeight: 600 }}>{w.fr}</span>
              </div>
            );
          })}
        </div>

        {/* 3 étapes */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 28, flexWrap: 'wrap', marginBottom: 34 }}>
          {[['🎧','Écoute'],['💡','Comprends'],['🎮','Joue']].map(function (s, i) {
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 22 }}>{s[0]}</span>
                <span style={{ fontFamily: 'Plus Jakarta Sans,sans-serif', fontSize: 15, fontWeight: 700, color: 'rgba(240,237,230,0.8)' }}>{s[1]}</span>
              </div>
            );
          })}
        </div>

        <button onClick={function(){ if (navigate) navigate('comprendre'); }} style={{ padding: '16px 40px', borderRadius: 100, border: 'none', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans,sans-serif', boxShadow: '0 8px 30px rgba(200,167,39,0.35)' }}>
          Comprends le Coran →
        </button>
        <p style={{ fontSize: 12.5, color: 'rgba(240,237,230,0.4)', marginTop: 14, fontFamily: 'Plus Jakarta Sans,sans-serif' }}>{HM_TASTE ? 'Al-Fâtiha gratuite' : 'Al-Fâtiha et Al-Ikhlâs gratuites'} · compte gratuit, sans carte</p>
      </div>
    </section>
  );
}

/* ─── App ─── */
/* ═══════════════════════════════════════════════════════════════════════
   APP — écrans propres à l'application (HM_NATIVE)
   Le site vend ; l'app fait revenir. L'accueil n'est donc pas une page de
   vente mais « Aujourd'hui » : le verset du jour, la série, la semaine, et
   les activités à un pouce. Le rappel quotidien est une notification locale.
   ═══════════════════════════════════════════════════════════════════════ */
const HM_NOTIF_KEY = 'hm_app_notif_v1';
function hmNotifPref() {
  try { return Object.assign({ on: false, hour: 19 }, JSON.parse(localStorage.getItem(HM_NOTIF_KEY) || '{}')); }
  catch (e) { return { on: false, hour: 19 }; }
}
/* Ce que les notifications de l'essai racontent : les mots déjà compris et
   l'heure du rappel choisie. Lu à chaque ouverture, donc toujours à jour. */
function hmTrialInfo() {
  let words = 0;
  try { words = cmpLearnedCount(cmpLoad().words); } catch (e) {}
  const p = hmStoreCached();
  return { words: words, hour: hmNotifPref().hour, goal: (hmOnboard() || {}).goal || '', price: (p && p.annual) || '' };
}
function hmAppScheduleDaily() {
  const pref = hmNotifPref();
  if (!window.HMNative) return Promise.resolve(false);
  if (!pref.on) return window.HMNative.cancelDaily().then(function () { return false; }).catch(function () { return false; });
  const st = cmpLoad();
  const today = cmpTodayStr();
  const streak = cmpLiveStreak(st);
  /* 09/12/2026 : le texte change chaque jour (vrai verset du jour, sa
     traduction en accroche) et une invocation arrive le lundi soir. Les
     données manquent (hors ligne) → on garde les textes fixes du pont. */
  return Promise.all([
    cmpLoadData().catch(function () { return null; }),
    invLoadData().catch(function () { return null; }),
  ]).then(function (r) {
    const trial = r[0] ? hmTrialNow() : null;
    const plan = trial ? hmNotifTrial(r[0], st, trial, streak) : null;
    return window.HMNative.scheduleDaily({
      hour: pref.hour, minute: 0,
      streak: streak,
      doneToday: plan ? st.lastDay === today : !!(st.daily && st.daily[today] != null),
      bodies: plan ? plan.bodies : hmNotifDailyBodies(r[0], streak),
      titles: plan ? plan.titles : null,
      routes: plan ? plan.routes : null,
      invs: hmNotifInvs(r[1]),
    });
  }).catch(function () { return false; });
}
/* Pendant l'essai (24/12/2026), le rappel quotidien porte la sourate du jour
   du programme. Deux essais sur seize avaient vraiment servi au 14/12 : celui
   qui comprend une sourate de sa prière par jour sait ce qu'il garde. */
function hmNotifTrial(data, st, trial, streak) {
  const p = hmProgram(data, st);
  const best = st.best || {};
  const todo = p.items.filter(function (i) { return !i.done; }).map(function (i) { return i.s; })
    .concat(data.surahs.filter(function (s) { return HM_PATH.indexOf(s.id) < 0 && !(best[s.id] > 0); }));
  const daily = hmNotifDailyBodies(data, streak);
  const out = { titles: [], bodies: [], routes: [] };
  const shift = st.lastDay === hmDay(0) ? 1 : 0;
  for (let i = 0; i < 7; i++) {
    const at = new Date(); at.setDate(at.getDate() + i);
    const s = i >= shift ? todo[i - shift] : null;
    if (!s || at >= trial.end || trial.day + i > 7) { out.titles.push(null); out.bodies.push(daily[i]); out.routes.push(null); continue; }
    const n = s.ayahs.reduce(function (k, a) { return k + a.words.length; }, 0);
    out.titles.push('Jour ' + (trial.day + i) + ' · ' + s.name);
    out.bodies.push(HM_PATH.indexOf(s.id) >= 0 ? 'Une sourate de ta prière : ' + n + ' mots à comprendre aujourd’hui.' : n + ' mots à comprendre, un par un.');
    out.routes.push('comprendre/' + s.id);
  }
  return out;
}
function hmNotifDailyBodies(data, streak) {
  if (!data) return null;
  const out = [];
  for (let i = 0; i < 7; i++) {
    const p = cmpDailyPick(data, hmDay(i));
    const a = p && p.ayahs[0];
    if (!a || !a.t) { out.push(null); continue; }
    let t = a.t.replace(/\s+/g, ' ').trim();
    if (t.length > 78) t = t.slice(0, 78).replace(/\s+\S*$/, '') + '…';
    t = t.charAt(0).toUpperCase() + t.slice(1).replace(/[\s,;:]+$/, '');
    const pre = streak >= 2 ? '🔥 ' + streak + ' jours · ' : '';
    out.push(pre + '« ' + t + ' » ' + p.name + ', ' + a.words.length + ' mots à comprendre.');
  }
  return out;
}
/* Lundi soir : d'abord les invocations gratuites pas encore apprises, puis les
   autres à tour de rôle (un gratuit y découvre ce que Pro ouvre, par la
   situation, jamais par le verrou). */
function hmNotifInvs(data) {
  if (!data || !data.items) return null;
  const learned = invLoad().learned;
  const todo = data.items.filter(function (x) { return x.free && !learned[x.id]; });
  const rest = data.items.filter(function (x) { return !x.free && !learned[x.id]; });
  const wk = Math.floor(Date.now() / (7 * 86400000));
  const seq = todo.concat(rest.length ? rest.slice(wk % rest.length).concat(rest.slice(0, wk % rest.length)) : []);
  return seq.slice(0, 4).map(function (x) {
    return { title: x.title, body: x.sit + (x.free ? '. Ce soir, apprends-la mot à mot.' : '. Une invocation du Coran, à apprendre mot à mot.'), route: 'invocations/' + x.id };
  });
}

/* Styles de l'app, injectés seulement en mode app : le site n'en charge rien. */
if (HM_APPUI) {
  try {
    const el = document.createElement('style');
    el.textContent = "html.hm-app, html.hm-app body { background:#0a1a13; overscroll-behavior-y:none; -webkit-tap-highlight-color:transparent; }\nhtml.hm-app { --hm-tab:calc(62px + env(safe-area-inset-bottom)); }\nhtml.hm-app body { padding-top:env(safe-area-inset-top); padding-bottom:var(--hm-tab); min-height:100vh; box-sizing:border-box; -webkit-user-select:none; user-select:none; }\nhtml.hm-app input, html.hm-app textarea { -webkit-user-select:text; user-select:text; }\n.app-tabbar { position:fixed; left:0; right:0; bottom:0; z-index:900; display:flex; padding:6px 4px calc(6px + env(safe-area-inset-bottom)); background:rgba(8,20,14,0.92); -webkit-backdrop-filter:blur(18px); backdrop-filter:blur(18px); border-top:1px solid rgba(230,200,74,0.14); }\nhtml.hm-app nav:has(.navbar-inner) { padding-top:env(safe-area-inset-top) !important; }\nhtml.hm-app .navbar-inner { justify-content:center !important; }\nhtml.hm-app .navbar-inner > :not(.navbar-logo) { display:none !important; }\n.app-tab { flex:1; display:flex; flex-direction:column; align-items:center; gap:3px; background:none; border:0; padding:6px 0 2px; cursor:pointer; color:rgba(240,237,230,0.42); font:700 10.5px 'Plus Jakarta Sans',sans-serif; transition:color .15s; }\n.app-tab.on { color:#e6c84a; }\n.app-tab:active { transform:scale(.94); }\n.app-home { max-width:560px; margin:0 auto; padding:10px 16px 20px; display:flex; flex-direction:column; gap:12px; background:radial-gradient(120% 50% at 50% 0%, rgba(230,200,74,0.10), transparent 60%); min-height:100vh; box-sizing:border-box; }\n.app-head { display:flex; align-items:center; gap:12px; padding:6px 2px 2px; }\n.app-streak { display:flex; align-items:center; gap:4px; padding:7px 12px; border-radius:999px; font:900 15px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.08); }\n.app-streak.on { color:#ffd27a; background:rgba(255,140,40,0.12); border-color:rgba(255,170,60,0.35); }\n.app-daily { text-align:left; width:100%; cursor:pointer; padding:16px 18px; border-radius:22px; border:1px solid rgba(230,200,74,0.45); background:linear-gradient(150deg, rgba(230,200,74,0.20), rgba(168,128,26,0.06) 55%, rgba(10,26,19,0.4)); box-shadow:0 10px 34px rgba(0,0,0,0.35); }\n.app-daily.done { border-color:rgba(74,222,128,0.4); background:linear-gradient(150deg, rgba(74,222,128,0.14), rgba(10,26,19,0.4) 60%); }\n.app-daily:active, .app-act:active, .app-pro:active { transform:scale(.985); }\n.app-daily-cta { display:inline-flex; align-items:center; gap:8px; margin-top:12px; padding:11px 20px; border-radius:12px; font:800 14.5px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#a8801a,#6d4f08); box-shadow:0 4px 18px rgba(168,128,26,0.35); }\n.app-daily.done .app-daily-cta { background:rgba(74,222,128,0.16); color:#86efac; box-shadow:none; }\n.app-card { padding:16px; border-radius:18px; background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.07); }\n.app-card-h { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:12px; font:800 14px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }\n.app-card-h span:last-child { font-size:12px; font-weight:700; }\n.app-stats { display:flex; margin-top:16px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.06); }\n.app-stats div { flex:1; text-align:center; display:flex; flex-direction:column; gap:2px; }\n.app-stats b { font:800 20px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }\n.app-stats span { font:600 11px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); }\n.app-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }\n.app-act { text-align:left; cursor:pointer; padding:14px; border-radius:18px; border:1px solid rgba(255,255,255,0.07); display:flex; flex-direction:column; gap:3px; }\n.app-act-ic { width:38px; height:38px; border-radius:12px; border:1px solid; display:flex; align-items:center; justify-content:center; margin-bottom:8px; flex-shrink:0; background:rgba(0,0,0,0.18); box-sizing:border-box; }\n.app-act-t { font:800 15px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }\n.app-act-d { font:600 11.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); }\n.app-notif { display:flex; align-items:center; gap:12px; }\n.app-notif .app-act-ic { margin-bottom:0; }\n.app-hour { background:transparent; color:#e6c84a; border:0; font:800 12px 'Plus Jakarta Sans',sans-serif; padding:0; -webkit-appearance:none; appearance:none; text-decoration:underline dotted; cursor:pointer; }\n.app-hour option { background:#0a1a13; color:#f0ede6; }\n.app-switch { width:52px; height:31px; border-radius:999px; border:0; padding:2px; cursor:pointer; background:rgba(255,255,255,0.14); flex-shrink:0; transition:background .2s; }\n.app-switch span { display:block; width:27px; height:27px; border-radius:50%; background:#fff; box-shadow:0 2px 6px rgba(0,0,0,0.35); transition:transform .2s; }\n.app-switch.on { background:#34c759; }\n.app-switch.on span { transform:translateX(21px); }\n.app-note { margin:-4px 4px 0; font:600 12px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.6); }\n.app-btn { width:100%; padding:15px; border-radius:14px; border:0; cursor:pointer; color:#fff; font:800 15.5px 'Plus Jakarta Sans',sans-serif; background:linear-gradient(135deg,#a8801a,#6d4f08); box-shadow:0 6px 22px rgba(168,128,26,0.38); }\n.app-btn:disabled { opacity:.6; }\n.app-link { background:none; border:0; cursor:pointer; margin-top:10px; padding:6px; font:700 13px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); }\n.app-pro { display:flex; align-items:center; justify-content:space-between; gap:12px; text-align:left; width:100%; cursor:pointer; padding:16px; border-radius:18px; border:1px solid rgba(230,200,74,0.3); background:linear-gradient(135deg, rgba(230,200,74,0.10), rgba(255,255,255,0.02)); }\n.app-hadith { margin:6px 4px 0; padding:14px 16px; border-left:3px solid rgba(230,200,74,0.55); background:rgba(230,200,74,0.05); border-radius:0 14px 14px 0; }\n.app-hadith blockquote { margin:0; font:italic 600 16px/1.45 'Cormorant Garamond',Georgia,serif; color:#f7eecb; }\n.app-hadith figcaption { margin-top:6px; font:800 10.5px 'Plus Jakarta Sans',sans-serif; color:rgba(230,200,74,0.75); }\n.app-sheet { width:100%; max-width:520px; max-height:92vh; overflow-y:auto; box-sizing:border-box; padding:10px 20px calc(18px + env(safe-area-inset-bottom)); background:linear-gradient(180deg,#123024,#0a1a13); border-radius:26px 26px 0 0; border:1px solid rgba(230,200,74,0.22); border-bottom:0; animation:appSheet .28s cubic-bezier(.2,.8,.2,1); }\n@keyframes appSheet { from { transform:translateY(40px); opacity:0 } to { transform:none; opacity:1 } }\n.app-sheet-grip { width:40px; height:5px; border-radius:3px; background:rgba(255,255,255,0.2); margin:0 auto 14px; }\n.app-plan { position:relative; flex:1; display:flex; flex-direction:column; align-items:center; gap:2px; padding:16px 8px 12px; border-radius:16px; cursor:pointer; background:rgba(255,255,255,0.04); border:1.5px solid rgba(255,255,255,0.12); color:#f0ede6; }\n.app-plan.on { border-color:#e6c84a; background:rgba(230,200,74,0.10); box-shadow:0 0 0 3px rgba(230,200,74,0.12); }\n.app-plan-badge { position:absolute; top:-10px; padding:3px 9px; border-radius:999px; background:#e6c84a; color:#fff; font:900 10.5px 'Plus Jakarta Sans',sans-serif; }\n.app-plan-t { font:800 13px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.75); }\n.app-plan-p { font:900 22px 'Plus Jakarta Sans',sans-serif; }\n.app-plan-s { font:600 11px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); }\n.app-tl { margin:12px 2px 2px; display:flex; flex-direction:column; gap:9px; }\n.app-tl-r { display:flex; align-items:flex-start; gap:11px; font-family:'Plus Jakarta Sans',sans-serif; }\n.app-tl-r b { display:block; font-size:13px; font-weight:800; color:#f0ede6; }\n.app-tl-r span { display:block; font-size:12px; color:rgba(240,237,230,0.58); margin-top:1px; }\n.app-tl-d { width:11px; height:11px; margin-top:3px; border-radius:50%; flex-shrink:0; border:2px solid rgba(230,200,74,0.55); box-sizing:border-box; }\n.app-tl-d.on { background:#4ade80; border-color:#4ade80; }\n.app-legal { margin:14px 0 4px; font:500 10.5px/1.55 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.42); text-align:center; }\n.app-legal a { color:rgba(230,200,74,0.8); }\nhtml.hm-app nav:has(.navbar-inner) { background:rgba(8,20,14,0.94) !important; -webkit-backdrop-filter:blur(16px) !important; backdrop-filter:blur(16px) !important; border-bottom:1px solid rgba(230,200,74,0.12) !important; box-shadow:none !important; }\nhtml.hm-app .navbar-inner { height:48px !important; }\nhtml.hm-app .navbar-logo img { width:74px !important; height:74px !important; }\nhtml.hm-app .sticky-upgrade-banner { bottom:var(--hm-tab) !important; padding-bottom:13px !important; }\nhtml.hm-app .hm-fixed-back { top:calc(env(safe-area-inset-top) + 10px) !important; }\n.app-daily-ar { font-family:Amiri,Georgia,serif; font-size:23px; line-height:1.9; color:#f7e7a8; direction:rtl; text-align:center; margin:12px 0 4px; }\n.app-risk { display:flex; align-items:center; gap:8px; margin-top:12px; padding:9px 12px; border-radius:12px; background:rgba(255,138,76,0.12); border:1px solid rgba(255,138,76,0.35); font:700 12.5px/1.35 'Plus Jakarta Sans',sans-serif; color:#ffc49b; }\n.app-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }\n.app-chip { padding:5px 10px; border-radius:999px; font:800 11.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.75); background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.09); }\n.app-quest { display:flex; align-items:center; gap:12px; width:100%; text-align:left; background:none; border:0; padding:10px 2px; cursor:pointer; border-top:1px solid rgba(255,255,255,0.05); }\n.app-quest:first-of-type { border-top:0; }\n.app-quest-dot { width:26px; height:26px; border-radius:50%; flex-shrink:0; display:flex; align-items:center; justify-content:center; font:900 13px 'Plus Jakarta Sans',sans-serif; border:2px solid rgba(255,255,255,0.18); color:transparent; }\n.app-quest.ok .app-quest-dot { background:linear-gradient(135deg,#e6c84a,#a8801a); border-color:transparent; color:#fff; }\n.app-quest-t { flex:1; min-width:0; font:800 14px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }\n.app-quest.ok .app-quest-t { color:rgba(240,237,230,0.5); text-decoration:line-through; }\n.app-quest-go { font:800 12px 'Plus Jakarta Sans',sans-serif; color:#e6c84a; }\n.app-bar { height:6px; border-radius:3px; background:rgba(255,255,255,0.07); overflow:hidden; }\n.app-bar > i { display:block; height:100%; border-radius:3px; background:linear-gradient(90deg,#a8801a,#e6c84a); transition:width .6s ease; }\n@keyframes appPulse { 0%,100% { box-shadow:0 6px 22px rgba(168,128,26,0.35); } 50% { box-shadow:0 6px 30px rgba(230,200,74,0.6); } }\n.app-daily:not(.done) .app-daily-cta { animation:appPulse 2.4s ease-in-out infinite; }\nhtml.hm-app nav:has(.navbar-inner) { display:none !important; }\nhtml.hm-app { background:#061209 !important; }\nhtml.hm-app body { background:transparent !important; }\nhtml.hm-app body::before { content:''; position:fixed; inset:0; z-index:-1; pointer-events:none; background:radial-gradient(ellipse 140% 110% at 50% 0%, #0b2314 0%, #08190f 55%, #061209 100%); }\nhtml.hm-app .hm-fixed-score { top:calc(env(safe-area-inset-top) + 10px) !important; }\n.app-page { max-width:560px; margin:0 auto; padding:8px 18px 32px; box-sizing:border-box; font-family:'Plus Jakarta Sans',sans-serif; color:#f0ede6; }\n.app-back { display:block; background:none; border:0; padding:8px 0; margin:0 auto 6px 0; cursor:pointer; color:rgba(240,237,230,0.5); font:600 14px 'Plus Jakarta Sans',sans-serif; }\n.app-ph { text-align:center; margin:0 0 20px; }\n.app-ph-eye { font:700 11.5px 'Plus Jakarta Sans',sans-serif; letter-spacing:.18em; text-transform:uppercase; color:#e6c84a; margin:0 0 10px; }\n.app-ph-t { font-family:Cinzel,serif; font-weight:700; font-size:29px; color:#f0ede6; line-height:1.15; margin:0 0 10px; }\n.app-ph-t span { color:#e6c84a; }\n.app-ph-sub { font:500 14.5px/1.6 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); margin:0 auto; max-width:440px; }\n.app-panel { display:flex; gap:14px; align-items:center; background:linear-gradient(160deg,rgba(200,167,39,0.08),rgba(255,255,255,0.02)); border:1px solid rgba(200,167,39,0.25); border-radius:22px; padding:16px; margin-bottom:6px; font-family:'Plus Jakarta Sans',sans-serif; }\n.app-panel-k { font-size:13px; color:rgba(240,237,230,0.55); margin-bottom:8px; }\n.app-panel-k b { color:#e6c84a; }\n.app-panel-stats { display:flex; gap:12px; margin-top:10px; }\n.app-panel-stats div { min-width:0; }\n.app-panel-stats b { display:block; font-size:17px; font-weight:900; color:#f0ede6; white-space:nowrap; }\n.app-panel-stats span { display:block; font-size:10.5px; color:rgba(240,237,230,0.45); }\n.app-sec { font:700 12px 'Plus Jakarta Sans',sans-serif; letter-spacing:.1em; text-transform:uppercase; color:rgba(240,237,230,0.4); margin:22px 0 12px; }\n.app-row { width:100%; text-align:left; cursor:pointer; display:flex; align-items:center; gap:14px; background:linear-gradient(160deg,rgba(255,255,255,0.04),rgba(255,255,255,0.015)); border:1px solid rgba(200,167,39,0.3); border-radius:18px; padding:14px 16px; font-family:'Plus Jakarta Sans',sans-serif; margin-bottom:10px; box-sizing:border-box; }\n.app-row.on { border:2px solid #e6c84a; padding:13px 15px; background:linear-gradient(160deg,rgba(230,200,74,0.14),rgba(255,255,255,0.02)); }\n.app-row:active { transform:scale(.985); }\n.app-row-n { width:48px; height:48px; flex-shrink:0; border-radius:14px; background:linear-gradient(135deg,#a8801a,#6d4f08); display:flex; align-items:center; justify-content:center; font:900 21px 'Plus Jakarta Sans',sans-serif; color:#fff; }\n.app-row-n.soft { background:rgba(200,167,39,0.1); border:1px solid rgba(200,167,39,0.3); color:#e6c84a; font-size:22px; box-sizing:border-box; }\n.app-row-t { display:block; font-family:Cinzel,serif; font-size:17px; font-weight:700; color:#f0ede6; }\n.app-row-d { display:block; font-size:12.5px; color:rgba(240,237,230,0.5); margin-top:2px; }\n.app-row-go { color:#e6c84a; font-size:22px; font-weight:800; flex-shrink:0; }\n.app-rec { width:100%; display:flex; align-items:center; gap:12px; margin-top:8px; background:rgba(255,255,255,0.035); border:1px solid rgba(200,167,39,0.22); border-radius:14px; padding:12px 16px; cursor:pointer; text-align:left; font-family:'Plus Jakarta Sans',sans-serif; box-sizing:border-box; }\n.app-rec-k { display:block; font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:rgba(240,237,230,0.42); }\n.app-rec-v { display:block; font-size:14.5px; font-weight:700; color:#f0ede6; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }\n.app-rec-list { display:flex; flex-direction:column; gap:6px; margin-top:8px; }\n.app-rec-i { display:flex; align-items:center; gap:8px; text-align:left; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.09); border-radius:12px; padding:11px 13px; cursor:pointer; font:600 13.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.8); }\n.app-rec-i.on { background:rgba(200,167,39,0.14); border-color:rgba(200,167,39,0.55); color:#f0ede6; font-weight:800; }\n.app-cta { display:block; width:100%; padding:17px; border:0; border-radius:16px; cursor:pointer; font:800 16.5px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#a8801a,#6d4f08); box-shadow:0 8px 28px rgba(168,128,26,0.35), 0 1px 0 rgba(255,255,255,0.22) inset; }\n.app-cta:disabled { background:rgba(255,255,255,0.06); color:rgba(255,255,255,0.3); box-shadow:none; }\n.app-free { text-align:center; font:500 12.5px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); margin:12px 0 0; }\n.app-inline { background:none; border:0; padding:0; cursor:pointer; color:#e6c84a; font:700 13px 'Plus Jakarta Sans',sans-serif; text-decoration:underline; }\n.app-id { display:flex; align-items:center; gap:14px; padding:16px; margin-bottom:14px; border-radius:22px; border:1px solid rgba(200,167,39,0.25); background:linear-gradient(135deg,rgba(200,167,39,0.10),rgba(26,92,53,0.12)); font-family:'Plus Jakarta Sans',sans-serif; }\n.app-id-av { width:56px; height:56px; flex-shrink:0; border-radius:50%; background:linear-gradient(135deg,#a8801a,#6d4f08); display:flex; align-items:center; justify-content:center; font:800 23px 'Plus Jakarta Sans',sans-serif; color:#fff; }\n.app-id-n { font-family:Cinzel,serif; font-size:20px; font-weight:700; color:#f0ede6; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }\n.app-id-s { font-size:12.5px; color:rgba(240,237,230,0.5); margin-top:2px; }\n.app-id-pro { padding:4px 10px; border-radius:999px; background:linear-gradient(135deg,#a8801a,#6d4f08); color:#fff; font:900 10.5px 'Plus Jakarta Sans',sans-serif; letter-spacing:.1em; }\n.app-acts4 { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; }\n.app-act4 { display:flex; flex-direction:column; align-items:center; gap:7px; padding:12px 2px 10px; border-radius:16px; border:1px solid rgba(255,255,255,0.08); background:rgba(255,255,255,0.035); cursor:pointer; font:800 11.5px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }\n.app-act4:active { transform:scale(.96); }\n.app-feat { display:flex; align-items:center; gap:14px; padding:16px 14px; border-radius:20px; cursor:pointer; background:linear-gradient(160deg,rgba(255,255,255,0.05),rgba(255,255,255,0.015)); border:1px solid rgba(200,167,39,0.28); }\n.app-feat:active { transform:scale(.985); }\n.app-feat-ic { width:54px; height:54px; flex-shrink:0; border-radius:16px; border:1px solid; display:flex; align-items:center; justify-content:center; box-sizing:border-box; }\n.app-feat-t { display:block; font-family:Cinzel,serif; font-size:16.5px; font-weight:700; color:#f0ede6; line-height:1.2; }\n.app-feat-d { display:block; font:500 12.5px/1.4 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); margin-top:3px; }\n.app-feat-p { display:block; font:800 11.5px 'Plus Jakarta Sans',sans-serif; color:#e6c84a; margin-top:4px; }\n.app-feat-go { flex-shrink:0; padding:10px 16px; border:0; border-radius:12px; cursor:pointer; font:800 14px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#a8801a,#6d4f08); box-shadow:0 4px 16px rgba(168,128,26,0.35); }\n.app-dh { display:flex; align-items:center; gap:12px; margin:24px 0 10px; }\n.app-dh-t { flex:1; font-family:Cinzel,serif; font-size:18px; font-weight:700; color:#f0ede6; }\n.app-dh-go { background:none; border:1px solid rgba(230,200,74,0.45); color:#e6c84a; border-radius:999px; padding:6px 14px; cursor:pointer; font:800 12.5px 'Plus Jakarta Sans',sans-serif; }\n.app-kv { display:flex; justify-content:space-between; align-items:baseline; padding:7px 0; border-bottom:1px solid rgba(255,255,255,0.05); font:600 13.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.6); }\n.app-kv b { color:#f0ede6; font-weight:800; }\n.app-sub { margin:14px 0 4px; font:700 11px 'Plus Jakarta Sans',sans-serif; letter-spacing:.1em; text-transform:uppercase; color:rgba(240,237,230,0.4); }\n.app-pl { padding:9px 0 4px; }\n.app-pl-h { display:flex; justify-content:space-between; gap:10px; margin-bottom:6px; font:700 13.5px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }\n.app-pl-h b { font-size:12px; color:#e6c84a; font-weight:800; white-space:nowrap; }\n.app-lv3 { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }\n.app-lv3-h { display:flex; justify-content:space-between; margin-bottom:5px; font:700 11.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); }\n.app-lv3-h b { color:#e6c84a; }\n.app-empty { margin:10px 0 2px; font:500 12.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); }\n";
    document.head.appendChild(el);
  } catch (e) {}
  /* Clavier iOS : à sa fermeture, WKWebView laisse parfois la page décalée vers
     le haut et une bande vide (fond natif) reste en bas, impossible à enlever.
     On recale la page dès que plus aucun champ n'a le focus. */
  try {
    const hmUnshift = function () {
      setTimeout(function () {
        const a = document.activeElement;
        if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo(0, Math.min(window.scrollY, max));
      }, 80);
    };
    document.addEventListener('focusout', hmUnshift);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', hmUnshift);
  } catch (e) {}
}
const APP_GOLD = '#e6c84a';
const APP_F = 'Plus Jakarta Sans,sans-serif';

/* ═══ Invocations du Coran (09/12/2026, choix d'Ayoub) ═══
   Les vidéos « invocation » (Yûnus, Moussa, Ayyoub) sont celles qui
   marchent le mieux : 160 k vues sur TikTok, 50 k sur Instagram. La personne
   qui arrive de la vidéo doit retrouver exactement ce qu'elle vient
   d'entendre, et pouvoir l'apprendre. D'où /#invocations/<id>.
   - Seulement des invocations du Coran : arabe, translittération mot à mot
     et minutage audio viennent de quran.com (scripts/build-invocations.mjs).
     Aucun arabe écrit à la main.
   - Yûnus, Moussa et Ayyoub sont libres, sans compte. Les autres = Pro : on
     montre la situation et l'histoire, le texte reste flouté.
   - « Je la connais » demande un compte (progression enregistrée). */
const INV_N = 28; // nombre d'invocations dans invocations.json (25 jusqu'au 24/12/2026)
const INV_KEY = 'hm_inv_v1';
let invDataCache = null;
let invDataPromise = null;
function invLoadData() {
  if (invDataCache) return Promise.resolve(invDataCache);
  if (!invDataPromise) {
    invDataPromise = hmDataJson('invocations.json', function (d) { return !!(d && d.cats && d.items && d.items.length >= 25); })
      .then(function (d) { invDataCache = d; return d; })
      .catch(function (e) { invDataPromise = null; throw e; });
  }
  return invDataPromise;
}
function invLoad() {
  try { const o = JSON.parse(localStorage.getItem(INV_KEY) || '{}'); return { learned: o.learned || {} }; } catch (e) { return { learned: {} }; }
}
function invSave(st, user) {
  try { localStorage.setItem(INV_KEY, JSON.stringify(st)); } catch (e) {}
  if (user && window._db) {
    window._db.collection('users').doc(user.uid).set({ invocations: st }, { merge: true })
      .catch(function (e) { console.warn('[invocations] sauvegarde refusée:', e && e.code); });
  }
}
/* Guillemets et ponctuation double ne passent jamais seuls à la ligne. */
function hmTypo(s) { return String(s || '').replace(/« /g, '«\u00a0').replace(/ ([»:;!?])/g, '\u00a0$1'); }
function invLearnedCount() { return Object.keys(invLoad().learned).length; }

/* ═══ « Vu en vidéo » (25/12/2026) ═══
   Les vidéos amènent les gens, mais rien dans l'app ne parlait de la vidéo qu'on
   venait de voir : il fallait chercher son invocation. `video.json` donne les
   vidéos en ligne (date de sortie, invocation ou sourate) ; pendant trois jours,
   l'accueil et le tout premier écran y mènent droit. Ceux qui ouvrent une
   invocation prennent l'essai trois fois plus que les autres (11,9 % contre
   3,7 %, 10-23/12). `offert: true` ouvre l'invocation sans Pro pendant sa
   diffusion ; sans cette ligne, elle suit la règle habituelle. */
const HM_VIDEO_JOURS = 3;
let hmVidCache = null;
let hmVidPromise = null;
function hmVideosLoad() {
  if (!hmVidPromise) {
    hmVidPromise = hmDataJson('video.json', function (d) { return !!(d && Array.isArray(d.videos)); })
      .then(function (d) { hmVidCache = d.videos; return d.videos; })
      .catch(function () { hmVidPromise = null; return []; });
  }
  return hmVidPromise;
}
function hmVideosNow() {
  const now = Date.now();
  return (hmVidCache || []).filter(function (v) {
    const t = Date.parse(v.du);
    return t <= now && now < t + HM_VIDEO_JOURS * 86400000;
  }).sort(function (a, b) { return Date.parse(b.du) - Date.parse(a.du); });
}
function hmVideoOfferte(id) {
  return hmVideosNow().some(function (v) { return v.offert === true && v.type === 'invocation' && v.id === id; });
}
/* Vidéos du moment, prêtes à afficher : titre, phrase, page à ouvrir. Rien tant
   que tout n'est pas chargé : la carte arrive entière, elle ne grandit pas. */
function useVideos(max) {
  const [pret, setPret] = React.useState(function () {
    return !!hmVidCache && hmVideosNow().every(function (v) { return v.type === 'invocation' ? !!invDataCache : !!cmpDataCache; });
  });
  React.useEffect(function () {
    let on = true;
    hmVideosLoad().then(function () {
      const now = hmVideosNow();
      return Promise.all([
        now.some(function (v) { return v.type === 'invocation'; }) ? invLoadData().catch(function () {}) : null,
        now.some(function (v) { return v.type === 'sourate'; }) ? cmpLoadData().catch(function () {}) : null,
      ]);
    }).then(function () { if (on) setPret(true); });
    return function () { on = false; };
  }, []);
  if (!pret) return [];
  return hmVideosNow().map(function (v) {
    if (v.type === 'invocation') {
      const it = invDataCache && invDataCache.items.find(function (x) { return x.id === v.id; });
      return it ? { id: v.id, t: it.title, s: it.sit, page: 'invocations/' + it.id, pro: !it.free && !hmVideoOfferte(it.id) } : null;
    }
    const s = cmpDataCache && cmpDataCache.surahs.find(function (x) { return x.id === v.id; });
    return s ? { id: v.id, t: s.name, s: s.free ? 'La sourate de la vidéo, mot à mot' : 'La sourate de la vidéo, 1er verset offert', page: 'comprendre/' + s.id, pro: false } : null;
  }).filter(Boolean).slice(0, max);
}
function AppVideo({ isPro, onOpen }) {
  const list = useVideos(2);
  const seen = list.length > 0;
  React.useEffect(function () { if (seen) hmFunnel('video', 'vue'); }, [seen]);
  if (!seen) return null;
  return (
    <section className="ah-card ah-vid">
      <div className="ah-h"><span className="ah-h-t">Vu en vidéo</span><span className="ah-h-k">Retrouve-la ici</span></div>
      {list.map(function (v) {
        return (
          <button key={v.id} className="ah-prg-n" onClick={function () { hmFunnel('video', 'clic-' + v.id); onOpen(v.page); }}>
            <span className="ah-row-x"><b translate="no">{v.t}{v.pro && !isPro && <em className="ah-vid-pro">Pro</em>}</b><i>{v.s}</i></span>
            <span className="ah-q-go">Voir ›</span>
          </button>
        );
      })}
    </section>
  );
}

/* Lecture d'une invocation : seuls les mots de l'invocation, pris dans le
   verset récité par Alafasy (début et fin au mot près). `onWord` reçoit
   l'index du mot en cours pour le surligner. */
function useInvAudio(item, onWord) {
  const ref = React.useRef(null);
  const st = React.useRef({ seg: 0, left: 0, on: false });
  const [playing, setPlaying] = React.useState(false);
  const wordCb = React.useRef(onWord);
  wordCb.current = onWord;
  React.useEffect(function () {
    const a = typeof Audio !== 'undefined' ? new Audio() : null;
    ref.current = a;
    if (!a) return;
    a.preload = 'auto';
    function onMeta() {
      const s = item.audio[st.current.seg];
      if (s && Math.abs(a.currentTime * 1000 - s.a) > 300) { try { a.currentTime = s.a / 1000; } catch (e) {} }
    }
    function onTime() {
      if (!st.current.on) return;
      const i = st.current.seg;
      const s = item.audio[i];
      const ms = a.currentTime * 1000;
      let w = -1;
      item.words.forEach(function (x, k) { if (x.v === i && x.t && ms >= x.t[0] - 60 && ms < x.t[1]) w = k; });
      if (w >= 0) wordCb.current(w);
      if (ms >= s.b + 120) next();
    }
    function next() {
      if (st.current.seg + 1 < item.audio.length) { st.current.seg += 1; start(); return; }
      if (st.current.left > 1) { st.current.left -= 1; st.current.seg = 0; setTimeout(function () { if (st.current.on) start(); }, 900); try { a.pause(); } catch (e) {} return; }
      stop();
    }
    function onEnd() { if (st.current.on) next(); }
    a.addEventListener('loadedmetadata', onMeta);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnd);
    st.current.start = start;
    function start() {
      const s = item.audio[st.current.seg];
      const src = s.url + '#t=' + Math.max(0, s.a / 1000 - 0.05).toFixed(2);
      try {
        if (a.src.split('#')[0] !== s.url) a.src = src; else a.currentTime = Math.max(0, s.a / 1000 - 0.05);
        const p = a.play(); if (p && p.catch) p.catch(function () { stop(); });
      } catch (e) { stop(); }
    }
    return function () {
      st.current.on = false;
      a.removeEventListener('loadedmetadata', onMeta);
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('ended', onEnd);
      try { a.pause(); a.src = ''; } catch (e) {}
    };
  }, [item]);
  function stop() {
    st.current.on = false;
    setPlaying(false);
    wordCb.current(-1);
    if (ref.current) { try { ref.current.pause(); } catch (e) {} }
  }
  function play(times) {
    if (!ref.current) return;
    if (st.current.on) { stop(); return; }
    st.current.on = true; st.current.seg = 0; st.current.left = times || 1;
    setPlaying(true);
    st.current.start();
  }
  return { playing: playing, play: play, stop: stop };
}

function InvocationsPage({ navigate, invId }) {
  const { user, isPro, openAuth, proReady } = useAuth();
  const [data, setData] = React.useState(invDataCache);
  const [err, setErr] = React.useState(false);
  const [st, setSt] = React.useState(invLoad);
  const [gate, setGate] = React.useState(false);
  React.useEffect(function () {
    let off = false;
    // Avec les vidéos du moment : elles disent si l'invocation est offerte en ce moment.
    Promise.all([invLoadData(), hmVideosLoad()]).then(function (r) { if (!off) setData(r[0]); }).catch(function () { if (!off) setErr(true); });
    return function () { off = true; };
  }, []);
  React.useEffect(function () { hmFunnel('vue', invId ? 'inv-' + invId : 'invocations'); }, [invId]);
  // Synchro compte : les invocations apprises suivent la personne d'un appareil à l'autre.
  React.useEffect(function () {
    if (!user || !window._db) return;
    let off = false;
    window._db.collection('users').doc(user.uid).get().then(function (doc) {
      if (off || !doc.exists) return;
      const remote = doc.data().invocations;
      if (!remote || !remote.learned) return;
      setSt(function (local) {
        const merged = { learned: Object.assign({}, remote.learned, local.learned) };
        try { localStorage.setItem(INV_KEY, JSON.stringify(merged)); } catch (e) {}
        return merged;
      });
    }).catch(function () {});
    return function () { off = true; };
  }, [user]);

  /* « Je la connais » sans compte : l'inscription s'ouvre, puis l'invocation est
     notée toute seule. Et comme après une leçon, la réussite ouvre l'offre si
     elle est due (hmOfferDue) : les gens qui ouvrent une invocation prennent
     l'essai trois fois plus que les autres (11,9 % contre 3,7 %, 10-23/12). */
  const wantLearn = React.useRef('');
  const [offer, setOffer] = React.useState(false);
  React.useEffect(function () {
    if (!user || !wantLearn.current) return;
    const id = wantLearn.current; wantLearn.current = '';
    setLearned(id, true);
  }, [user]);
  React.useEffect(function () {
    if (!offer || !proReady) return;
    if (isPro || !hmOfferDue()) { setOffer(false); return; }
    const t = setTimeout(function () { setOffer(false); hmFunnel('vue', 'auto-invocation'); setGate('auto-invocation'); }, 1500);
    return function () { clearTimeout(t); };
  }, [offer, proReady, isPro]);
  function setLearned(id, on) {
    if (!user) { wantLearn.current = id; openAuth('signup'); return; }
    const next = { learned: Object.assign({}, st.learned) };
    if (on) next.learned[id] = Date.now(); else delete next.learned[id];
    setSt(next);
    invSave(next, user);
    if (!on) return;
    hmFunnel('inv_appris', id);
    hmReussite();
    if (hmNoteDue(isPro)) hmNoteAsk(1500); else setOffer(true);
  }

  const shell = function (children) {
    return (
      <div style={{ minHeight: '100vh', background: HM_APPUI ? 'transparent' : 'radial-gradient(ellipse at 50% 0%, #0a1f12 0%, #050f09 45%, #03070a 100%)', fontFamily: "'Plus Jakarta Sans',sans-serif", paddingBottom: 70, color: '#f0ede6' }}>
        <Navbar navigate={navigate} />
        {children}
        {gate && <ProGateModal reason="invocations" src={typeof gate === 'string' ? gate : null} navigate={navigate} onClose={function () { setGate(false); }} />}
      </div>
    );
  };

  if (err) {
    return shell(
      <div style={{ maxWidth: 460, margin: '0 auto', padding: HM_APPUI ? '40px 24px 0' : '140px 24px 0', textAlign: 'center' }}>
        <h2 style={{ fontFamily: 'Cinzel,serif', fontSize: 22, margin: '0 0 10px' }}>Contenu indisponible</h2>
        <p style={{ fontSize: 14, color: 'rgba(240,237,230,0.55)', lineHeight: 1.7, marginBottom: 22 }}>Les invocations n'ont pas pu être chargées. Vérifie ta connexion et réessaie.</p>
        <button onClick={function () { setErr(false); invLoadData().then(setData).catch(function () { setErr(true); }); }} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '13px 28px', borderRadius: 12, fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>Réessayer</button>
      </div>
    );
  }
  if (!data) {
    return shell(
      <div style={{ padding: HM_APPUI ? '80px 0 0' : '160px 0 0', textAlign: 'center' }}>
        <div style={{ width: 40, height: 40, border: '3px solid rgba(200,167,39,0.2)', borderTopColor: '#c8a727', borderRadius: '50%', margin: '0 auto 16px', animation: 'spin 0.8s linear infinite' }} />
      </div>
    );
  }

  const items = data.items;
  const item = invId ? items.find(function (x) { return x.id === invId; }) : null;
  if (item) {
    const locked = !item.free && !isPro && !hmVideoOfferte(item.id);
    const idx = items.indexOf(item);
    const nextItem = items.slice(idx + 1).concat(items.slice(0, idx)).find(function (x) { return x.free || isPro; }) || null;
    return shell(
      <InvDetail key={item.id} item={item} locked={locked} learned={!!st.learned[item.id]} guest={!user}
        onLearned={function (on) { setLearned(item.id, on); }}
        onPro={function () { hmFunnelLast = 'inv-' + item.id; setGate(true); }}
        onBack={function () { navigate('invocations'); }}
        onNext={nextItem && nextItem.id !== item.id ? function () { navigate('invocations/' + nextItem.id); } : null}
        nextTitle={nextItem ? nextItem.title : ''} />
    );
  }
  return shell(
    <InvHub data={data} st={st} isPro={isPro}
      onOpen={function (it) { if (window.HMNative) window.HMNative.tap(); navigate('invocations/' + it.id); }}
      onPro={function () { hmFunnelLast = 'invocations'; setGate(true); }}
      onBack={function () { navigate('home'); }} />
  );
}

function InvHub({ data, st, isPro, onOpen, onPro, onBack }) {
  useStoreTick();
  const GOLD = '#e6c84a';
  const items = data.items;
  const free = items.filter(function (x) { return x.free; });
  const nLearned = items.filter(function (x) { return st.learned[x.id]; }).length;
  function card(it, big) {
    const locked = !it.free && !isPro && !hmVideoOfferte(it.id);
    const done = !!st.learned[it.id];
    return (
      <button key={it.id} onClick={function () { onOpen(it); }}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 13, textAlign: 'left', padding: big ? '15px 16px' : '13px 15px', borderRadius: 16, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 9,
          background: big ? 'linear-gradient(135deg,rgba(230,200,74,0.16),rgba(230,200,74,0.04))' : 'rgba(255,255,255,0.035)',
          border: '1px solid ' + (done ? 'rgba(74,222,128,0.4)' : big ? 'rgba(230,200,74,0.45)' : 'rgba(255,255,255,0.09)') }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: locked ? 'rgba(240,237,230,0.45)' : GOLD, marginBottom: 2 }}>{it.sit}</span>
          <span style={{ display: 'block', fontSize: big ? 16 : 15, fontWeight: 800, color: '#f0ede6', lineHeight: 1.3 }} translate="no">{it.title}</span>
          <span style={{ display: 'block', fontSize: 11.5, color: 'rgba(240,237,230,0.42)', marginTop: 2 }} translate="no">{it.ref}</span>
        </span>
        {done ? <span style={{ fontSize: 12, fontWeight: 800, color: '#4ade80', flexShrink: 0 }}>✓ Apprise</span>
          : locked ? <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', padding: '4px 9px', borderRadius: 999, flexShrink: 0 }}>🔒 Pro</span>
          : <span style={{ fontSize: 20, color: GOLD, flexShrink: 0 }}>›</span>}
      </button>
    );
  }
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: HM_APPUI ? '6px 20px 0' : '90px 20px 0' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(240,237,230,0.5)', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 18 }}>← Accueil</button>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <p style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, marginBottom: 12 }}>◆ Invocations du Coran</p>
        <h1 style={{ fontFamily: 'Cinzel,serif', fontWeight: 700, fontSize: 'clamp(26px,6vw,40px)', color: '#f0ede6', lineHeight: 1.15, margin: '0 0 12px' }}>
          Les mots des prophètes,<br /><span style={{ color: GOLD }}>pour chaque moment.</span>
        </h1>
        <p style={{ fontSize: 14.5, color: 'rgba(240,237,230,0.58)', lineHeight: 1.65, maxWidth: 470, margin: '0 auto' }}>
          {items.length} invocations tirées du Coran, avec leur histoire, la récitation mot à mot et la phonétique pour les apprendre par cœur.
        </p>
        {nLearned > 0 && <p style={{ fontSize: 13, fontWeight: 800, color: '#4ade80', margin: '12px 0 0' }}>{nLearned} / {items.length} apprises</p>}
      </div>

      <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(240,237,230,0.5)', margin: '0 2px 9px' }}>{isPro ? 'Les plus demandées' : 'Commence par celles-ci · gratuites'}</p>
      {free.map(function (it) { return card(it, true); })}

      {!isPro && (
        <button onClick={onPro} style={{ width: '100%', margin: '10px 0 6px', padding: '15px 16px', borderRadius: 16, border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', background: 'linear-gradient(135deg,#a8801a,#6d4f08)', boxShadow: '0 8px 26px rgba(168,128,26,0.3)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 15.5, fontWeight: 900, color: '#fff' }}>Les {items.length} invocations avec Pro</span>
            <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'rgba(255,255,255,0.88)' }}>Une pour chaque moment de ta vie · <span style={{ whiteSpace: 'nowrap' }}>{hmOfferLine()}</span></span>
          </span>
          <span style={{ fontSize: 20, fontWeight: 900, color: '#fff' }}>→</span>
        </button>
      )}

      {data.cats.map(function (c) {
        const list = items.filter(function (x) { return x.cat === c[0] && !x.free; });
        if (!list.length) return null;
        return (
          <div key={c[0]} style={{ marginTop: 22 }}>
            <h2 style={{ fontFamily: 'Cinzel,serif', fontSize: 17, fontWeight: 700, color: '#f0ede6', margin: '0 2px 10px' }}>{c[1]}</h2>
            {list.map(function (it) { return card(it, false); })}
          </div>
        );
      })}
    </div>
  );
}

const INV_LEVELS = [['Lire', 0], ['Moitié cachée', 1], ['Tout caché', 2]];
function InvDetail({ item, locked, learned, guest, onLearned, onPro, onBack, onNext, nextTitle }) {
  useStoreTick();
  const GOLD = '#e6c84a';
  const [cur, setCur] = React.useState(-1);
  const [level, setLevel] = React.useState(0);
  const [shown, setShown] = React.useState({});
  const [reps, setReps] = React.useState(1);
  const audio = useInvAudio(item, setCur);
  React.useEffect(function () { setShown({}); }, [level]);
  const hidden = function (i) { return !locked && !shown[i] && (level === 2 || (level === 1 && i % 2 === 1)); };
  const reveal = function (i) { if (hidden(i)) setShown(function (s) { const n = Object.assign({}, s); n[i] = 1; return n; }); };
  const blur = locked ? { filter: 'blur(7px)', userSelect: 'none', pointerEvents: 'none' } : null;
  function wordStyle(i, base) {
    const on = cur === i;
    const h = hidden(i);
    return Object.assign({}, base, {
      cursor: h ? 'pointer' : 'default', borderRadius: 7, padding: '0 3px', transition: 'color .15s, background .15s',
      color: h ? 'transparent' : on ? GOLD : base.color,
      background: h ? 'rgba(230,200,74,0.14)' : on ? 'rgba(230,200,74,0.12)' : 'transparent',
    });
  }
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: HM_APPUI ? '6px 20px 0' : '90px 20px 0' }}>
      <button onClick={function () { audio.stop(); onBack(); }} style={{ background: 'none', border: 'none', color: 'rgba(240,237,230,0.5)', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 16 }}>← Invocations</button>

      <p style={{ fontSize: 12.5, fontWeight: 800, color: GOLD, margin: '0 0 6px' }}>{item.sit}</p>
      <h1 style={{ fontFamily: 'Cinzel,serif', fontWeight: 700, fontSize: 'clamp(24px,5.5vw,34px)', color: '#f0ede6', lineHeight: 1.2, margin: '0 0 14px' }} translate="no">{item.title}</h1>
      <p style={{ fontSize: 14.5, color: 'rgba(240,237,230,0.68)', lineHeight: 1.7, margin: '0 0 20px', padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,0.03)', borderLeft: '3px solid rgba(230,200,74,0.5)' }}>{hmTypo(item.story)}</p>

      <div style={{ position: 'relative', borderRadius: 20, border: '1px solid rgba(230,200,74,0.3)', background: 'linear-gradient(160deg,rgba(230,200,74,0.08),rgba(255,255,255,0.02))', padding: '22px 18px 18px', marginBottom: 14 }}>
        <div style={blur || undefined}>
          <p dir="rtl" lang="ar" translate="no" style={{ fontFamily: 'Amiri,Georgia,serif', fontSize: 'clamp(25px,6.4vw,33px)', lineHeight: 2.05, color: '#f7eecb', textAlign: 'center', margin: '0 0 14px' }}>
            {item.words.map(function (w, i) {
              return <React.Fragment key={i}><span onClick={function () { reveal(i); }} style={wordStyle(i, { color: '#f7eecb' })}>{w.ar}</span>{' '}</React.Fragment>;
            })}
          </p>
          <p translate="no" style={{ fontSize: 15.5, lineHeight: 1.85, color: 'rgba(240,237,230,0.85)', textAlign: 'center', fontStyle: 'italic', margin: '0 0 14px' }}>
            {item.words.map(function (w, i) {
              return <React.Fragment key={i}><span onClick={function () { reveal(i); }} style={wordStyle(i, { color: 'rgba(240,237,230,0.85)' })}>{w.ph}</span>{' '}</React.Fragment>;
            })}
          </p>
          <p style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 18, lineHeight: 1.5, color: '#f0ede6', textAlign: 'center', margin: '0 0 6px' }}>{hmTypo('« ' + item.fr + ' »')}</p>
        </div>
        <p style={{ fontSize: 11.5, color: 'rgba(240,237,230,0.45)', textAlign: 'center', margin: 0 }} translate="no">{item.ref}{item.who ? ' · ' + item.who : ''}</p>

        {locked && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, textAlign: 'center', background: 'rgba(5,15,9,0.35)', borderRadius: 20 }}>
            <p style={{ fontSize: 15, fontWeight: 800, color: '#f0ede6', margin: '0 0 12px', lineHeight: 1.45 }}>Cette invocation fait partie de Pro</p>
            <button onClick={onPro} style={{ background: 'linear-gradient(135deg,#a8801a,#6d4f08)', border: 'none', color: '#fff', padding: '13px 22px', borderRadius: 12, fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 8px 24px rgba(168,128,26,0.35)' }}>Débloquer les {INV_N} invocations</button>
            <p style={{ fontSize: 12.5, fontWeight: 700, color: GOLD, margin: '10px 0 0' }}>{hmOfferLine()}</p>
          </div>
        )}
      </div>

      {!locked && (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button onClick={function () { audio.play(reps); }} style={{ flex: 1, background: audio.playing ? 'rgba(230,200,74,0.15)' : 'linear-gradient(135deg,#a8801a,#6d4f08)', border: audio.playing ? '1px solid rgba(230,200,74,0.5)' : 'none', color: '#fff', padding: '14px', borderRadius: 14, fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
              {audio.playing ? '■ Arrêter' : '▶ Écouter'}
            </button>
            <button onClick={function () { setReps(function (r) { return r === 1 ? 3 : r === 3 ? 10 : 1; }); }} aria-label="Nombre de répétitions"
              style={{ width: 96, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)', color: reps > 1 ? GOLD : 'rgba(240,237,230,0.7)', borderRadius: 14, fontSize: 13.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
              {reps === 1 ? '1 fois' : '× ' + reps}
            </button>
          </div>

          <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(240,237,230,0.5)', margin: '18px 2px 8px' }}>Apprendre par cœur</p>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            {INV_LEVELS.map(function (l) {
              const on = level === l[1];
              return <button key={l[1]} onClick={function () { setLevel(l[1]); }} style={{ flex: 1, padding: '10px 6px', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 800, color: on ? '#fff' : 'rgba(240,237,230,0.65)', background: on ? 'rgba(230,200,74,0.22)' : 'rgba(255,255,255,0.035)', border: '1px solid ' + (on ? 'rgba(230,200,74,0.6)' : 'rgba(255,255,255,0.1)') }}>{l[0]}</button>;
            })}
          </div>
          <p style={{ fontSize: 12.5, color: 'rgba(240,237,230,0.5)', lineHeight: 1.55, margin: '0 2px 18px' }}>
            {level === 0 ? 'Écoute plusieurs fois en suivant les mots qui s’allument, puis cache-les.' : 'Récite les mots cachés, puis touche-les pour vérifier.'}
          </p>

          <button onClick={function () { onLearned(!learned); }} style={{ width: '100%', padding: '15px', borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 800, marginBottom: 10,
            color: learned ? '#4ade80' : '#f0ede6', background: learned ? 'rgba(74,222,128,0.1)' : 'rgba(255,255,255,0.05)', border: '1px solid ' + (learned ? 'rgba(74,222,128,0.45)' : 'rgba(255,255,255,0.16)') }}>
            {learned ? '✓ Tu la connais par cœur' : guest ? 'Je la connais · crée ton compte pour l’enregistrer' : 'Je la connais par cœur'}
          </button>
        </>
      )}

      {onNext && (
        <button onClick={function () { audio.stop(); onNext(); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', padding: '13px 15px', borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', background: 'none', border: '1px solid rgba(230,200,74,0.3)', marginTop: 4 }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 11, color: 'rgba(240,237,230,0.45)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800 }}>Invocation suivante</span>
            <span style={{ display: 'block', fontSize: 14.5, fontWeight: 800, color: '#f0ede6' }} translate="no">{nextTitle}</span>
          </span>
          <span style={{ fontSize: 20, color: GOLD }}>›</span>
        </button>
      )}
    </div>
  );
}

function AppIcon({ id, size }) {
  const sz = size || 22;
  const c = { width: sz, height: sz, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (id === 'home') return <svg {...c}><path d="M12 3a6.5 6.5 0 1 0 8.5 8.5A7.5 7.5 0 1 1 12 3z" /><path d="M17 4.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" /></svg>;
  if (id === 'comprendre') return <svg {...c}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></svg>;
  if (id === 'blind-test') return <svg {...c}><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></svg>;
  if (id === 'quiz') return <svg {...c}><circle cx="12" cy="12" r="9.5" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" /><circle cx="12" cy="17.2" r=".6" fill="currentColor" /></svg>;
  if (id === 'profile') return <svg {...c}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
  if (id === 'bell') return <svg {...c}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" /></svg>;
  if (id === 'mosque') return <svg {...c}><path d="M12 3c2.5 2 4.5 3.5 4.5 6H7.5C7.5 6.5 9.5 5 12 3z" /><path d="M5 21V12h14v9M3 21h18M10 21v-4a2 2 0 0 1 4 0v4" /></svg>;
  if (id === 'hands') return <svg {...c}><path d="M8.5 21v-3.2L5.2 13.4a2.2 2.2 0 0 1-.4-1.3V6.5a1.5 1.5 0 0 1 3 0v4" /><path d="M7.8 10.5l2.4 2.7c.5.6.8 1.3.8 2.1V21" /><path d="M15.5 21v-3.2l3.3-4.4c.3-.4.4-.8.4-1.3V6.5a1.5 1.5 0 0 0-3 0v4" /><path d="M16.2 10.5l-2.4 2.7c-.5.6-.8 1.3-.8 2.1V21" /></svg>;
  if (id === 'share') return <svg {...c}><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" /><path d="M12 15V3" /><path d="M7 8l5-5 5 5" /></svg>;
  return null;
}

function AppTabBar({ page, navigate }) {
  const { user, openAuth } = useAuth();
  const tabs = [
    { id: 'home', label: "Aujourd'hui" },
    { id: 'comprendre', label: 'Comprendre' },
    { id: 'blind-test', label: 'Blind Test' },
    { id: 'quiz', label: 'Quiz' },
    { id: 'profile', label: 'Profil' },
  ];
  const cur = page.indexOf('quiz') === 0 ? 'quiz' : page;
  return (
    <nav className="app-tabbar" aria-label="Navigation">
      {tabs.map(function (t) {
        const on = cur === t.id;
        return (
          <button key={t.id} className={'app-tab' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined}
            onClick={function () {
              if (window.HMNative) window.HMNative.tap();
              if (t.id === 'profile' && !user) { openAuth('login'); return; }
              navigate(t.id);
            }}>
            <AppIcon id={t.id} size={23} />
            <span>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

/* Drapeau : « Aujourd'hui » demande à Comprendre d'ouvrir le verset du jour
   dès que le corpus est chargé, au lieu d'atterrir sur le menu. */
let hmWantDaily = false;
/* Même principe pour une sourate : la première leçon (Al-Fâtiha) depuis
   « Aujourd'hui », ou juste après une inscription. */
let hmWantOpen = null; // { surah: 1 } ou { id: 'falaq' }
/* Une notification mène à une sourate précise : « comprendre/falaq ». */
function hmRoute(h) {
  const m = /^comprendre\/([a-z]+)$/.exec(h || '');
  if (m) { hmWantOpen = { id: m[1] }; return 'comprendre'; }
  return h || 'home';
}

/* Essai sans compte dans l'app (24/11/2026, choix d'Ayoub). Apple refuse
   qu'un compte soit exigé avant d'avoir pu essayer (règle 5.1.1 v) ; Ayoub ne
   veut pas qu'on puisse tout faire sans compte. Donc UN essai par activité et
   par téléphone, une fois pour toutes (pas chaque jour) : 1 manche de Blind
   Test, 1 question de quiz, la leçon 1 d'Al-Fâtiha, le Test Fâtiha. Depuis la
   1.0.4, la leçon 1 se joue jusqu'au bout sans compte : l'essai est pris quand
   elle est FINIE, et ses mots passent sur le compte à l'inscription
   (hmPullProgress). `hmTrialLive` laisse finir l'essai en cours : on ne ferme
   la porte qu'en revenant sur l'activité. */
const HM_APP_TRIAL_KEY = 'hm_app_trial_v1';
let hmTrialLive = '';
function hmAppTrialKind(page) {
  if (page === 'blind-test') return 'bt';
  if (page === 'quiz' || page.indexOf('quiz-') === 0) return 'quiz';
  if (page === 'comprendre') return 'cmp';
  if (page === 'test') return 'test';
  return '';
}
function hmAppTrialUsed(kind) {
  if (kind === 'cmp') return (cmpLoad().plays || 0) > 0;
  try { return !!JSON.parse(localStorage.getItem(HM_APP_TRIAL_KEY) || '{}')[kind]; } catch (e) { return false; }
}
function hmAppTrialTake(kind) {
  if (!HM_NATIVE) return;
  try { const o = JSON.parse(localStorage.getItem(HM_APP_TRIAL_KEY) || '{}'); o[kind] = 1; localStorage.setItem(HM_APP_TRIAL_KEY, JSON.stringify(o)); } catch (e) {}
  hmTrialLive = kind;
}

/* ═══ App : Blind Test, Quiz et Profil au style de « Comprendre » ═══
   24/11/2026, choix d'Ayoub : dans l'app, la page Comprendre (fond vert
   profond, titres Cinzel, progression en anneau, lignes à pastille dorée)
   donne le ton ; Blind Test, Quiz et Profil la reprennent. Plus d'en-tête de
   site, seulement « ← Accueil » en haut à gauche. Le site ne change pas. */
function AppBack({ onClick, label }) {
  return <button onClick={onClick} className="app-back">← {label || 'Accueil'}</button>;
}
function AppHead({ eyebrow, title, gold, sub }) {
  return (
    <div className="app-ph">
      <p className="app-ph-eye">◆ {eyebrow}</p>
      <h1 className="app-ph-t">{title}<br /><span>{gold}</span></h1>
      {sub && <p className="app-ph-sub">{sub}</p>}
    </div>
  );
}
/* Tableau de progression : anneau + niveau + 3 chiffres, comme dans Comprendre. */
function AppPanel({ pct, ringTop, ringSub, line, bar, stats }) {
  return (
    <div className="app-panel">
      <CmpRing pct={pct} size={96} stroke={9} color="#e6c84a">
        <span style={{ fontSize: 25, fontWeight: 900, color: '#e6c84a', lineHeight: 1 }}>{ringTop}</span>
        <span style={{ fontSize: 9, color: 'rgba(240,237,230,0.5)', marginTop: 3, textAlign: 'center', lineHeight: 1.15 }}>{ringSub}</span>
      </CmpRing>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="app-panel-k">{line}</div>
        {bar != null && <div className="app-bar" style={{ height: 7, marginBottom: 4 }}><i style={{ width: Math.max(0, Math.min(100, bar)) + '%' }} /></div>}
        <div className="app-panel-stats">
          {stats.map(function (s, i) {
            return <div key={i}><b style={s.color ? { color: s.color } : null}>{s.v}</b><span>{s.k}</span></div>;
          })}
        </div>
      </div>
    </div>
  );
}
function appReadScore(key) {
  try { const s = localStorage.getItem(key); if (!s) return null; const p = JSON.parse(s); p.correct = Math.min(p.correct, p.total); return p; } catch (e) { return null; }
}
const APP_BT_LEVELS = [
  { id: 'debutant', label: 'Débutant', desc: 'Sourates courtes du Juz ‘Amma' },
  { id: 'amateur', label: 'Amateur', desc: 'Sourates moyennes' },
  { id: 'avance', label: 'Avancé', desc: 'Tout le Coran' },
];
function appBtScores() {
  return APP_BT_LEVELS.map(function (lv) { return Object.assign({}, lv, { score: appReadScore('blindtest_score_' + lv.id) }); });
}

/* Blind Test — écran d'accueil (avant la partie). */
function AppBlindIdle({ difficulty, setDifficulty, reciterId, setReciterId, onLaunch, isPro }) {
  const [openRec, setOpenRec] = React.useState(false);
  React.useEffect(function () { if (!difficulty) setDifficulty('debutant'); }, []);
  const lv = appBtScores();
  const done = lv.filter(function (l) { return l.score; });
  const best = done.reduce(function (m, l) { return Math.max(m, Math.round(l.score.correct / l.score.total * 100)); }, 0);
  const recs = [{ id: null, name: 'Aléatoire · un récitateur différent à chaque verset' }].concat(RECITERS.map(function (r) { return { id: r.id, name: r.name }; }));
  const cur = recs.find(function (r) { return r.id === reciterId; }) || recs[0];
  return (
    <div>
      <AppPanel pct={best} ringTop={best + '%'} ringSub={<>meilleure<br />partie</>}
        line={done.length ? <>Niveaux joués <b>{done.length}/3</b></> : <>Ta première partie t'attend</>}
        stats={lv.map(function (l) { return { v: l.score ? l.score.correct + '/' + l.score.total : '—', k: l.label }; })} />

      <p className="app-sec">Choisis ton niveau</p>
      {lv.map(function (l, i) {
        const on = difficulty === l.id;
        return (
          <button key={l.id} className={'app-row' + (on ? ' on' : '')} onClick={function () { setDifficulty(l.id); }}>
            <span className="app-row-n">{i + 1}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="app-row-t">{l.label}</span>
              <span className="app-row-d">{l.desc}{l.score ? ' · record ' + l.score.correct + '/' + l.score.total : ''}</span>
            </span>
            <span className="app-row-go">{on ? '✓' : '›'}</span>
          </button>
        );
      })}

      <button className="app-rec" onClick={function () { setOpenRec(function (v) { return !v; }); }} aria-expanded={openRec}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="app-rec-k">Récitateur</span>
          <span className="app-rec-v">{cur.id === null ? 'Aléatoire' : cur.name}</span>
        </span>
        <span style={{ color: '#e6c84a', fontSize: 13 }}>{openRec ? 'Fermer ▲' : 'Changer ▼'}</span>
      </button>
      {openRec && (
        <div className="app-rec-list">
          {recs.map(function (r) {
            const on = r.id === reciterId;
            return (
              <button key={r.id || 'rand'} className={'app-rec-i' + (on ? ' on' : '')} onClick={function () { setReciterId(r.id); setOpenRec(false); }}>
                <span style={{ width: 16, color: '#e6c84a', fontWeight: 900 }}>{on ? '✓' : ''}</span>{r.name}
              </button>
            );
          })}
        </div>
      )}

      <button className="app-cta" style={{ marginTop: 18 }} disabled={!difficulty} onClick={onLaunch}>▶ Lancer la partie</button>
      {!isPro && <p className="app-free">{HM_TASTE ? 'Gratuit : quelques manches pour goûter · illimité avec Pro' : 'Gratuit : 1 partie par jour · illimité avec Pro'}</p>}
    </div>
  );
}

/* Quiz — liste des catégories. */
function AppQuizHome({ cats, scores, onPick, isPro, user, openAuth, navigate }) {
  const keys = cats ? Object.keys(cats) : [];
  const all = [];
  keys.forEach(function (k) { ['debutant', 'amateur', 'avance'].forEach(function (lv) { const s = (scores[k] || {})[lv]; if (s) all.push(s); }); });
  const possible = keys.length * 3;
  const played = all.length;
  const avg = played ? Math.round(all.reduce(function (a, s) { return a + Math.min(s.correct, s.total) / s.total * 100; }, 0) / played) : 0;
  const pct = possible ? Math.round(played / possible * 100) : 0;
  return (
    <main className="app-page">
      <AppBack onClick={function () { navigate('home'); }} />
      <AppHead eyebrow="Quiz islamiques" title="Teste ce que" gold="tu sais." sub={(keys.length || 9) + ' catégories · 3 niveaux · 10 questions par partie'} />
      <AppPanel pct={pct} ringTop={pct + '%'} ringSub={<>des niveaux<br />joués</>}
        line={played ? <>Score moyen <b>{avg}%</b></> : <>Choisis une catégorie pour commencer</>}
        bar={avg}
        stats={[{ v: played + '/' + (possible || 27), k: 'niveaux' }, { v: avg + '%', k: 'score moyen' }, { v: all.reduce(function (a, s) { return a + Math.min(s.correct, s.total); }, 0), k: 'bonnes rép.' }]} />

      <p className="app-sec">Choisis une catégorie</p>
      {!cats ? <p className="app-free">Chargement…</p> : keys.map(function (k) {
        const cat = cats[k];
        const cs = scores[k] || {};
        const done = Object.values(cs).filter(Boolean);
        const a = done.length ? Math.round(done.reduce(function (x, s) { return x + Math.min(s.correct, s.total) / s.total * 100; }, 0) / done.length) : null;
        return (
          <button key={k} className="app-row" onClick={function () { onPick(k, cat); }}>
            <span className="app-row-n soft">{cat.icon}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="app-row-t">{cat.title}</span>
              <span className="app-row-d">{done.length ? done.length + '/3 niveaux · moyenne ' + a + '%' : '3 niveaux · 10 questions'}</span>
            </span>
            <span className="app-row-go">›</span>
          </button>
        );
      })}
      {!isPro && <p className="app-free">{HM_TASTE ? 'Gratuit : quelques manches pour goûter · illimité avec Pro' : 'Gratuit : 1 partie par jour · illimité avec Pro'}</p>}
      {!user && <p className="app-free"><button className="app-inline" onClick={function () { openAuth('signup'); }}>Crée ton compte gratuit</button> pour garder tes scores.</p>}
    </main>
  );
}

/* ═══ Progression liée au compte (app) ═══
   24/11/2026, choix d'Ayoub : dans l'app, sans compte on ne joue pas et on ne
   voit aucune progression. Les scores Quiz et Blind Test, qui ne vivaient que
   dans le navigateur, suivent désormais le compte (users/{uid}.scores) ; à la
   déconnexion l'appareil est vidé, à la connexion il est rechargé. Sans ça, la
   progression d'un compte restait visible après déconnexion et se mélangeait
   au compte suivant. */
const HM_PROGRESS_KEYS = /^(quiz_score_|quiz_seen_|blindtest_score_)/;
function hmSyncScore(key, obj) {
  try {
    const u = window._auth && window._auth.currentUser;
    if (!u || !window._db) return;
    const f = {}; f[key] = obj;
    window._db.collection('users').doc(u.uid).set({ scores: f }, { merge: true }).catch(function () {});
  } catch (e) {}
}
function hmWipeLocalProgress() {
  try {
    localStorage.removeItem(CMP_KEY);
    localStorage.removeItem('hm_played_v1');
    Object.keys(localStorage).forEach(function (k) { if (HM_PROGRESS_KEYS.test(k)) localStorage.removeItem(k); });
  } catch (e) {}
  try { window.dispatchEvent(new Event('hm-resume')); } catch (e) {}
}
function hmPullProgress(uid) {
  if (!window._db) return;
  window._db.collection('users').doc(uid).get().then(function (doc) {
    const d = doc.exists ? doc.data() : {};
    const local = cmpLoad();
    const all = d.comprendre ? cmpMerge(local, d.comprendre) : local;
    if (d.comprendre) cmpSave(all);
    /* La leçon jouée sans compte (1.0.4) rejoint le compte tout de suite, pas à la
       leçon suivante. */
    if ((local.plays || 0) > 0 && cmpLearnedCount(all.words) > cmpLearnedCount((d.comprendre || {}).words)) {
      doc.ref.set({ comprendre: all, comprendreUpdatedAt: Date.now() }, { merge: true }).catch(function () {});
    }
    const remote = d.scores || {};
    Object.keys(remote).forEach(function (k) {
      if (!/^(quiz_score_|blindtest_score_)/.test(k)) return;
      const r = remote[k], l = appReadScore(k);
      if (r && r.total && (!l || r.correct > l.correct)) { try { localStorage.setItem(k, JSON.stringify({ correct: r.correct, total: r.total })); } catch (e) {} }
    });
    const up = {};
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (!/^(quiz_score_|blindtest_score_)/.test(k)) return;
        const l = appReadScore(k), r = remote[k];
        if (l && (!r || l.correct > r.correct)) up[k] = l;
      });
    } catch (e) {}
    if (Object.keys(up).length) doc.ref.set({ scores: up }, { merge: true }).catch(function () {});
    try { window.dispatchEvent(new Event('hm-resume')); } catch (e) {}
  }).catch(function () {});
}

/* Écran affiché à la place d'une activité quand on n'est pas connecté. */
function AppGate({ page, navigate }) {
  const { openAuth } = useAuth();
  const words = page === 'comprendre' ? cmpLearnedCount(cmpLoad().words) : 0;
  const what = page === 'blind-test' ? 'au Blind Test' : page.indexOf('quiz') === 0 ? 'aux quiz' : page === 'test' ? 'au test Al-Fâtiha' : page === 'profile' ? 'et voir ta progression' : 'à Comprendre le Coran';
  return (
    <main className="app-page" style={{ textAlign: 'center', paddingTop: 40 }}>
      <img src="/favicon-192.png" alt="" width="72" height="72" style={{ borderRadius: '50%', margin: '0 auto 18px', display: 'block' }} />
      <p className="app-ph-eye">◆ Compte gratuit</p>
      {page === 'profile'
        ? <h1 className="app-ph-t">Connecte-toi<br /><span>pour ta progression.</span></h1>
        : words ? <h1 className="app-ph-t">Tu comprends déjà<br /><span>{words} mot{words > 1 ? 's' : ''}.</span></h1>
        : <h1 className="app-ph-t">Tu as eu<br /><span>un aperçu.</span></h1>}
      <p className="app-ph-sub" style={{ marginBottom: 24 }}>{page === 'profile'
        ? <>Crée ton compte gratuit : il garde ta progression, ta série et tes scores, dans l'app comme sur le site.</>
        : words ? <>Crée ton compte gratuit pour les garder et ouvrir la leçon 2 d’Al-Fâtiha. Ça prend 10 secondes.</>
        : <>Pour continuer {what}, crée ton compte gratuit : il garde ta progression, ta série et tes scores. Ça prend 10 secondes.</>}</p>
      <button className="app-cta" onClick={function () { openAuth('signup'); }}>Créer mon compte gratuit</button>
      <button className="app-link" style={{ display: 'block', margin: '10px auto 0' }} onClick={function () { openAuth('login'); }}>J'ai déjà un compte</button>
      <button className="app-back" style={{ margin: '22px auto 0' }} onClick={function () { navigate('home'); }}>← Accueil</button>
    </main>
  );
}

/* Profil — identité, progression détaillée des activités, abonnement, réglages. */
/* Site en interface « app » : le rappel quotidien passe par l'e-mail
   (users/{uid}.rappel.on, envoyé par le cron vers 10 h), pas par une
   notification. `init` = la valeur lue au chargement : la carte reste à sa
   place quand on la bascule. */
function useWebRappel(user) {
  const [on, setOn] = React.useState(null);
  const [init, setInit] = React.useState(null);
  const uid = user && user.uid;
  React.useEffect(function () {
    if (!uid || !window._db) return;
    let alive = true;
    window._db.collection('users').doc(uid).get().then(function (d) {
      if (!alive) return;
      const v = !!(d.exists && d.data().rappel && d.data().rappel.on);
      setOn(v); setInit(v);
    }).catch(function () {});
    return function () { alive = false; };
  }, [uid]);
  function toggle() {
    if (!uid || !window._db) return;
    const next = !on;
    setOn(next);
    hmFunnel(next ? 'rappel_on' : 'rappel_off', 'app-web');
    window._db.collection('users').doc(uid).set({ rappel: { on: next, at: Date.now() } }, { merge: true })
      .catch(function (e) { console.warn('[rappel] refusé:', e && e.code); });
  }
  return [on, toggle, init];
}
function WebRappelCard({ on, onToggle, home }) {
  const t = on ? 'Rappel quotidien par e-mail' : 'Active ton rappel quotidien';
  const d = on ? 'Ton verset du jour chaque matin, sauf si tu l’as déjà fait.' : 'Ton verset du jour par e-mail chaque matin, pour ne pas casser ta série.';
  return (
    <section className={home ? 'ah-card ah-row' : 'app-card app-notif'}>
      <span className={home ? 'ah-ic' : 'app-act-ic'} style={home ? undefined : { color: '#e6c84a', borderColor: 'rgba(230,200,74,0.35)' }}><AppIcon id="bell" size={20} /></span>
      <div className={home ? 'ah-row-x' : undefined} style={home ? undefined : { flex: 1, minWidth: 0 }}>
        <div className={home ? 'ah-row-t' : undefined} style={home ? undefined : { fontSize: 14.5, fontWeight: 800, color: '#f0ede6' }}>{t}</div>
        <div className={home ? 'ah-row-d' : undefined} style={home ? undefined : { fontSize: 12, color: 'rgba(240,237,230,0.5)', marginTop: 2 }}>{d}</div>
      </div>
      <button role="switch" aria-checked={!!on} aria-label="Rappel quotidien par e-mail" className={'app-switch' + (on ? ' on' : '')} onClick={onToggle}><span /></button>
    </section>
  );
}
/* ═══ Avoir Héritage sur son téléphone, côté site (25/12/2026) ═══
   Deux spectateurs sur trois sont sur Android : beaucoup cherchent l'app sur le
   Play Store, ne la trouvent pas, et repartent. Le site s'installe comme une
   app (manifest.webmanifest : icône, plein écran). Sur iPhone, on envoie vers
   l'App Store, où l'essai se prend bien mieux que sur le site.
   Dans le navigateur de TikTok, d'Instagram ou de Facebook, l'installation est
   impossible (et la connexion Google bloquée) : on ouvre Chrome. */
const HM_ANDROID = (function () { try { return !HM_NATIVE && /Android/i.test(navigator.userAgent); } catch (e) { return false; } })();
const HM_IPHONE = (function () { try { return !HM_NATIVE && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)); } catch (e) { return false; } })();
/* Le portefeuille que CE téléphone sait ouvrir. Android lisait « Carte / Apple Pay »
   (73 % des visiteurs du site) ; Google Pay ne marche pas dans les navigateurs de
   TikTok et d'Instagram, on n'y promet donc que la carte. */
const HM_WALLET = HM_IPHONE ? 'Apple Pay' : HM_ANDROID && !hmInAppBrowser() ? 'Google Pay' : '';
const HM_INSTALLED = (function () { try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } })();
const HM_INST_KEY = 'hm_installe_v1';
function hmChromeUrl() {
  let src = 'inapp';
  try { const a = JSON.parse(localStorage.getItem('hm_attribution') || 'null'); if (a && a.utm_source) src = String(a.utm_source); } catch (e) {}
  const q = 'utm_source=' + encodeURIComponent(src) + '&utm_medium=inapp&utm_campaign=installe';
  return 'intent://heritage-musulman.com/?' + q + '#Intent;scheme=https;package=com.android.chrome;end';
}
function AppInstall() {
  const [evt, setEvt] = React.useState(window.hmInstallEvt || null);
  const [how, setHow] = React.useState('');
  const [hidden, setHidden] = React.useState(function () { const s = hmRead(HM_INST_KEY, null); return !!(s && s.until > Date.now()); });
  React.useEffect(function () {
    function on() { setEvt(window.hmInstallEvt || null); }
    function done() { hmFunnel('installe', 'ok'); setHidden(true); }
    window.addEventListener('hm-install', on);
    window.addEventListener('appinstalled', done);
    return function () { window.removeEventListener('hm-install', on); window.removeEventListener('appinstalled', done); };
  }, []);
  const show = !HM_NATIVE && !HM_INSTALLED && !hidden && (HM_ANDROID || HM_IPHONE);
  React.useEffect(function () { if (show) hmFunnel('installe', HM_IPHONE ? 'vue_ios' : 'vue'); }, [show]);
  if (!show) return null;
  const inApp = hmInAppBrowser();
  function later(e) {
    e.stopPropagation();
    try { localStorage.setItem(HM_INST_KEY, JSON.stringify({ until: Date.now() + 7 * 864e5 })); } catch (x) {}
    setHidden(true);
  }
  function go() {
    hmFunnel('installe', HM_IPHONE ? 'clic_ios' : inApp ? 'clic_chrome' : 'clic');
    if (HM_IPHONE) return;
    if (inApp) {
      /* Chrome s'ouvre dans la plupart des applis ; si la page est toujours là
         une seconde plus tard, on explique le geste. */
      setTimeout(function () { if (!document.hidden) setHow('Touche ⋮ (ou …) en haut à droite, puis « Ouvrir dans le navigateur ». Ensuite, reviens sur ce bouton.'); }, 1200);
      location.href = hmChromeUrl();
      return;
    }
    if (!evt) { setHow('Touche le menu ⋮ de ton navigateur, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».'); return; }
    evt.prompt();
    evt.userChoice.then(function (r) {
      window.hmInstallEvt = null; setEvt(null);
      if (r && r.outcome === 'accepted') setHidden(true); else hmFunnel('installe', 'refus');
    }).catch(function () {});
  }
  const btn = HM_IPHONE
    ? <a className="ah-act-go" style={{ textDecoration: 'none' }} href="https://apps.apple.com/app/apple-store/id6838236820?pt=129852937&ct=site&mt=8" onClick={go}>Ouvrir</a>
    : <button className="ah-act-go" style={{ border: 0, cursor: 'pointer' }} onClick={go}>{inApp ? 'Ouvrir' : 'Installer'}</button>;
  return (
    <section className="ah-card ah-inst">
      <div className="ah-row">
        <img src="/favicon-192.png" alt="" width="46" height="46" style={{ borderRadius: 12, flexShrink: 0 }} />
        <div className="ah-row-x">
          <div className="ah-row-t">{HM_IPHONE ? 'Héritage est sur l’App Store' : 'Installe Héritage sur ton téléphone'}</div>
          <div className="ah-row-d">{HM_IPHONE ? 'Avec ton rappel quotidien. Ta progression te suit.'
            : inApp ? 'Ouvre cette page dans Chrome, puis touche « Installer ».'
            : 'Une icône sur ton écran d’accueil, comme une app. Pas besoin du Play Store.'}</div>
        </div>
        {btn}
      </div>
      {how && <p className="ah-inst-h">{how}</p>}
      <button className="ah-inst-x" aria-label="Plus tard" onClick={later}>×</button>
    </section>
  );
}

/* Site en interface « app » : résilier l'abonnement carte depuis le profil
   (promis dans l'e-mail de fin d'essai : « Profil › Résilier l'abonnement »). */
function WebSubManage() {
  const { paidPro } = useAuth();
  const [state, setState] = React.useState('idle');
  const [msg, setMsg] = React.useState('');
  if (!paidPro) return null;
  async function cancel() {
    if (state === 'idle' || state === 'error') { setState('confirm'); return; }
    if (state !== 'confirm') return;
    setState('loading');
    try {
      const idToken = await window._auth.currentUser.getIdToken();
      const r = await fetch(HM_API + '/api/cancel-subscription', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + idToken }, body: '{}' });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      setMsg('✓ Accès conservé jusqu’au ' + d.endDate + (d.trial ? ' · essai résilié, rien ne sera prélevé' : ''));
      setState('done');
    } catch (e) { setMsg(e.message); setState('error'); }
  }
  if (state === 'done') return <p className="app-note" style={{ marginTop: 10, color: '#4ade80' }}>{msg}</p>;
  return (
    <div style={{ marginTop: 12 }}>
      {state === 'confirm' && <p className="app-note" style={{ margin: '0 0 8px' }}>Tu gardes l’accès jusqu’à la fin de la période (ou de l’essai), puis plus rien n’est prélevé.</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {state === 'confirm' && <button className="app-inline" onClick={function () { setState('idle'); }} style={{ color: 'rgba(240,237,230,0.6)' }}>Garder mon abonnement</button>}
        <button onClick={cancel} disabled={state === 'loading'} style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '8px 14px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
          {state === 'loading' ? 'Résiliation…' : state === 'confirm' ? 'Confirmer la résiliation' : 'Résilier l’abonnement'}
        </button>
      </div>
      {state === 'error' && <p className="app-note" style={{ marginTop: 8, color: '#f87171' }}>{msg}</p>}
    </div>
  );
}

function AppProfile({ navigate }) {
  const { user, isPro, logout, openAuth, openQuickCheckout } = useAuth();
  const [webOn, toggleWeb] = useWebRappel(HM_NATIVE ? null : user);
  const [data, setData] = React.useState(null);
  const [cats, setCats] = React.useState(null);
  const [st, setSt] = React.useState(cmpLoad);
  const [notif, setNotif] = React.useState(hmNotifPref);
  const [notifMsg, setNotifMsg] = React.useState('');
  const [, setTick] = React.useState(0);
  React.useEffect(function () {
    let alive = true;
    cmpLoadData().then(function (d) { if (alive) setData(d); }).catch(function () {});
    fetch('./questions.json').then(function (r) { return r.json(); }).then(function (raw) { if (alive) setCats(quizWithMelange(raw)); }).catch(function () {});
    function refresh() { setSt(cmpLoad()); setTick(function (t) { return t + 1; }); }
    window.addEventListener('hm-resume', refresh);
    return function () { alive = false; window.removeEventListener('hm-resume', refresh); };
  }, []);

  function toggleNotif() {
    const next = Object.assign({}, notif, { on: !notif.on });
    try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(next)); } catch (e) {}
    setNotif(next);
    if (!window.HMNative) { setNotifMsg(next.on ? 'Aperçu : dans l\'app, une notification arrivera chaque jour à ' + next.hour + ' h.' : ''); return; }
    hmAppScheduleDaily().then(function (ok) {
      if (next.on && !ok) {
        const off = Object.assign({}, next, { on: false });
        try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(off)); } catch (e) {}
        setNotif(off);
        setNotifMsg('Notifications refusées : active-les dans Réglages › Héritage ☾.');
      } else setNotifMsg(next.on ? 'C\'est noté : rappel chaque jour à ' + next.hour + ' h, sauf si tu as déjà fait ton verset.' : '');
    });
  }
  function setHour(h) {
    const next = Object.assign({}, notif, { hour: h });
    try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(next)); } catch (e) {}
    setNotif(next);
    hmAppScheduleDaily();
  }

  const mastered = cmpLearnedCount(st.words);
  const pct = cmpCollectionPct(st.words);
  const quranPct = cmpQuranPct(st.words, data);
  const lvl = cmpLevel(st.xp);
  const streak = cmpLiveStreak(st);
  const daysPlayed = Object.keys(st.days || {}).length;
  const dailyDone = Object.keys(st.daily || {}).length;

  // Comprendre, sourate par sourate : mots appris et meilleur score.
  const surahRows = ((data && data.surahs) || []).map(function (s) {
    const forms = {};
    s.ayahs.forEach(function (a) { a.words.forEach(function (w) { forms[w.ar] = 1; }); });
    const all = Object.keys(forms);
    const known = all.filter(function (k) { return (st.words[k] || 0) >= 1; }).length;
    return { id: s.id, name: s.name, total: all.length, known: known, best: st.best[s.id] || 0 };
  }).filter(function (r) { return r.best > 0 || (r.id === 'fatiha' && st.lessons && st.lessons.f1); });

  // Quiz, catégorie par catégorie et niveau par niveau.
  const LV = [{ id: 'debutant', label: 'Débutant' }, { id: 'amateur', label: 'Amateur' }, { id: 'avance', label: 'Avancé' }];
  const quizRows = cats ? Object.keys(cats).map(function (k) {
    return { key: k, cat: cats[k], lv: LV.map(function (l) { return Object.assign({}, l, { s: appReadScore('quiz_score_' + k + '_' + l.id) }); }) };
  }) : [];
  const quizAll = [];
  quizRows.forEach(function (r) { r.lv.forEach(function (l) { if (l.s) quizAll.push(l.s); }); });
  const qAvg = quizAll.length ? Math.round(quizAll.reduce(function (a, s) { return a + s.correct / s.total * 100; }, 0) / quizAll.length) : 0;
  const bt = appBtScores();
  const btPlayed = bt.filter(function (l) { return l.score; }).length;

  const name = (user && user.displayName) || '';
  const initial = (name || (user && user.email) || '?')[0].toUpperCase();
  const since = user && user.metadata && user.metadata.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null;
  const pctOf = function (s) { return s ? Math.round(s.correct / s.total * 100) : 0; };

  if (!user) return <AppGate page="profile" navigate={navigate} />;

  return (
    <main className="app-page">
      <AppBack onClick={function () { navigate('home'); }} />

      <div className="app-id">
        <div className="app-id-av">{initial}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="app-id-n">{name || 'Mon compte'}</div>
          <div className="app-id-s">{since ? 'Membre depuis ' + since : 'Membre'}</div>
        </div>
        {isPro && <span className="app-id-pro">PRO</span>}
      </div>
      <AppBilling />

      <AppPanel pct={pct} ringTop={pct + '%'} ringSub={<>du vocabulaire<br />Juz ‘Amma</>}
        line={<>Niveau {lvl.n} · <b>{lvl.title}</b></>}
        bar={lvl.inLevel / lvl.need * 100}
        stats={[{ v: mastered, k: 'mots appris' }, { v: '🔥 ' + streak, k: 'jours d\'affilée', color: '#ff8a4c' }, { v: cmpFmt(quranPct) + '%', k: 'du Coran', color: '#4ade80' }]} />

      {/* ── Comprendre ── */}
      <div className="app-dh">
        <span className="app-row-n soft" style={{ width: 40, height: 40, fontSize: 18 }}><AppIcon id="comprendre" size={20} /></span>
        <span className="app-dh-t">Comprendre</span>
        <button className="app-dh-go" onClick={function () { navigate('comprendre'); }}>Jouer ›</button>
      </div>
      <div className="app-card">
        <div className="app-kv"><span>Points</span><b>{st.xp || 0}</b></div>
        <div className="app-kv"><span>Jours joués</span><b>{daysPlayed}</b></div>
        <div className="app-kv"><span>Versets du jour faits</span><b>{dailyDone}</b></div>
        <div className="app-kv"><span>Sourates jouées</span><b>{surahRows.length}{data ? '/' + data.surahs.length : ''}</b></div>
        {surahRows.length > 0 && <div className="app-sub">Sourate par sourate</div>}
        {surahRows.map(function (r) {
          return (
            <div key={r.id} className="app-pl">
              <div className="app-pl-h"><span>{r.name}</span><b>{r.known}/{r.total} mots{r.best ? ' · record ' + r.best + '%' : ''}</b></div>
              <div className="app-bar"><i style={{ width: Math.round(r.known / r.total * 100) + '%' }} /></div>
            </div>
          );
        })}
        {surahRows.length === 0 && <p className="app-empty">Aucune sourate jouée pour l'instant.</p>}
      </div>

      {/* ── Quiz ── */}
      <div className="app-dh">
        <span className="app-row-n soft" style={{ width: 40, height: 40, fontSize: 18 }}><AppIcon id="quiz" size={20} /></span>
        <span className="app-dh-t">Quiz</span>
        <button className="app-dh-go" onClick={function () { navigate('quiz'); }}>Jouer ›</button>
      </div>
      <div className="app-card">
        <div className="app-kv"><span>Niveaux joués</span><b>{quizAll.length}/{quizRows.length * 3 || 27}</b></div>
        <div className="app-kv"><span>Score moyen</span><b>{qAvg}%</b></div>
        {quizRows.filter(function (r) { return r.lv.some(function (l) { return l.s; }); }).map(function (r) {
          return (
            <div key={r.key} className="app-pl">
              <div className="app-pl-h"><span>{r.cat.icon} {r.cat.title}</span></div>
              <div className="app-lv3">
                {r.lv.map(function (l) {
                  return (
                    <div key={l.id}>
                      <div className="app-lv3-h"><span>{l.label}</span><b>{l.s ? l.s.correct + '/' + l.s.total : '—'}</b></div>
                      <div className="app-bar"><i style={{ width: pctOf(l.s) + '%' }} /></div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {quizAll.length === 0 && <p className="app-empty">Aucun quiz joué pour l'instant.</p>}
      </div>

      {/* ── Blind Test ── */}
      <div className="app-dh">
        <span className="app-row-n soft" style={{ width: 40, height: 40, fontSize: 18 }}><AppIcon id="blind-test" size={20} /></span>
        <span className="app-dh-t">Blind Test</span>
        <button className="app-dh-go" onClick={function () { navigate('blind-test'); }}>Jouer ›</button>
      </div>
      <div className="app-card">
        <div className="app-kv"><span>Niveaux joués</span><b>{btPlayed}/3</b></div>
        <div className="app-lv3" style={{ marginTop: 10 }}>
          {bt.map(function (l) {
            return (
              <div key={l.id}>
                <div className="app-lv3-h"><span>{l.label}</span><b>{l.score ? l.score.correct + '/' + l.score.total : '—'}</b></div>
                <div className="app-bar"><i style={{ width: pctOf(l.score) + '%' }} /></div>
              </div>
            );
          })}
        </div>
        <p className="app-empty" style={{ marginTop: 10 }}>Meilleure partie sur 10 sourates, par niveau.</p>
      </div>

      <p className="app-sec">Abonnement</p>
      {isPro ? (
        <div className="app-card">
          <div style={{ fontSize: 14.5, fontWeight: 800, color: '#e6c84a' }}>✦ Héritage Pro actif</div>
          <div style={{ fontSize: 12.5, color: 'rgba(240,237,230,0.55)', marginTop: 4, lineHeight: 1.5 }}>{HM_NATIVE ? "Tout est débloqué. Un abonnement pris dans l'app se gère dans Réglages › ton nom › Abonnements." : 'Tout est débloqué.'}</div>
          {!HM_NATIVE && <WebSubManage />}
        </div>
      ) : (
        <button className="app-pro" onClick={function () { hmFunnelLast = 'profil'; openQuickCheckout(); }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.12em', color: '#e6c84a' }}>HÉRITAGE PRO</div>
            <div style={{ fontSize: 14.5, fontWeight: 800, color: '#f0ede6', marginTop: 3 }}>Toutes les sourates et les {INV_N} invocations</div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e6c84a', marginTop: 2 }}>{hmOfferLine()}</div>
          </div>
          <span aria-hidden="true" style={{ color: '#e6c84a', fontSize: 20 }}>→</span>
        </button>
      )}

      <p className="app-sec">Réglages</p>
      {!HM_NATIVE && <WebRappelCard on={!!webOn} onToggle={toggleWeb} />}
      {HM_NATIVE && <section className="app-card app-notif">
        <span className="app-act-ic" style={{ color: '#e6c84a', borderColor: 'rgba(230,200,74,0.35)' }}><AppIcon id="bell" size={20} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14.5, fontWeight: 800, color: '#f0ede6' }}>Rappel quotidien</div>
          <div style={{ fontSize: 12, color: 'rgba(240,237,230,0.5)', marginTop: 2 }}>
            Chaque jour à{' '}
            <select value={notif.hour} onChange={function (e) { setHour(+e.target.value); }} className="app-hour" aria-label="Heure du rappel">
              {[7, 8, 9, 12, 13, 17, 18, 19, 20, 21, 22].map(function (h) { return <option key={h} value={h}>{h} h</option>; })}
            </select>
          </div>
        </div>
        <button role="switch" aria-checked={notif.on} aria-label="Rappel quotidien" className={'app-switch' + (notif.on ? ' on' : '')} onClick={toggleNotif}><span /></button>
      </section>}
      {notifMsg && <p className="app-note" style={{ marginTop: 8 }}>{notifMsg}</p>}

      <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap', margin: '18px 0 0' }}>
        <button className="app-inline" onClick={function () { navigate('cgu'); }}>Conditions</button>
        <button className="app-inline" onClick={function () { navigate('confidentialite'); }}>Confidentialité</button>
        <button className="app-inline" onClick={function () { navigate('mentions-legales'); }}>Mentions légales</button>
        {HM_NATIVE && <button className="app-inline" onClick={function () { hmFunnel('note', 'profil'); window.open('https://apps.apple.com/app/id6838236820?action=write-review', '_blank'); }}>Noter l’app</button>}
        <button className="app-inline" onClick={logout}>Se déconnecter</button>
      </div>
      <DeleteAccountBlock navigate={navigate} />
    </main>
  );
}

/* ═══ « Aujourd'hui » : le tableau de bord de l'app (25/11/2026) ═══
   Demande d'Ayoub : un vrai tableau de bord, beau et animé, qui donne envie
   de rester et de jouer, et qui convertit. L'ordre suit ce qui fait revenir
   puis payer :
   1. la salutation et la série (la raison de revenir) ;
   2. la séance du jour en grand : première leçon Al-Fâtiha pour un compte
      neuf (7 inscrits sur 15 ne jouaient jamais, 24/11), sinon le verset du
      jour. Un seul bouton, deux minutes ;
   3. la progression : anneau du Juz 'Amma, niveau, part du Coran lue, semaine ;
   4. les défis du jour (verset, Blind Test, quiz) : quoi faire aujourd'hui ;
   5. les activités, chacune avec sa progression et son bouton « Jouer » ;
   6. un hadith du jour sur l'importance capitale d'apprendre sa religion ;
   7. l'offre Pro chiffrée honnêtement : où tu en es, le plafond gratuit, le
      plafond Pro, en vraie part des mots du Coran ;
   8. le rappel quotidien et l'invitation d'un proche.
   Sans compte : aucune progression, une grande carte « Commencer » qui mène à
   l'essai (2 versets d'Al-Fâtiha), puis l'inscription. */

/* Hadiths sur la valeur du savoir religieux et du Coran. Tous authentiques et
   numérotés ; un par jour, le même pour tout le monde. */
const APP_HADITHS = [
  { t: "Celui à qui Allah veut du bien, Il lui donne la compréhension de la religion.", s: 'Bukhari 71 · Muslim 1037' },
  { t: "Quiconque emprunte un chemin en quête de science, Allah lui facilitera par là un chemin vers le Paradis.", s: 'Muslim 2699' },
  { t: "Le meilleur d'entre vous est celui qui apprend le Coran et l'enseigne.", s: 'Bukhari 5027' },
  { t: "Lisez le Coran, car il viendra le Jour de la Résurrection intercéder pour ses compagnons.", s: 'Muslim 804' },
  { t: "La recherche du savoir est une obligation pour tout musulman.", s: 'Ibn Mâjah 224' },
  { t: "Celui qui lit une lettre du Livre d'Allah obtient une bonne action, et la bonne action vaut dix fois autant.", s: 'Tirmidhi 2910' },
  { t: "Quand l'homme meurt, ses œuvres s'arrêtent, sauf trois : une aumône continue, une science dont on tire profit, ou un enfant vertueux qui invoque pour lui.", s: 'Muslim 1631' },
  { t: "Celui qui lit le Coran en butant, et pour qui c'est difficile, aura deux récompenses.", s: 'Bukhari 4937 · Muslim 798' },
  { t: "Allah élève par ce Livre des peuples, et Il en abaisse d'autres.", s: 'Muslim 817' },
];

/* Styles du tableau de bord (préfixe ah-). Gabarit littéral : plusieurs
   lignes permises, contrairement à la chaîne des styles de l'app. */
const APP_HOME_CSS = `
.ah { max-width:560px; margin:calc(-1 * env(safe-area-inset-top)) auto 0; padding:calc(4px + env(safe-area-inset-top)) 16px 30px; display:flex; flex-direction:column; gap:14px; box-sizing:border-box; min-height:100vh; font-family:'Plus Jakarta Sans',sans-serif; color:#f0ede6; background:radial-gradient(120% 34% at 50% 0%, rgba(230,200,74,0.11), transparent 70%); }
@keyframes ahUp { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:none; } }
.ah > * { animation:ahUp .65s cubic-bezier(.2,.8,.2,1) both; }
.ah > :nth-child(2) { animation-delay:.07s; }
.ah > :nth-child(3) { animation-delay:.14s; }
.ah > :nth-child(4) { animation-delay:.21s; }
.ah > :nth-child(5) { animation-delay:.28s; }
.ah > :nth-child(6) { animation-delay:.35s; }
.ah > :nth-child(7) { animation-delay:.42s; }
.ah > :nth-child(8) { animation-delay:.49s; }
.ah > :nth-child(n+9) { animation-delay:.56s; }

.ah-top { display:flex; align-items:center; gap:12px; padding:10px 2px 2px; }
.ah-logo { width:44px; height:44px; border-radius:50%; flex-shrink:0; box-shadow:0 0 0 1px rgba(230,200,74,0.4), 0 6px 18px rgba(0,0,0,0.45); }
.ah-hello { flex:1; min-width:0; }
.ah-salam { font:italic 700 16px/1.2 'Cormorant Garamond',Georgia,serif; color:#e6c84a; letter-spacing:.01em; }
.ah-name { font:700 22px/1.2 Cinzel,serif; color:#f0ede6; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ah-date { font:600 11.5px/1.35 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); margin-top:2px; }
.ah-pchip { display:inline-block; padding:3px 8px; border-radius:999px; background:linear-gradient(135deg,#f7e08a,#a8801a); color:#fff; font:900 9.5px 'Plus Jakarta Sans',sans-serif; letter-spacing:.12em; vertical-align:4px; margin-left:7px; }
.ah-streak { display:flex; align-items:center; gap:5px; padding:8px 13px; border-radius:999px; flex-shrink:0; font:900 16px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.09); }
.ah-streak.on { color:#ffd27a; background:linear-gradient(135deg,rgba(255,140,40,0.24),rgba(255,140,40,0.06)); border-color:rgba(255,170,60,0.5); box-shadow:0 0 20px rgba(255,140,40,0.2); }
.ah-flame { display:inline-block; }
.ah-streak.on .ah-flame { animation:ahFlame 1.8s ease-in-out infinite; transform-origin:50% 85%; }
@keyframes ahFlame { 0%,100% { transform:scale(1) rotate(-4deg); } 50% { transform:scale(1.18) rotate(4deg); } }

.ah-hero { position:relative; overflow:hidden; display:block; width:100%; text-align:left; cursor:pointer; padding:20px 18px 18px; border-radius:26px; border:1px solid rgba(230,200,74,0.5); background:radial-gradient(120% 90% at 100% 0%, rgba(230,200,74,0.24), transparent 55%), linear-gradient(160deg,#1b4029 0%,#0f2819 58%,#0a1c12 100%); box-shadow:0 18px 44px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.09); color:#f0ede6; box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
.ah-hero:active { transform:scale(.985); }
.ah-hero.done { border-color:rgba(74,222,128,0.45); background:radial-gradient(120% 90% at 100% 0%, rgba(74,222,128,0.2), transparent 55%), linear-gradient(160deg,#173826 0%,#0e2618 60%,#0a1c12 100%); }
.ah-star { position:absolute; right:-36px; top:-36px; width:156px; height:156px; color:rgba(230,200,74,0.17); animation:ahSpin 90s linear infinite; pointer-events:none; }
@keyframes ahSpin { to { transform:rotate(360deg); } }
.ah-eye { position:relative; font:800 11px 'Plus Jakarta Sans',sans-serif; letter-spacing:.15em; text-transform:uppercase; color:#e6c84a; }
.ah-hero.done .ah-eye { color:#4ade80; }
.ah-hero-t { position:relative; font:700 25px/1.2 Cinzel,serif; color:#f0ede6; margin:8px 0 4px; }
.ah-hero-t span { color:#e6c84a; }
.ah-hero-s { position:relative; font:600 13.5px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.62); }
.ah-ar { position:relative; font-family:Amiri,Georgia,serif; font-size:25px; line-height:1.9; color:#f7e7a8; direction:rtl; text-align:center; margin:12px 2px 0; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; text-shadow:0 0 18px rgba(230,200,74,0.28); }
.ah-cta { position:relative; overflow:hidden; display:flex; align-items:center; justify-content:center; gap:8px; width:100%; margin-top:16px; padding:15px; border-radius:16px; border:0; cursor:pointer; box-sizing:border-box; font:800 16px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#bf951f,#7a5a0c); box-shadow:0 8px 26px rgba(168,128,26,0.45), inset 0 1px 0 rgba(255,255,255,0.25); }
.ah-cta::after { content:''; position:absolute; top:0; bottom:0; left:0; width:45%; background:linear-gradient(100deg,transparent,rgba(255,255,255,0.34),transparent); transform:translateX(-130%) skewX(-18deg); animation:ahShine 3.6s ease-in-out 1.2s infinite; }
@keyframes ahShine { 0% { transform:translateX(-130%) skewX(-18deg); } 55%,100% { transform:translateX(260%) skewX(-18deg); } }
.ah-hero.done .ah-cta { background:rgba(74,222,128,0.13); color:#86efac; box-shadow:none; border:1px solid rgba(74,222,128,0.35); }
.ah-hero.done .ah-cta::after { display:none; }
.ah-risk { position:relative; display:flex; align-items:center; gap:8px; margin-top:12px; padding:9px 12px; border-radius:12px; background:rgba(255,138,76,0.13); border:1px solid rgba(255,138,76,0.4); font:700 12.5px/1.35 'Plus Jakarta Sans',sans-serif; color:#ffc49b; }
.ah-link { position:relative; display:block; width:100%; margin-top:8px; padding:8px; background:none; border:0; cursor:pointer; font:700 13.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.62); }
.ah-proof { margin:-4px 0 0; text-align:center; font:700 12px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.48); }
.ah-proof b { color:#e6c84a; }

.ah-card { position:relative; padding:16px; border-radius:22px; background:linear-gradient(160deg,rgba(255,255,255,0.055),rgba(255,255,255,0.015)); border:1px solid rgba(230,200,74,0.17); box-shadow:0 10px 30px rgba(0,0,0,0.22); }
.ah-h { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:14px; }
.ah-h-t { font:700 17px Cinzel,serif; color:#f0ede6; }
.ah-h-k { font:800 12px 'Plus Jakarta Sans',sans-serif; color:#e6c84a; }
.ah-h-go { background:none; border:1px solid rgba(230,200,74,0.4); color:#e6c84a; border-radius:999px; padding:5px 12px; cursor:pointer; font:800 12px 'Plus Jakarta Sans',sans-serif; }
.ah-sec { margin:8px 4px -4px; font:700 11.5px 'Plus Jakarta Sans',sans-serif; letter-spacing:.14em; text-transform:uppercase; color:rgba(240,237,230,0.42); }

.ah-prog-top { display:flex; align-items:center; gap:16px; margin-bottom:16px; }
.ah-ring { position:relative; flex-shrink:0; }
.ah-ring svg { display:block; overflow:visible; }
.ah-ring-c { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; }
.ah-ring-v { font:900 27px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; line-height:1; }
.ah-ring-v small { font-size:15px; color:#e6c84a; margin-left:1px; }
.ah-ring-k { font:700 10px/1.2 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); margin-top:5px; }
.ah-side { flex:1; min-width:0; }
.ah-lvl { display:flex; align-items:baseline; justify-content:space-between; gap:8px; font:800 14px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.ah-lvl span { font-size:11px; color:rgba(240,237,230,0.5); font-weight:700; }
.ah-bar { height:7px; border-radius:4px; background:rgba(255,255,255,0.07); overflow:hidden; margin-top:7px; }
.ah-bar > i { display:block; height:100%; border-radius:4px; background:linear-gradient(90deg,#a8801a,#f7e08a); transition:width 1.3s cubic-bezier(.2,.8,.2,1); }
.ah-quran { margin-top:12px; padding:9px 11px; border-radius:14px; background:rgba(74,222,128,0.07); border:1px solid rgba(74,222,128,0.22); font:600 12px/1.4 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.72); }
.ah-quran b { color:#4ade80; font-weight:900; font-size:15px; }
.ah-stats { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin-top:16px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.06); }
.ah-stats div { text-align:center; display:flex; flex-direction:column; gap:3px; }
.ah-stats b { font:900 19px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.ah-stats span { font:600 10.5px/1.2 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); }

.ah-qbar { height:6px; border-radius:3px; background:rgba(255,255,255,0.07); overflow:hidden; margin:-4px 0 6px; }
.ah-qbar > i { display:block; height:100%; border-radius:3px; background:linear-gradient(90deg,#1f9455,#4ade80); transition:width 1s cubic-bezier(.2,.8,.2,1); }
.ah-q { display:flex; align-items:center; gap:12px; width:100%; text-align:left; background:none; border:0; border-top:1px solid rgba(255,255,255,0.05); padding:11px 2px; cursor:pointer; font-family:inherit; }
.ah-q.first { border-top:0; }
.ah-q-dot { width:28px; height:28px; border-radius:50%; flex-shrink:0; display:flex; align-items:center; justify-content:center; border:2px solid rgba(230,200,74,0.35); font:900 14px 'Plus Jakarta Sans',sans-serif; color:transparent; box-sizing:border-box; }
.ah-q.ok .ah-q-dot { background:linear-gradient(135deg,#f7e08a,#a8801a); border-color:transparent; color:#fff; animation:ahPop .55s cubic-bezier(.2,.8,.2,1) both; }
@keyframes ahPop { 0% { transform:scale(.3); opacity:0; } 70% { transform:scale(1.18); opacity:1; } 100% { transform:scale(1); } }
.ah-q-t { flex:1; min-width:0; font:800 14.5px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.ah-q-t small { display:block; font:600 11.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); margin-top:2px; }
.ah-q.ok .ah-q-t { color:rgba(240,237,230,0.55); }
.ah-q-go { flex-shrink:0; padding:6px 13px; border-radius:999px; font:800 12px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#d4b13a,#a8801a); text-shadow:0 1px 2px rgba(0,0,0,0.25); }
.ah-q.ok .ah-q-go { background:none; color:#4ade80; padding:6px 0; }
.ah-q-all { margin:8px 0 0; padding:10px 12px; border-radius:12px; text-align:center; background:rgba(74,222,128,0.08); border:1px solid rgba(74,222,128,0.28); font:800 13px 'Plus Jakarta Sans',sans-serif; color:#86efac; }

.ah-act { position:relative; overflow:hidden; display:flex; align-items:center; gap:14px; width:100%; text-align:left; padding:16px 14px; border-radius:22px; cursor:pointer; border:1px solid; box-sizing:border-box; color:#f0ede6; box-shadow:0 10px 28px rgba(0,0,0,0.22); -webkit-tap-highlight-color:transparent; }
.ah-act:active { transform:scale(.985); }
.ah-act-ic { width:56px; height:56px; flex-shrink:0; border-radius:18px; display:flex; align-items:center; justify-content:center; border:1px solid; box-sizing:border-box; }
.ah-act-x { flex:1; min-width:0; }
.ah-act-t { display:block; font:700 16.5px/1.2 Cinzel,serif; color:#f0ede6; }
.ah-act-d { display:block; font:500 12.5px/1.4 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.58); margin-top:3px; }
.ah-act-p { display:block; font:800 11.5px/1.3 'Plus Jakarta Sans',sans-serif; margin-top:6px; }
.ah-act-bar { display:block; height:5px; border-radius:3px; background:rgba(255,255,255,0.08); overflow:hidden; margin-top:6px; }
.ah-act-bar > i { display:block; height:100%; border-radius:3px; transition:width 1.2s cubic-bezier(.2,.8,.2,1); }
.ah-act-go { flex-shrink:0; padding:10px 15px; border-radius:13px; font:800 14px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#bf951f,#7a5a0c); box-shadow:0 4px 16px rgba(168,128,26,0.35); }

.ah-hadith { position:relative; overflow:hidden; padding:18px 18px 14px; border-radius:22px; border:1px solid rgba(230,200,74,0.3); background:radial-gradient(90% 70% at 0% 0%, rgba(230,200,74,0.13), transparent 60%), linear-gradient(160deg,rgba(255,255,255,0.05),rgba(255,255,255,0.012)); cursor:pointer; }
.ah-hq { margin:0; position:relative; animation:ahFade .5s ease both; min-height:104px; }
@keyframes ahFade { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }
.ah-hq-mark { position:absolute; right:-8px; bottom:-74px; font:700 150px/1 'Cormorant Garamond',Georgia,serif; color:rgba(230,200,74,0.1); pointer-events:none; }
.ah-hq blockquote { position:relative; margin:0; font:italic 600 19.5px/1.42 'Cormorant Garamond',Georgia,serif; color:#f7eecb; }
.ah-hq figcaption { margin-top:10px; font:800 11px 'Plus Jakarta Sans',sans-serif; letter-spacing:.04em; color:rgba(230,200,74,0.88); }
.ah-dots { display:flex; justify-content:center; gap:6px; margin-top:14px; }
.ah-dots button { width:6px; height:6px; padding:0; border:0; border-radius:3px; background:rgba(240,237,230,0.22); cursor:pointer; transition:width .3s, background .3s; }
.ah-dots button.on { width:18px; background:#e6c84a; }

.ah-pro { position:relative; overflow:hidden; display:block; width:100%; text-align:left; padding:20px 18px 18px; border-radius:26px; cursor:pointer; color:#f0ede6; border:1px solid rgba(230,200,74,0.6); background:radial-gradient(100% 80% at 100% 0%, rgba(230,200,74,0.26), transparent 55%), linear-gradient(150deg,#2c240b 0%,#17150b 45%,#0b1a11 100%); box-shadow:0 16px 40px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.08); box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
.ah-pro:active { transform:scale(.985); }
.ah-pro-eye { position:relative; font:900 11px 'Plus Jakarta Sans',sans-serif; letter-spacing:.16em; color:#e6c84a; }
.ah-pro-t { position:relative; font:700 22px/1.2 Cinzel,serif; margin:7px 0 5px; }
.ah-pro-t span { color:#e6c84a; white-space:nowrap; }
.ah-pro-s { position:relative; font:600 13px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.66); }
.ah-scale { position:relative; height:12px; border-radius:6px; background:rgba(255,255,255,0.08); margin:20px 12px 10px 0; }
.ah-scale-free { position:absolute; left:0; top:0; bottom:0; border-radius:6px; background:rgba(255,255,255,0.16); }
.ah-scale-me { position:absolute; left:0; top:0; bottom:0; border-radius:6px; background:linear-gradient(90deg,#1f9455,#4ade80); box-shadow:0 0 12px rgba(74,222,128,0.55); transition:width 1.5s cubic-bezier(.2,.8,.2,1); }
.ah-scale-pro { position:absolute; right:-12px; top:-6px; width:24px; height:24px; border-radius:50%; background:linear-gradient(135deg,#f7e08a,#a8801a); box-shadow:0 0 16px rgba(230,200,74,0.65); display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:900; color:#fff; }
.ah-scale-k { position:relative; display:flex; justify-content:space-between; gap:6px; font:700 11px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); }
.ah-scale-k b { display:block; font:900 16px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; margin-top:1px; }
.ah-scale-k .me b { color:#4ade80; }
.ah-scale-k .pro { text-align:right; }
.ah-scale-k .pro b { color:#e6c84a; }
.ah-pro-k { position:relative; margin-top:8px; font:600 11.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.45); text-align:center; }

.ah-row { display:flex; align-items:center; gap:12px; }
.ah-ic { width:42px; height:42px; flex-shrink:0; border-radius:14px; display:flex; align-items:center; justify-content:center; color:#e6c84a; background:rgba(230,200,74,0.1); border:1px solid rgba(230,200,74,0.3); box-sizing:border-box; }
.ah-row-x { flex:1; min-width:0; text-align:left; }
.ah-inst { border-color:rgba(230,200,74,0.42); padding-right:18px; }
.ah-inst .ah-row-t { padding-right:14px; }
.ah-inst-h { margin:12px 0 0; padding:11px 13px; border-radius:14px; background:rgba(230,200,74,0.1); font:700 13px/1.5 'Plus Jakarta Sans',sans-serif; color:#f0ede6; text-align:left; }
.ah-inst-x { position:absolute; top:2px; right:4px; width:34px; height:34px; border:0; background:none; color:rgba(240,237,230,0.45); font:400 20px/1 'Plus Jakarta Sans',sans-serif; cursor:pointer; }
.ah-row-t { font:800 14.5px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.ah-row-d { font:600 12px/1.45 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.52); margin-top:2px; }
.ah-share { display:block; width:100%; text-align:left; cursor:pointer; font-family:inherit; color:inherit; }
.ah-share-q { display:block; margin-top:12px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.06); font:italic 600 15px/1.4 'Cormorant Garamond',Georgia,serif; color:#f7eecb; }
.ah-share-q small { display:block; margin-top:4px; font:800 10.5px 'Plus Jakarta Sans',sans-serif; font-style:normal; color:rgba(230,200,74,0.8); }
.ah-note { margin:-6px 6px 0; font:600 12px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.62); }
.ah-foot { text-align:center; font:italic 600 14px 'Cormorant Garamond',Georgia,serif; color:rgba(240,237,230,0.38); margin:6px 0 0; }

.ah-ask { margin:0 0 14px; padding:14px; border-radius:18px; border:1px solid rgba(230,200,74,0.42); background:linear-gradient(160deg,rgba(230,200,74,0.13),rgba(255,255,255,0.02)); text-align:left; animation:ahUp .6s cubic-bezier(.2,.8,.2,1) .5s both; }
.ah-ask-b { display:flex; gap:8px; margin-top:12px; }
.ah-ask-yes { flex:1; padding:12px; border:0; border-radius:12px; cursor:pointer; font:800 14px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#bf951f,#7a5a0c); box-shadow:0 4px 16px rgba(168,128,26,0.35); }
.ah-ask-no { padding:12px 14px; border-radius:12px; cursor:pointer; font:700 13.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.6); background:none; border:1px solid rgba(255,255,255,0.12); }
.ah-ask-msg { margin:0 0 14px; font:700 13px/1.5 'Plus Jakarta Sans',sans-serif; color:#86efac; }

/* ── Programme, bandeau paiement, premiers écrans, fenêtre Pro (1.0.3) ── */
.hp { position:relative; display:flex; justify-content:space-between; gap:2px; }
.hp::before { content:''; position:absolute; left:8%; right:8%; top:18px; height:2px; background:rgba(230,200,74,0.22); }
.hp-i { position:relative; flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; gap:6px; background:none; border:0; padding:0; font-family:inherit; color:rgba(240,237,230,0.55); }
button.hp-i { cursor:pointer; }
.hp-n { width:36px; height:36px; border-radius:50%; box-sizing:border-box; display:flex; align-items:center; justify-content:center; font:800 13px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.7); background:#12261b; border:1.5px solid rgba(230,200,74,0.3); }
.hp-l { font:700 10.5px/1.2 'Plus Jakarta Sans',sans-serif; text-align:center; white-space:nowrap; letter-spacing:-.01em; }
.hp-i.ok .hp-n { background:linear-gradient(135deg,#1f9455,#177544); border-color:transparent; color:#fff; }
.hp-i.ok { color:#86efac; }
.hp-i.cur .hp-n { background:linear-gradient(135deg,#bf951f,#7a5a0c); border-color:#f7e08a; color:#fff; box-shadow:0 0 0 4px rgba(230,200,74,0.16); }
.hp-i.cur { color:#f0ede6; }

.ah-prg-n { display:flex; align-items:center; gap:12px; width:100%; margin-top:14px; padding:12px 13px; border-radius:16px; cursor:pointer; font-family:inherit; background:rgba(230,200,74,0.08); border:1px solid rgba(230,200,74,0.28); }
.ah-prg-n + .ah-prg-n { margin-top:8px; }
.ah-prg-n small { display:block; font:800 10.5px 'Plus Jakarta Sans',sans-serif; letter-spacing:.08em; text-transform:uppercase; color:#e6c84a; }
.ah-prg-n b { display:block; font:800 16px/1.3 'Plus Jakarta Sans',sans-serif; color:#f0ede6; margin-top:2px; }
.ah-vid-pro { display:inline-block; margin-left:7px; padding:2px 7px; border-radius:999px; font:800 10.5px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#a8801a,#6d4f08); vertical-align:2px; }
.ah-prg-n i { display:block; font:600 12px/1.35 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); }

.bl { display:flex; gap:12px; padding:15px 15px 14px; border-radius:20px; background:linear-gradient(160deg,rgba(255,150,70,0.2),rgba(255,150,70,0.06)); border:1px solid rgba(255,165,90,0.55); font-family:'Plus Jakarta Sans',sans-serif; }
.app-page .bl { margin:0 0 16px; }
.bl-i { width:28px; height:28px; flex-shrink:0; border-radius:50%; display:flex; align-items:center; justify-content:center; font:900 16px 'Plus Jakarta Sans',sans-serif; color:#fff; background:#c2560f; }
.bl-x { flex:1; min-width:0; }
.bl-t { font:800 15.5px/1.3 'Plus Jakarta Sans',sans-serif; color:#fff; }
.bl-d { font:600 13px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(255,240,228,0.82); margin-top:3px; }
.bl-b { width:100%; margin-top:11px; padding:13px; border:0; border-radius:13px; cursor:pointer; font:800 14.5px 'Plus Jakarta Sans',sans-serif; color:#fff; background:#b04a0a; }

.ob { position:fixed; inset:0; z-index:1500; display:flex; flex-direction:column; box-sizing:border-box; overflow-y:auto; -webkit-overflow-scrolling:touch; padding:calc(20px + env(safe-area-inset-top)) 22px calc(18px + env(safe-area-inset-bottom)); background:radial-gradient(90% 46% at 50% 0%, rgba(230,200,74,0.14), transparent 70%), linear-gradient(170deg,#0d2617,#04120b); font-family:'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.ob > * { width:100%; max-width:480px; margin-left:auto !important; margin-right:auto !important; box-sizing:border-box; }
.ob-mid { flex:1 0 auto; display:flex; flex-direction:column; justify-content:center; }
.ob-mid.top { justify-content:flex-start; }
.ob-logo { display:block; border-radius:50%; margin:0 auto 26px; box-shadow:0 0 0 1px rgba(230,200,74,0.4), 0 10px 30px rgba(0,0,0,0.5); }
.ob-t { font:700 28px/1.24 'Playfair Display',Georgia,serif; margin:0 0 22px; color:#f0ede6; text-wrap:balance; font-variant-numeric:lining-nums; }
.ob-t.c { text-align:center; margin-bottom:10px; }
.ob-t span { color:#e6c84a; }
.ob-s { font:600 16px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.72); margin:0; }
.ob-s.c { text-align:center; text-wrap:balance; }
.ob-verse { display:flex; flex-wrap:wrap; flex-direction:row-reverse; justify-content:center; gap:10px; margin:30px 0 26px; min-height:92px; }
.ob-verse span { display:flex; flex-direction:column; align-items:center; gap:4px; padding:10px 12px; border-radius:16px; background:rgba(230,200,74,0.08); border:1px solid rgba(230,200,74,0.3); animation:ahUp .7s cubic-bezier(.2,.8,.2,1) both; }
.ob-verse b { font:400 27px/1.5 Amiri,Georgia,serif; color:#f7eecb; direction:rtl; }
.ob-verse i { font:700 12.5px/1.25 'Plus Jakarta Sans',sans-serif; color:#e6c84a; }
.ob-video { display:flex; align-items:center; gap:12px; width:100%; margin-top:10px; padding:11px 16px; border-radius:16px; cursor:pointer; text-align:left; font-family:inherit; color:#f0ede6; background:rgba(230,200,74,0.08); border:1px solid rgba(230,200,74,0.32); }
.ob-video span { flex:1; min-width:0; }
.ob-video small { display:block; font:600 12px/1.35 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.6); }
.ob-video b { display:block; font:800 15.5px/1.3 'Plus Jakarta Sans',sans-serif; }
.ob-video i { font:800 20px/1 'Plus Jakarta Sans',sans-serif; color:#e6c84a; }
.ob-steps { display:flex; gap:6px; margin-bottom:30px; }
.ob-steps i { flex:1; height:5px; border-radius:3px; background:rgba(255,255,255,0.12); }
.ob-steps i.on { background:#e6c84a; }
.ob-o { display:flex; flex-direction:column; gap:11px; }
.ob-o button { text-align:left; padding:17px 18px; border-radius:16px; cursor:pointer; font:700 16.5px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; background:rgba(255,255,255,0.045); border:1px solid rgba(230,200,74,0.32); }
.ob-o button:active { background:rgba(230,200,74,0.16); }
.ob-list { margin:18px 0 12px; border-radius:20px; overflow:hidden; border:1px solid rgba(230,200,74,0.2); background:rgba(255,255,255,0.03); }
.ob-r { display:flex; align-items:center; gap:12px; padding:10px 14px; border-top:1px solid rgba(255,255,255,0.06); animation:ahUp .55s cubic-bezier(.2,.8,.2,1) both; }
.ob-r:first-child { border-top:0; }
.ob-r.on { background:rgba(230,200,74,0.1); }
.ob-r-n { width:26px; height:26px; flex-shrink:0; border-radius:50%; display:flex; align-items:center; justify-content:center; font:800 12px 'Plus Jakarta Sans',sans-serif; color:#e6c84a; border:1.5px solid rgba(230,200,74,0.4); box-sizing:border-box; }
.ob-r.on .ob-r-n { color:#fff; background:linear-gradient(135deg,#bf951f,#7a5a0c); border-color:transparent; }
.ob-r-x { flex:1; min-width:0; }
.ob-r-x b { display:block; font:800 15px/1.3 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.ob-r-x small { display:block; font:600 12px/1.35 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); }
.ob-r-c { flex-shrink:0; font:800 11px 'Plus Jakarta Sans',sans-serif; color:#86efac; }
.ob-r-c.pro { color:#e6c84a; }
.ob-stat { text-align:center; font:600 14px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.72); margin:0 0 4px; text-wrap:balance; }
.ob-stat b { color:#e6c84a; font-weight:800; }
.ob-lvl { text-align:center; font:600 13px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); margin:0; text-wrap:balance; }
.ob-foot { position:sticky; z-index:2; bottom:calc(-18px - env(safe-area-inset-bottom)); margin-bottom:calc(-18px - env(safe-area-inset-bottom)); padding:14px 0 calc(18px + env(safe-area-inset-bottom)); background:linear-gradient(180deg,rgba(4,18,11,0),#04120b 28%); }
@media (max-height:740px) {
  .ob-mid.top .ob-t { font-size:25px; }
  .ob-mid.top .ob-t.c { margin-bottom:7px; }
  .ob-mid.top .ob-s { font-size:14.5px; }
  .ob-list { margin:12px 0 9px; }
  .ob-r { padding:6px 14px; }
  .ob-stat { font-size:13px; }
  .ob-lvl { font-size:12px; }
}

.pw { position:fixed; inset:0; z-index:10000; display:flex; flex-direction:column; background:radial-gradient(110% 42% at 50% 0%, rgba(230,200,74,0.2), transparent 70%), linear-gradient(175deg,#12301e 0%,#0a1c12 55%,#07150d 100%); font-family:'Plus Jakarta Sans',sans-serif; color:#f0ede6; animation:pwIn .32s cubic-bezier(.2,.8,.2,1) both; }
@keyframes pwIn { from { opacity:0; transform:translateY(26px); } to { opacity:1; transform:none; } }
.pw-in { position:relative; width:100%; max-width:520px; margin:0 auto; padding:0 20px; box-sizing:border-box; }
.pw-x { position:absolute; z-index:3; right:12px; top:calc(8px + env(safe-area-inset-top)); width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; font:600 17px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.7); background:rgba(0,0,0,0.28); }
.pw-scroll { flex:1; min-height:0; overflow-x:hidden; overflow-y:auto; -webkit-overflow-scrolling:touch; overscroll-behavior:contain; scrollbar-width:none; padding:calc(16px + env(safe-area-inset-top)) 0 18px; }
.pw-scroll::-webkit-scrollbar { display:none; }
.pw-scroll .ah-star { right:-46px; top:-52px; width:190px; height:190px; opacity:.7; }
.pw-eye { text-align:center; font:900 11.5px 'Plus Jakarta Sans',sans-serif; letter-spacing:.16em; text-transform:uppercase; color:#e6c84a; }
.pw-t { text-align:center; font:700 27px/1.2 'Playfair Display',Georgia,serif; color:#f0ede6; margin:8px 0 8px; text-wrap:balance; font-variant-numeric:lining-nums; }
.pw-t span { color:#e6c84a; }
.pw-s { text-align:center; font:600 14px/1.5 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.74); margin:0 auto; max-width:360px; text-wrap:balance; }
.pw-path { margin:18px -4px 0; }
.pw-moments { display:flex; flex-wrap:wrap; justify-content:center; gap:7px; margin-top:16px; }
.pw-moments span { padding:7px 12px; border-radius:999px; font:700 12.5px 'Plus Jakarta Sans',sans-serif; color:#f7eecb; background:rgba(230,200,74,0.1); border:1px solid rgba(230,200,74,0.3); }
.pw-box { margin-top:18px; padding:14px 15px; border-radius:18px; background:rgba(255,255,255,0.045); border:1px solid rgba(230,200,74,0.24); }
.pw-box-t { font:800 14.5px 'Plus Jakarta Sans',sans-serif; color:#f0ede6; margin-bottom:11px; }
.pw-tl-r { position:relative; display:flex; gap:12px; padding-bottom:11px; }
.pw-tl-r:last-child { padding-bottom:0; }
.pw-tl-r > i { position:relative; z-index:1; width:13px; height:13px; flex-shrink:0; margin-top:3px; border-radius:50%; box-sizing:border-box; background:#12301e; border:2.5px solid #e6c84a; }
.pw-tl-r.on > i { background:#e6c84a; }
.pw-tl-r:not(:last-child)::before { content:''; position:absolute; left:5.5px; top:9px; bottom:-6px; width:2px; background:rgba(230,200,74,0.35); }
.pw-tl-r b { display:block; font:800 13.5px/1.35 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.pw-tl-r span { display:block; font:600 13px/1.4 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.68); }
.pw-gains { list-style:none; margin:20px 0 0; padding:0; display:flex; flex-direction:column; gap:13px; }
.pw-gains li { display:flex; gap:12px; align-items:flex-start; }
.pw-gains li > span { width:34px; height:34px; flex-shrink:0; border-radius:11px; display:flex; align-items:center; justify-content:center; font-size:17px; background:rgba(230,200,74,0.12); color:#e6c84a; }
.pw-gains b { display:block; font:800 14.5px/1.35 'Plus Jakarta Sans',sans-serif; color:#f0ede6; }
.pw-gains i { display:block; font:600 12.5px/1.45 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.6); }
.pw-avis { margin:22px 0 0; padding:16px; border-radius:18px; text-align:center; background:rgba(255,255,255,0.035); }
.pw-avis div { color:#e6c84a; letter-spacing:.14em; font-size:14px; }
.pw-avis blockquote { margin:6px 0 8px; font:italic 600 18px/1.4 'Cormorant Garamond',Georgia,serif; color:#f7eecb; }
.pw-avis figcaption { font:700 12px/1.45 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.55); }
.pw-legal { margin:18px 0 0; font:500 11.5px/1.55 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); text-align:center; }
.pw-foot { flex-shrink:0; padding:12px 0 calc(8px + env(safe-area-inset-bottom)); background:#0a1a11; border-top:1px solid rgba(230,200,74,0.24); box-shadow:0 -14px 34px rgba(0,0,0,0.4); }
.pw-plans { display:flex; gap:8px; margin-bottom:10px; }
.pw-p { flex:1; min-width:0; display:flex; flex-direction:column; gap:1px; text-align:left; padding:9px 12px 10px; border-radius:15px; cursor:pointer; font-family:inherit; color:#f0ede6; background:rgba(255,255,255,0.04); border:1.5px solid rgba(255,255,255,0.14); }
.pw-p:not(.m) { flex:1.45; }
.pw-p.on { background:rgba(230,200,74,0.13); border-color:#e6c84a; }
.pw-p-h { display:flex; align-items:center; justify-content:space-between; gap:6px; font:800 12px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.7); min-height:18px; }
.pw-p-h em { font:800 11px 'Plus Jakarta Sans',sans-serif; font-style:normal; color:#fff; background:#1b8049; padding:2px 7px; border-radius:999px; }
.pw-p-v { font:900 20px/1.2 'Plus Jakarta Sans',sans-serif; white-space:nowrap; }
.pw-p-v small { font:700 12px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.65); }
.pw-p-s { font:700 11.5px/1.3 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.6); min-height:15px; }
.pw-p.on:not(.m) .pw-p-s { color:#f0d667; }
.pw-cta { display:block; width:100%; padding:16px 12px; border:0; border-radius:16px; cursor:pointer; font:800 17px 'Plus Jakarta Sans',sans-serif; color:#fff; background:linear-gradient(135deg,#b28a1b,#75560b); box-shadow:0 8px 26px rgba(168,128,26,0.42), inset 0 1px 0 rgba(255,255,255,0.22); }
.pw-cta:active { transform:scale(.985); }
.pw-cta:disabled { opacity:.7; }
.pw-due { margin:8px 0 0; min-height:17px; text-align:center; font:700 12.5px/1.35 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.82); }
.pw-sout { margin:4px 0 0; text-align:center; font:600 11.5px/1.35 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); }
.pw-links { display:flex; justify-content:center; gap:18px; margin-top:2px; }
.pw-links button, .pw-links a { padding:8px 4px; background:none; border:0; cursor:pointer; text-decoration:none; font:600 11.5px 'Plus Jakarta Sans',sans-serif; color:rgba(240,237,230,0.5); }
.pw-msg { margin:0 0 9px; padding:9px 12px; border-radius:12px; text-align:center; font:700 12.5px/1.45 'Plus Jakarta Sans',sans-serif; color:#ffdcb8; background:rgba(255,150,70,0.13); }
.pw-why { display:flex; flex-direction:column; gap:10px; margin-top:22px; }
.pw-why button { display:flex; justify-content:space-between; gap:10px; text-align:left; padding:16px; border-radius:15px; cursor:pointer; font:700 15.5px/1.35 'Plus Jakarta Sans',sans-serif; color:#f0ede6; background:rgba(255,255,255,0.045); border:1px solid rgba(230,200,74,0.3); }
.pw-why span { color:#e6c84a; }
.pw-2nd { display:block; margin:20px auto 0; padding:13px 20px; border-radius:14px; cursor:pointer; font:800 14.5px 'Plus Jakarta Sans',sans-serif; color:#f0d667; background:none; border:1px solid rgba(230,200,74,0.45); }
.pw-moon { text-align:center; font-size:46px; line-height:1; margin-bottom:6px; }
.pw-day { display:flex; align-items:center; gap:12px; padding:9px 0; border-top:1px solid rgba(255,255,255,0.07); font:600 13px 'Plus Jakarta Sans',sans-serif; }
.pw-box-t + .pw-day { border-top:0; padding-top:0; }
.pw-day span { width:52px; color:#e6c84a; font-weight:800; font-size:12.5px; }
.pw-day b { flex:1; font-weight:800; font-size:15px; color:#f0ede6; }
.pw-day i { font-style:normal; color:rgba(240,237,230,0.5); }
@media (max-height:720px) { .pw-t { font-size:24px; } .pw-sout { font-size:11px; } }

@media (prefers-reduced-motion: reduce) {
  .ah *, .ah > *, .ah-ask, .ob *, .pw { animation:none !important; transition:none !important; }
}
`;
if (HM_APPUI) {
  try {
    const el = document.createElement('style');
    el.textContent = APP_HOME_CSS;
    document.head.appendChild(el);
  } catch (e) {}
}

function appReduced() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
}
function appDayIndex() { return Math.floor(Date.parse(hmDay(0) + 'T12:00:00Z') / 86400000); }
/* « Mardi 25 novembre · 4 joumada ath-thania 1448 ». Le calendrier hégirien
   vient du système (Umm al-Qura) ; s'il n'est pas disponible, on n'affiche que
   la date grégorienne plutôt qu'une date fausse. */
function appDateLabel() {
  const d = new Date();
  let g = '';
  try { g = hmPremier(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })); } catch (e) {}
  g = g ? g.charAt(0).toUpperCase() + g.slice(1) : '';
  let h = '';
  try {
    const f = new Intl.DateTimeFormat('fr-FR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
    if (/islamic/.test(f.resolvedOptions().calendar || '')) h = f.format(d).replace(/\s*(AH|A\.H\.|apr\.? ?l[’']?H[ée]g\.?|ap\.? ?H\.?)\s*$/i, '').trim();
  } catch (e) {}
  return h ? g + ' · ' + h : g;
}
/* Part des mots du Coran lisible en terminant les seules sourates gratuites :
   le plafond du compte gratuit, calculé sur le corpus et non promis. */
function appFreeCeil(data) {
  if (!data || !data.surahs) return 0;
  const w = {};
  data.surahs.forEach(function (s) { if (s.free) s.ayahs.forEach(function (a) { a.words.forEach(function (x) { w[x.ar] = 1; }); }); });
  return cmpQuranPct(w, data);
}
/* Chiffre qui monte jusqu'à sa valeur à l'ouverture. */
function AppCount({ n, dec }) {
  const to = Number(n) || 0;
  const [v, setV] = React.useState(function () { return appReduced() ? to : 0; });
  React.useEffect(function () {
    if (!to || appReduced()) { setV(to); return; }
    let raf = 0, t0 = 0;
    const from = 0;
    function step(t) {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / 1000);
      setV(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    // Filet : si l'animation est suspendue (app en arrière-plan, onglet
    // caché), le chiffre ne doit jamais rester figé à mi-course.
    const done = setTimeout(function () { cancelAnimationFrame(raf); setV(to); }, 1300);
    return function () { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [to]);
  return <>{dec ? cmpFmt(v) : Math.round(v).toLocaleString('fr-FR')}</>;
}
/* Anneau doré qui se remplit à l'ouverture. */
function AppRing({ pct, size, stroke, children }) {
  const [v, setV] = React.useState(0);
  React.useEffect(function () {
    const t = setTimeout(function () { setV(pct); }, appReduced() ? 0 : 150);
    return function () { clearTimeout(t); };
  }, [pct]);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, (v || 0) / 100));
  return (
    <div className="ah-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <defs>
          <linearGradient id="ahRingG" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f7e08a" />
            <stop offset="100%" stopColor="#a8801a" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
        {p > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ahRingG)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} style={{ transition: 'stroke-dashoffset 1.5s cubic-bezier(.2,.8,.2,1)', filter: 'drop-shadow(0 0 6px rgba(230,200,74,0.45))' }} />}
      </svg>
      <div className="ah-ring-c">{children}</div>
    </div>
  );
}
/* Étoile à huit branches, motif de fond des grandes cartes. */
function AppStar() {
  return (
    <svg className="ah-star" viewBox="0 0 100 100" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        <rect x="21" y="21" width="58" height="58" />
        <rect x="21" y="21" width="58" height="58" transform="rotate(45 50 50)" />
        <circle cx="50" cy="50" r="17" />
        <circle cx="50" cy="50" r="40" strokeDasharray="2 4" />
      </g>
    </svg>
  );
}

/* Fin de partie (app) : proposer le rappel quotidien au moment de la réussite,
   une seule fois. C'est la notification qui fait revenir le lendemain. */
const HM_NOTIF_ASK_KEY = 'hm_notif_ask_v1';
function AppRappelAsk() {
  const [pref, setPref] = React.useState(hmNotifPref);
  const [hidden, setHidden] = React.useState(function () { try { return !!localStorage.getItem(HM_NOTIF_ASK_KEY); } catch (e) { return false; } });
  const [msg, setMsg] = React.useState('');
  if (!HM_NATIVE) return null;
  if (msg) return <p className="ah-ask-msg">{msg}</p>;
  if (pref.on || hidden) return null;
  function later() { try { localStorage.setItem(HM_NOTIF_ASK_KEY, '1'); } catch (e) {} setHidden(true); }
  function on() {
    const next = Object.assign({}, pref, { on: true });
    try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(next)); localStorage.setItem(HM_NOTIF_ASK_KEY, '1'); } catch (e) {}
    setPref(next);
    if (!window.HMNative) { setMsg('Aperçu : dans l’app, un rappel arrivera chaque jour à ' + next.hour + ' h.'); return; }
    hmAppScheduleDaily().then(function (ok) {
      if (ok) { setMsg('C’est noté : un rappel chaque jour à ' + next.hour + ' h. L’heure se change dans « Aujourd’hui ».'); return; }
      const off = Object.assign({}, next, { on: false });
      try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(off)); } catch (e) {}
      setPref(off);
      setMsg('Notifications refusées : tu peux les activer dans Réglages › Héritage ☾.');
    });
  }
  return (
    <div className="ah-ask">
      <div className="ah-row">
        <span className="ah-ic"><AppIcon id="bell" size={20} /></span>
        <div className="ah-row-x">
          <div className="ah-row-t">Garde ta série</div>
          <div className="ah-row-d">Un rappel chaque jour à {pref.hour} h, seulement si tu n’as pas encore fait ton verset.</div>
        </div>
      </div>
      <div className="ah-ask-b">
        <button className="ah-ask-yes" onClick={on}>Activer le rappel</button>
        <button className="ah-ask-no" onClick={later}>Plus tard</button>
      </div>
    </div>
  );
}

/* ── Accueil en 3 questions (app, 1re ouverture) ──
   Avant la 1re leçon : objectif, niveau, heure du rappel. Ça engage la
   personne, et la fenêtre Pro parle ensuite de SON objectif. Réponses en local
   (hm_onboard_v1) + événements d'entonnoir, remontés au compte à l'inscription. */
const HM_ONBOARD_KEY = 'hm_onboard_v1';
function hmOnboard() { try { return JSON.parse(localStorage.getItem(HM_ONBOARD_KEY) || 'null'); } catch (e) { return null; } }
/* Programme « invocations » : les trois offertes d'abord, puis les plus demandées. */
const HM_INV_PATH = ['yunus', 'moussa', 'ayyoub', 'sharh', 'hasbuna', 'hasana'];
/* ═══ Premiers écrans (24/12/2026) ═══
   App, tout premier lancement : une phrase, le 1er verset d'Al-Fâtiha mot à mot,
   un bouton. Puis trois questions, puis le programme de la personne, puis la
   leçon. Avant, les réponses ne servaient à rien de visible, et l'offre arrivait
   sans lien avec elles. `hello` = afficher l'écran d'accueil (app, sans compte). */
function AppOnboard({ onDone, hello, onLogin, onVideo }) {
  const video = useVideos(1)[0];
  const [step, setStep] = React.useState(hello ? -1 : 0);
  const [ans, setAns] = React.useState({});
  const [data, setData] = React.useState(cmpDataCache);
  const [invs, setInvs] = React.useState(invDataCache);
  const [notifNo, setNotifNo] = React.useState(false);
  React.useEffect(function () {
    let alive = true;
    cmpLoadData().then(function (d) { if (alive) setData(d); }).catch(function () {});
    invLoadData().then(function (d) { if (alive) setInvs(d); }).catch(function () {});
    if (hello) hmFunnel('onb', 'accueil');
    return function () { alive = false; };
  }, []);
  const Q = [
    { k: 'goal', t: 'Qu’est-ce que tu veux apprendre ?', o: [['priere', '🤲 Comprendre ma prière'], ['invocations', '🌙 Apprendre des invocations'], ['coran', '📖 Comprendre le Coran'], ['arabe', '🔤 Apprendre l’arabe du Coran'], ['enfants', '🌱 Transmettre à mes enfants']] },
    { k: 'level', t: 'Où en es-tu avec l’arabe ?', o: [['zero', 'Je ne le lis pas'], ['lit', 'Je le lis sans comprendre'], ['mots', 'Je comprends quelques mots']] },
    /* 08/12/2026 : la 3e question fixe l'heure du rappel, et c'est le moment où
       l'on demande l'autorisation des notifications. App seulement : sur le site
       le rappel passe par l'e-mail, à heure fixe. */
    { k: 'hour', t: 'À quelle heure veux-tu ton rappel ?', o: [['8', '🌅 Le matin, vers 8 h'], ['13', '☀️ À midi, vers 13 h'], ['19', '🌇 Le soir, vers 19 h'], ['22', '🌙 Avant de dormir, vers 22 h']] },
  ].filter(function (q) { return q.k !== 'hour' || HM_NATIVE; });
  function tap() { if (window.HMNative && window.HMNative.tap) window.HMNative.tap(); }
  function pick(k, v) {
    tap();
    const next = Object.assign({}, ans, { [k]: v });
    setAns(next);
    hmFunnel('onb', k + '-' + v);
    setStep(step + 1);
    if (step < Q.length - 1) return;
    try { localStorage.setItem(HM_ONBOARD_KEY, JSON.stringify(Object.assign({ at: Date.now() }, next))); } catch (e) {}
    if (next.hour) {
      const pref = Object.assign({}, hmNotifPref(), { on: true, hour: +next.hour });
      try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(pref)); localStorage.setItem(HM_NOTIF_ASK_KEY, '1'); } catch (e) {}
      if (window.HMNative) {
        hmAppScheduleDaily().then(function (ok) {
          hmFunnel(ok ? 'rappel_on' : 'rappel_refus', 'onboard');
          if (!ok) { setNotifNo(true); try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(Object.assign({}, pref, { on: false }))); localStorage.removeItem(HM_NOTIF_ASK_KEY); } catch (e) {} }
        });
      }
    }
  }

  /* ── Écran d'accueil ── */
  if (step < 0) {
    const fat = data && data.surahs ? data.surahs.find(function (s) { return s.surah === 1; }) : null;
    return (
      <ModalPortal><div className="ob ob-hello">
        <div className="ob-mid">
          <img className="ob-logo" src="/favicon-192.png" alt="Héritage Musulman" width="76" height="76" />
          <h1 className="ob-t c">Tu récites Al-Fâtiha au moins <span>17 fois par jour</span>.</h1>
          <p className="ob-s c">Et si tu comprenais chaque mot ?</p>
          <div className="ob-verse" translate="no">
            {fat && fat.ayahs[0].words.map(function (w, i) {
              return <span key={i} style={{ animationDelay: (0.5 + i * 0.55) + 's' }}><b lang="ar">{w.ar}</b><i>{w.fr}</i></span>;
            })}
          </div>
        </div>
        <button className="ah-cta" onClick={function () { tap(); hmFunnel('onb', 'commencer'); setStep(0); }}>Commencer</button>
        {video && onVideo && (
          <button className="ob-video" onClick={function () { tap(); hmFunnel('onb', 'video-' + video.id); onVideo(video.page); }}>
            <span><small>Tu viens de la vidéo ?</small><b translate="no">{video.t}</b></span><i aria-hidden="true">›</i>
          </button>
        )}
        <button className="ah-link" onClick={onLogin}>J’ai déjà un compte</button>
        <p className="ah-proof" style={{ margin: '6px 0 0' }}><b>{MEMBERS_COUNT} membres</b> apprennent déjà avec Héritage</p>
      </div></ModalPortal>
    );
  }

  /* ── Le programme ── */
  if (step >= Q.length) {
    const inv = ans.goal === 'invocations';
    const prog = data ? hmProgram(data, cmpLoad()) : null;
    const list = inv
      ? (invs ? HM_INV_PATH.map(function (id) { return invs.items.find(function (x) { return x.id === id; }); }).filter(Boolean) : [])
      : prog ? prog.items : [];
    const sub = inv ? 'Une invocation du Coran pour chaque moment, à apprendre par cœur.'
      : ans.goal === 'coran' ? 'On commence par les sourates de ta prière, puis tout le Juz ‘Amma.'
      : ans.goal === 'arabe' ? 'Des mots que tu retrouveras partout dans le Coran, sourate après sourate.'
      : ans.goal === 'enfants' ? 'Les premières sourates qu’on apprend enfant : comprends-les pour mieux les transmettre.'
      : 'Les sourates que tu récites dans ta prière, une par une, mot à mot.';
    const lvl = ans.level === 'zero' ? 'Tout est écrit aussi en phonétique : pas besoin de savoir lire l’arabe.'
      : ans.level === 'lit' ? 'Tu sais déjà lire. Il ne manque que le sens.'
      : 'Tu vas reconnaître des mots dès la première leçon.';
    return (
      <ModalPortal><div className="ob">
        <div className="ob-mid top">
          <div className="ah-eye" style={{ textAlign: 'center' }}>✦ Ton programme est prêt</div>
          <h1 className="ob-t c" style={{ marginTop: 8 }}>{inv ? <>Six moments,<br /><span>six invocations</span></> : <>Six sourates,<br /><span>chaque mot compris</span></>}</h1>
          <p className="ob-s c">{sub}</p>
          <div className="ob-list">
            {list.map(function (x, i) {
              return (
                <div key={x.id} className={'ob-r' + (i === 0 ? ' on' : '')} style={{ animationDelay: (0.1 + i * 0.09) + 's' }}>
                  <span className="ob-r-n">{i + 1}</span>
                  <span className="ob-r-x"><b translate="no">{inv ? x.title : x.name}</b><small>{inv ? x.sit : x.fr + ' · ' + x.words + ' mots'}</small></span>
                  <span className={'ob-r-c' + (x.free ? '' : ' pro')}>{x.free ? 'Gratuit' : 'Pro'}</span>
                </div>
              );
            })}
          </div>
          {!inv && prog && prog.pct > 0 && <p className="ob-stat">Ces <b>{prog.words} mots</b> couvrent déjà <b>{cmpFmt(prog.pct)} %</b> des mots du Coran.</p>}
          <p className="ob-lvl">{lvl}{ans.hour && !notifNo ? ' Ton rappel : chaque jour à ' + ans.hour + ' h.' : ''}</p>
        </div>
        <div className="ob-foot"><button className="ah-cta" onClick={function () { tap(); hmFunnel('onb', 'programme-ok'); onDone(ans); }}>{inv ? 'Commencer la 1re invocation' : 'Commencer ma 1re leçon'}</button></div>
      </div></ModalPortal>
    );
  }

  const q = Q[step];
  return (
    <ModalPortal><div className="ob">
      <div className="ob-steps">{Q.map(function (_, i) { return <i key={i} className={i <= step ? 'on' : ''} />; })}</div>
      <h2 className="ob-t">{q.t}</h2>
      <div className="ob-o">
        {q.o.map(function (o) { return <button key={o[0]} onClick={function () { pick(q.k, o[0]); }}>{o[1]}</button>; })}
      </div>
      {(step > 0 || hello) && <button className="ah-link" style={{ marginTop: 14 }} onClick={function () { setStep(step - 1); }}>← Retour</button>}
    </div></ModalPortal>
  );
}

/* Carte « Ton programme » de l'accueil : où j'en suis, quoi maintenant. */
function AppProgram({ data, st, isPro, onOpen, onInv }) {
  useStoreTick();
  const inv = ((hmOnboard() || {}).goal) === 'invocations';
  const [invs, setInvs] = React.useState(invDataCache);
  React.useEffect(function () { if (inv && !invs) invLoadData().then(setInvs).catch(function () {}); }, []);
  const trial = hmTrialNow();
  const prog = data ? hmProgram(data, st) : null;
  const learned = invLoad().learned;
  const nextInv = inv && invs ? HM_INV_PATH.map(function (id) { return invs.items.find(function (x) { return x.id === id; }); }).find(function (x) { return x && !learned[x.id]; }) : null;
  if (!prog) return null;
  const cur = prog.next ? prog.next.s : prog.after;
  const todayDone = st.lastDay === hmDay(0);
  return (
    <section className="ah-card ah-prg">
      <div className="ah-h">
        <span className="ah-h-t">{trial ? 'Jour ' + Math.min(7, trial.day) + ' sur 7' : 'Ton programme'}</span>
        <span className="ah-h-k">{prog.done}/{prog.items.length} sourates</span>
      </div>
      <HmPath items={prog.items} onPick={function (it) { onOpen(it.s); }} />
      {cur && (
        <button className="ah-prg-n" onClick={function () { onOpen(cur); }}>
          <span className="ah-row-x">
            <small>{trial && !todayDone ? 'La sourate du jour' : prog.done === prog.items.length ? 'La suite' : 'Prochaine étape'}</small>
            <b><span translate="no">{cur.name}</span>{prog.next && prog.next.step ? ', leçon ' + prog.next.step : ''}</b>
            <i>{cur.free || isPro ? cur.fr : '1er verset offert'}</i>
          </span>
          <span className="ah-q-go">Go ›</span>
        </button>
      )}
      {nextInv && (
        <button className="ah-prg-n" onClick={function () { onInv(nextInv); }}>
          <span className="ah-row-x"><small>Ton invocation</small><b translate="no">{nextInv.title}</b><i>{nextInv.sit}</i></span>
          <span className="ah-q-go">Go ›</span>
        </button>
      )}
    </section>
  );
}

function AppHome({ navigate }) {
  const { user, isPro, openAuth, openQuickCheckout } = useAuth();
  const [webOn, toggleWeb, webInit] = useWebRappel(HM_NATIVE ? null : user);
  useStoreTick();
  const [st, setSt] = React.useState(cmpLoad);
  const [data, setData] = React.useState(cmpDataCache);
  const [notif, setNotif] = React.useState(hmNotifPref);
  const [notifMsg, setNotifMsg] = React.useState('');
  const [shareMsg, setShareMsg] = React.useState('');
  const [hi, setHi] = React.useState(function () { return appDayIndex() % APP_HADITHS.length; });
  const [scaleOn, setScaleOn] = React.useState(false);
  const [, setTick] = React.useState(0);
  const touchX = React.useRef(null);
  React.useEffect(function () {
    let alive = true;
    cmpLoadData().then(function (d) { if (alive) setData(d); }).catch(function () {});
    function refresh() { setSt(cmpLoad()); setTick(function (t) { return t + 1; }); }
    window.addEventListener('hm-resume', refresh);
    window.addEventListener('focus', refresh);
    const t = setTimeout(function () { setScaleOn(true); }, appReduced() ? 0 : 400);
    return function () { alive = false; clearTimeout(t); window.removeEventListener('hm-resume', refresh); window.removeEventListener('focus', refresh); };
  }, []);
  const guest = !user;
  React.useEffect(function () { if (user && !isPro) hmFunnel('vue', 'accueil-app'); }, [user, isPro]);

  const today = cmpTodayStr();
  const daily = React.useMemo(function () { return cmpDailyPick(data, today); }, [data, today]);
  const freeCeil = React.useMemo(function () { return appFreeCeil(data); }, [data]);
  const streak = guest ? 0 : cmpLiveStreak(st);
  const doneToday = !guest && !!(st.daily && st.daily[today] != null);
  const playedToday = st.lastDay === today;
  const first = !guest && !(st.plays > 0) && !doneToday;
  const words = guest ? 0 : cmpLearnedCount(st.words);
  const colPct = guest || !data ? 0 : cmpCollectionPct(st.words);
  const quranPct = guest || !data ? 0 : cmpQuranPct(st.words, data);
  const maxPct = data ? cmpMaxQuranPct(data) : 0;
  const lvl = cmpLevel(st.xp);
  const dailyCount = Object.keys(st.daily || {}).length;
  const fatiha = data && data.surahs ? data.surahs.find(function (x) { return x.surah === 1; }) : null;
  const nSurahs = data && data.surahs ? data.surahs.length : 38;
  const firstName = user && user.displayName ? user.displayName.trim().split(/\s+/)[0] : '';
  const played = guest ? {} : hmPlayedToday();
  const cmpTried = hmAppTrialUsed('cmp');
  const kept = guest && cmpTried ? cmpLearnedCount(st.words) : 0;
  const leftMs = Math.max(0, hmNextMidnight() - Date.now());

  function tap() { if (window.HMNative) window.HMNative.tap(); }
  function play(id) { tap(); navigate(id); }
  function openDaily() { tap(); if (!doneToday) hmWantDaily = true; navigate('comprendre'); }
  /* 'accueil' = tout premier lancement de l'app, sans compte ; 'questions' =
     premier départ depuis la carte du haut. Gardé en état : l'autorisation des
     notifications fait redessiner la page au milieu du parcours. */
  const newcomer = function () { return HM_NATIVE && user === null && !hmOnboard() && !hmAppTrialUsed('cmp') ? 'accueil' : false; };
  const [onboard, setOnboard] = React.useState(newcomer);
  React.useEffect(function () {
    if (user) setOnboard(function (o) { return o === 'accueil' ? false : o; });
    else if (newcomer()) setOnboard('accueil');
  }, [user]);
  function openFirst() {
    tap();
    if (!hmOnboard()) { setOnboard('questions'); return; }
    hmWantOpen = { surah: 1 }; navigate('comprendre');
  }
  function guestGo() { tap(); if (cmpTried) { hmAuthNote = hmKeepNote(kept); openAuth('signup'); } else if (!hmOnboard()) setOnboard('questions'); else navigate('comprendre'); }
  function openSurah(s) { tap(); hmWantOpen = { id: s.id }; navigate('comprendre'); }
  function buyPro() { tap(); hmFunnelLast = 'accueil-app'; openQuickCheckout(); }
  function nextHadith(step) { setHi(function (i) { return (i + (step || 1) + APP_HADITHS.length) % APP_HADITHS.length; }); }

  function toggleNotif() {
    const next = Object.assign({}, notif, { on: !notif.on });
    try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(next)); } catch (e) {}
    setNotif(next);
    if (!window.HMNative) { setNotifMsg(next.on ? 'Aperçu : dans l’app, une notification arrivera chaque jour à ' + next.hour + ' h.' : ''); return; }
    hmAppScheduleDaily().then(function (ok) {
      if (next.on && !ok) {
        const off = Object.assign({}, next, { on: false });
        try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(off)); } catch (e) {}
        setNotif(off);
        setNotifMsg('Notifications refusées : active-les dans Réglages › Héritage ☾.');
      } else setNotifMsg(next.on ? 'C’est noté : rappel chaque jour à ' + next.hour + ' h, sauf si tu as déjà fait ton verset.' : '');
    });
  }
  function setHour(h) {
    const next = Object.assign({}, notif, { hour: h });
    try { localStorage.setItem(HM_NOTIF_KEY, JSON.stringify(next)); } catch (e) {}
    setNotif(next);
    hmAppScheduleDaily();
  }
  function share() {
    tap();
    const url = 'https://heritage-musulman.com/?utm_source=app&utm_medium=partage';
    const text = 'J’apprends à comprendre le Coran mot à mot avec Héritage Musulman. Essaie, c’est gratuit :';
    if (navigator.share) { navigator.share({ title: 'Héritage Musulman', text: text, url: url }).catch(function () {}); return; }
    try { navigator.clipboard.writeText(text + ' ' + url); setShareMsg('Lien copié : colle-le dans un message.'); } catch (e) {}
  }

  // Progression par activité (compte connecté).
  const qs = [];
  if (!guest) { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('quiz_score_') === 0) { const s = appReadScore(k); if (s) qs.push(s); } }); } catch (e) {} }
  const qAvg = qs.length ? Math.round(qs.reduce(function (a, s) { return a + s.correct / s.total * 100; }, 0) / qs.length) : 0;
  const btBest = guest ? null : appBtScores().reduce(function (m, l) { return l.score && (!m || l.score.correct > m.correct) ? { correct: l.score.correct, label: l.label } : m; }, null);
  const test = guest ? null : hmRead(HM_TEST_KEY, null);

  const invN = guest ? 0 : invLearnedCount();
  const acts = [
    { id: 'comprendre', title: 'Comprendre le Coran', desc: 'Le Coran mot à mot, un verset à la fois', color: '#e6c84a',
      line: words ? words + ' mots appris · ' + colPct + ' % du Juz ‘Amma' : 'Commence par Al-Fâtiha', bar: colPct },
    { id: 'invocations', title: 'Invocations du Coran', desc: 'Les mots des prophètes, à apprendre par cœur', color: '#fbbf77', icon: 'hands',
      line: invN ? invN + (invN > 1 ? ' invocations apprises' : ' invocation apprise') : 'Yûnus, Moussa, Ayyoub · gratuites', bar: invN * 4 },
    { id: 'blind-test', title: 'Blind Test', desc: 'Écoute un verset, devine la sourate', color: '#4ade80',
      line: btBest ? 'Record ' + btBest.correct + '/10 · ' + btBest.label : 'Pas encore joué', bar: btBest ? btBest.correct * 10 : 0 },
    { id: 'quiz', title: 'Quiz islamiques', desc: '740 questions, 8 thèmes, 3 niveaux', color: '#60a5fa',
      line: qs.length ? qs.length + (qs.length > 1 ? ' niveaux joués' : ' niveau joué') + ' · moyenne ' + qAvg + ' %' : 'Pas encore joué', bar: qAvg },
    { id: 'test', title: 'Test Al-Fâtiha', desc: 'Combien de mots de ta prière comprends-tu ?', color: '#f0abfc', icon: 'mosque',
      line: test && test.pct != null ? 'Ton score : ' + test.pct + ' %' : 'Une minute pour le savoir', bar: test && test.pct != null ? test.pct : 0 },
  ];
  const quests = [
    { k: 'daily', t: 'Le verset du jour', d: 'Un nouveau verset, mot à mot', ok: doneToday, go: openDaily },
    { k: 'bt', t: 'Une partie de Blind Test', d: '10 manches : devine la sourate', ok: !!played.bt, go: function () { play('blind-test'); } },
    { k: 'quiz', t: 'Un quiz', d: '10 questions sur l’islam', ok: !!played.quiz, go: function () { play('quiz'); } },
  ];
  const nQ = quests.filter(function (q) { return q.ok; }).length;
  const h = APP_HADITHS[hi];
  const pctOf = function (x) { return maxPct ? Math.max(0, Math.min(100, x / maxPct * 100)) : 0; };

  // Carte principale : texte arabe tiré du corpus (jamais écrit à la main).
  const heroAyah = guest || first ? (fatiha && fatiha.ayahs[0]) : (daily && daily.ayahs[0]);
  const heroAr = heroAyah ? heroAyah.words.map(function (w) { return w.ar; }).join(' ') : '';

  /* Site : l'invité peut écouter et lire librement, on l'emmène donc droit à
     Al-Fâtiha. App : l'invité passe par l'essai (AppGate). */
  if (onboard) return <AppOnboard hello={onboard === 'accueil'} onLogin={function () { openAuth('login'); }} onVideo={function (p) { setOnboard(false); navigate(hmRoute(p)); }} onDone={function (a) {
    setOnboard(false);
    if (a.goal === 'invocations') { navigate('invocations/' + HM_INV_PATH[0]); return; }
    if (!guest || !HM_NATIVE) hmWantOpen = { surah: 1 };
    navigate('comprendre');
  }} />;
  const store = hmStoreCached();

  return (
    <main className="ah">
      <header className="ah-top">
        <img className="ah-logo" src="/favicon-192.png" alt="" width="44" height="44" />
        <div className="ah-hello">
          <div className="ah-salam">As-salâmu ‘alaykum{firstName ? ',' : ''}</div>
          <div className="ah-name">{firstName || 'Bienvenue'}{isPro && !guest && <span className="ah-pchip">PRO</span>}</div>
          <div className="ah-date">{appDateLabel()}</div>
        </div>
        {!guest && (
          <div className={'ah-streak' + (streak > 0 ? ' on' : '')} title="Jours d'affilée">
            <span className="ah-flame" aria-hidden="true">🔥</span>{streak}
          </div>
        )}
      </header>
      <AppBilling />

      {guest ? (
        <div className="ah-hero" role="button" tabIndex={0} onClick={guestGo}>
          <AppStar />
          <div className="ah-eye">◆ Bienvenue</div>
          <div className="ah-hero-t">{kept ? <>Tu comprends déjà <span style={{ whiteSpace: 'nowrap' }}>{kept} mot{kept > 1 ? 's' : ''}</span></> : <>Comprends ce que <span>tu récites</span></>}</div>
          <div className="ah-hero-s">{cmpTried
            ? (kept ? 'Crée ton compte gratuit : il les garde, et la leçon 2 d’Al-Fâtiha t’attend.' : 'La leçon 2 d’Al-Fâtiha t’attend. Crée ton compte gratuit pour continuer.')
            : 'Commence par Al-Fâtiha : écoute chaque mot et découvre son sens. Sans compte.'}</div>
          {heroAr && !cmpTried && <div className="ah-ar" lang="ar">{heroAr}</div>}
          <span className="ah-cta">{cmpTried ? 'Continuer' : 'Commencer'} <span aria-hidden="true">→</span></span>
          <button className="ah-link" onClick={function (e) { e.stopPropagation(); openAuth('login'); }}>J’ai déjà un compte</button>
        </div>
      ) : (
        <div className={'ah-hero' + (doneToday ? ' done' : '')} role="button" tabIndex={0} onClick={first ? openFirst : openDaily}>
          <AppStar />
          <div className="ah-eye">{first ? '◆ Ta première leçon' : doneToday ? '✓ Verset du jour fait' : '☀️ Verset du jour'}</div>
          <div className="ah-hero-t">{first
            ? <>Al-Fâtiha, <span>mot à mot</span></>
            : doneToday ? <>Bārakallāhu <span>fīk</span></>
            : daily ? <span translate="no" style={{ color: '#f0ede6' }}>{daily.name}</span> : 'Un verset, mot à mot'}</div>
          <div className="ah-hero-s">{first
            ? 'La sourate de chacune de tes prières. Écoute chaque mot, découvre son sens, puis joue.'
            : doneToday ? 'Nouveau verset dans ' + Math.floor(leftMs / 3600000) + ' h ' + pad2(Math.floor(leftMs % 3600000 / 60000)) + '. En attendant, révise une sourate.'
            : daily ? 'Verset ' + daily.ayahs[0].n + ' · ' + daily.ayahs[0].words.length + ' mots à comprendre' : 'Écoute, comprends chaque mot, puis joue.'}</div>
          {heroAr && !doneToday && <div className="ah-ar" lang="ar">{heroAr}</div>}
          {!first && !doneToday && streak > 0 && !playedToday && (
            <div className="ah-risk"><span aria-hidden="true">🔥</span> Joue aujourd’hui pour garder ta série de {streak} jour{streak > 1 ? 's' : ''}.</div>
          )}
          <span className="ah-cta">{first ? 'Commencer la leçon' : doneToday ? 'Réviser une sourate' : 'Commencer'} <span aria-hidden="true">→</span></span>
        </div>
      )}
      {guest && <p className="ah-proof"><b>{MEMBERS_COUNT} membres</b> apprennent déjà avec Héritage</p>}
      <AppVideo isPro={isPro} onOpen={function (p) { play(hmRoute(p)); }} />
      {!HM_NATIVE && (guest || st.plays > 0) && <AppInstall />}
      {!guest && !first && <AppProgram data={data} st={st} isPro={isPro} onOpen={openSurah} onInv={function (x) { play('invocations/' + x.id); }} />}

      {!guest && (
        <section className="ah-card">
          <div className="ah-h">
            <span className="ah-h-t">Ta progression</span>
            <button className="ah-h-go" onClick={function () { play('profile'); }}>Détails ›</button>
          </div>
          <div className="ah-prog-top">
            <AppRing pct={colPct} size={118} stroke={11}>
              <span className="ah-ring-v"><AppCount n={colPct} /><small>%</small></span>
              <span className="ah-ring-k">du Juz ‘Amma<br />compris</span>
            </AppRing>
            <div className="ah-side">
              <div className="ah-lvl">Niveau {lvl.n} <span>{lvl.need - lvl.inLevel} pts avant le {lvl.n + 1}</span></div>
              <div className="ah-bar"><i style={{ width: (scaleOn ? lvl.inLevel / lvl.need * 100 : 0) + '%' }} /></div>
              <div className="ah-quran">Tu lis <b><AppCount n={quranPct} dec /> %</b> des mots du Coran</div>
            </div>
          </div>
          <CmpWeek st={st} size={31} />
          <div className="ah-stats">
            <div><b><AppCount n={words} /></b><span>mots appris</span></div>
            <div><b><AppCount n={streak} /></b><span>jours de série</span></div>
            <div><b><AppCount n={st.xp || 0} /></b><span>points</span></div>
            <div><b><AppCount n={dailyCount} /></b><span>versets du jour</span></div>
          </div>
        </section>
      )}

      {!guest && (
        <section className="ah-card">
          <div className="ah-h">
            <span className="ah-h-t">Défis du jour</span>
            <span className="ah-h-k">{nQ}/3</span>
          </div>
          <div className="ah-qbar"><i style={{ width: (scaleOn ? nQ / 3 * 100 : 0) + '%' }} /></div>
          {quests.map(function (q, i) {
            return (
              <button key={q.k} className={'ah-q' + (q.ok ? ' ok' : '') + (i === 0 ? ' first' : '')} onClick={q.go}>
                <span className="ah-q-dot">{q.ok ? '✓' : ''}</span>
                <span className="ah-q-t">{q.t}<small>{q.d}</small></span>
                <span className="ah-q-go">{q.ok ? 'Fait' : 'Go ›'}</span>
              </button>
            );
          })}
          {nQ === 3 && <p className="ah-q-all">Journée complète, mâ shâ Allah. À demain !</p>}
        </section>
      )}

      {!HM_NATIVE && !guest && webInit === false && <WebRappelCard home on={!!webOn} onToggle={toggleWeb} />}
      {HM_NATIVE && !guest && !notif.on && (
        <section className="ah-card ah-row">
          <span className="ah-ic"><AppIcon id="bell" size={20} /></span>
          <div className="ah-row-x">
            <div className="ah-row-t">Active ton rappel quotidien</div>
            <div className="ah-row-d">Chaque jour à{' '}
              <select value={notif.hour} onChange={function (e) { setHour(+e.target.value); }} className="app-hour" aria-label="Heure du rappel">
                {[7, 8, 9, 12, 13, 17, 18, 19, 20, 21, 22].map(function (hh) { return <option key={hh} value={hh}>{hh} h</option>; })}
              </select>, pour ne pas casser ta série.
            </div>
          </div>
          <button role="switch" aria-checked={notif.on} aria-label="Rappel quotidien" className={'app-switch' + (notif.on ? ' on' : '')} onClick={toggleNotif}><span /></button>
        </section>
      )}
      {!guest && !notif.on && notifMsg && <p className="ah-note">{notifMsg}</p>}

      <p className="ah-sec">{guest ? 'Ou découvre une autre activité' : 'Tes activités'}</p>
      {acts.map(function (a) {
        const tried = guest && hmAppTrialUsed(hmAppTrialKind(a.id));
        return (
          <div key={a.id} className="ah-act" role="button" tabIndex={0} onClick={function () { play(a.id); }}
            style={{ borderColor: a.color + '4d', background: 'radial-gradient(90% 120% at 0% 0%, ' + a.color + '24, transparent 60%), linear-gradient(160deg, rgba(255,255,255,0.05), rgba(255,255,255,0.012))' }}>
            <span className="ah-act-ic" style={{ color: a.color, borderColor: a.color + '66', background: a.color + '17', boxShadow: '0 0 22px ' + a.color + '26' }}><AppIcon id={a.icon || a.id} size={27} /></span>
            <span className="ah-act-x">
              <span className="ah-act-t">{a.title}</span>
              <span className="ah-act-d">{a.desc}</span>
              {guest
                ? (tried ? <span className="ah-act-p" style={{ color: 'rgba(240,237,230,0.42)' }}>Essai fait · compte gratuit pour continuer</span> : null)
                : <span className="ah-act-p" style={{ color: a.color }}>{a.line}</span>}
              {!guest && a.bar > 0 && <span className="ah-act-bar"><i style={{ width: (scaleOn ? Math.max(3, Math.min(100, a.bar)) : 0) + '%', background: a.color }} /></span>}
            </span>
            <span className="ah-act-go">Jouer</span>
          </div>
        );
      })}

      <section className="ah-hadith" onClick={function () { nextHadith(1); }}
        onTouchStart={function (e) { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={function (e) { const x0 = touchX.current; touchX.current = null; if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { e.preventDefault(); nextHadith(dx < 0 ? 1 : -1); } }}>
        <div className="ah-h">
          <span className="ah-h-t">Pourquoi apprendre ?</span>
          <span className="ah-h-k">Hadith du jour</span>
        </div>
        <figure key={hi} className="ah-hq">
          <span className="ah-hq-mark" aria-hidden="true">”</span>
          <blockquote>« {h.t} »</blockquote>
          <figcaption>Le Prophète ﷺ · {h.s}</figcaption>
        </figure>
        <div className="ah-dots">
          {APP_HADITHS.map(function (_, i) {
            return <button key={i} className={i === hi ? 'on' : ''} aria-label={'Hadith ' + (i + 1)} onClick={function (e) { e.stopPropagation(); setHi(i); }} />;
          })}
        </div>
      </section>

      {(!guest || (HM_NATIVE && cmpTried)) && !isPro && data && (
        <div className="ah-pro" role="button" tabIndex={0} onClick={buyPro}>
          <AppStar />
          <div className="ah-pro-eye">✦ HÉRITAGE PRO</div>
          <div className="ah-pro-t">Comprends tout le <span>Juz ‘Amma</span></div>
          <div className="ah-pro-s">Les {nSurahs} sourates mot à mot, les {INV_N} invocations, et les jeux sans limite.</div>
          <div className="ah-scale" aria-hidden="true">
            <span className="ah-scale-free" style={{ width: pctOf(freeCeil) + '%' }} />
            <span className="ah-scale-me" style={{ width: (scaleOn && quranPct > 0 ? Math.max(2, pctOf(quranPct)) : 0) + '%' }} />
            <span className="ah-scale-pro">✦</span>
          </div>
          <div className="ah-scale-k">
            <span className="me">Toi aujourd’hui<b>{cmpFmt(quranPct)} %</b></span>
            {freeCeil > quranPct && <span>Gratuit<b>{cmpFmt(freeCeil)} %</b></span>}
            <span className="pro">Avec Pro<b>{cmpFmt(maxPct)} %</b></span>
          </div>
          <div className="ah-pro-k">part des mots du Coran que tu sais lire</div>
          <span className="ah-cta">{!HM_NATIVE || (store && store.trialDays) ? 'Essayer ' + (HM_NATIVE ? store.trialDays : PRO_TRIAL_DAYS) + ' jours gratuits' : 'Découvrir le Pro'} <span aria-hidden="true">→</span></span>
        </div>
      )}

      {!HM_NATIVE && !guest && webInit === true && <WebRappelCard home on={!!webOn} onToggle={toggleWeb} />}
      {HM_NATIVE && !guest && notif.on && (
        <section className="ah-card ah-row">
          <span className="ah-ic"><AppIcon id="bell" size={20} /></span>
          <div className="ah-row-x">
            <div className="ah-row-t">Rappel quotidien</div>
            <div className="ah-row-d">Chaque jour à{' '}
              <select value={notif.hour} onChange={function (e) { setHour(+e.target.value); }} className="app-hour" aria-label="Heure du rappel">
                {[7, 8, 9, 12, 13, 17, 18, 19, 20, 21, 22].map(function (hh) { return <option key={hh} value={hh}>{hh} h</option>; })}
              </select>
            </div>
          </div>
          <button role="switch" aria-checked={notif.on} aria-label="Rappel quotidien" className={'app-switch' + (notif.on ? ' on' : '')} onClick={toggleNotif}><span /></button>
        </section>
      )}
      {!guest && notif.on && notifMsg && <p className="ah-note">{notifMsg}</p>}

      {!guest && (
        <button className="ah-card ah-share" onClick={share}>
          <span className="ah-row">
            <span className="ah-ic"><AppIcon id="share" size={20} /></span>
            <span className="ah-row-x">
              <span className="ah-row-t" style={{ display: 'block' }}>Invite un proche</span>
              <span className="ah-row-d" style={{ display: 'block' }}>{HM_NATIVE ? 'Partage l’app' : 'Partage le site'} à quelqu’un qui veut comprendre le Coran.</span>
            </span>
            <span style={{ color: '#e6c84a', fontSize: 20, fontWeight: 800 }}>›</span>
          </span>
          <span className="ah-share-q">« Celui qui indique un bien a la même récompense que celui qui l’accomplit. »<small>Le Prophète ﷺ · Muslim 1893</small></span>
        </button>
      )}
      {shareMsg && <p className="ah-note">{shareMsg}</p>}

      <p className="ah-foot">Qu’Allah te facilite ton apprentissage.</p>
      {!HM_NATIVE && (
        <p className="ah-foot" style={{ marginTop: 0, display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="app-inline" style={{ fontSize: 11.5, opacity: 0.7 }} onClick={function () { navigate('mentions-legales'); }}>Mentions légales</button>
          <button className="app-inline" style={{ fontSize: 11.5, opacity: 0.7 }} onClick={function () { navigate('cgu'); }}>CGU</button>
          <button className="app-inline" style={{ fontSize: 11.5, opacity: 0.7 }} onClick={function () { navigate('confidentialite'); }}>Confidentialité</button>
        </p>
      )}
    </main>
  );
}

/* ═══ App Store : prix, essai et état de l'abonnement (24/12/2026) ═══
   La fenêtre d'achat montrait d'abord les prix du site, puis ceux d'Apple, et
   cachait l'essai tant qu'Apple n'avait pas répondu. Les prix sont maintenant
   demandés dès la connexion et gardés trois jours sur le téléphone : la fenêtre
   s'ouvre complète. Jamais un prix du site dans l'app. */
const HM_STORE_KEY = 'hm_store_prices_v1';
const HM_STORE = { prices: null, at: 0, job: null, status: null };
function hmStoreTell() { try { window.dispatchEvent(new Event('hm-store')); } catch (e) {} }
function hmStoreSet(p) {
  HM_STORE.prices = p; HM_STORE.at = Date.now();
  try { localStorage.setItem(HM_STORE_KEY, JSON.stringify({ at: Date.now(), p: p })); } catch (e) {}
  hmStoreTell();
}
function hmStoreCached() {
  if (!HM_NATIVE) return null;
  if (HM_STORE.prices) return HM_STORE.prices;
  /* Aperçu navigateur (?app=1) : prix App Store français. `&trial=0` simule une
     personne qui n'a plus droit à l'essai. */
  if (!window.HMNative) {
    HM_STORE.prices = { annual: '29,99 €', annualNum: 29.99, annualMonth: '2,50 €', monthly: '9,99 €', monthlyNum: 9.99, trialDays: /[?&]trial=0\b/.test(location.search) ? 0 : 7, sure: true };
    return HM_STORE.prices;
  }
  try {
    const o = JSON.parse(localStorage.getItem(HM_STORE_KEY) || 'null');
    if (o && o.p && o.p.annual && Date.now() - o.at < 3 * 86400000) HM_STORE.prices = o.p;
  } catch (e) {}
  return HM_STORE.prices;
}
function hmStoreLoad(uid) {
  if (!HM_NATIVE || !window.HMNative) return Promise.resolve(hmStoreCached());
  if (HM_STORE.job) return HM_STORE.job;
  if (HM_STORE.at && HM_STORE.prices && HM_STORE.prices.sure && Date.now() - HM_STORE.at < 20 * 60000) return Promise.resolve(HM_STORE.prices);
  HM_STORE.job = window.HMNative.prices(uid || undefined).then(function (p) {
    HM_STORE.job = null;
    if (p && p.annual) hmStoreSet(p);
    return hmStoreCached();
  }).catch(function () { HM_STORE.job = null; return hmStoreCached(); });
  return HM_STORE.job;
}
/* État de l'abonnement Apple : essai en cours, paiement refusé. `fresh` force
   Apple à répondre (retour de l'écran de paiement). En aperçu, `&essai=3` =
   3e jour d'essai, `&paiement=grace` ou `&paiement=pause` = paiement refusé. */
function hmStatusLoad(uid, fresh) {
  if (!HM_NATIVE || !uid) return Promise.resolve(null);
  if (!window.HMNative) {
    const q = location.search, day = 86400000;
    const e = /[?&]essai=(\d)/.exec(q), b = /[?&]paiement=(grace|pause)/.exec(q);
    if (e) HM_STORE.status = { active: true, trial: true, willRenew: true, since: new Date(Date.now() - (e[1] - 1) * day).toISOString(), expires: new Date(Date.now() + (8 - e[1]) * day).toISOString() };
    if (b) HM_STORE.status = { active: b[1] === 'grace', trial: false, willRenew: true, billingIssue: new Date().toISOString(), expires: new Date(Date.now() + (b[1] === 'grace' ? 2 : -1) * day).toISOString() };
    if (e || b) hmStoreTell();
    return Promise.resolve(HM_STORE.status);
  }
  if (!window.HMNative.status) return Promise.resolve(null);
  // Réponse arrivée après une déconnexion ou un changement de compte : ignorée.
  return window.HMNative.status(uid, !!fresh).then(function (s) { if (HM_STORE.uid !== uid) return null; HM_STORE.status = s; hmStoreTell(); return s; })
    .catch(function () { return HM_STORE.status; });
}
// Essai en cours : { day: 2, end: Date }. Sinon null.
function hmTrialNow() {
  const s = HM_STORE.status;
  if (!s || !s.active || !s.trial || !s.expires) return null;
  const end = new Date(s.expires);
  const a = s.since ? new Date(s.since) : new Date(end.getTime() - 7 * 86400000), b = new Date();
  a.setHours(12, 0, 0, 0); b.setHours(12, 0, 0, 0);
  return { day: Math.max(1, Math.round((b - a) / 86400000) + 1), end: end };
}
/* Paiement refusé par Apple : 'grace' = le Pro reste ouvert quelques jours,
   'pause' = fermé, Apple retente encore (60 jours). Rien si la personne a résilié. */
function hmBilling(paidPro) {
  const s = HM_STORE.status;
  if (!s || !s.billingIssue || s.unsubscribed) return null;
  if (Date.now() - Date.parse(s.billingIssue) > 60 * 86400000) return null;
  if (s.active) return { kind: 'grace', until: s.expires && Date.parse(s.expires) > Date.now() ? new Date(s.expires) : null };
  return paidPro ? null : { kind: 'pause', until: null };
}
function useStoreTick() {
  const [, tick] = React.useState(0);
  React.useEffect(function () {
    if (!HM_NATIVE) return;
    function on() { tick(function (n) { return n + 1; }); }
    window.addEventListener('hm-store', on);
    return function () { window.removeEventListener('hm-store', on); };
  }, []);
}
/* « 1er janvier », pas « 1 janvier » : le navigateur ne le fait pas seul. */
function hmPremier(s) { return s.replace(/(^|\s)1 (?=\D)/, function (m, avant) { return avant + '1er '; }); }
function hmDateFr(d, week) { return hmPremier(d.toLocaleDateString('fr-FR', week ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' })); }

/* Bandeau « ton paiement n'est pas passé » (app). Du 10 au 23/12, 13 essais
   finis sur 35 ont échoué sur la carte, et rien dans l'app ne le disait. */
function AppBilling() {
  const { user, paidPro } = useAuth();
  useStoreTick();
  const [msg, setMsg] = React.useState('');
  const b = HM_NATIVE && user ? hmBilling(paidPro) : null;
  const kind = b ? b.kind : '';
  React.useEffect(function () { if (kind) hmFunnel('vue', 'paiement-' + kind); }, [kind]);
  if (!b) return null;
  function go() {
    hmFunnel('clic', 'paiement-' + kind);
    if (window.HMNative && window.HMNative.billing) window.HMNative.billing();
    else setMsg('Aperçu : dans l’app, ce bouton ouvre les moyens de paiement du compte Apple.');
  }
  return (
    <section className="bl" role="status">
      <span className="bl-i" aria-hidden="true">!</span>
      <div className="bl-x">
        <div className="bl-t">Ton paiement n’est pas passé</div>
        <div className="bl-d">{kind === 'grace'
          ? 'Ton Pro reste ouvert ' + (b.until ? 'jusqu’au ' + hmDateFr(b.until, true) : 'quelques jours') + '. Mets à jour ton moyen de paiement pour ne rien perdre.'
          : 'Ton Pro est en pause. Mets à jour ton moyen de paiement : il se rouvre tout seul, avec toute ta progression.'}</div>
        <button className="bl-b" onClick={go}>Mettre à jour mon paiement</button>
        {msg && <p className="bl-d" style={{ margin: '8px 0 0' }}>{msg}</p>}
      </div>
    </section>
  );
}

/* Le chemin de la prière : six étapes reliées. Vert = comprise, doré = la suite. */
function HmPath({ items, onPick, focus }) {
  const cur = focus ? items.findIndex(function (i) { return i.id === focus; }) : items.findIndex(function (i) { return !i.done; });
  return (
    <div className="hp" translate="no">
      {items.map(function (it, i) {
        const cls = 'hp-i' + (it.done ? ' ok' : i === cur ? ' cur' : '');
        const inner = <><span className="hp-n">{it.done ? '✓' : it.half ? '½' : it.s.surah}</span><span className="hp-l">{it.name}</span></>;
        return onPick
          ? <button key={it.id} className={cls} onClick={function () { onPick(it); }}>{inner}</button>
          : <span key={it.id} className={cls}>{inner}</span>;
      })}
    </div>
  );
}

/* ═══ La fenêtre Pro de l'app — une seule (24/12/2026) ═══
   Avant : un mur aux prix du SITE (7,90 €) dont le bouton « Continuer — 29,99 €/an »
   ne parlait pas de l'essai, puis une 2e fenêtre qui redemandait la formule. Du
   10 au 23/12, 694 personnes ont vu l'achat, 56 ont pris l'essai. Maintenant :
   - le titre parle de ce que la personne vient de faire ou de toucher ;
   - l'essai, jour par jour, passe avant les arguments ;
   - prix de l'App Store seulement, bouton toujours visible ;
   - un achat abandonné demande pourquoi, en un geste, et répond.
   Règles Apple : le prix facturé est le chiffre le plus visible (3.1.2), la
   mention de renouvellement et les liens restent, aucun autre moyen de payer. */
const PW_MOMENTS = ['Quand tu as peur', 'Avant un examen', 'Pour tes parents', 'Pour ton couple', 'Après une faute', 'Quand tu espères un enfant'];
function pwCopy(src, from) {
  const st = cmpLoad();
  const goal = (hmOnboard() || {}).goal || '';
  const n = cmpLearnedCount(st.words);
  const m = /^cmp-sourate-(.+)$/.exec(src);
  if (m && cmpDataCache) {
    const s = cmpDataCache.surahs.find(function (x) { return x.id === m[1]; });
    if (s) {
      const p = cmpPreviewOf(s);
      return { focus: s.id, name: s.name, t: 'Comprends la suite', g: hmDe(s.name), s: 'Encore ' + p.restV + ' verset' + (p.restV > 1 ? 's' : '') + ' et ' + p.restW + ' mots. Et toutes les sourates de ta prière.' };
    }
  }
  if (src === 'auto-invocation') {
    const left = invDataCache ? invDataCache.items.length - invLearnedCount() : INV_N - 3;
    return { inv: true, t: 'Une invocation de plus,', g: 'par cœur', s: 'Il t’en reste ' + left + ' à découvrir, une pour chaque moment de ta vie.' };
  }
  if (src === 'gate-invocations' || /^inv/.test(src)) {
    const id = /^inv-(.+)$/.exec(from || '');
    const it = id && invDataCache ? invDataCache.items.find(function (x) { return x.id === id[1]; }) : null;
    return { inv: true, t: it ? 'Apprends par cœur' : 'Une invocation', g: it ? '« ' + it.title + ' »' : 'pour chaque moment', s: 'Les ' + INV_N + ' invocations du Coran : récitation mot à mot, phonétique et sens.' };
  }
  if (src === 'gate-taste-blindtest') return { t: 'Et si tu comprenais', g: 'ce que tu écoutes ?', s: 'Tes manches offertes sont jouées. Continue sans limite, et comprends chaque mot des sourates de ta prière.' };
  if (src === 'gate-taste-quiz') return { t: 'Continue,', g: 'sans limite', s: 'Tes questions offertes sont jouées. 740 questions t’attendent, et chaque mot des sourates de ta prière.' };
  if (/^(auto|carte)/.test(src) && n > 0) {
    const r = window.__cmpLastRes, k = r ? r.correct : 0;
    const fat = r && r.wordResults && r.wordResults.every(function (w) { return w.s === 1; });
    if (fat && k > 1 && n <= 12) return { t: 'Tu viens d’apprendre', g: k + ' mots de ta prière', s: 'Tu les récites dans chaque salât. Continue avec les 5 autres sourates que tu récites chaque jour.' };
    return { t: 'Tu comprends déjà', g: n + ' mot' + (n > 1 ? 's' : '') + ' du Coran', s: 'Avec tout le Juz ‘Amma, tu reconnaîtras un mot du Coran sur deux.' };
  }
  if (goal === 'invocations') return { inv: true, t: 'Une invocation', g: 'pour chaque moment', s: 'Les ' + INV_N + ' invocations du Coran, à apprendre par cœur. Et chaque mot des sourates de ta prière.' };
  if (goal === 'coran') return { t: 'Comprends tout', g: 'le Juz ‘Amma', s: '37 sourates, plus Al-Fâtiha, mot à mot. On commence par celles de ta prière.' };
  if (goal === 'arabe') return { t: 'Apprends les mots', g: 'les plus fréquents du Coran', s: 'Ils reviennent partout. Tu les reconnaîtras à chaque lecture.' };
  if (goal === 'enfants') return { t: 'Comprends-les,', g: 'pour mieux transmettre', s: 'Les sourates que tes enfants apprennent en premier, mot à mot.' };
  return { t: 'Comprends chaque mot', g: 'de ta prière', s: 'Les sourates que tu récites chaque jour, mot à mot, avec leur sens.' };
}
const PW_WHY = [
  ['prix', 'Le prix'],
  ['oubli', 'J’ai peur d’oublier la fin de l’essai'],
  ['carte', 'Je n’ai pas de carte bancaire'],
  ['voir', 'Je veux d’abord découvrir l’app'],
];

function AppPaywall({ src: srcNow, from: fromNow, initialPlan, auto, onClose, onDone, navigate }) {
  const { user, isPro, proReady, payAfterAuth, openAuth } = useAuth();
  // Figé à l'ouverture : une fois le Pro ouvert, la page dessous change de motif.
  const [src] = React.useState(srcNow);
  // La dernière offre vue, lue avant de noter celle-ci : quelle invocation a été touchée.
  const [from] = React.useState(function () { return fromNow || hmFunnelLast; });
  useStoreTick();
  const prices = hmStoreCached();
  const [plan, setPlan] = React.useState(initialPlan === 'monthly' ? 'monthly' : 'annual');
  const [view, setView] = React.useState('offre'); // offre | pourquoi | fini
  const [why, setWhy] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const [trialOn, setTrialOn] = React.useState(false);
  const [late, setLate] = React.useState(false);
  const [data, setData] = React.useState(cmpDataCache);
  const scrollRef = React.useRef(null);
  const uid = user && user.uid;
  React.useEffect(function () { hmLockScroll(); return hmUnlockScroll; }, []);
  React.useEffect(function () {
    if (/^(gate|cmp)/.test(src)) hmFunnel('vue', src);
    hmFunnel('pw_vue');
    hmOfferSeen();
    if (!cmpDataCache) cmpLoadData().then(setData).catch(function () {});
    const t = setTimeout(function () { setLate(true); }, 7000);
    return function () { clearTimeout(t); };
  }, []);
  React.useEffect(function () { hmStoreLoad(uid); }, [uid]);
  React.useEffect(function () { if (scrollRef.current) scrollRef.current.scrollTop = 0; }, [view, why]);

  const hasTrial = !!(prices && prices.trialDays);
  const trialDays = plan === 'annual' && prices ? prices.trialDays || 0 : 0;
  const known = !!prices;
  const told = React.useRef(false);
  React.useEffect(function () {
    if (!known || told.current) return;
    told.current = true;
    hmFunnel(hasTrial ? 'pw_essai' : 'pw_sansessai');
  }, [known]);
  // Compte créé pour payer : l'achat demandé reprend seul (sauf compte déjà Pro).
  const started = React.useRef(false);
  React.useEffect(function () {
    if (!auto || started.current || !user || !proReady) return;
    started.current = true;
    if (isPro) onClose(); else buy();
  }, [auto, user, proReady, isPro]);

  const copy = pwCopy(src, from);
  const prog = data ? hmProgram(data, cmpLoad()) : null;
  const next = prog ? (prog.next ? prog.next.s : prog.after) : null;
  const me = data ? cmpQuranPct(cmpLoad().words, data) : 0;
  const mx = data ? cmpMaxQuranPct(data) : 0;
  const discount = prices && prices.annualNum && prices.monthlyNum
    ? Math.floor((1 - prices.annualNum / (prices.monthlyNum * 12)) * 100) : 0;
  const endDate = new Date(Date.now() + (trialDays || 7) * 86400000);

  function close() { hmFunnel('pw_ferme'); onClose(); }
  function pick(id) { if (id !== plan) hmFunnel('pw_plan', id); setPlan(id); setMsg(''); }
  function success(trial) {
    hmFunnel('pw_ok', (trial ? 'essai-' : '') + plan);
    setTrialOn(trial); setView('fini');
    // Le Pro s'ouvre tout de suite ; le serveur le confirme quelques secondes après.
    try { window.dispatchEvent(new Event('hm-pro-ok')); } catch (e) {}
    const p = hmStoreCached();
    if (p && p.trialDays) hmStoreSet(Object.assign({}, p, { trialDays: 0 }));
    if (!window.HMNative) return;
    /* Celui qui n'ouvre pas l'app pendant l'essai n'en garde rien (constaté le
       08/12/2026) : son programme lui est rappelé chaque jour. Seulement s'il n'a
       encore rien choisi : un rappel coupé à la main reste coupé. */
    let rappel = false;
    try { rappel = trial && !localStorage.getItem(HM_NOTIF_KEY); if (rappel) localStorage.setItem(HM_NOTIF_KEY, JSON.stringify({ on: true, hour: hmNotifPref().hour })); } catch (e) {}
    hmStatusLoad(uid, true).then(function () {
      return trial && window.HMNative.trialReminder ? window.HMNative.trialReminder(uid, true, hmTrialInfo()) : null;
    }).catch(function () {}).then(hmAppScheduleDaily).then(function (ok) {
      // Notifications refusées par la personne : on ne laisse pas « activé » affiché.
      if (rappel) { try { if (ok) localStorage.setItem(HM_NOTIF_ASK_KEY, '1'); else localStorage.removeItem(HM_NOTIF_KEY); } catch (e) {} }
    });
  }
  function buy() {
    hmFunnel('pwc', src);
    if (/^(gate|cmp)/.test(src)) hmFunnel('clic', src);
    if (!user) { onClose(); payAfterAuth(src, plan, from); return; }
    if (!window.HMNative) {
      // Aperçu : `&achat=ok` ou `&achat=annule` montre la suite.
      const a = /[?&]achat=(ok|annule)/.exec(location.search);
      if (a && a[1] === 'ok') success(trialDays > 0);
      else if (a) { setWhy(''); setView('pourquoi'); }
      else setMsg('Aperçu : la fenêtre de paiement Apple s’ouvrira ici dans l’app.');
      return;
    }
    if (window.HMNative.tap) window.HMNative.tap();
    const withTrial = trialDays > 0;
    setBusy(true); setMsg('');
    window.HMNative.purchase(plan, uid).then(function (r) {
      setBusy(false);
      if (r.ok) { success(r.trial == null ? withTrial : !!r.trial); return; }
      if (r.cancelled) { hmFunnel('pw_annule', plan); setWhy(''); setView('pourquoi'); return; }
      if (r.pending) { hmFunnel('pw_attente'); setView('offre'); setMsg('Ton paiement attend une validation. Le Pro s’ouvrira tout seul dès qu’elle est faite.'); return; }
      hmFunnel('pw_erreur', r.error || 'refus');
      setView('offre'); setMsg('L’achat n’a pas abouti. Aucun montant n’a été débité.');
    }).catch(function (e) {
      setBusy(false); setView('offre');
      hmFunnel('pw_erreur', 'code-' + ((e && e.code) || 'inconnu'));
      setMsg('L’App Store ne répond pas. Réessaie dans un instant.');
    });
  }
  function restore() {
    if (!user) { onClose(); openAuth('login'); return; }
    if (!window.HMNative) { setMsg('Aperçu : la restauration passera par l’App Store.'); return; }
    setBusy(true); setMsg('');
    window.HMNative.restore(uid).then(function (r) {
      setBusy(false);
      if (r.ok) success(false); else setMsg('Aucun abonnement actif trouvé sur ce compte Apple.');
    }).catch(function () { setBusy(false); setMsg('Restauration impossible pour le moment.'); });
  }
  // Après l'achat : on reprend exactement là où la personne s'était arrêtée.
  const stay = /^(gate-|auto-invocation|inv)/.test(src);
  const invTodo = copy.inv && invDataCache ? (function () {
    const got = invLoad().learned;
    // Celle que la personne a touchée d'abord, puis le programme, puis les autres.
    const asked = (/^inv-(.+)$/.exec(from || '') || [])[1];
    const order = (asked ? [asked] : []).concat(HM_INV_PATH, invDataCache.items.map(function (x) { return x.id; }));
    return order.filter(function (id, i) { return order.indexOf(id) === i && !got[id]; })
      .map(function (id) { return invDataCache.items.find(function (x) { return x.id === id; }); }).filter(Boolean);
  })() : [];
  function finish() {
    if (onDone) { onDone(); return; }
    onClose();
    if (src === 'auto-invocation' && invTodo[0]) { navigate('invocations/' + invTodo[0].id); return; }
    if (stay) return;
    // Le bouton dit « Continuer Al-Ikhlâs » : c'est bien elle qui s'ouvre.
    const askedId = /^cmp-sourate-/.test(src) && copy.focus;
    hmWantOpen = askedId ? { id: askedId } : next ? { id: next.id } : null;
    navigate('comprendre');
  }
  function link(e, to) { e.preventDefault(); onClose(); navigate(to); }

  const half = !!(prog && prog.next && prog.next.half);
  const askLabel = /^cmp-sourate-/.test(src) && copy.focus ? 'Continuer ' + copy.name : /^gate-taste/.test(src) ? 'Continuer la partie' : src === 'auto-invocation' && invTodo[0] ? 'Apprendre la suivante' : stay ? 'Continuer' : next ? (half ? 'Finir ' : 'Commencer ') + next.name : 'Commencer';
  const cta = busy ? 'Connexion à l’App Store…' : trialDays ? 'Commencer mes ' + trialDays + ' jours gratuits' : !prices ? 'Continuer' : 'S’abonner · ' + (plan === 'annual' ? prices.annual + '/an' : prices.monthly + '/mois');
  const due = !prices ? (late ? 'Le prix s’affichera à l’étape suivante.' : ' ')
    : trialDays ? '0 € aujourd’hui, puis ' + prices.annual + '/an dès le ' + hmDateFr(endDate)
    : plan === 'annual' ? 'Un an, tout compris' : hasTrial ? 'L’essai gratuit est sur l’annuel' : 'Renouvelé chaque mois';

  /* ── Achat réussi ── */
  if (view === 'fini') {
    const todo = invTodo.length ? invTodo.slice(0, 5).map(function (x) { return { id: x.id, name: x.title }; })
      : prog ? prog.items.filter(function (i) { return !i.done; }).slice(0, 5).map(function (i) { return { id: i.id, name: i.name, k: i.half ? 'la fin' : i.words + ' mots' }; }) : [];
    return (
      <ModalPortal><div className="pw" role="dialog" aria-modal="true" aria-label="Héritage Pro est ouvert">
        <div className="pw-scroll" ref={scrollRef}><div className="pw-in" style={{ paddingTop: 34 }}>
          <div className="pw-moon" aria-hidden="true">🌙</div>
          <h2 className="pw-t">Tout est ouvert.<br /><span>Qu’Allah te facilite.</span></h2>
          <p className="pw-s">{trialOn ? (invTodo.length ? 'Tes 7 jours commencent. Une invocation par jour, apprise par cœur.' : 'Tes 7 jours commencent. Une sourate de ta prière par jour, et tu comprends ce que tu récites.') : 'Toutes les sourates, les ' + INV_N + ' invocations, les quiz et les blind tests, sans limite.'}</p>
          {todo.length > 0 && (
            <div className="pw-box">
              <div className="pw-box-t">Ton programme</div>
              {todo.map(function (i, k) {
                return <div key={i.id} className={'pw-day' + (k === 0 ? ' on' : '')}><span>{trialOn ? 'Jour ' + (k + 1) : k + 1}</span><b translate="no">{i.name}</b>{i.k && <i>{i.k}</i>}</div>;
              })}
            </div>
          )}
        </div></div>
        <div className="pw-foot"><div className="pw-in"><button className="pw-cta" onClick={finish}><span translate="no">{askLabel}</span></button></div></div>
      </div></ModalPortal>
    );
  }

  /* ── Achat abandonné : une question, une réponse utile ── */
  if (view === 'pourquoi') {
    const rep = !why ? null
      : why === 'prix' ? { t: hasTrial ? 'Tu ne paies rien aujourd’hui' : 'L’annuel est le plus doux', d: hasTrial ? 'Tu as 7 jours pour te faire ton avis. Ensuite, l’annuel revient à ' + (prices.annualMonth || 'quelques euros') + ' par mois.' : 'L’annuel revient à ' + ((prices && prices.annualMonth) || 'quelques euros') + ' par mois, pour toute l’année.' }
      : why === 'oubli' ? { t: 'On te le rappelle', d: 'Accepte les notifications : deux jours avant la fin, tu reçois la date, le prix et les mots que tu as appris. Tout se gère dans Réglages › ton nom › Abonnements.' }
      : why === 'carte' ? { t: 'Il faut un moyen de paiement Apple', d: 'Carte, PayPal ou opérateur mobile selon ton pays. Tu l’ajoutes une fois à ton compte Apple' + (hasTrial ? ', et rien n’est débité pendant 7 jours.' : '.') }
      : { t: 'Prends ton temps', d: 'Al-Fâtiha, le verset du jour et trois invocations restent ouverts. Ton programme t’attend sur l’accueil.' };
    return (
      <ModalPortal><div className="pw" role="dialog" aria-modal="true" aria-label="Achat annulé">
        <button className="pw-x" aria-label="Fermer" onClick={close}>✕</button>
        <div className="pw-scroll" ref={scrollRef}><div className="pw-in" style={{ paddingTop: rep ? '20vh' : '9vh' }}>
          {!rep ? (
            <>
              <h2 className="pw-t">Rien n’a été débité.<br /><span>Qu’est-ce qui te retient ?</span></h2>
              <p className="pw-s">Ta réponse nous aide à améliorer l’app.</p>
              <div className="pw-why">
                {PW_WHY.map(function (w) { return <button key={w[0]} onClick={function () { hmFunnel('pw_raison', w[0]); if (hasTrial) setPlan('annual'); setWhy(w[0]); }}>{w[1]}<span aria-hidden="true">›</span></button>; })}
              </div>
            </>
          ) : (
            <>
              <h2 className="pw-t"><span>{rep.t}</span></h2>
              <p className="pw-s" style={{ fontSize: 15.5 }}>{rep.d}</p>
              {why === 'carte' && <button className="pw-2nd" onClick={function () { hmFunnel('clic', 'pw-carte'); if (window.HMNative && window.HMNative.billing) window.HMNative.billing(); }}>Ajouter un moyen de paiement</button>}
              {why === 'prix' && prices && prices.monthly && <button className="pw-2nd" onClick={function () { pick('monthly'); setView('offre'); }}>Voir le mensuel à {prices.monthly}</button>}
            </>
          )}
        </div></div>
        {rep && (
          <div className="pw-foot"><div className="pw-in">
            {why === 'voir'
              ? <button className="pw-cta" onClick={close}>Continuer</button>
              : <><button className="pw-cta" disabled={busy} onClick={buy}>{cta}</button><p className="pw-due">{due}</p></>}
          </div></div>
        )}
      </div></ModalPortal>
    );
  }

  /* ── L'offre ── */
  return (
    <ModalPortal><div className="pw" role="dialog" aria-modal="true" aria-label="Héritage Pro">
      <button className="pw-x" aria-label="Fermer" onClick={close}>✕</button>
      <div className="pw-scroll" ref={scrollRef}><div className="pw-in">
        <AppStar />
        <div className="pw-eye">✦ Héritage Pro</div>
        <h2 className="pw-t">{copy.t}<br /><span translate={copy.focus || copy.inv ? 'no' : undefined}>{copy.g}</span></h2>
        <p className="pw-s">{copy.s}</p>

        {copy.inv
          ? <div className="pw-moments">{PW_MOMENTS.map(function (x) { return <span key={x}>{x}</span>; })}</div>
          : prog && <div className="pw-path"><HmPath items={prog.items} focus={copy.focus && HM_PATH.indexOf(copy.focus) >= 0 ? copy.focus : null} /></div>}

        {trialDays > 0 && (
          <div className="pw-box pw-tl">
            <div className="pw-box-t">{trialDays} jours gratuits, 0 € aujourd’hui</div>
            {[['Aujourd’hui', 'Tout s’ouvre : les sourates, les invocations, les jeux.'],
              ['Jour ' + (trialDays - 2), 'Ton bilan : les mots du Coran que tu as appris.'],
              ['Jour ' + trialDays, 'Ton abonnement commence : ' + prices.annual + ' par an.']].map(function (r, i) {
              return <div key={i} className={'pw-tl-r' + (i === 0 ? ' on' : '')}><i aria-hidden="true" /><div><b>{r[0]}</b><span>{r[1]}</span></div></div>;
            })}
          </div>
        )}

        <ul className="pw-gains">
          {[
            ['🤲', 'Tu sais ce que tu dis dans ta prière', 'Chaque mot de tes sourates, écouté et compris.'],
            ['📖', 'Tu reconnais un mot du Coran sur deux', mx ? (me > 0 ? 'De ' + cmpFmt(me) + ' % aujourd’hui à ' : 'Jusqu’à ') + cmpFmt(mx) + ' % avec Al-Fâtiha et tout le Juz ‘Amma.' : 'Al-Fâtiha et tout le Juz ‘Amma, mot à mot.'],
            ['🌙', 'Tu as une invocation pour chaque moment', INV_N + ' invocations du Coran, à apprendre par cœur.', 'inv'],
            ['✦', 'Tu joues sans limite', '740 questions de quiz, 114 sourates au Blind Test.', 'jeu'],
          ].sort(function (a, b) {
            // Ce que la personne est venue chercher passe en premier.
            const w = copy.inv ? 'inv' : /blindtest|quiz/.test(src) ? 'jeu' : '';
            return (b[3] === w && w ? 1 : 0) - (a[3] === w && w ? 1 : 0);
          }).map(function (g) {
            return <li key={g[1]}><span aria-hidden="true">{g[0]}</span><div><b>{g[1]}</b><i>{g[2]}</i></div></li>;
          })}
        </ul>

        <figure className="pw-avis">
          <div aria-label="5 étoiles sur 5">★★★★★</div>
          <blockquote>« {PRO_AVIS[0].t} »</blockquote>
          <figcaption>{PRO_AVIS[0].n} · {MEMBERS_COUNT} membres apprennent avec Héritage</figcaption>
        </figure>

        {prices && (
          <p className="pw-legal">
            {trialDays ? 'Essai gratuit de ' + trialDays + ' jours, puis abonnement annuel à ' + prices.annual : plan === 'annual' ? 'Abonnement annuel à ' + prices.annual : 'Abonnement mensuel à ' + prices.monthly}, renouvelé automatiquement sauf résiliation au moins 24 h avant la fin {trialDays ? 'de l’essai ou de la période' : 'de la période'}. Paiement débité sur ton compte Apple ; l’abonnement se gère dans Réglages › [ton nom] › Abonnements.
          </p>
        )}
      </div></div>

      <div className="pw-foot"><div className="pw-in">
        <div className="pw-plans" role="radiogroup" aria-label="Choisis ton abonnement">
          <button role="radio" aria-checked={plan === 'annual'} className={'pw-p' + (plan === 'annual' ? ' on' : '')} onClick={function () { pick('annual'); }}>
            <span className="pw-p-h">Annuel{discount > 0 && <em>−{discount} %</em>}</span>
            <span className="pw-p-v">{prices ? prices.annual : '…'}<small>/an</small></span>
            <span className="pw-p-s">{hasTrial ? prices.trialDays + ' jours gratuits' : ''}{hasTrial && prices.annualMonth ? ' · ' : ''}{prices && prices.annualMonth ? (hasTrial ? '' : 'soit ') + prices.annualMonth + '/mois' : ''}</span>
          </button>
          <button role="radio" aria-checked={plan === 'monthly'} className={'pw-p m' + (plan === 'monthly' ? ' on' : '')} onClick={function () { pick('monthly'); }}>
            <span className="pw-p-h">Mensuel</span>
            <span className="pw-p-v">{prices ? prices.monthly : '…'}<small>/mois</small></span>
            <span className="pw-p-s">{hasTrial ? 'sans essai' : 'chaque mois'}</span>
          </button>
        </div>
        {msg && <p className="pw-msg" role="status">{msg}</p>}
        <button className="pw-cta" disabled={busy} onClick={buy}>{cta}</button>
        <p className="pw-due">{due}</p>
        <p className="pw-sout">{HM_SUPPORT}</p>
        <div className="pw-links">
          <button disabled={busy} onClick={restore}>Restaurer</button>
          <a href="#cgu" onClick={function (e) { link(e, 'cgu'); }}>Conditions</a>
          <a href="#confidentialite" onClick={function (e) { link(e, 'confidentialite'); }}>Confidentialité</a>
        </div>
      </div></div>
    </div></ModalPortal>
  );
}

function App() {
  React.useEffect(function () { hmEtape('ouvre'); }, []);
  const [page, setPage] = React.useState(function () {
    // Stripe redirect with ?payment=success
    if (new URLSearchParams(window.location.search).get('payment') === 'success') {
      window.history.replaceState(null, '', window.location.pathname);
      return 'payment-success';
    }
    const h = hmRoute(window.location.hash.slice(1));
    // Pages auth-only: ne pas restaurer depuis le hash sans session active.
    // `subscription` en est volontairement exclu : c'est la page d'offre, donc
    // la cible naturelle des liens d'email et des pubs. Elle gère déjà
    // proprement le cas déconnecté (prix + « Se connecter ou créer un
    // compte »). La rediriger vers l'accueil au chargement direct faisait
    // atterrir tout ce trafic sur la home sans jamais montrer l'offre.
    const AUTH_PAGES = ['profile'];
    if (AUTH_PAGES.includes(h)) {
      window.history.replaceState(null, '', window.location.pathname);
      return 'home';
    }
    return h || 'home';
  });
  const [navKey, setNavKey] = React.useState(0);
  /* Prix régional : le pays arrive après le premier rendu (/api/geo), on redessine. */
  const [, setRegionTick] = React.useState(0);
  React.useEffect(function () {
    function onRegion() { setRegionTick(function (n) { return n + 1; }); }
    window.addEventListener('hm-region', onRegion);
    return function () { window.removeEventListener('hm-region', onRegion); };
  }, []);
  const [user, setUser] = React.useState(undefined);
  const [isPro, setIsPro] = React.useState(false);
  const [proResolved, setProResolved] = React.useState(false);
  /* Jours d'essai restants. Compté séparément de `isPro` pour que l'interface
     puisse dire « il te reste 2 jours » — un accès qui s'épuise sans le montrer
     ne pousse personne à s'abonner. */
  const [trialLeft, setTrialLeft] = React.useState(0);
  const [showAuth, setShowAuth] = React.useState(false);
  const [authMode, setAuthMode] = React.useState('signup');
  const [quickCheckoutMethod, setQuickCheckoutMethod] = React.useState(null);
  // Plan choisi sur le mur : le formulaire de paiement s'ouvre déjà dessus.
  const [quickCheckoutPlan, setQuickCheckoutPlan] = React.useState(hmDefaultPlan());
  // true quand la formule a déjà été choisie dans la fenêtre Pro (ProValue) :
  // l'écran de paiement ne la redemande pas.
  const [quickCheckoutPicked, setQuickCheckoutPicked] = React.useState(false);
  const [showTrialWelcome, setShowTrialWelcome] = React.useState(false);
  // Méthode de paiement demandée par un visiteur non connecté : compte requis
  // avant le paiement (plutôt que payer en invité puis réclamer le compte
  // après coup — flux fragile, aucune relance si l'utilisateur ferme l'onglet
  // avant de définir son mot de passe). Une fois le compte créé ou connecté,
  // on enchaîne automatiquement sur le checkout mis en attente.
  const [pendingCheckout, setPendingCheckout] = React.useState(null);

  /* ── App : fenêtre Pro et statut Apple ──
     `paywall` = { src, plan, auto } : une seule fenêtre pour toute l'app.
     `pendingPay` = l'achat demandé sans compte, repris après l'inscription.
     `proLocal` = le compte pour qui Apple vient de confirmer le Pro : tout
     s'ouvre aussitôt, sans attendre le serveur. */
  const [paywall, setPaywall] = React.useState(null);
  const [pendingPay, setPendingPay] = React.useState(null);
  const [proLocal, setProLocal] = React.useState('');
  const [authSlow, setAuthSlow] = React.useState(false);
  const userRef = React.useRef(null);
  userRef.current = user;
  React.useEffect(function () {
    if (!HM_NATIVE) return;
    function onBuy(e) { const pl = e.detail && e.detail.plan; setPaywall({ src: 'abonnement', plan: pl }); }
    function onPro() { if (userRef.current) setProLocal(userRef.current.uid); }
    window.addEventListener('hm-buy', onBuy);
    window.addEventListener('hm-pro-ok', onPro);
    const slow = setTimeout(function () { setAuthSlow(true); }, 2500);
    // Aperçu local uniquement (?app=1&buy=1) : ouvre la fenêtre d'achat.
    if (HM_PREVIEW_BUY) setTimeout(function () { onBuy({ detail: {} }); }, 300);
    return function () { clearTimeout(slow); window.removeEventListener('hm-buy', onBuy); window.removeEventListener('hm-pro-ok', onPro); };
  }, []);
  /* Rappel quotidien : replanifié à l'ouverture et à chaque retour dans l'app,
     pour que le texte suive la série et qu'un verset déjà fait ne sonne pas. */
  React.useEffect(function () {
    if (!HM_NATIVE) return;
    function run() { hmAppScheduleDaily(); }
    /* Retour dans l'app : on relit l'état Apple. S'il y avait un paiement refusé,
       on force la réponse — la personne revient peut-être de le régler. */
    function back() {
      run();
      const u = userRef.current;
      if (u) hmStatusLoad(u.uid, !!(HM_STORE.status && HM_STORE.status.billingIssue)).then(function (s) { if (s && s.active) setProLocal(u.uid); });
    }
    run();
    window.addEventListener('hm-resume', back);
    return function () { window.removeEventListener('hm-resume', back); };
  }, []);
  /* Connexion : prix et essai de l'App Store demandés tout de suite (la fenêtre
     Pro s'ouvre complète), état de l'abonnement, puis le rappel de l'essai en
     cours (sans redemander l'autorisation des notifications). */
  React.useEffect(function () {
    if (!HM_NATIVE) return;
    HM_STORE.status = null;
    HM_STORE.uid = user ? user.uid : '';
    setProLocal('');
    if (user === null) {
      // Sans compte (1.0.4) : l'offre arrive dès la 1re leçon finie, ses prix sont déjà prêts.
      const t = setTimeout(function () { hmStoreLoad(); }, 2000);
      return function () { clearTimeout(t); };
    }
    if (!user) return;
    const uid = user.uid;
    Promise.all([hmStoreLoad(uid), hmStatusLoad(uid)]).then(function (r) {
      if (!userRef.current || userRef.current.uid !== uid) return;
      if (r[1] && r[1].active) setProLocal(uid);
      hmAppScheduleDaily();
      if (window.HMNative && window.HMNative.trialReminder) window.HMNative.trialReminder(uid, false, hmTrialInfo()).catch(function () {});
    }).catch(function () {});
  }, [user && user.uid]);

  // navigate wrapper — scroll to top even if page doesn't change (ex: logo click depuis home)
  const navigate = React.useCallback(function(p) {
    hmScrollTop();
    setPage(p);
    setNavKey(function(k) { return k + 1; });
  }, []);

  // Write page to hash so refresh restores it + scroll to top on every navigation
  const firstNavRef = React.useRef(true);
  React.useEffect(function () {
    window.location.hash = page === 'home' ? '' : page;
    hmScrollTop();
    // PageView sur navigation interne : le site est une SPA, le pixel ne voit
    // qu'un seul chargement. Le premier est déjà envoyé par le snippet, on ne
    // compte donc que les changements de page pour éviter un doublon.
    if (firstNavRef.current) { firstNavRef.current = false; return; }
    if (window.hmPixel) window.hmPixel.track('PageView');
    /* Le site navigue par `#` : pour Vercel, toute une visite tenait sur la
       page « / ». Vérifié le 01/11 — accueil, Comprendre puis Quiz ne
       produisaient qu'UNE page vue, donc chaque visite comptait comme un
       rebond, même celle de quelqu'un qui jouait trois parties. On signale
       désormais chaque page. La première est déjà comptée par le script au
       chargement ; la ressignaler ferait passer tout visiteur pour engagé. */
    if (typeof window.va === 'function') {
      const path = page === 'home' ? '/' : '/' + page;
      window.va('pageview', { route: path, path: path });
    }
  }, [page, navKey]);

  // Handle browser back/forward
  React.useEffect(function () {
    function onHashChange() {
      const raw = window.location.hash.slice(1), h = hmRoute(raw);
      setPage(h);
      // « comprendre/falaq » : même page peut-être, mais une autre sourate.
      if (raw && h !== raw) setNavKey(function (k) { return k + 1; });
    }
    window.addEventListener('hashchange', onHashChange);
    return function () {window.removeEventListener('hashchange', onHashChange);};
  }, []);

  /* Fil d'or de progression : une variable CSS ecrite au plus une fois par
     image, le compositeur fait le reste. Silencieux pendant qu'une modale
     verrouille la page — le corps est alors fixe et scrollY lit 0, ce qui
     ferait clignoter le fil a zero puis revenir. */
  React.useEffect(function () {
    var ticking = false;
    function update() {
      ticking = false;
      if (hmLockDepth > 0) return;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, (window.scrollY || 0) / max)) : 0;
      doc.style.setProperty('--hm-scroll', p.toFixed(4));
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
    return function () {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [page, navKey]);

  useEffect(() => {
    const CLASSES = '.reveal, .reveal-left, .reveal-right, .reveal-scale, .reveal-flip, .reveal-stagger, .reveal-stagger-alt, .reveal-blur, .reveal-zoom, .reveal-drop, .reveal-glow, .reveal-cards, .reveal-line';
    const seen = new WeakSet();

    const revealObs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          revealObs.unobserve(e.target);
        }
      });
    }, { threshold: 0.01, rootMargin: '0px' });

    function observeNew() {
      document.querySelectorAll(CLASSES).forEach((el) => {
        if (!seen.has(el)) { seen.add(el); revealObs.observe(el); }
      });
    }

    // Expose globally so navigation-back re-scan can call it
    window._revealScan = observeNew;

    observeNew();
    const t1 = setTimeout(observeNew, 150);
    const t2 = setTimeout(observeNew, 600);
    const t3 = setTimeout(observeNew, 1500);

    // Smart fallback: every 200ms reveal elements currently visible in viewport
    function revealVisible() {
      const vh = window.innerHeight + 60;
      document.querySelectorAll(CLASSES).forEach((el) => {
        if (!el.classList.contains('visible')) {
          const r = el.getBoundingClientRect();
          if (r.top < vh && r.bottom > -60) el.classList.add('visible');
        }
      });
    }
    const poll = setInterval(revealVisible, 200);
    const stopPoll = setTimeout(() => clearInterval(poll), 8000);
    document.addEventListener('visibilitychange', revealVisible);

    // Counter observer
    const counterObs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        const target = el.dataset.target;
        const isFloat = target.includes('.');
        const suffix = el.dataset.suffix || '';
        const prefix = el.dataset.prefix || '';
        const numTarget = parseFloat(target.replace(',', '.'));
        const duration = 1600;
        const start = performance.now();
        const animate = (now) => {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          const value = numTarget * eased;
          if (isFloat) {
            el.textContent = prefix + value.toFixed(1).replace('.', ',') + suffix;
          } else {
            el.textContent = prefix + Math.round(value).toLocaleString('fr') + suffix;
          }
          if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
        counterObs.unobserve(el);
      });
    }, { threshold: 0.5 });

    document.querySelectorAll('[data-counter]').forEach((el) => counterObs.observe(el));

    return () => { revealObs.disconnect(); counterObs.disconnect(); clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearInterval(poll); clearTimeout(stopPoll); document.removeEventListener('visibilitychange', revealVisible); };
  }, []);

  // Re-trigger reveal when navigating back to home (new DOM elements after page switch)
  React.useEffect(() => {
    if (page !== 'home') return;
    const CLASSES = '.reveal, .reveal-left, .reveal-right, .reveal-scale, .reveal-flip, .reveal-stagger, .reveal-stagger-alt, .reveal-blur, .reveal-zoom, .reveal-drop, .reveal-glow, .reveal-cards, .reveal-line';
    function forceRevealInViewport() {
      const vh = window.innerHeight + 60;
      document.querySelectorAll(CLASSES).forEach((el) => {
        if (!el.classList.contains('visible')) {
          const r = el.getBoundingClientRect();
          if (r.top < vh && r.bottom > -60) el.classList.add('visible');
        }
      });
    }
    // Scan new elements into observer + force-reveal anything already visible
    const t1 = setTimeout(() => { if (window._revealScan) window._revealScan(); forceRevealInViewport(); }, 50);
    const t2 = setTimeout(() => { if (window._revealScan) window._revealScan(); forceRevealInViewport(); }, 200);
    const t3 = setTimeout(() => { if (window._revealScan) window._revealScan(); forceRevealInViewport(); }, 500);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [page]);

  React.useEffect(() => {
    if (!window._auth) { setUser(null); return; }
    const unsub = window._auth.onAuthStateChanged(u => setUser(u || null));
    return unsub;
  }, []);

  /* App : une inscription faite hors d'une activité (accueil, profil) mène
     tout de suite à la première leçon, Al-Fâtiha. Le 24/11, 7 inscrits sur 15
     n'avaient jamais joué. On attend que le compte soit chargé (`user`) : la
     confirmation d'inscription peut arriver avant lui. */
  const [afterAuth, setAfterAuth] = React.useState(0);
  const firstLessonRef = React.useRef(false);
  React.useEffect(function () {
    if (!user || !firstLessonRef.current) return;
    firstLessonRef.current = false;
    hmWantOpen = { surah: 1 };
    navigate('comprendre');
  }, [user, afterAuth]);

  const prevUserRef = React.useRef(undefined);
  React.useEffect(function () {
    if (!HM_NATIVE) return;
    const prev = prevUserRef.current;
    prevUserRef.current = user;
    if (user === undefined) return;
    if (!user) { if (prev) hmWipeLocalProgress(); return; }
    if (!prev || prev.uid !== user.uid) hmPullProgress(user.uid);
  }, [user]);

  // Écoute statut Pro depuis Firestore
  React.useEffect(function() {
    if (!user || !window._db) { setIsPro(false); setProResolved(!user); return; }
    var unsub = window._db.collection('users').doc(user.uid)
      .onSnapshot(function(doc) {
        setIsPro(doc.exists && doc.data().isPro === true);
        setProResolved(true);
      }, function() { setIsPro(false); setProResolved(true); });
    return unsub;
  }, [user]);

  /* Retour d'une connexion Google par redirection (quand la fenêtre a été
     bloquée) : la page a été rechargée, la modale n'existe plus. On compte
     l'inscription ici, une fois — l'essai et la bienvenue suivent seuls. */
  React.useEffect(function () {
    if (!window._auth || !window._auth.getRedirectResult) return;
    window._auth.getRedirectResult().then(function (res) {
      if (res && res.user && res.additionalUserInfo && res.additionalUserInfo.isNewUser) {
        if (window.hmPixel) window.hmPixel.track('CompleteRegistration');
        hmSendWelcomeEmail();
        hmEtape('compte');
      }
    }).catch(function () {});
  }, []);

  /* L'origine du visiteur suit son compte.
     Les paramètres UTM étaient rangés dans le navigateur et n'allaient nulle
     part : impossible de savoir quel compte TikTok, quelle vidéo ou quelle
     campagne avait amené un inscrit. On les recopie donc sur le document
     utilisateur, une seule fois — la PREMIÈRE source gagne, celle qui a fait
     découvrir le site, et non la dernière visite avant l'inscription. */
  React.useEffect(function () { if (user) hmFunnelFlush(user.uid); }, [user]);

  React.useEffect(function () {
    if (!user || !window._db) return;
    var attr = null;
    try { attr = JSON.parse(localStorage.getItem('hm_attribution')); } catch (e) { return; }
    if (!attr) return;
    var ref = window._db.collection('users').doc(user.uid);
    ref.get().then(function (doc) {
      if (doc.exists && doc.data().source) return;
      return ref.set({ source: attr }, { merge: true });
    }).catch(function () {});
  }, [user]);

  /* Essai de 2 jours, ouvert dès qu'un compte existe. Recompté chaque minute :
     sinon un onglet resté ouvert affiche encore « 1 jour » longtemps après la
     fin, et la relance tombe à côté. */
  React.useEffect(function () {
    if (!user) { setTrialLeft(0); return; }
    /* Attendre le statut Pro : sinon un abonné qui se reconnecte se verrait
       offrir un essai le temps que Firestore réponde. */
    if (!proResolved || isPro) { setTrialLeft(hmAccessLeft(user)); return; }
    /* L'ecran de bienvenue et son e-mail ne concernent que le VRAI essai, celui
       d'une inscription : les rouvrir a la fenetre exceptionnelle enverrait un
       « bienvenue » a des membres de longue date. */
    if (hmTrialLeft(user) > 0 && hmWelcomePending(user.uid)) {
      hmWelcomeSeen(user.uid);
      setShowTrialWelcome(true);
      hmSendWelcomeEmail();
    }
    var tick = function () { setTrialLeft(hmAccessLeft(user)); };
    tick();
    var id = setInterval(tick, 60000);
    return function () { clearInterval(id); };
  }, [user, proResolved, isPro]);

  /* Lien de l'e-mail « paiement non terminé » : /?reprendre=annual#comprendre.
     Rouvre directement le paiement — après connexion si la personne n'est pas
     connectée sur cet appareil —, une seule fois, puis retire le paramètre de
     l'adresse pour qu'un rechargement ne le rouvre pas. */
  const reprendreDone = React.useRef(false);
  React.useEffect(function () {
    if (reprendreDone.current || user === undefined || !proResolved) return;
    var plan = null;
    try { plan = new URLSearchParams(window.location.search).get('reprendre'); } catch (e) {}
    if (!plan) return;
    reprendreDone.current = true;
    try {
      var qs = new URLSearchParams(window.location.search);
      qs.delete('reprendre');
      var q = qs.toString();
      window.history.replaceState(null, '', window.location.pathname + (q ? '?' + q : '') + window.location.hash);
    } catch (e) {}
    if (isPro) return;
    setQuickCheckoutPlan(plan === 'monthly' ? 'monthly' : 'annual');
    setQuickCheckoutPicked(true);
    if (!user) { setPendingCheckout('card'); setAuthMode('login'); setShowAuth(true); return; }
    setQuickCheckoutMethod('card');
  }, [user, proResolved, isPro]);

  /* `isPro` vu par toute l'interface = abonné OU en essai. Un seul drapeau à
     tester partout, donc aucun endroit ne peut oublier l'essai. `paidPro` reste
     disponible pour ce qui doit distinguer les deux. */
  const proNow = isPro || (!!user && proLocal === user.uid);
  const trialing = !proNow && trialLeft > 0;
  const authCtx = {
    user,
    isPro: proNow || trialing,
    paidPro: proNow,
    proReady: proResolved || proNow,
    trialing,
    trialLeft,
    legacy: hmIsLegacy(user),
    logout: () => window._auth && window._auth.signOut(),
    /* `openAuth` est souvent passe directement en gestionnaire de clic, et
       recoit alors l'evenement en premier argument. On ne reconnait donc que
       la chaine 'login' : tout le reste — evenement compris — ouvre sur
       l'inscription, qui est le defaut voulu. */
    openAuth: (mode) => { setAuthMode(mode === 'login' ? 'login' : 'signup'); setShowAuth(true); },
    checkoutIntent: !!pendingCheckout,
    // App : ouvre la fenêtre Pro. `src` = ce qui l'a ouverte (titre et mesure).
    openPaywall: (src, plan) => setPaywall({ src: src || 'accueil-app', plan: plan }),
    // Achat demandé sans compte : on le crée, puis l'achat reprend seul.
    payAfterAuth: (src, plan, from) => { setPendingPay({ src: src, plan: plan, from: from }); setPendingCheckout('native'); setAuthMode('signup'); setShowAuth(true); },
    openQuickCheckout: (method, plan) => {
      hmFunnel('clic', hmFunnelLast);
      if (HM_NATIVE) { setPaywall({ src: hmFunnelLast || 'accueil-app', plan: plan }); return; }
      setQuickCheckoutPlan(plan === 'monthly' || plan === 'annual' ? plan : hmDefaultPlan());
      setQuickCheckoutPicked(plan === 'monthly' || plan === 'annual');
      if (!user) { setPendingCheckout(method || 'card'); setShowAuth(true); return; }
      setQuickCheckoutMethod(method || 'card');
    },
    onAuthSuccess: (type) => {
      setShowAuth(false);
      // Seule la création de compte est une conversion — pas une reconnexion.
      if (type === 'signup' && window.hmPixel) window.hmPixel.track('CompleteRegistration');
      /* Bienvenue par Brevo, pour toutes les inscriptions (e-mail ET Google).
         L'ancien envoi EmailJS ne partait qu'aux inscriptions par e-mail et
         annonçait encore l'essai. Le serveur refuse les doublons. */
      if (type === 'signup') { hmSendWelcomeEmail(); hmEtape('compte'); }
      if (pendingCheckout) {
        if (HM_NATIVE) { setPaywall(Object.assign({ auto: true }, pendingPay)); setPendingPay(null); }
        else setQuickCheckoutMethod(pendingCheckout);
        setPendingCheckout(null);
        return;
      }
      if (type === 'signup') {
        const onAct = page === 'comprendre' || page === 'blind-test' || page === 'test' || page === 'quiz' || page.indexOf('quiz-') === 0 || page.indexOf('invocations') === 0;
        if (!onAct) { firstLessonRef.current = true; setAfterAuth(function (n) { return n + 1; }); }
      }
      /* Plus d'écran de bienvenue à l'inscription : sans essai, il n'y a rien
         à annoncer, et il couperait la partie que la personne veut reprendre.
         Les derniers comptes en essai le voient encore (cf. effet plus haut). */
    }
  };

  const wrap = (children) => (
    <AuthContext.Provider value={authCtx}>
      {showAuth && <AuthModal initialTab={authMode} onClose={() => { setShowAuth(false); setPendingCheckout(null); setPendingPay(null); }} />}
      {paywall && <AppPaywall src={paywall.src || 'accueil-app'} from={paywall.from} initialPlan={paywall.plan} auto={paywall.auto} onClose={() => setPaywall(null)} navigate={navigate} />}
      {!HM_NATIVE && quickCheckoutMethod && <QuickCheckoutModal initialMethod={quickCheckoutMethod} initialPlan={quickCheckoutPlan} planPicked={quickCheckoutPicked} onClose={() => setQuickCheckoutMethod(null)} />}
      {showTrialWelcome && <TrialWelcomeModal onClose={() => setShowTrialWelcome(false)} navigate={navigate} />}
      <div className="nav-progress" aria-hidden="true" />
      {/* La cle change a chaque navigation, meme vers la meme page : React
          remonte le conteneur et l'animation d'entree rejoue. Le fil de
          progression reste hors du conteneur pour ne pas s'eteindre avec lui. */}
      <div className="page-enter" key={page + ':' + navKey}>
        {children}
      </div>
      {/* Le pixel n'est chargé qu'ici, au clic sur « Accepter » — jamais avant. */}
      {/* Pas de bandeau cookies dans l'app : aucun pixel publicitaire n'y est chargé. */}
      {!HM_NATIVE && <RgpdBanner onAccept={function(){ if (window.hmPixel) window.hmPixel.init(); }} />}
      {HM_APPUI && <AppTabBar page={page} navigate={navigate} />}
    </AuthContext.Provider>
  );

  if (HM_NATIVE && (page === 'comprendre' || page === 'blind-test' || page === 'test' || page === 'quiz' || page.indexOf('quiz-') === 0)) {
    if (user === undefined) return wrap(<div style={{ minHeight: '100vh' }} />);
    const kind = hmAppTrialKind(page);
    if (!user && hmAppTrialUsed(kind) && hmTrialLive !== kind) return wrap(<AppGate page={page} navigate={navigate} />);
  }
  if (HM_NATIVE && hmAppTrialKind(page) !== hmTrialLive) hmTrialLive = '';
  // Le temps de savoir si un compte est ouvert : rien, plutôt qu'un accueil qui change.
  if (HM_NATIVE && page === 'home' && user === undefined && !authSlow) return wrap(<div style={{ minHeight: '100vh' }} />);
  if (page === 'blind-test') return wrap(<BlindTestPage navigate={navigate} />);
  if (page === 'quiz') return wrap(<QuizPage navigate={navigate} />);
  if (page.startsWith('quiz-')) {
    const rest = page.slice(5);
    const levels = ['debutant', 'amateur', 'avance'];
    const lv = levels.find((l) => rest.endsWith('-' + l));
    if (lv) {
      const ck = rest.slice(0, rest.length - lv.length - 1);
      return wrap(<QuizCategoryPage catKey={ck} level={lv} navigate={navigate} />);
    }
    return wrap(<QuizCategoryPage catKey={rest} level="debutant" navigate={navigate} />);
  }
  if (page === 'studio') return wrap(<VideoCreatorPage navigate={navigate} />);
  if (page === 'test') return wrap(<><Navbar navigate={navigate} /><TestPage navigate={navigate} /></>);
  if (page === 'comprendre') return wrap(<ComprendrePage navigate={navigate} />);
  if (page === 'invocations' || page.indexOf('invocations/') === 0) return wrap(<InvocationsPage navigate={navigate} invId={page.split('/')[1] || null} />);
  if (HM_NATIVE && (page === 'start' || page === 'subscription')) return wrap(<AppOfferRedirect navigate={navigate} />);
  if (page === 'start') return wrap(<StartPage navigate={navigate} />);
  if (page === 'subscription') return wrap(<><Navbar navigate={navigate} /><SubscriptionPage navigate={navigate} /></>);
  if (page === 'payment-success') return wrap(<PaymentSuccessPage navigate={navigate} />);
  if (page === 'profile') return wrap(HM_APPUI ? <AppProfile navigate={navigate} /> : <><Navbar navigate={navigate} /><ProfilePage navigate={navigate} /></>);
  if (page === 'mentions-legales') return wrap(<MentionsLegalesPage navigate={navigate} />);
  if (page === 'cgu') return wrap(<CGVPage navigate={navigate} />);
  if (page === 'confidentialite') return wrap(<PolitiqueConfidentialitePage navigate={navigate} />);

  if (page !== 'home') return wrap(<NotFoundPage navigate={navigate} />);
  if (HM_APPUI) return wrap(<AppHome navigate={navigate} />);

  return wrap(
    <>
      <HomeSky />
      <Navbar navigate={navigate} />
      <main>
        {/* Ordre = du plus accrocheur au moins, avec l'offre en fin de parcours :
            hook → produit → preuve sociale → pratique → motivation → comparaison → objections → prix */}
        <Hero navigate={navigate} />
        {/* Tout ce qui suit le hero attend le premier scroll : le hero remplit
           l'ecran, et rien ne doit depasser dessous pour le contredire. */}
        {/* Le reveal n'enveloppe que le hadith et la premiere section. Il
            portait toute la page (18 000 px) : animer opacite + translation
            la-dessus forcait un calque geant, et c'est le scroll entier qui
            saccadait. Le reste suit normalement — il est de toute facon deux
            ecrans plus bas. */}
        <div className="hero-next in">
          <span className="hero-next-sep" aria-hidden="true" />
          {/* Le hadith ouvre desormais ce qui se devoile, au lieu d'alourdir le
              premier ecran : c'est un « pourquoi », pas une demonstration, et il
              recompense le premier scroll au lieu de le retarder. Sahih Muslim
              2699 — chaine authentique, et son image du « chemin » decrit
              exactement le geste qu'on vient de faire. */}
          <figure className="hero-hadith">
            <p className="hh-ar" dir="rtl" lang="ar">مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ</p>
            <blockquote className="hh-fr">
              « Quiconque emprunte un chemin en quête de science,
              Allah lui facilitera par là un chemin vers le Paradis. »
            </blockquote>
            <figcaption className="hh-src">Prophète ﷺ — rapporté par Muslim</figcaption>
          </figure>
          <ComprendreSection navigate={navigate} />
        </div>
        <FeatureCards navigate={navigate} />
        <Testimonials />
        <ComparisonTable navigate={navigate} />
        <FaqSection />
        <SoftPaywall navigate={navigate} />
      </main>
      <Footer navigate={navigate} />
      <StickyUpgradeBanner navigate={navigate} />
      <ExitIntentPopup navigate={navigate} />
    </>
  );

}

// ── Attribution UTM — capture la 1ère source (TikTok/IG/etc.) en localStorage ──
(function () {
  try {
    var qs = new URLSearchParams(window.location.search);
    var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
    var found = {};
    var has = false;
    keys.forEach(function (k) { var v = qs.get(k); if (v) { found[k] = v; has = true; } });
    if (has && !localStorage.getItem('hm_attribution')) {
      found.first_seen = new Date().toISOString();
      found.landing = window.location.pathname + window.location.hash;
      localStorage.setItem('hm_attribution', JSON.stringify(found));
    }
  } catch (e) {}
})();

/* Filet de sécurité : une erreur de rendu ne laisse jamais un écran vide
   (dans l'app, un écran noir = rejet Apple et utilisateur perdu). */
class HmBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: false }; }
  static getDerivedStateFromError() { return { err: true }; }
  componentDidCatch(e) { try { console.error('[HM] rendu', e); } catch (x) {} }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, textAlign: 'center', background: '#0b1f17', color: '#f0ede6', fontFamily: "'Plus Jakarta Sans',system-ui,sans-serif" }}>
        <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 22 }}>Un petit souci d’affichage</div>
        <div style={{ fontSize: 14.5, color: 'rgba(240,237,230,0.7)', maxWidth: 300, lineHeight: 1.5 }}>Ta progression est intacte. Reviens à l’accueil pour continuer.</div>
        <button onClick={function () { try { history.replaceState(null, '', location.pathname + location.search); } catch (x) {} location.reload(); }}
          style={{ marginTop: 6, padding: '13px 26px', borderRadius: 14, border: 'none', background: 'linear-gradient(135deg,#e6c84a,#b8941f)', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>Revenir à l’accueil</button>
      </div>
    );
  }
}
ReactDOM.createRoot(document.getElementById('root')).render(<HmBoundary><App /></HmBoundary>);
// Hide loading screen once React is mounted
requestAnimationFrame(() => {
  const loader = document.getElementById('app-loading');
  if (loader) { loader.classList.add('hidden'); setTimeout(() => loader.remove(), 500); }
  try { window.dispatchEvent(new Event('hm-ready')); } catch (e) {}
});