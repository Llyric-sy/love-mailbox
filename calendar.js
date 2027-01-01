'use strict';

const JANUARY = Object.freeze({
  1: {prompt:'a photo of us from today.', body:'another year of memories to make with you. i am so excited to see what this one has in store for us.', placement:'bottom-left'},
  2: {prompt:'a photo of something that made you smile today.', body:'i wish i could witness every little moment that brings you happiness. your smile remains one of my favourite sights.', placement:'top-right'},
  3: {prompt:'a photo of something you want more of this year.', body:'whatever you wish to accomplish or experience this year, i hope i get to be beside you for as much of it as possible.', placement:'bottom-center'},
  4: {prompt:'a photo of something that makes you feel at home.', body:'i hope that, wherever life takes us, we continue to find a sense of home in each other.', placement:'top-left'},
  5: {prompt:'a photo of something you are taking on your trip.', body:'among everything you have packed, i hope you also take with you the certainty that you are immensely loved.', placement:'bottom-right'},
  6: {prompt:'a photo from your journey today.', body:'safe travels, my love. enjoy every little adventure awaiting you, and know that someone back home will be missing you terribly.', placement:'top-center'}
});
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad = n => String(n).padStart(2,'0');
const keyFor = (y,m,d) => y+'-'+pad(m+1)+'-'+pad(d);
const dateFor = (y,m,d) => new Date(y,m,d,6,0,0,0);
const $ = id => document.getElementById(id);
const dialog = $('photoDialog');
const FAVORITES_KEY = 'mailbox_favourites_v1';
const lockSvg = '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><rect x="3.5" y="6" width="7" height="6" rx="1" stroke="currentColor"/><path d="M5 6V4a2 2 0 0 1 4 0v2" stroke="currentColor" stroke-linecap="round"/></svg>';
const params = new URLSearchParams(location.search);
const today = new Date();
let year = [2026,2027].includes(+params.get('year')) ? +params.get('year') : Math.min(2027,Math.max(2026,today.getFullYear()));
let month = params.has('month') && Number.isInteger(+params.get('month')) && +params.get('month')>=1 && +params.get('month')<=12 ? +params.get('month')-1 : (year===today.getFullYear()?today.getMonth():(year===2026?11:0));
let savedKeys = new Set(), active = null, currentBlob = null, resultUrl = '', busy = false, dbPromise = null;

