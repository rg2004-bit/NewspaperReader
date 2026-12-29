// Helper for "Open by date": finds the PDF link next to a date on a web page and hands the PDF to the app in small pieces.
const UA='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const MN=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const out=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const bad=m=>{const e=new Error(m);e.user=true;return e};
function okUrl(u){let x;try{x=new URL(u)}catch{return false}
 if(!/^https?:$/.test(x.protocol))return false;if(process.env.PAPER_ALLOW_LOCAL)return true;
 const h=x.hostname.toLowerCase();
 if(!h.includes('.')||h.includes(':')||/^\d+\.\d+\.\d+\.\d+$/.test(h)||/(^|\.)(localhost|local|internal|lan)$/.test(h))return false;
 return !x.port||x.port==='80'||x.port==='443'}
const gHost=h=>/(^|\.)(google\.com|googleusercontent\.com)$/i.test(h);
const dHost=h=>/^(drive|docs|drive\.usercontent)\.google\.com$/i.test(h);
function driveId(u){let x;try{x=new URL(u)}catch{return null}if(!dHost(x.hostname))return null;
 const m=x.pathname.match(/\/(?:file\/)?d\/([\w-]{10,})/)||x.search.match(/[?&]id=([\w-]{10,})/);return m?m[1]:null}
const get=(u,h={})=>fetch(u,{headers:{'user-agent':UA,accept:'*/*',...h},redirect:'follow',signal:AbortSignal.timeout(20000)});
const dre=(y,m,d)=>{const mo=MN[m-1],D=`0?${d}(?:st|nd|rd|th)?`,Y=`(?:${y}|${String(y).slice(2)})`,S='[\\s,.\\-/]+';
 return[new RegExp(`\\b${D}${S}(?:${mo}[a-z]*\\.?|0?${m})${S}${Y}\\b`,'ig'),new RegExp(`\\b${mo}[a-z]*\\.?${S}${D}${S}${Y}\\b`,'ig'),new RegExp(`\\b${y}[-/.]0?${m}[-/.]0?${d}\\b`,'g')]};
