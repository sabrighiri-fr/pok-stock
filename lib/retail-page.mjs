// Read only public product-page facts. Never execute merchant scripts or call private endpoints.
// This parser intentionally fails closed if the exact public page structure changes.
const unknown=()=>({status:'unknown',seller:null,thirdParty:false,totalCents:null,referenceTotalCents:null,itemPriceCents:null});
const money=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))?Math.round(v*100):null;
const sameUrl=(a,b)=>{try{return new URL(a).href===new URL(b).href}catch{return false}};
function objectLiteral(text,start) {
  if(text[start]!=='{')return null;
  let depth=0,quoted=false,escaped=false;
  for(let i=start;i<text.length;i++){
    const c=text[i];
    if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;continue;}
    if(c==='"'){quoted=true;continue;}
    if(c==='{')depth++;
    if(c==='}'&&--depth===0){try{return JSON.parse(text.slice(start,i+1));}catch{return null;}}
  }
  return null;
}
function extract(html,pattern) {
  const values=[];
  for(const script of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    for(const m of script[1].matchAll(pattern)) {
      const p=objectLiteral(script[1],m.index+m[0].length-1);
      if(p)values.push(p);
    }
  }
  return values;
}
const knownStatus=value=>({instock:'in_stock',outofstock:'out_of_stock',soldout:'out_of_stock'}[String(value??'').toLowerCase().split('/').pop()]||'unknown');
function metaAvailability(html) {
  const result=[];
  for(const m of html.matchAll(/<meta\b[^>]*>/gi)){
    const attrs={};for(const a of m[0].matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/gi))attrs[a[1].toLowerCase()]=a[2];
    if(attrs.itemprop?.toLowerCase()==='availability')result.push(knownStatus(attrs.content));
  }
  return result.length&&result.every(s=>s===result[0])?result[0]:'unknown';
}
const statusOffer=(source,status,price)=>({...unknown(),status,seller:source.seller,itemPriceCents:money(price)});
export function inspectRetailPage(html,source){
  if(source.scope!=='online')return unknown();
  const host=new URL(source.url).hostname;
  if(source.kind==='auchan-page'&&host==='www.auchan.fr'&&source.seller==='Auchan'){
    // Public page declares online delivery, explicit official seller, matching product ref and inventory.
    const rows=extract(html,/window\.G\.productUpdateDetail\s*=\s*\{/g).map(x=>x.product).filter(p=>p?.id?.ref_fo===source.sku);
    if(rows.length!==1)return unknown(); const p=rows[0];
    if(p.seller?.type!=='auchan'||p.seller?.name!=='Auchan e-commerce'||p.marketplace!==false||p.delivery_channel!=='SHIPPING'||p.store!=='shipping'||typeof p.availability?.status!=='boolean')return unknown();
    const expected=p.availability.status?'in_stock':'out_of_stock';
    if(metaAvailability(html)!==expected)return unknown();
    return statusOffer(source,expected,p.price?.displayed_tax);
  }
  if(source.kind==='lgr-page'&&host==='www.lagranderecre.fr'&&source.seller==='La Grande Récré'){
    // The merchant's own terms identify RÉCRÉACLUB as the direct web seller.
    // Explicit online shipping inventory and the matching public JSON-LD offer must agree.
    const rows=extract(html,/window\.__change\[['"][^'"]+['"]\]\s*=\s*\{/g).filter(p=>p?.stock?.sku===source.sku&&sameUrl(p.common?.URL?.canonical,source.publicUrl));
    if(rows.length!==1)return unknown(); const p=rows[0];
    const web=p.stock?.webStore,ship=p.cartBox?.shippingCategories,j=p.jsonLd,o=j?.offers;
    if(p.common?.LCID!=='fr_FR'||p.common?.type!=='simple'||p.marketplace===true||p.seller||o?.seller||j?.sku!==source.sku||o?.['@type']!=='Offer'||!sameUrl(o.url,source.publicUrl)||ship?.allowed!==true||typeof web?.available!=='boolean')return unknown();
    const stock=web.available;
    if(web.availableInSelectedVariant!==stock||ship.hasStock!==stock||ship.stock?.available!==stock||ship.stock?.availableInSelectedVariant!==stock||ship.disabled!==!stock)return unknown();
    const expected=stock?'in_stock':'out_of_stock';
    if(knownStatus(o.availability)!==expected||o.priceCurrency!=='EUR'||p.price?.currencyCode!=='EUR'||p.price?.options?.priceSource!=='webStore'||money(Number(o.price))===null||money(p.price.valueWithTax)!==money(Number(o.price)))return unknown();
    return statusOffer(source,expected,p.price.valueWithTax);
  }
  return unknown();
}