function loadFavorites(){try{const v=JSON.parse(localStorage.getItem(FAVORITES_KEY));return Array.isArray(v)?v:[]}catch{return []}}
function favId(y,m,d){return y===2026 ? MONTHS[m]+'-'+MONTHS[m].slice(0,3)+' '+pad(d) : keyFor(y,m,d)}
function exists(y,m,d){
  if(y===2027) return m===0 && !!JANUARY[d];
  if(m===0) return false;
  if(m===1) return d===5 || d>=13;
  return true;
}
function available(y,m,d){return exists(y,m,d) && new Date()>=dateFor(y,m,d)}
function syncUrl(){history.replaceState(null,'','?year='+year+'&month='+(month+1))}
function showCalendar(){
  document.querySelectorAll('[data-year]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.year===year)));
  $('monthSelect').value=month;
  $('prevMonth').disabled=year===2026 && month===0;
  $('nextMonth').disabled=year===2027 && month===11;
  const days=$('days');
  days.replaceChildren();
  const blanks=(new Date(year,month,1).getDay()+6)%7;
  for(let i=0;i<blanks;i++){const empty=document.createElement('span');empty.setAttribute('aria-hidden','true');days.append(empty)}
  const n=new Date(year,month+1,0).getDate(),now=new Date(),favorites=loadFavorites();
  for(let d=1;d<=n;d++){
    const date=keyFor(year,month,d),present=exists(year,month,d),open=available(year,month,d),kept=savedKeys.has(date)&&open;
    const button=document.createElement('button');
    button.type='button';button.className='day'+(open?' open':'')+(kept?' saved':'');
    if(now.getFullYear()===year&&now.getMonth()===month&&now.getDate()===d){button.classList.add('today');button.setAttribute('aria-current','date')}
    button.disabled=!open;
    button.setAttribute('aria-label',MONTHS[month]+' '+d+', '+year+' — '+(kept?'saved':open?'available':present?'unlocks at 6 am':'not yet published'));
    const num=document.createElement('span');num.textContent=pad(d);button.append(num);
    const tiny=document.createElement('span');tiny.className='tiny';tiny.setAttribute('aria-hidden','true');
    tiny.innerHTML=kept?'✓':open?'✦':present?lockSvg:'·';button.append(tiny);
    if(open&&favorites.includes(favId(year,month,d))){const star=document.createElement('span');star.className='fav-mark';star.textContent='★';button.append(star)}
    if(open)button.addEventListener('click',()=>openDay(year,month,d));
    days.append(button);
  }
  $('archiveLink').hidden=year!==2026;
}
MONTHS.forEach((m,i)=>$('monthSelect').add(new Option(m,i)));
$('monthSelect').addEventListener('change',e=>{month=+e.target.value;syncUrl();showCalendar()});
document.querySelectorAll('[data-year]').forEach(b=>b.addEventListener('click',()=>{const next=+b.dataset.year;if(year===next)return;year=next;month=year===2026?11:0;syncUrl();showCalendar()}));
function step(delta){month+=delta;if(month<0){month=11;year--}if(month>11){month=0;year++}syncUrl();showCalendar()}
$('prevMonth').addEventListener('click',()=>step(-1));$('nextMonth').addEventListener('click',()=>step(1));
function database(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open('love-mailbox-photo-letters',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('photos');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('photo storage is blocked'));
  }).catch(e=>{dbPromise=null;throw e});
  return dbPromise;
}
async function storeRequest(mode,action){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('photos',mode),req=action(tx.objectStore('photos'));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||req.error||new Error('photo storage failed'));
  });
}
async function refreshSaved(){try{savedKeys=new Set(await storeRequest('readonly',s=>s.getAllKeys()));}catch{}showCalendar()}
function setStatus(msg=''){$('status').textContent=msg}
function setBusy(value){busy=value;['uploadPhoto','redoPhoto','savePhoto'].forEach(id=>$(id).disabled=value)}
function setFavorite(){
  const isFav=active && loadFavorites().includes(active.id);
  $('favoriteEntry').textContent=isFav?'★':'☆';
  $('favoriteEntry').setAttribute('aria-pressed',String(!!isFav));
  $('favoriteEntry').setAttribute('aria-label',isFav?'remove from favourites':'add to favourites');
}
$('favoriteEntry').addEventListener('click',()=>{
  if(!active)return;const fav=loadFavorites();const i=fav.indexOf(active.id);
  if(i<0)fav.push(active.id);else fav.splice(i,1);
  try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(fav));setFavorite();showCalendar()}catch{setStatus('favourites could not be stored on this device.')}
});
function clearResult(){if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl='';currentBlob=null;$('photoResult').removeAttribute('src')}
function displayPhoto(blob){
  clearResult();currentBlob=blob;resultUrl=URL.createObjectURL(blob);
  $('photoResult').src=resultUrl;$('resultView').hidden=false;$('promptView').hidden=true;
}
async function openDay(y,m,d){
  if(!available(y,m,d))return;
  if(y===2026){
    if(m===8||m===11){location.href=MONTHS[m]+'.html?day='+d;return}
    location.href='archive-2026.html?date='+keyFor(y,m,d);return;
  }
  if(busy)return;
  active={key:keyFor(y,m,d),id:favId(y,m,d),day:d,...JANUARY[d]};
  const entry=active;clearResult();setStatus();setBusy(true);
  $('entryDate').textContent='jan '+pad(d)+', 2027';
  $('photoPrompt').textContent=entry.prompt;$('promptView').hidden=false;$('resultView').hidden=true;
  setFavorite();dialog.showModal();
  try{
    const record=await storeRequest('readonly',s=>s.get(entry.key));
    if(active===entry&&record?.blob)displayPhoto(record.blob);
  }catch{if(active===entry)setStatus('local photo storage is unavailable. you can still download a photo letter.')}
  finally{if(active===entry)setBusy(false)}
}
function closeEntry(){if(busy)return;dialog.close()}
$('closeEntry').addEventListener('click',closeEntry);
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
dialog.addEventListener('click',e=>{if(e.target===dialog)closeEntry()});
dialog.addEventListener('close',()=>{active=null;clearResult();setBusy(false);setStatus()});
function choosePhoto(){if(!active||busy)return;$('photoInput').value='';$('photoInput').click()}
$('uploadPhoto').addEventListener('click',choosePhoto);$('redoPhoto').addEventListener('click',choosePhoto);

