/* Génère /invocations.json : les invocations du Coran (09/12/2026).

   Rien d'arabe n'est écrit à la main ici : le texte arabe (écriture imlaei),
   la translittération mot à mot et le minutage audio de chaque mot (Alafasy)
   viennent de l'API quran.com. On ne fait que choisir les mots du verset qui
   forment l'invocation (positions `from`..`to`), puis on adapte la
   translittération à un lecteur francophone (ou, ch, dj, voyelles longues en
   circonflexe, liaisons de l'arabe parlé).

   La traduction est celle de Hamidullah (api.alquran.cloud, fr.hamidullah),
   réduite aux paroles de l'invocation.

   Lancer : node scripts/build-invocations.mjs  (depuis website/) */
import { writeFileSync } from 'node:fs';

const SURAH = {
  2: 'Al-Baqara', 3: 'Âl ‘Imrân', 7: 'Al-A‘râf', 12: 'Yûsuf', 14: 'Ibrâhîm', 17: 'Al-Isrâ’',
  18: 'Al-Kahf', 20: 'Tâ-Hâ', 21: 'Al-Anbiyâ’', 23: 'Al-Mu’minûn', 25: 'Al-Furqân',
  27: 'An-Naml', 28: 'Al-Qasas', 54: 'Al-Qamar', 66: 'At-Tahrîm',
};

const CATS = [
  ['epreuve', 'Dans l’épreuve'],
  ['besoin', 'Besoin et décisions'],
  ['pardon', 'Le pardon'],
  ['coeur', 'Le cœur et la foi'],
  ['savoir', 'Le savoir et la parole'],
  ['famille', 'La famille'],
  ['akhira', 'Ici-bas et l’au-delà'],
  ['gratitude', 'La gratitude'],
];

