import robotsParser from 'robots-parser';
import { collectSource, resultFor } from './stock.mjs';
const AGENT='PokeStock';
const HOUR=3600_000, DAY=24*HOUR;
function held(source, now, reason) {return resultFor(source,'unknown',new Date(now).toISOString(),reason);}
// Check the public robots rules every day; never use a denied route or retry an explicit access refusal.
// A temporary failure is backed off rather than retried every five minutes.
export async function collectWithPolicy(sources, previous={}, fetcher=fetch, now=Date.now()) {
  const policy={...previous}; const rows=new Array(sources.length);
  const groups=new Map();
  sources.forEach((source,index)=>{
    const origin=new URL(source.url).origin;
    if(!groups.has(origin))groups.set(origin,[]);
    groups.get(origin).push({source,index});
  });
  // Independent origins in small parallel batches; within each host, retain sequential policy and backoff.
  const scanOrigin=async ([origin,entries])=>{
  for(const {source,index} of entries) {
    const host={...(policy[origin]||{})};
    if(host.blocked || host.pauseUntil>now) {
      rows[index]=held(source,now,host.blocked?'Collecte suspendue : accès HTTP refusé depuis le serveur':'Collecte temporairement suspendue');
      continue;
    }
    if(source.checkRobots && (!host.robotsUntil||host.robotsUntil<=now)) {
      try {
        const robotsUrl=origin+'/robots.txt';
        const res=await fetcher(robotsUrl,{headers:{'User-Agent':'PokeStock/1.0 (personal stock monitor)','Accept':'text/plain'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(3500)});
        if(!res.ok) {
          if([401,403].includes(res.status)){host.blocked=true;host.robotsHttpStatus=res.status;}
          throw Error('robots indisponible');
        }
        const content=await res.text();
        if(content.length>100_000||/^\s*<(!doctype|html)/i.test(content))throw Error('robots invalide');
        host.robots=content;host.robotsUntil=now+DAY;
      } catch {
        host.pauseUntil=now+DAY; policy[origin]=host;
        rows[index]=held(source,now,host.blocked?'Collecte suspendue : règles robots refusées (HTTP '+host.robotsHttpStatus+') depuis le serveur':'Collecte suspendue : règles robots non vérifiables');continue;
      }
    }
    if(source.checkRobots && robotsParser(origin+'/robots.txt',host.robots||'').isAllowed(source.url,AGENT)!==true) {
      policy[origin]=host;rows[index]=held(source,now,'Collecte suspendue : chemin interdit par robots.txt');continue;
    }
    const result=await collectSource(source,fetcher,now);
    rows[index]=result;
    // Never attempt another product on the same origin after an explicit block.
    if([401,403].includes(result.httpStatus))host.blocked=true;
    else if(result.httpStatus===429)host.pauseUntil=now+Math.max(DAY,result.retryAfterMs||0);
    else if(result.httpStatus===404||result.httpStatus===410)host.pauseUntil=now+DAY;
    else if(result.error)host.pauseUntil=now+HOUR;
    else delete host.pauseUntil;
    policy[origin]=host;
  }
  };
  const origins=[...groups];
  for(let i=0;i<origins.length;i+=3)await Promise.all(origins.slice(i,i+3).map(scanOrigin));
  return {rows,policy};
}