// Rendering uses the photograph's exact aspect ratio. The saved bitmap, rather
// than a reconstructed overlay, is what is opened and downloaded next time.
// Load the same real handwriting font before measuring or drawing the letter.
// This avoids different system cursive fonts on iOS, Android and desktop.
const SCRIPT = '"Mailbox Script"';
let scriptFontPromise;
function ensureScriptFont(){
  if(!scriptFontPromise){
    scriptFontPromise=Promise.resolve().then(()=>{
      const face=new FontFace('Mailbox Script','url("fonts/OoohBaby-Regular.ttf") format("truetype")',{style:'normal',weight:'400'});
      return face.load();
    }).then(face=>{document.fonts.add(face);return face}).catch(()=>{
      scriptFontPromise=null;
      throw new Error('handwriting font unavailable');
    });
  }
  return scriptFontPromise;
}
function font(size){return '400 '+size+'px '+SCRIPT}
function wrap(ctx,text,width){
  const lines=[];let line='';
  for(const word of text.split(/\s+/)){const next=line?line+' '+word:word;if(line&&ctx.measureText(next).width>width){lines.push(line);line=word}else line=next}
  if(line)lines.push(line);return lines;
}
function layout(ctx,text,w,h,anchor){
  const side=anchor.split('-')[1], edge=Math.min(w,h)*.045;
  const maxWidth=Math.min(w-2*edge,w*(w/h<.8?.88:.92));
  const maxHeight=h*.30;
  let size=Math.min(w*.075,h*.133),lines,step,height,dateSize;
  for(let i=0;i<65;i++){
    ctx.font=font(size);lines=wrap(ctx,text,maxWidth);
    step=size*1.17;dateSize=size*.49;height=lines.length*step+dateSize*1.55;
    if(height<=maxHeight&&lines.every(l=>ctx.measureText(l).width<=maxWidth))break;
    size*=.95;
  }
  ctx.font=font(size);
  const width=Math.min(maxWidth,Math.max(...lines.map(l=>ctx.measureText(l).width))+size*.16);
  const x=side==='left'?edge:side==='right'?w-edge-width:(w-width)/2;
  const y=anchor.startsWith('top')?edge:h-edge-height;
  return {anchor,side,size,step,dateSize,height,width,x,y,lines,edge};
}
function sampleStats(ctx,w,h,p){
  // Sample a small downscaled patch rather than inspecting or uploading subjects.
  const thumb=document.createElement('canvas');thumb.width=24;thumb.height=16;
  const t=thumb.getContext('2d',{willReadFrequently:true});
  t.drawImage(ctx.canvas,Math.max(0,p.x),Math.max(0,p.y),Math.max(1,p.width),Math.max(1,p.height),0,0,24,16);
  const data=t.getImageData(0,0,24,16).data;let avg=0,bright=0,dark=0,variance=0,sum2=0;
  for(let i=0;i<data.length;i+=4){const l=(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/255;avg+=l;sum2+=l*l;if(l>.66)bright++;if(l<.33)dark++}
  const n=data.length/4;avg/=n;variance=Math.sqrt(Math.max(0,sum2/n-avg*avg));
  return {avg,variance,bright:bright/n,dark:dark/n};
}
function choosePlacement(ctx,body,w,h,preferred){
  const all=['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right'];
  const candidates=all.map(anchor=>{
    const p=layout(ctx,body,w,h,anchor),s=sampleStats(ctx,w,h,p);
    // Warm ivory is always used, so darker, calmer areas offer more contrast.
    // Keep the date's intended alignment unless a different region is clearer.
    return {...p,avg:s.avg,bright:s.bright,score:(1-s.avg)*.8-s.variance*.4-s.bright*.4+(anchor===preferred?.24:0)};
  });
  return candidates.sort((a,b)=>b.score-a.score)[0];
}
function decodeImage(file){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),image=new Image();
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image)};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('unsupported image'))};
    image.src=url;
  });
}
async function composePhoto(file,entry){
  const [image]=await Promise.all([decodeImage(file),ensureScriptFont()]);
  if(!image.naturalWidth||!image.naturalHeight)throw new Error('invalid image');
  const factor=Math.min(1,2560/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*factor));canvas.height=Math.max(1,Math.round(image.naturalHeight*factor));
  const w=canvas.width,h=canvas.height;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('canvas unavailable');
  ctx.fillStyle='#f7f0e5';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
  const p=choosePlacement(ctx,entry.body,w,h,entry.placement);
  const fg='#fff4dd',shadow='rgba(35,25,18,.82)';
  // Keep the same gentle cream text on every image. On particularly bright
  // photos, fade only the nearby edge behind the text, never a solid panel.
  if(p.avg>.44||p.bright>.18){
    const bottom=p.anchor.startsWith('bottom');
    const start=bottom?Math.max(0,p.y-p.size):Math.min(h,p.y+p.height+p.size);
    const end=bottom?h:0;
    const strength=Math.min(.52,.10+p.bright*.36+Math.max(0,p.avg-.37)*.37);
    if(start!==end){
      const gradient=ctx.createLinearGradient(0,start,0,end);
      const ramp=Math.max(.08,Math.min(.55,p.size/Math.abs(end-start)));
      gradient.addColorStop(0,'transparent');
      gradient.addColorStop(ramp,'rgba(36,25,17,'+(strength*.82)+')');
      gradient.addColorStop(1,'rgba(36,25,17,'+strength+')');
      ctx.fillStyle=gradient;
      ctx.fillRect(0,Math.min(start,end),w,Math.abs(end-start));
    }
  }
  ctx.textBaseline='alphabetic';ctx.textAlign=p.side==='center'?'center':p.side==='right'?'right':'left';
  const x=p.side==='center'?w/2:p.side==='right'?p.x+p.width:p.x;
  function line(text,y,size){
    ctx.save();
    ctx.font=font(size);ctx.fillStyle=fg;
    ctx.shadowColor=shadow;ctx.shadowBlur=Math.max(1.5,size*.115);ctx.shadowOffsetY=size*.035;
    ctx.fillText(text,x,y);
    // A very small same-colour stroke brings up the monoline weight without
    // creating the contrasting outlined appearance of the previous font.
    ctx.shadowColor='transparent';ctx.strokeStyle=fg;
    ctx.lineWidth=Math.max(.3,size*.015);ctx.lineJoin='round';ctx.strokeText(text,x,y);
    ctx.restore();
  }
  p.lines.forEach((l,i)=>line(l,p.y+p.size*.9+i*p.step,p.size));
  line(pad(entry.day)+' jan 2027',p.y+p.lines.length*p.step+p.dateSize*.89,p.dateSize);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('export failed')),'image/jpeg',.94));
  return blob;
}
$('photoInput').addEventListener('change',async e=>{
  const file=e.target.files?.[0],entry=active;
  if(!file||!entry||busy||!available(2027,0,entry.day))return;
  setBusy(true);setStatus('preparing your photo…');
  try{
    const blob=await composePhoto(file,entry);
    if(active!==entry)return;
    try{
      await storeRequest('readwrite',s=>s.put({blob,created:Date.now()},entry.key));
      savedKeys.add(entry.key);displayPhoto(blob);setStatus();showCalendar();
    }catch{
      // Never overwrite the existing record unless the new save commits.
      if(currentBlob){setStatus('the replacement could not be saved. your previous photo is still here.')}
      else{displayPhoto(blob);setStatus('your device could not store this photo. please save it to your photos now.')}
    }
  }catch(error){setStatus(error.message==='handwriting font unavailable'?'the handwriting font could not be loaded. please try again.':'this photo could not be opened. please try another image.')}
  finally{if(active===entry)setBusy(false);e.target.value=''}
});
$('savePhoto').addEventListener('click',async()=>{
  if(!currentBlob||!active||busy)return;
  const filename='love-letter-'+active.key+'.jpg';
  const file=new File([currentBlob],filename,{type:'image/jpeg'});
  // iOS users can select Save Image from the native share sheet.
  if(navigator.canShare?.({files:[file]})&&navigator.share){
    try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a');const url=URL.createObjectURL(currentBlob);
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
});
showCalendar();refreshSaved();
window.addEventListener('pageshow',refreshSaved);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshSaved()});
setInterval(showCalendar,30000);
