/* Lightweight local map: only visible tiles, no geolocation, no prefetch/offline map downloads. */
(() => {
  'use strict';
  const $=s=>document.querySelector(s),directory=globalThis.PokeStockLocal;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const panel=$('#localMapPanel'),viewport=$('#mapViewport');
  let city='Morteau',rows=[],points=[],zoom=15,center=[47.0578,6.611],selected=null,mode='town';
  const px=(lat,lon,z)=>{const n=256*2**z,rad=lat*Math.PI/180;return [(lon+180)/360*n,(1-Math.asinh(Math.tan(rad))/Math.PI)/2*n];};
  const valid=s=>Number.isFinite(s.latitude)&&Number.isFinite(s.longitude)&&Math.abs(s.latitude)<85&&Math.abs(s.longitude)<=180;
  const confirmed=s=>rows.some(r=>r.status==='in_stock'&&(directory.find(r)?.id===s.id||s.rowId===r.id));
  function collect(){
    points=[...directory.nearby(city)];
    for(const row of rows){if(!valid(row)||directory.find(row))continue;points.push({id:'stock-'+row.id,rowId:row.id,name:row.store,city:row.city,address:row.address||row.city,latitude:row.latitude,longitude:row.longitude});}
    points=points.filter(valid);
  }
  function select(s){selected=s.id;const plan=directory.mapUrl(s.name,s.address),phone=String(s.phone||'').replace(/[^0-9+]/g,'');$('#mapSelection').innerHTML='<strong>'+esc(s.name)+'</strong><p>'+esc(s.address)+'</p><p>'+ (confirmed(s)?'Stock confirmé pour une ou plusieurs références suivies.':'Aucun stock confirmé.')+'</p><div class="action-row"><a class="action-link primary" href="'+esc(plan)+'" target="_blank" rel="noopener">Plan</a>'+(phone?'<a class="action-link" href="tel:'+esc(phone)+'">Appeler</a>':'')+'</div>';for(const b of $('#mapPins').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.mapId===selected));}
  function draw(){
    if(panel.hidden)return;collect();const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;
    const [cx,cy]=px(...center,zoom),left=cx-w/2,top=cy-h/2,limit=2**zoom;
    const tileRoot=$('#mapTiles'),pins=$('#mapPins'),wanted=new Set();
    for(let x=Math.floor(left/256);x<=Math.floor((left+w-1)/256);x++)for(let y=Math.floor(top/256);y<=Math.floor((top+h-1)/256);y++){
      if(x<0||y<0||x>=limit||y>=limit)continue;const key=`${zoom}/${x}/${y}`;wanted.add(key);
      let img=[...tileRoot.children].find(i=>i.dataset.tile===key);if(!img){img=document.createElement('img');img.dataset.tile=key;img.alt='';img.draggable=false;img.src='https://tile.openstreetmap.org/'+key+'.png';tileRoot.append(img);}img.style.left=(x*256-left)+'px';img.style.top=(y*256-top)+'px';
    }
    for(const img of [...tileRoot.children])if(!wanted.has(img.dataset.tile))img.remove();
    pins.replaceChildren();let index=0;
    for(const s of points){const [x,y]=px(s.latitude,s.longitude,zoom);const a=x-left,b=y-top;if(a<15||a>w-15||b<15||b>h-15)continue;const button=document.createElement('button');button.type='button';button.className='map-pin'+(confirmed(s)?' confirmed':'');button.dataset.mapId=s.id;button.setAttribute('aria-label',s.name+' — '+(confirmed(s)?'stock confirmé':'stock non confirmé'));button.setAttribute('aria-pressed',String(s.id===selected));button.style.left=a+'px';button.style.top=b+'px';button.textContent=String(++index);button.addEventListener('click',()=>select(s));pins.append(button);}
    if(selected){const s=points.find(p=>p.id===selected);if(s)select(s);}
  }
  function view(next){collect();mode=next;if(next==='region'&&city.toLowerCase()==='morteau'){center=[46.985,6.475];zoom=10;}else{const local=points.filter(s=>s.city.toLowerCase()===city.toLowerCase());center=local.length?[local.reduce((n,s)=>n+s.latitude,0)/local.length,local.reduce((n,s)=>n+s.longitude,0)/local.length]:[47.0578,6.611];zoom=15;}$('#mapTown').classList.toggle('active',mode==='town');$('#mapRegion').classList.toggle('active',mode==='region');draw();}
  $('#localMap').addEventListener('click',()=>{panel.hidden=!panel.hidden;$('#localMap').textContent=panel.hidden?'Carte ↗':'Fermer la carte';if(!panel.hidden){view('town');panel.scrollIntoView({block:'nearest',behavior:'smooth'});}});
  $('#mapTown').addEventListener('click',()=>view('town'));$('#mapRegion').addEventListener('click',()=>view('region'));$('#mapZoomIn').addEventListener('click',()=>{zoom=Math.min(17,zoom+1);draw();});$('#mapZoomOut').addEventListener('click',()=>{zoom=Math.max(9,zoom-1);draw();});
  if('ResizeObserver' in window)new ResizeObserver(()=>draw()).observe(viewport);
  globalThis.PokeStockMap={update(local,nextCity){const changed=city!==nextCity;city=nextCity;rows=local;collect();$('#mapRegion').hidden=city.toLowerCase()!=='morteau';$('#localMap').hidden=!points.length;if(!points.length){panel.hidden=true;}else if(changed&&!panel.hidden){selected=null;view('town');}else draw();}};
})();
