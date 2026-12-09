/* Pays du visiteur, pour afficher le prix régional (cf. HM_PPP_COUNTRIES
   dans src/app.jsx). Vercel le fournit dans l'en-tête x-vercel-ip-country :
   aucune donnée personnelle, rien n'est enregistré. Le prix réellement payé
   est fixé par api/create-checkout.js, avec le même en-tête. */
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ country: String(req.headers['x-vercel-ip-country'] || '') });
};