/* v : [sourate, verset, premier mot, dernier mot] (positions quran.com, 1 = premier mot). */
const INV = [
  { id: 'yunus', cat: 'epreuve', free: true, who: 'Yûnus',
    title: 'L’invocation de Yûnus',
    sit: 'Quand tu te sens enfermé, sans issue',
    story: 'Avalé par le poisson, dans les ténèbres, Yûnus reconnaît sa faute et glorifie Allah. Allah le sauve de l’angoisse, et ajoute que c’est ainsi qu’Il sauve les croyants (21:88).',
    v: [[21, 87, 15, 23]],
    fr: 'Pas de divinité à part Toi ! Pureté à Toi ! J’ai été vraiment du nombre des injustes.' },
  { id: 'ayyoub', cat: 'epreuve', free: true, who: 'Ayyoub',
    title: 'L’invocation d’Ayyoub',
    sit: 'Quand la maladie ou la douleur dure',
    story: 'Ayyoub a perdu sa santé, ses biens et ses enfants, et il est resté patient. Il ne se plaint pas : il rappelle seulement à Allah Sa miséricorde. Allah l’a exaucé, guéri, et lui a rendu les siens (21:84).',
    v: [[21, 83, 5, 10]],
    fr: 'Le mal m’a touché. Mais Toi, Tu es le plus miséricordieux des miséricordieux !' },
  { id: 'hasbuna', cat: 'epreuve', who: 'Les compagnons',
    title: 'Allah nous suffit',
    sit: 'Quand tu as peur de ce que les gens préparent contre toi',
    story: 'On prévient les croyants qu’une armée se rassemble contre eux. Leur foi augmente au lieu de faiblir, et ils répondent par ces mots.',
    v: [[3, 173, 14, 17]],
    fr: 'Allah nous suffit ; Il est notre meilleur garant.' },
  { id: 'sabr', cat: 'epreuve', who: 'L’armée de Tâlût',
    title: 'Déverse sur nous l’endurance',
    sit: 'Avant une épreuve qui te fait peur',
    story: 'La petite armée de Tâlût fait face à Goliath et à ses troupes. Ils demandent l’endurance avant la victoire, et c’est le jeune Dâwûd qui abat Goliath (2:251).',
    v: [[2, 250, 6, 15]],
    fr: 'Seigneur ! Déverse sur nous l’endurance, affermis nos pas et donne-nous la victoire sur ce peuple infidèle.' },
  { id: 'najjini', cat: 'epreuve', who: 'Moussa',
    title: 'Sauve-moi',
    sit: 'Quand tu dois fuir un danger',
    story: 'Prévenu qu’on veut le tuer, Moussa quitte la ville seul, inquiet, en regardant autour de lui. Il part vers Madyan avec ces seuls mots.',
    v: [[28, 21, 6, 10]],
    fr: 'Seigneur, sauve-moi de ce peuple injuste !' },
  { id: 'nouh', cat: 'epreuve', who: 'Nûh',
    title: 'L’invocation de Nûh',
    sit: 'Quand on se moque de toi, quand tu n’en peux plus',
    story: 'Nûh ‘alayhi s-salâm a appelé son peuple pendant neuf cent cinquante ans (29:14). On l’a traité de fou et repoussé (54:9). Il remet tout à Allah avec ces trois mots, et le verset suivant commence par les portes du ciel qui s’ouvrent (54:11).',
    v: [[54, 10, 3, 5]],
    fr: 'Moi, je suis vaincu. Fais triompher (Ta cause).' },
  { id: 'yaqub', cat: 'epreuve', who: 'Ya‘qûb',
    title: 'Je ne me plains qu’à Allah',
    sit: 'Quand la tristesse déborde',
    story: 'On a pris à Ya‘qûb ‘alayhi s-salâm son fils Yûsuf. Il a tant pleuré qu’il en a perdu la vue (12:84). À ceux qui lui reprochent d’y penser encore, il répond par ces mots. Plus tard, il retrouve la vue, puis son fils (12:96-99).',
    v: [[12, 86, 2, 7]],
    fr: 'Je ne me plains qu’à Allah de mon déchirement et de mon chagrin.' },

  { id: 'moussa', cat: 'besoin', free: true, who: 'Moussa',
    title: 'L’invocation de Moussa',
    sit: 'Quand tu as besoin d’un travail, d’un foyer, d’un bien',
    story: 'Seul et sans rien à Madyan, Moussa aide deux femmes à abreuver leur troupeau, puis s’assoit à l’ombre et demande. Peu après, il trouve un refuge, un travail et une épouse (28:25-27).',
    v: [[28, 24, 8, 15]],
    fr: 'Seigneur, j’ai grand besoin du bien que Tu feras descendre vers moi.' },
  { id: 'kahf', cat: 'besoin', who: 'Les gens de la caverne',
    title: 'Assure-nous la droiture',
    sit: 'Quand tu ne sais pas quelle décision prendre',
    story: 'Des jeunes croyants fuient leur peuple et se réfugient dans une caverne. Ils ne savent pas ce qui les attend : ils demandent la miséricorde et la bonne direction.',
    v: [[18, 10, 7, 16]],
    fr: 'Ô notre Seigneur, donne-nous de Ta part une miséricorde ; et assure-nous la droiture dans tout ce qui nous concerne.' },

  { id: 'adam', cat: 'pardon', who: 'Âdam et son épouse',
    title: 'L’invocation d’Âdam',
    sit: 'Après une faute',
    story: 'Âdam et son épouse ont mangé de l’arbre interdit. Ce sont les premiers mots de repentir de l’humanité, et Allah leur a pardonné.',
    v: [[7, 23, 2, 12]],
    fr: 'Ô notre Seigneur, nous avons fait du tort à nous-mêmes. Et si Tu ne nous pardonnes pas et ne nous fais pas miséricorde, nous serons très certainement du nombre des perdants.' },
  { id: 'zalamtu', cat: 'pardon', who: 'Moussa',
    title: 'Je me suis fait du tort',
    sit: 'Quand tu regrettes un geste',
    story: 'Moussa frappe un homme pour défendre quelqu’un et le tue sans le vouloir. Il regrette aussitôt et demande pardon. Le verset continue : « Et Il lui pardonna. »',
    v: [[28, 16, 2, 7]],
    fr: 'Seigneur, je me suis fait du tort à moi-même ; pardonne-moi.' },
  { id: 'irham', cat: 'pardon', who: 'Le Prophète ﷺ',
    title: 'Pardonne et fais miséricorde',
    sit: 'Chaque jour, pour le pardon',
    story: 'Les derniers mots de la sourate Al-Mu’minûn : Allah apprend au Prophète ﷺ comment Le prier.',
    v: [[23, 118, 2, 7]],
    fr: 'Seigneur, pardonne et fais miséricorde. C’est Toi le Meilleur des miséricordieux.' },
  { id: 'israf', cat: 'pardon', who: 'Les compagnons des prophètes',
    title: 'Pardonne-nous nos excès',
    sit: 'Quand tes erreurs te pèsent',
    story: 'Les compagnons des prophètes d’avant, blessés au combat, ne faiblissent pas. Leur seule parole est cette invocation (3:146-147).',
    v: [[3, 147, 7, 19]],
    fr: 'Seigneur, pardonne-nous nos péchés ainsi que nos excès dans nos comportements, affermis nos pas et donne-nous la victoire sur les gens mécréants.' },

  { id: 'qulub', cat: 'coeur', who: 'Les gens de science',
    title: 'Ne laisse pas dévier nos cœurs',
    sit: 'Pour rester sur le droit chemin',
    story: 'L’invocation de ceux qui sont enracinés dans la science, juste après le verset sur ceux dont le cœur dévie (3:7).',
    v: [[3, 8, 1, 15]],
    fr: 'Seigneur ! Ne laisse pas dévier nos cœurs après que Tu nous aies guidés ; et accorde-nous Ta miséricorde. C’est Toi, certes, le Grand Donateur !' },
  { id: 'baqara', cat: 'coeur', who: 'Les croyants',
    title: 'La fin d’Al-Baqara',
    sit: 'Le soir, avant de dormir',
    story: 'Les derniers mots d’Al-Baqara. Le Prophète ﷺ a dit que celui qui récite les deux derniers versets de cette sourate la nuit, ils lui suffisent (Bukhari 5009, Muslim 807).',
    v: [[2, 286, 13, 49]],
    fr: 'Seigneur, ne nous châtie pas s’il nous arrive d’oublier ou de commettre une erreur. Seigneur ! Ne nous charge pas d’un fardeau lourd comme Tu as chargé ceux qui vécurent avant nous. Seigneur ! Ne nous impose pas ce que nous ne pouvons supporter, efface nos fautes, pardonne-nous et fais-nous miséricorde. Tu es notre Maître, accorde-nous donc la victoire sur les peuples infidèles.' },
  { id: 'shayatin', cat: 'coeur', who: 'Le Prophète ﷺ',
    title: 'Contre les diables',
    sit: 'Quand de mauvaises pensées t’envahissent',
    story: 'Allah apprend au Prophète ﷺ à chercher refuge auprès de Lui contre les incitations des diables et contre leur présence.',
    v: [[23, 97, 2, 7], [23, 98, 1, 5]],
    fr: 'Seigneur, je cherche Ta protection contre les incitations des diables, et je cherche Ta protection, Seigneur, contre leur présence auprès de moi.' },

  { id: 'sharh', cat: 'savoir', who: 'Moussa',
    title: 'Ouvre-moi ma poitrine',
    sit: 'Avant un examen, un entretien, une prise de parole',
    story: 'Allah envoie Moussa parler à Pharaon. Moussa, qui a du mal à s’exprimer, demande d’abord ces quatre choses, et Allah les lui accorde (20:36).',
    v: [[20, 25, 2, 5], [20, 26, 1, 3], [20, 27, 1, 4], [20, 28, 1, 2]],
    fr: 'Seigneur, ouvre-moi ma poitrine, et facilite ma mission, et dénoue un nœud en ma langue, afin qu’ils comprennent mes paroles.' },
  { id: 'ilm', cat: 'savoir', who: 'Le Prophète ﷺ',
    title: 'Accrois mes connaissances',
    sit: 'Avant d’étudier ou d’apprendre',
    story: 'Allah ordonne au Prophète ﷺ de Lui demander davantage de science.',
    v: [[20, 114, 15, 17]],
    fr: 'Ô mon Seigneur, accrois mes connaissances !' },

  { id: 'parents', cat: 'famille', who: 'Pour tes parents',
    title: 'Fais-leur miséricorde',
    sit: 'Pour ton père et ta mère',
    story: 'Juste après l’ordre d’être bon envers ses parents, surtout dans leur vieillesse, Allah donne les mots à dire pour eux.',
    v: [[17, 24, 8, 12]],
    fr: 'Ô mon Seigneur, fais-leur, à tous deux, miséricorde comme ils m’ont élevé tout petit.' },
  { id: 'salat', cat: 'famille', who: 'Ibrâhîm',
    title: 'L’invocation d’Ibrâhîm',
    sit: 'Pour ta prière, tes enfants et tes parents',
    story: 'Ibrâhîm a installé sa famille près de la Maison sacrée, dans une vallée sans culture. Il prie pour lui, pour ses descendants et pour ses parents.',
    v: [[14, 40, 1, 9], [14, 41, 1, 8]],
    fr: 'Ô mon Seigneur ! Fais que j’accomplisse assidûment la prière, ainsi qu’une partie de ma descendance ; exauce ma prière, ô notre Seigneur ! Ô notre Seigneur ! Pardonne-moi, ainsi qu’à mes père et mère et aux croyants, le jour de la reddition des comptes.' },
  { id: 'qurra', cat: 'famille', who: 'Les serviteurs du Tout Miséricordieux',
    title: 'La joie des yeux',
    sit: 'Pour ton couple et tes enfants',
    story: 'Une des qualités des « serviteurs du Tout Miséricordieux » décrits à la fin de la sourate Al-Furqân.',
    v: [[25, 74, 3, 13]],
    fr: 'Seigneur, donne-nous, en nos épouses et nos descendants, la joie des yeux, et fais de nous un guide pour les pieux.' },
  { id: 'zakariya', cat: 'famille', who: 'Zakariyyâ',
    title: 'L’invocation de Zakariyyâ',
    sit: 'Quand tu espères un enfant',
    story: 'Zakariyyâ, âgé, sans enfant, voit les bienfaits d’Allah auprès de Maryam et demande à son tour. Allah lui annonce la naissance de Yahyâ (3:39).',
    v: [[3, 38, 6, 15]],
    fr: 'Ô mon Seigneur, donne-moi, venant de Toi, une excellente descendance. Car Tu es Celui qui entend bien la prière.' },

  { id: 'hasana', cat: 'akhira', who: 'Le Prophète ﷺ',
    title: 'Le bien ici-bas et dans l’au-delà',
    sit: 'L’invocation la plus complète',
    story: 'C’est l’invocation que le Prophète ﷺ faisait le plus souvent (Bukhari 6389, Muslim 2690).',
    v: [[2, 201, 4, 14]],
    fr: 'Seigneur ! Accorde-nous belle part ici-bas, et belle part aussi dans l’au-delà ; et protège-nous du châtiment du Feu !' },
  { id: 'nur', cat: 'akhira', who: 'Les croyants',
    title: 'Parfais-nous notre lumière',
    sit: 'En pensant au Jour dernier',
    story: 'Les paroles des croyants le Jour de la Résurrection, quand leur lumière court devant eux et à leur droite.',
    v: [[66, 8, 35, 45]],
    fr: 'Seigneur, parfais-nous notre lumière et pardonne-nous. Car Tu es Omnipotent.' },
  { id: 'asiya', cat: 'akhira', who: 'Âsiya, l’épouse de Pharaon',
    title: 'Une maison au Paradis',
    sit: 'Pour demander une maison auprès d’Allah',
    story: 'Âsiya radiyallâhou ‘anhâ, l’épouse de Pharaon, vit dans un palais. Elle en demande une autre, et elle choisit d’abord le voisin : « auprès de Toi » vient avant « une maison ». Allah la donne en exemple aux croyants (66:11).',
    v: [[66, 11, 10, 16]],
    fr: 'Seigneur, construis-moi auprès de Toi une maison dans le Paradis.' },
  { id: 'yusuf', cat: 'akhira', who: 'Yûsuf',
    title: 'L’invocation de Yûsuf',
    sit: 'Pour une belle fin',
    story: 'Après des années d’épreuves, Yûsuf retrouve ses parents et ses frères. Au sommet de sa réussite, il demande à mourir soumis à Allah.',
    v: [[12, 101, 10, 21]],
    fr: 'Créateur des cieux et de la terre, Tu es mon protecteur ici-bas et dans l’au-delà. Fais-moi mourir en parfaite soumission et fais-moi rejoindre les vertueux.' },
  { id: 'taqabbal', cat: 'akhira', who: 'Ibrâhîm et Ismâ‘îl',
    title: 'Accepte de notre part',
    sit: 'Après une bonne action',
    story: 'Ibrâhîm et Ismâ‘îl élèvent les fondations de la Ka‘ba. Au lieu de se féliciter, ils demandent à Allah d’accepter leur travail.',
    v: [[2, 127, 8, 14]],
    fr: 'Ô notre Seigneur, accepte ceci de notre part ! Car c’est Toi l’Audient, l’Omniscient.' },

  { id: 'shukr', cat: 'gratitude', who: 'Sulaymân',
    title: 'L’invocation de Sulaymân',
    sit: 'Pour remercier Allah',
    story: 'Sulaymân entend une fourmi prévenir les siennes de l’arrivée de son armée. Il sourit, et au lieu de s’en vanter, il remercie Allah.',
    v: [[27, 19, 6, 24]],
    fr: 'Permets-moi, Seigneur, de rendre grâce pour le bienfait dont Tu m’as comblé ainsi que mes père et mère, et que je fasse une bonne œuvre que Tu agrées, et fais-moi entrer, par Ta miséricorde, parmi Tes serviteurs vertueux.' },
];