function textify(h){const T=[],M=[];let tag=false;for(let i=0;i<h.length;i++){const c=h[i];if(c==='<'){tag=true;T.push(' ');M.push(i);continue}if(tag){if(c==='>')tag=false;continue}T.push(c);M.push(i)}return{t:T.join(''),m:M}}
function anchors(h){const r=[],re=/<a\s[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a\s*>/gi;let m;
 while(m=re.exec(h)){const href=(m[1]??m[2]??m[3]??'').replace(/&amp;/g,'&').trim();if(!href||/^(#|javascript:|mailto:|tel:)/i.test(href))continue;
  r.push({href,text:m[4].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()})}return r}
function pick(list,kw){const isF=a=>/\.pdf([?#]|$)/i.test(a.href)||/(drive|docs)\.google\.com|googleusercontent/i.test(a.href);
 if(kw){const k=kw.toLowerCase(),m=list.filter(a=>(a.text+' '+a.href).toLowerCase().includes(k));if(!m.length)return;const g=m.find(isF);if(g)return g}
 return list.find(a=>/download|pdf|drive/i.test(a.text+a.href))||list[0]}
async function resolve(href,base,depth=0){const u=new URL(href,base).href,id=driveId(u);if(id)return{kind:'drive',id};
 if(/\.pdf([?#]|$)/i.test(u)&&okUrl(u))return{kind:'pdf',url:u};
 if(depth>=2||!okUrl(u))throw bad('Could not follow that download link.');
 const r=await get(u),fid=driveId(r.url);if(fid){r.body?.cancel();return{kind:'drive',id:fid}}
 if(/pdf/i.test(r.headers.get('content-type')||'')){r.body?.cancel();return{kind:'pdf',url:r.url}}
 const html=(await r.text()).slice(0,2e6).replace(/&amp;/g,'&');
 const g=html.match(/https?:\/\/(?:drive|docs)\.google\.com\/[^\s"'<>\\)]+/i);if(g){const i2=driveId(g[0]);if(i2)return{kind:'drive',id:i2}}
 const p=html.match(/href\s*=\s*["']([^"']+\.pdf[^"']*)["']/i);if(p)return resolve(p[1],r.url,depth+1);
 const j=html.match(/(?:location(?:\.href)?\s*=|window\.open\()\s*["']([^"']+)["']/i)||html.match(/http-equiv=["']refresh["'][^>]*url=([^"'>\s]+)/i);if(j)return resolve(j[1],r.url,depth+1);
 throw bad('Found the link but could not find the PDF behind it.')}
async function find(q){const src=q.get('src'),kw=(q.get('kw')||'').trim(),dm=/^(\d{4})-(\d{2})-(\d{2})$/.exec(q.get('date')||'');
 if(!src||!okUrl(src))throw bad('That website address does not look valid.');if(!dm)throw bad('Pick a valid date.');
 const y=+dm[1],m=+dm[2],d=+dm[3],r=await get(src);
 if(!r.ok)throw bad(`The website answered with error ${r.status}${r.status===403?' (it may block automated visits)':''}.`);
 const html=(await r.text()).slice(0,3e6).replace(/&nbsp;|&#160;/gi,' ').replace(/<(script|style)[\s\S]*?<\/\1>/gi,s=>' '.repeat(s.length));
 const{t,m:M}=textify(html),hits=[];for(const re of dre(y,m,d)){let x;while(x=re.exec(t))hits.push({a:x.index,b:x.index+x[0].length})}
 hits.sort((p,q)=>p.a-q.a);
 if(!hits.length)throw bad(`No entry for ${d} ${MN[m-1]} ${y} was found on that page. It may not be uploaded yet.`);
 const any=/\b\d{1,2}(?:st|nd|rd|th)?[\s,.\-/]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s,.\-/]+\d{2,4}\b/ig;let last=null;
 for(const h of hits){const ha=M[h.a],hb=M[h.b-1]+1;let list=[];
  const s=Math.max(html.lastIndexOf('<a ',ha),html.lastIndexOf('<a\n',ha)),e=s>=0?html.indexOf('</a',s):-1;
  if(s>=0&&e>hb&&html.lastIndexOf('</a',ha)<s)list=anchors(html.slice(s,html.indexOf('>',e)+1));
  any.lastIndex=h.b;const nx=any.exec(t);let lim=hb+1500;if(nx)lim=Math.min(lim,M[nx.index]);
  list=list.concat(anchors(html.slice(hb,lim)));const a=list.length&&pick(list,kw);
  if(!a){if(!list.length&&/holiday/i.test(t.slice(h.b,nx?nx.index:h.b+120)))last=bad('No paper was published that day (holiday).');continue}
  try{return await resolve(a.href,src)}catch(err){last=err}}
 throw last||bad(kw?`Found the date, but no link containing "${kw}" next to it.`:'Found the date, but there is no download link next to it yet.')}
async function slice(body,s,e){const rd=body.getReader(),parts=[];let pos=0;
 for(;;){const{done,value}=await rd.read();if(done)break;const a=pos;pos+=value.length;
  if(pos>s&&a<=e)parts.push(value.subarray(Math.max(0,s-a),Math.min(value.length,e+1-a)));if(pos>e){rd.cancel();break}}
 let n=0;for(const p of parts)n+=p.length;const o=new Uint8Array(n);let k=0;for(const p of parts){o.set(p,k);k+=p.length}return o}
async function chunk(q){const kind=q.get('kind'),s=+q.get('s'),e=+q.get('e');if(!(s>=0)||!(e>=s)||e-s>3.6e6)throw bad('Bad range.');let targets;
 if(kind==='drive'){const id=q.get('id')||'';if(!/^[\w-]{10,}$/.test(id))throw bad('Bad file id.');
  targets=[`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,`https://drive.google.com/uc?export=download&id=${id}&confirm=t`]}
 else{const u=q.get('url')||'';let sh='';try{sh=new URL(q.get('src')||'').hostname}catch{}
  if(!okUrl(u))throw bad('Bad address.');const h=new URL(u).hostname;if(!(gHost(h)||h===sh))throw bad('That file host is not allowed.');targets=[u]}
 let err='Could not download the file.';
 for(const t of targets){let r;try{r=await get(t,{range:`bytes=${s}-${e}`})}catch{continue}
  if(!r.ok&&r.status!==206){err=`The file host answered with error ${r.status}.`;r.body?.cancel();continue}
  if(/text\/html/i.test(r.headers.get('content-type')||'')){r.body?.cancel();err='Google Drive sent a web page instead of the PDF. The file may be private, or too many people downloaded it today.';continue}
  let total=0,buf;
  if(r.status===206){total=+((r.headers.get('content-range')||'').split('/')[1])||0;buf=new Uint8Array(await r.arrayBuffer())}
  else{total=+r.headers.get('content-length')||0;buf=await slice(r.body,s,e)}
  if(!total)throw bad('Could not read the file size.');
  return new Response(buf,{headers:{'content-type':'application/octet-stream','x-total-size':String(total),'cache-control':'no-store'}})}
 throw bad(err)}
export default async req=>{try{const q=new URL(req.url).searchParams,m=q.get('mode');
 if(m==='find')return out(await find(q));if(m==='chunk')return await chunk(q);return out({error:'Unknown request'},400)}
 catch(e){return out({error:e.user?e.message:'The helper hit a problem: '+(e.name==='TimeoutError'?'the website took too long to answer.':e.message)},e.user?400:502)}};
