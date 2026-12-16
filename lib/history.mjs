// A bounded history of verified observations (not a claim that a product remains available).
// Unknown results never create a stock event or manufacture a quantity.
const known = row => ['in_stock','out_of_stock','pre_order'].includes(row?.status);
const quantity = row => Number.isSafeInteger(row?.quantity) && row.quantity >= 0 ? row.quantity : null;
export function updateHistory(previous, rows, limit=80) {
  const observations=Object.assign(Object.create(null),previous?.observations||{});
  const events=Array.isArray(previous?.events)?[...previous.events]:[];
  const ids=new Set(rows.map(r=>r.id));
  for(const id of Object.keys(observations))if(!ids.has(id))delete observations[id];
  const updated=rows.map(row=>{
    const old=observations[row.id] || previous?.rows?.find(x=>x.id===row.id && known(x));
    const previousQuantity=quantity(old);
    if(!known(row))return {...row,quantity:null,previousQuantity:null,previousCheckedAt:null};
    const currentQuantity=quantity(row);
    const current={...row,quantity:currentQuantity,previousQuantity,previousCheckedAt:old?.checkedAt||null};
    let kind=null;
    if(row.status==='pre_order'&&old?.status!=='pre_order')kind='pre_order';
    else if(row.status==='in_stock'&&old?.status!=='in_stock')kind=old?.status==='out_of_stock'?'restock':'available';
    else if(row.status==='out_of_stock'&&old&&old.status!=='out_of_stock')kind='sold_out';
    else if(old?.status===row.status&&previousQuantity!==null&&currentQuantity!==null&&previousQuantity!==currentQuantity)kind='quantity';
    if(kind)events.unshift({...current,kind,eventId:`${row.id}-${row.checkedAt}`});
    observations[row.id]={status:row.status,quantity:currentQuantity,checkedAt:row.checkedAt};
    return current;
  });
  return {rows:updated,events:events.slice(0,limit),observations};
}