/* La translittération quran.com omet parfois une lettre doublée ou une hamza. */
const PH_FIX = {
  'd-dourou': 'd-dourrou', 'l-wahâb': 'l-wahhâb', 's-salati': 's-salâti',
  'bathî': 'baththî', 'l-djanat': 'l-djanna', 'touâkhidhnâ': 'tou’âkhidhnâ', 'walilmouminîna': 'walilmou’minîna', 'chayin': 'chay’in',
};

/* ── Translittération quran.com → lecture francophone ── */
function frPhon(tr, ar, first, last) {
  let t = tr.replace(/'/g, '');
  // Alif de liaison (ٱ / ا nu en début de mot, après و ou ف éventuels) : sa
  // voyelle ne se prononce qu'en tête d'invocation.
  const wasl = /^([وف][َ]?)?ا(?!ل)/.test(ar);
  if (wasl && !first) t = t.replace(/^(wa-|fa-)?[aiu]/, function (m, p) { return p ? p.slice(0, -1) : ''; });
  // Article devant lettre solaire : l-ẓālimīna → ẓ-ẓālimīna.
  t = t.replace(/l-(sh|th|dh|[tdrzsṣḍṭẓn])/, '$1-$1');
  t = t.replace(/^l-lah/, 'llâh');
  // Pause en fin d'invocation : voyelle finale tue, -an devient -â.
  if (last) t = t.replace(/an$/, 'â').replace(/[aiu]n$/, '').replace(/([^aiu])[aiu]$/, '$1');
  t = t.replace(/ū/g, 'oû').replace(/ī/g, 'î').replace(/ā/g, 'â').replace(/u/g, 'ou')
    .replace(/sh/g, 'ch').replace(/j/g, 'dj')
    .replace(/[ḥ]/g, 'h').replace(/ṣ/g, 's').replace(/ḍ/g, 'd').replace(/ṭ/g, 't').replace(/ẓ/g, 'z')
    .replace(/ʿ/g, '‘');
  // s simple entre deux voyelles : « ss » pour ne pas lire « z ».
  t = t.replace(/([aeiouâîû])s([aeiouâîû])/g, '$1ss$2');
  t = t.replace(/^(wa|fa)-(?=[aiuâîo])/, '$1 ').replace(/^(wa|fa)-/, '$1');
  return t;
}

async function getJSON(url) {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await new Promise(function (r) { setTimeout(r, 800 * (i + 1)); });
  }
  throw new Error('échec ' + url);
}

