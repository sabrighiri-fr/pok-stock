/* Public business details, checked 16 Dec 2026. A listed store is NOT a stock source. */
(() => {
  const entry=(id,retailer,name,city,address,phone,hours,source)=>({id,retailer,name,city,address,phone,hours,source});
  const stores=[
    entry('fnac-morteau','Fnac','Fnac Morteau','Morteau','Zone commerciale, rue du Bief, 25500 Morteau, France','03 70 31 00 00','Lun–sam : 9 h–19 h','https://www.fnac.com/Morteau/Fnac-Morteau/cl399/w-4'),
    entry('joueclub-morteau','JouéClub','JouéClub Morteau','Morteau','36 rue Victor Hugo, 25500 Morteau, France','03 81 67 22 55','Lun–sam : 9 h 30–19 h ; dim. : 10 h–12 h / 14 h–18 h','https://www.joueclub.fr/magasin/joueclub-morteau.html'),
    entry('carrefour-morteau','Carrefour','Carrefour Market Morteau','Morteau','Rue Saint-Michel, 25500 Morteau, France','03 81 67 33 55','Lun–sam : 8 h 30–19 h 30 ; dim. : 8 h 30–12 h 30','https://www.carrefour.fr/magasin/market-morteau'),
    entry('intermarche-morteau','Intermarché','Intermarché Hyper Morteau','Morteau','Rue Victor Hugo, 25500 Morteau, France','03 81 67 68 40','Lun–sam : 8 h 30–19 h 30 ; dim. : 8 h 30–12 h 30','https://www.intermarche.com/magasins/07749/morteau-25500/infos-pratiques'),
    entry('ca-joue-morteau','Ça joue !','Ça joue !','Morteau','2 rue du Collège, 25500 Morteau, France','09 55 58 17 72','Mar–sam : 10 h–12 h / 14 h–19 h','https://www.morteau-cadeaux.fr/magasin/ca-joue'),
    entry('joueclub-pontarlier','JouéClub','JouéClub Pontarlier Salins','Pontarlier','70 bis rue de Salins, 25300 Pontarlier, France','03 81 39 64 79','Lun : 10 h–19 h ; mar–sam : 9 h 30–19 h','https://www.joueclub.fr/magasin/joueclub-pontarlier-salins.html')
  ];
  // IGN Géoplateforme address geocoding, 16 Dec 2026. Street-only matches are approximate.
  const coords={
    'fnac-morteau':[47.058715,6.614863,'street'],
    'joueclub-morteau':[47.056508,6.616664,'address'],
    'carrefour-morteau':[47.056705,6.607667,'street'],
    'intermarche-morteau':[47.055815,6.613049,'street'],
    'ca-joue-morteau':[47.057184,6.605061,'address'],
    'joueclub-pontarlier':[46.910737,6.334084,'address']
  };
  stores.forEach(s=>{[s.latitude,s.longitude,s.geocodePrecision]=coords[s.id]});
  const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const nearby=city=>stores.filter(s=>norm(s.city)===norm(city)||norm(city)==='morteau'&&s.city==='Pontarlier');
  // Match a precise official store name and city, never simply its retailer chain.
  const find=row=>stores.find(s=>norm(s.retailer)===norm(row.retailer)&&norm(s.city)===norm(row.city)&&norm(s.name)===norm(row.store));
  const mapUrl=(name,address)=>'https://maps.apple.com/?q='+encodeURIComponent(name+' '+address);
  globalThis.PokeStockLocal=Object.freeze({stores:Object.freeze(stores.map(Object.freeze)),nearby,find,mapUrl});
})();