const out = { cats: CATS, items: [] };
for (const inv of INV) {
  const words = [];
  const audio = [];
  for (let vi = 0; vi < inv.v.length; vi++) {
    const [s, a, from, to] = inv.v[vi];
    const key = s + ':' + a;
    const vw = await getJSON('https://api.quran.com/api/v4/verses/by_key/' + key + '?words=true&word_fields=text_imlaei,transliteration');
    const seg = await getJSON('https://api.quran.com/api/v4/recitations/7/by_ayah/' + key + '?fields=segments');
    const ws = vw.verse.words.filter(function (w) { return w.char_type_name === 'word'; });
    const segs = seg.audio_files[0].segments;
    const sel = ws.filter(function (w) { return w.position >= from && w.position <= to; });
    if (sel.length !== to - from + 1) throw new Error(inv.id + ' ' + key + ' : positions hors verset');
    sel.forEach(function (w, i) {
      const first = vi === 0 && i === 0;
      const last = i === sel.length - 1; // pause en fin de chaque verset
      let ph = frPhon(w.transliteration.text, w.text_imlaei, first, last);
      if (PH_FIX[ph]) ph = PH_FIX[ph];
      const sg = segs.find(function (x) { return x[1] === w.position; });
      // Premier mot : la chadda d'assimilation (أَن لَّا) n'a plus lieu d'être.
      const ar = first ? w.text_imlaei.replace(/^(.)ّ/, '$1') : w.text_imlaei;
      words.push({ ar: ar, ph: ph, v: vi, t: sg ? [sg[2], sg[3]] : null });
    });
    const sFrom = segs.find(function (x) { return x[1] === from; });
    const sTo = segs.find(function (x) { return x[1] === to; });
    if (!sFrom || !sTo) throw new Error(inv.id + ' ' + key + ' : minutage manquant');
    audio.push({ url: 'https://verses.quran.com/' + seg.audio_files[0].url, a: sFrom[2], b: sTo[3] });
  }
  const refs = inv.v.map(function (x) { return x[1]; });
  const ref = SURAH[inv.v[0][0]] + ' · ' + inv.v[0][0] + ':' + (refs.length > 1 ? refs[0] + '-' + refs[refs.length - 1] : refs[0]);
  out.items.push({ id: inv.id, cat: inv.cat, free: !!inv.free, who: inv.who, title: inv.title, sit: inv.sit, story: inv.story, fr: inv.fr, ref: ref, words: words, audio: audio });
  console.log(inv.id.padEnd(9), ref.padEnd(22), words.map(function (w) { return w.ph; }).join(' '));
}
writeFileSync(new URL('../invocations.json', import.meta.url), JSON.stringify(out));
console.log('\n' + out.items.length + ' invocations → invocations.json');
