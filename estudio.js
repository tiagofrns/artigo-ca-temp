(() => {
"use strict";
const $=id=>document.getElementById(id);
const ids=['tiago','rhyan','pedro'];
let invite='',invitePart=-1;
const inviteSlot='artigo-ca-temp/convite-18';
function parseInvite(hash){
  try{hash=decodeURIComponent(hash).trim()}catch{return null}
  const m=hash.match(/^#(tiago|rhyan|pedro)-18\/([A-Za-z0-9_-]{43})\/?$/);
  return m?{index:ids.indexOf(m[1]),value:m[2]}:null;
}
function setInvite(entry){
  invitePart=entry.index;invite=entry.value;
  const role=ids[invitePart];
  // A ligação de ensaio continua pública. Só esta entrada no histórico
  // pode recuperar o convite temporário deste separador após um refresh.
  history.replaceState({cbdcSpeaker:role},'','#'+role+'-18');
  try{sessionStorage.setItem(inviteSlot,role+'/'+invite)}catch{}
}
function readInvite(loading=false){
  const entry=parseInvite(location.hash);
  if(entry){setInvite(entry);return true}
  if(!loading)return false;
  const role=history.state?.cbdcSpeaker;
  if(!ids.includes(role)||location.hash!=='#'+role+'-18')return false;
  try{
    const saved=sessionStorage.getItem(inviteSlot);
    if(!saved?.startsWith(role+'/'))return false;
    const entry=parseInvite(location.hash+saved.slice(role.length));
    if(entry){invitePart=entry.index;invite=entry.value;return true}
  }catch{}
  return false;
}
readInvite(true);
const data=JSON.parse($('rehearsal-data').textContent);
const video=$('video'), cameraPreview=$('camera-preview'), cameraOption=$('camera'), record=$('record'), hold=$('hold'), stop=$('stop');
const parts=data.parts, total=data.totalSeconds;
const speechFields=['first','second','third','fourth','fifth','sixth','seventh','eighth'];
// Cada slide pode ter uma duração e um número de falas próprios. O formato
// antigo continua a funcionar através dos valores da parte como fallback.
const partInfo=[];
let derivedStart=0;
for(const [index,p] of parts.entries()){
  const sceneSeconds=Number(p.sceneSeconds||data.sceneSeconds);
  const defaultSpeechKeys=Object.prototype.hasOwnProperty.call(p,'speechKeys')?p.speechKeys:
    (p.scenes.some(s=>Object.prototype.hasOwnProperty.call(s,'fourth'))?['first','second','third','fourth']:
      p.scenes.some(s=>Object.prototype.hasOwnProperty.call(s,'third'))?['first','second','third']:['first','second']);
  const explicitDuration=Number.isFinite(Number(p.end))&&Number.isFinite(Number(p.start))?Number(p.end)-Number(p.start):
    Number(p.partSeconds||p.duration||0);
  const duration=explicitDuration>0?explicitDuration:sceneSeconds*p.scenes.length;
  const start=Number.isFinite(Number(p.start))?Number(p.start):derivedStart;
  const end=Number.isFinite(Number(p.end))?Number(p.end):start+duration;
  const partCueOffsets=Array.isArray(p.cueOffsets)&&p.cueOffsets.length===defaultSpeechKeys.length
    ?p.cueOffsets.map(Number):defaultSpeechKeys.map((_,i)=>sceneSeconds*i/defaultSpeechKeys.length);
  const info={index,p,start,end,duration,sceneSeconds,defaultSpeechKeys,partCueOffsets,records:[]};
  partInfo.push(info);derivedStart=end;
}
const sceneRecords=[];
function sceneSpeechKeys(scene,info){
  const own=speechFields.filter(field=>Object.prototype.hasOwnProperty.call(scene,field));
  return own.length?own:info.defaultSpeechKeys;
}
function sceneCueOffsets(scene,info,seconds,speechKeys){
  const raw=Array.isArray(scene.cueOffsets)&&scene.cueOffsets.length===speechKeys.length
    ?scene.cueOffsets:info.partCueOffsets.length===speechKeys.length?info.partCueOffsets:null;
  const values=raw?.map(Number);
  if(values?.every(Number.isFinite)&&values[0]===0&&values.every((value,i)=>value>=0&&value<seconds&&(i===0||value>values[i-1])))return values;
  return speechKeys.map((_,i)=>seconds*i/speechKeys.length);
}
for(const info of partInfo){
  let start=info.start;
  for(const [index,scene] of info.p.scenes.entries()){
    const seconds=Number.isFinite(Number(scene.duration))&&Number(scene.duration)>0?Number(scene.duration):info.sceneSeconds;
    const speechKeys=sceneSpeechKeys(scene,info);
    const cueOffsets=sceneCueOffsets(scene,info,seconds,speechKeys);
    const record={info,scene,index,flatIndex:sceneRecords.length,start,end:start+seconds,duration:seconds,speechKeys,cueOffsets};
    sceneRecords.push(record);info.records.push(record);start=record.end;
  }
}
const scenes=sceneRecords.map(record=>record.scene);
const partAt=time=>{
  const found=partInfo.find(info=>time>=info.start&&(time<info.end||info.index===partInfo.length-1));
  return found||partInfo[partInfo.length-1];
};
const sceneAt=time=>{
  const info=partAt(time);
  const relative=Math.max(0,Math.min(info.duration-.0001,time-info.start));
  const record=info.records.find(item=>relative>=item.start-info.start&&relative<item.end-info.start)||info.records.at(-1);
  const offset=Math.max(0,relative-(record.start-info.start));
  let speech=0;
  for(let i=1;i<record.cueOffsets.length;i++)if(offset>=record.cueOffsets[i])speech=i;
  return {info,record,speech,offset};
};
const pad=n=>String(n).padStart(2,'0');
const clock=sec=>{const s=Math.floor(Math.max(0,sec)+.0001);return pad(Math.floor(s/60))+':'+pad(s%60)};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const duration=data.partSeconds;
let part=0, playing=0, prev=-1, busy='load', rec=null, frame=0, exporter=null, downloadURL='';
let storage=null, slots=[null,null,null], urls=[];
const cache=new Map();
const partDuration=i=>partInfo[i]?.duration||duration;
const partStart=i=>partInfo[i]?.start||0;
const slotKey=i=>duration+'-'+i;
const label=i=>data.speakers[i];
const range=i=>clock(partStart(i))+' – '+clock(partInfo[i]?.end??((i+1)*duration));
const trackName=i=>'CBDC-'+duration*3/60+'min-'+(i+1)+'-'+label(i).replaceAll(' ','-');
const say=(s,cl='')=>{$('status').textContent=s.replace(/\.$/,'');$('status').className=cl};
function message(s='',error=false){
  $('message').hidden=!s;
  $('message').textContent=s.trim().replace(/\.$/,'');
  $('message').className=error?'error':'';
}
// O relógio do leitor principal determina o orador e o ponto da gravação.
const takePreview=$('take-preview'), cameraCheck=$('check-camera');
let shown=null,shownUrl='',playPending=false,playBlocked=false,waiting=false;
let framing=null,requestingCamera=false,cameraRequest=0;
const cameraSettings={width:{ideal:480,max:640},height:{ideal:360,max:480},frameRate:{ideal:20,max:20},facingMode:'user'};
function clearPreview(){
  takePreview.pause();
  takePreview.hidden=true;
  if(shownUrl){
    takePreview.removeAttribute('src');takePreview.load();URL.revokeObjectURL(shownUrl);
  }
  shown=null;shownUrl='';playPending=false;playBlocked=false;
}
function preview(now=video.currentTime){
  if(rec||framing||requestingCamera||busy==='load'||!video.readyState||video.ended){
    if(shown)clearPreview();
    return;
  }
  const info=partAt(now),i=info.index,offset=now-info.start;
  const item=slots[i];
  if(!item||offset>=Math.min(info.duration,item.seconds)){
    if(shown)clearPreview();
    return;
  }
  if(shown!==item){
    clearPreview();
    shown=item;
    shownUrl=URL.createObjectURL(item.blob);
    takePreview.src=shownUrl;
    takePreview.setAttribute('aria-label','Gravação de '+label(i));
    takePreview.muted=!$('hear-take').checked;
    takePreview.load();
  }
  const playingNow=!video.paused&&!video.seeking&&!waiting;
  if(!playingNow&&!takePreview.paused)takePreview.pause();
  if(takePreview.readyState<1)return;
  const delta=Math.abs(takePreview.currentTime-offset);
  if(!takePreview.seeking&&delta>(playingNow ? .15 : .035)){
    try{takePreview.currentTime=offset}catch{}
  }
  takePreview.hidden=!item.camera||takePreview.readyState<2||takePreview.ended;
  if(!playingNow||playPending||playBlocked||!takePreview.paused||takePreview.ended)return;
  playPending=true;
  const current=shownUrl;
  takePreview.play().catch(e=>{
    if(current!==shownUrl||e.name==='AbortError')return;
    playBlocked=true;
    say('Faz pausa e volta a reproduzir para ouvir a gravação','error');
  }).finally(()=>{if(current===shownUrl)playPending=false});
}
for(const event of ['loadedmetadata','loadeddata','seeked','canplay','ended']){
  takePreview.addEventListener(event,()=>{if(shown)preview()});
}
$('hear-take').onchange=()=>{
  takePreview.muted=!$('hear-take').checked;
  playBlocked=false;preview();
};
function stopFraming(){
  cameraRequest++;
  if(!framing&&!requestingCamera)return;
  requestingCamera=false;
  framing?.getTracks().forEach(track=>track.stop());
  framing=null;
  cameraPreview.srcObject=null;cameraPreview.hidden=true;
  cameraCheck.textContent='Testar câmara';cameraCheck.setAttribute('aria-pressed','false');
  recordingHint();preview();
}
cameraCheck.onclick=async()=>{
  if(rec||busy)return;
  if(framing||requestingCamera){stopFraming();showTakeStatus();return}
  video.pause();
  const ticket=++cameraRequest;
  requestingCamera=true;clearPreview();
  cameraCheck.textContent='Cancelar';cameraCheck.setAttribute('aria-pressed','true');
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:cameraSettings,audio:false});
    if(ticket!==cameraRequest||rec||busy||document.hidden){stream.getTracks().forEach(t=>t.stop());if(ticket===cameraRequest)stopFraming();return}
    requestingCamera=false;framing=stream;
    cameraPreview.srcObject=stream;cameraPreview.hidden=false;
    stream.getVideoTracks()[0].addEventListener('ended',()=>{if(framing===stream)stopFraming()});
    cameraCheck.textContent='Desligar câmara';
    await cameraPreview.play();
    if(framing===stream){say('Câmara ligada · Sem gravar');recordingHint()}
  }catch{
    if(ticket!==cameraRequest)return;
    stopFraming();say('Permite o acesso à câmara para veres o enquadramento','error');
  }
};
cameraOption.onchange=()=>{
  if(!cameraOption.checked)stopFraming();
  cameraCheck.hidden=!cameraOption.checked;
  showTakeStatus();
};
function recordingHint(){
  const item=slots[part];
  $('mic-hint').textContent=rec?(rec.paused?'Gravação e vídeo em pausa':'A gravação para ao fim de '+clock(rec.duration)):
    framing?'A câmara está ligada para enquadrares a imagem. Ainda não estás a gravar':
    item&&!item.camera?'Esta gravação só tem voz. Grava novamente com a câmara para apareceres no vídeo':
    item?'Carrega em Reproduzir para veres a gravação no vídeo':
    'Tens três segundos para te preparar antes de começares a falar';
}
function controls(){
  const lock=!!busy;
  $('repo-refresh').disabled=lock||checking;
  document.querySelectorAll('.source').forEach(el=>el.disabled=lock);
  $('folder').disabled=lock;$('invite').disabled=lock;
  [$('scene-select'),$('prev'),$('next'),$('pause-toggle'),...document.querySelectorAll('.part-button,.actions button,.scene-button')].forEach(b=>b.disabled=lock);
  record.disabled=lock;
  $('export').disabled=lock||slots.some(s=>!s);
  document.querySelectorAll('.voice audio,.voice video').forEach(el=>{
    el.inert=lock;
    if(lock) el.pause();
  });
  $('play').disabled=!!rec||busy==='load';
  $('position').disabled=!!rec||busy==='load';
  cameraOption.disabled=lock;
  cameraCheck.disabled=lock;
  cameraCheck.hidden=!!rec||!cameraOption.checked;
  cameraPreview.hidden=!(cameraPreview.srcObject&&(rec?.camera||framing));
  $('sound-choice').hidden=!slots.some(Boolean);
  preview();
  document.body.classList.toggle('gravando',!!rec);
  const getting=rec && !rec.started;
  record.hidden=!!rec;
  hold.hidden=!rec||!!getting||rec.finishing;
  stop.hidden=!rec||rec.finishing;
  stop.textContent=getting?'Cancelar':'Terminar';
  hold.textContent=rec?.paused?'Retomar':'Pausa';
  $('meter').hidden=!rec||rec.finishing;
  recordingHint();
  record.querySelector('span').textContent=slots[part]?'Gravar novamente':'Gravar a minha parte';
  if(!rec)$('rec-time').textContent=clock(partDuration(part));
}
function tabs(){
  $('part-tabs').replaceChildren();$('scene-select').replaceChildren();$('scene-grid').replaceChildren();
  parts.forEach((v,i)=>{
    const b=document.createElement('button');b.type='button';b.className='part-button';b.dataset.part=i;
    b.innerHTML='<span class="num">'+pad(i+1)+'</span><strong></strong><small></small>';
    b.querySelector('strong').textContent=label(i);b.querySelector('small').textContent=range(i);
    b.onclick=()=>jump(partStart(i));
    $('part-tabs').append(b);
    const group=document.createElement('optgroup');group.label=label(i);
    v.scenes.forEach((s,j)=>{
      const option=document.createElement('option');
      const record=sceneRecords.find(item=>item.info===partInfo[i]&&item.index===j);
      option.value=String(record.start);
      option.textContent=clock(record.start)+'   '+s.title;
      group.append(option);
      const row=document.createElement('button');row.className='scene-button';
      const title=document.createElement('strong');title.textContent=option.textContent;
      const cue=document.createElement('span');cue.textContent=s.visual;
      row.append(title,cue);row.onclick=()=>{jump(record.start);$('playback').scrollIntoView({block:'nearest'});};
      $('scene-grid').append(row);
    });
    $('scene-select').append(group);
  });
  prev=-1;
}
function update(now=video.currentTime){
  preview(now);
  const maxTime=rec?rec.start+rec.duration-.001:total-.001;
  const t=Math.max(0,Math.min(now,maxTime));
  const location=sceneAt(t),info=location.info,sceneRecord=location.record,speech=location.speech;
  const offset=location.offset;
  const startCue=sceneRecord.cueOffsets[speech]??0;
  const endCue=sceneRecord.cueOffsets[speech+1]??sceneRecord.duration;
  $('time').textContent=clock(now)+' / '+clock(total);
  if(rec)$('rec-time').textContent=clock(Math.max(0,now-rec.start))+' / '+clock(rec.duration);
  $('position').value=now;
  $('position').setAttribute('aria-valuetext',clock(now));
  $('phrase').style.transform='scaleX('+Math.max(0,Math.min(1,(offset-startCue)/Math.max(.001,endCue-startCue)))+')';
  // O instante inicial identifica a fala mesmo quando o número de falas varia.
  const key=sceneRecord.start+startCue;
  if(key===prev)return;
  prev=key;
  const scene=sceneRecord.scene;
  part=info.index;recordingHint();
  $('speaker').textContent=label(part);
  const timed=info.p.showTimings;
  const number=pad(scene.number)+' / '+info.p.scenes.length;
  $('scene-time').textContent=timed?'Slide '+number+' · '+clock(sceneRecord.start+startCue):'Cena '+number;
  $('scene-title').textContent=scene.title;
  $('current-speech').textContent=scene[sceneRecord.speechKeys[speech]]||'';
  const nextSpeech=speech+1<sceneRecord.speechKeys.length;
  const nextRecord=sceneRecords[sceneRecord.flatIndex+1];
  const nextStart=nextSpeech?sceneRecord.start+sceneRecord.cueOffsets[speech+1]:nextRecord?.start;
  const nextSlide=nextSpeech?'':' · Slide '+pad(nextRecord?.scene.number||scene.number);
  document.querySelector('.upnext span').textContent=timed&&nextStart!=null?'A seguir'+(nextSpeech?'':nextSlide)+' · '+clock(nextStart):'A seguir';
  if(nextSpeech)$('next-speech').textContent=scene[sceneRecord.speechKeys[speech+1]]||'Fim da apresentação';
  else if(rec&&(!nextRecord||nextRecord.info.index!==rec.index))$('next-speech').textContent='Fim da tua parte';
  else if(nextRecord)$('next-speech').textContent=(nextRecord.info.index!==info.index?label(nextRecord.info.index)+' · ':'')+(nextRecord.scene[nextRecord.speechKeys[0]]||'');
  else $('next-speech').textContent='Fim da apresentação';
  $('scene-select').value=String(sceneRecord.start);
  document.querySelectorAll('.scene-button').forEach((el,i)=>el.setAttribute('aria-current',String(i===sceneRecord.flatIndex)));
  document.querySelectorAll('.part-button').forEach((el,i)=>el.setAttribute('aria-current',String(i===part)));
  if(!rec)record.querySelector('span').textContent=slots[part]?'Gravar novamente':'Gravar a minha parte';
}
function showTakeStatus(){
  if(rec||!video.paused)return;
  const take=slots[part];
  if(!take)say('Pronto a gravar');
  else if(take.quiet)say('Verifica o som da gravação','error');
  else say((take.seconds<partDuration(part)-1?'Gravação parcial':'Gravação pronta')+(take.camera?' · Câmara':'')+' · '+clock(Math.round(take.seconds)));
}
function jump(t){
  if(busy)return;
  stopFraming();
  video.pause();
  const pos=Math.max(0,Math.min(total-.001,t));
  const info=partAt(pos);
  video.currentTime=pos+(pos>info.start? .27:0);
  playing=info.index;update(pos);
  showTakeStatus();
}
function sync(){
  const end=rec?rec.start+rec.duration:partInfo[playing].end;
  if(rec?.started && !rec.finishing && video.currentTime>=end-.005){finish(rec);return;}
  if(!rec && $('pause-toggle').checked && !video.paused && !video.seeking && end<total && video.currentTime>=end){
    video.pause();video.currentTime=end;
    say('Parte '+(playing+1)+' terminada');
    playing=partAt(end).index;
  }
  update();
}
function loop(){if(!video.paused){sync();frame=requestAnimationFrame(loop);}}
function playIcon(paused){
  $('play').setAttribute('aria-label',paused?'Reproduzir':'Pausa');
  $('play-icon').setAttribute('d',paused?'M6 3L21 12L6 21Z':'M5 4H10V20H5Z M14 4H19V20H14Z');
}
function togglePlay(){
  if(rec||busy==='load')return;
  stopFraming();playBlocked=false;
  if(video.paused)video.play().catch(()=>say('Não foi possível iniciar o vídeo.','error'));
  else video.pause();
}
$('play').onclick=togglePlay;
video.onclick=togglePlay;
$('position').oninput=e=>{
  if(rec)return;
  const time=Number(e.target.value);
  playing=partAt(time).index;
  video.currentTime=time;update(time);showTakeStatus();
};
$('full').onclick=async()=>{
  if(rec)return;
  try {
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.querySelector('.film').requestFullscreen)await document.querySelector('.film').requestFullscreen();
    else if(video.webkitEnterFullscreen)video.webkitEnterFullscreen();
    else say('Ecrã inteiro indisponível neste dispositivo.');
  } catch {say('Ecrã inteiro indisponível neste navegador.')}
};
function applySpeed(){
  $('position').max=total;
  video.defaultPlaybackRate=1;
  video.playbackRate=1;
}
video.onloadedmetadata=()=>{applySpeed();update()};
video.onwaiting=()=>{waiting=true;takePreview.pause()};
video.onplaying=()=>{waiting=false;preview()};
video.onseeked=()=>{if(video.readyState>=2)waiting=false;preview()};
video.onplay=()=>{
  stopFraming();playBlocked=false;
  playIcon(false);
  if(rec && (!rec.started||rec.paused||rec.finishing)){video.pause();return;}
  document.querySelectorAll('.voice audio,.voice video').forEach(a=>a.pause());
  if(!rec){playing=partAt(video.currentTime).index;say('A ensaiar');}
  applySpeed();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);
};
video.onratechange=()=>{if(Math.abs(video.playbackRate-1)>.00001) applySpeed()};
video.onpause=()=>{
  takePreview.pause();
  playIcon(true);
  if(rec?.started&&!rec.paused&&!rec.finishing){
    if(video.currentTime>=rec.start+rec.duration-.04||video.ended)finish(rec);
    else pauseTake();
  } else if(!rec&&$('status').textContent==='A ensaiar')say('Em pausa');
};
video.onseeking=()=>{if(!rec)playing=partAt(video.currentTime).index;update()};
video.ontimeupdate=sync;
video.onended=()=>{if(rec)finish(rec);else{say('Fim da apresentação');update()}};
video.onerror=()=>{say('Não foi possível abrir o vídeo. Verifica a ligação e atualiza a página.','error');if(rec)finish(rec)};
$('scene-select').onchange=e=>jump(Number(e.target.value));
$('prev').onclick=()=>{
  const n=sceneRecords.findIndex(item=>String(item.start)===$('scene-select').value);
  jump(sceneRecords[Math.max(0,n-1)].start);
};
$('next').onclick=()=>{
  const n=sceneRecords.findIndex(item=>String(item.start)===$('scene-select').value);
  jump(sceneRecords[Math.min(sceneRecords.length-1,n+1)].start);
};
document.addEventListener('keydown',e=>{
  if(e.code!=='Space'||e.repeat||e.target!==document.body)return;
  e.preventDefault();
  if(rec){if(!hold.hidden)hold.click();return}
  if(!busy)togglePlay()
});
function showLocalTakes(){
  catalog.forEach((g,i)=>catalog[i]=[]);
  slots=parts.map((_,i)=>cache.get(slotKey(i))||null);
  video.pause();applySpeed();tabs();update();rows();controls();showTakeStatus();
}
function storageWarning(){
  $('storage').className='error';
  $('storage').textContent='O navegador não conseguiu guardar as gravações. Descarrega cada ficheiro antes de saíres desta página';
}
async function loadStorage(){
  try{
    if(!window.indexedDB) throw new Error();
    const db=await new Promise((ok,no)=>{
      const req=indexedDB.open('artigo-ca-temp-cbdc-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('vozes');
      req.onerror=req.onblocked=()=>no(req.error);
      req.onsuccess=()=>ok(req.result);
    });
    storage=db;
    await Promise.all(parts.map((_,i)=>new Promise((ok,no)=>{
      const k=slotKey(i),req=db.transaction('vozes').objectStore('vozes').get(k);
      req.onsuccess=()=>{if(req.result?.blob?.size)cache.set(k,req.result);ok()};
      req.onerror=()=>no(req.error);
    })));
  }catch{storage=null;storageWarning()}
  finally{showLocalTakes()}
}
function resetResult(){
  $('result').hidden=true;$('download').removeAttribute('href');
  if(downloadURL)URL.revokeObjectURL(downloadURL);
  downloadURL='';
}
async function commit(i,value){
  resetResult();
  const k=slotKey(i);
  selections.delete(k);
  if(value)cache.set(k,value);else cache.delete(k);
  slots[i]=currentItem(i);
  if(storage){
    try{
      await new Promise((ok,no)=>{
        const tx=storage.transaction('vozes','readwrite');
        const bucket=tx.objectStore('vozes');
        tx.oncomplete=ok;
        tx.onabort=tx.onerror=()=>no(tx.error);
        if(value)bucket.put(value,k);else bucket.delete(k);
      });
    }catch{storage=null;storageWarning()}
  }
  rows();
  if(i===part)showTakeStatus();
}
function ext(blob){
  if(blob.name&&/\.(webm|m4a|mp4|ogg|oga|mp3|wav|flac|aac)$/i.test(blob.name))return blob.name.split('.').pop();
  const s=blob.type;
  return s.includes('mp4')?(s.startsWith('video/')?'mp4':'m4a'):s.includes('ogg')?'ogg':s.includes('wav')?'wav':s.includes('mpeg')?'mp3':'webm';
}
function rows(){
  $('quantas').textContent=slots.filter(Boolean).length+' de 3';
  $('sound-choice').hidden=!slots.some(Boolean);
  preview();
  const root=$('rows');
  root.querySelectorAll('audio,video').forEach(a=>a.pause());
  root.replaceChildren();
  urls.forEach(s=>URL.revokeObjectURL(s));urls=[];
  parts.forEach((p,i)=>{
    const item=slots[i],line=document.createElement('div');
    const limit=partDuration(i);
    line.className='voice';
    const name=document.createElement('div'),info=document.createElement('small');
    const strong=document.createElement('strong');strong.textContent=label(i);
    name.append(strong,info);
    const player=document.createElement('div'),a=document.createElement('div');
    a.className='actions';player.className='pick';
    if(item){
      const u=URL.createObjectURL(item.blob);urls.push(u);
      const media=document.createElement(item.camera?'video':'audio');
      media.src=u;media.controls=true;media.preload='metadata';
      if(item.camera){media.playsInline=true;media.setAttribute('aria-label','Ver a gravação de '+label(i))}
      else media.setAttribute('aria-label','Ouvir '+label(i));
      media.onplay=()=>{if(busy){media.pause();return} video.pause();root.querySelectorAll('audio,video').forEach(b=>{if(b!==media)b.pause()})};
      player.append(media);
      const link=document.createElement('a');link.href=u;link.download=trackName(i)+'.'+ext(item.blob);
      link.textContent=item.camera?'Descarregar vídeo':'Descarregar voz';a.append(link);
      if(!item.remote){
        const publish=document.createElement('button');publish.textContent=item.camera?'Publicar para o grupo':'Publicar voz';publish.className='publish';
        publish.onclick=()=>publication(i,item,u);a.prepend(publish);
      }
      const file=new File([item.blob],link.download,{type:item.blob.type.split(';')[0]});
      if(!item.camera&&navigator.canShare?.({files:[file]})){
        const share=document.createElement('button');share.textContent='Partilhar voz';
        share.onclick=async()=>{
          try{await navigator.share({files:[file],title:label(i)})}
          catch(e){if(e.name!=='AbortError')message('Usa «Descarregar voz» e envia o ficheiro a quem fizer a montagem.',true)}
        };
        a.append(share);
      }
      info.textContent=(item.remote?(item.camera?'Grupo · ':'GitHub · '):'Local · ')+(item.camera?'Câmara · ':'')+clock(Math.round(item.seconds))+' · '+(item.quiet?'Verificar o som':item.seconds<limit-1?'Incompleta':'Pronta');
      info.className=item.seconds<limit-1||item.quiet?'warning':'success';
    }else{
      info.textContent=range(i);player.innerHTML='<small>Sem gravação</small>';
    }
    sourceSelect(i,player);
    const input=document.createElement('input');
    input.type='file';input.hidden=true;input.accept='audio/*,video/webm,video/mp4,video/ogg,.webm,.ogg,.wav,.m4a,.mp4,.mp3,.flac,.aac';
    input.setAttribute('aria-label','Importar voz de '+label(i));input.dataset.part=i;
    input.onchange=()=>{const file=input.files[0];input.value='';if(file)importTake(i,file)};
    const btn=document.createElement('button');btn.textContent=item?'Substituir':'Importar gravação';btn.onclick=()=>input.click();a.append(input,btn);
    if(item&&!item.remote){
      const del=document.createElement('button');del.className='delete';del.textContent='Apagar';
      del.onclick=async()=>{
        if(busy||!confirm('Apagar a gravação de '+label(i)+' deste navegador?'))return;
        busy='delete';controls();await commit(i,null);busy='';controls();message('Gravação apagada.');
      };a.append(del);
    }
    if(item?.remote&&item.camera&&invitePart===i){
      const f=catalog[i].find(t=>audioKey(t)===item.remote);
      const del=document.createElement('button');del.className='delete';del.textContent='Apagar do grupo';
      del.onclick=async()=>{
        if(busy||!f||!confirm('Apagar esta versão de '+label(i)+' das gravações do grupo? As cópias já descarregadas mantêm-se.'))return;
        busy='delete';controls();
        try{
          await repositorioVozes.apagarCamara(ids[i],invite,f);
          selections.delete(slotKey(i));published.delete(item.remote);
          catalog[i]=catalog[i].filter(t=>audioKey(t)!==item.remote);
          displayRemote();message('Gravação retirada do grupo');
        }catch{message('Não consegui apagar a gravação. Atualiza as gravações antes de tentares novamente',true)}
        finally{busy='';controls();syncRemote(true)}
      };
      a.append(del);
    }
    line.append(name,player,a);root.append(line);
  });
}
function mediaMetadata(blob){
  return new Promise(resolve=>{
    const probe=document.createElement('video'),url=URL.createObjectURL(blob);
    let finished=false;
    const done=value=>{if(finished)return;finished=true;clearTimeout(timer);URL.revokeObjectURL(url);probe.removeAttribute('src');probe.load();resolve(value)};
    const timer=setTimeout(()=>done(null),6000);
    probe.preload='metadata';probe.muted=true;
    probe.onloadedmetadata=()=>done({seconds:probe.duration,camera:probe.videoWidth>0&&probe.videoHeight>0});
    probe.onerror=()=>done(null);
    probe.src=url;probe.load();
  });
}
async function inspect(blob){
  if(!blob.size)throw new Error('O ficheiro está vazio.');
  if(blob.size>160*1024*1024)throw new Error('O ficheiro excede 160 MB. Usa um áudio ou vídeo individual em WebM, M4A ou MP4.');
  const metadata=await mediaMetadata(blob);
  let audio;
  try{
    const offline=new OfflineAudioContext(1,1,16000);
    audio=await offline.decodeAudioData(await blob.arrayBuffer());
  }catch{
    if(metadata?.camera)throw new Error('O vídeo precisa de uma faixa de áudio que o navegador consiga ler');
    throw new Error('Não há áudio suficiente neste ficheiro.');
  }
  if(!Number.isFinite(audio.duration)||audio.duration<=.05)throw new Error('Não há áudio suficiente neste ficheiro.');
  let peak=0;
  for(let k=0;k<audio.numberOfChannels;k++){
    const samples=audio.getChannelData(k);
    for(let i=0;i<samples.length;i+=4) peak=Math.max(peak,Math.abs(samples[i]));
  }
  return {blob,seconds:audio.duration,quiet:peak<.0005,camera:!!metadata?.camera||(!metadata&&blob.type.startsWith("video/"))};
}
async function importTake(i,file){
  if(busy)return;
  const match=file.name.match(/^CBDC-(18|20)min-([123])-/i);
  if(match && (Number(match[1])!==total/60||Number(match[2])!==i+1)){
    message(Number(match[1])!==total/60?'Escolhe a gravação feita para o vídeo de 18 minutos':'Importa este ficheiro na linha de '+label(Number(match[2])-1),true);return;
  }
  busy='import';controls();message('A verificar a gravação de '+label(i)+'…');
  try{
    const take=await inspect(file);
    const limit=partDuration(i);
    if(take.seconds>limit+1)throw new Error('A gravação dura '+clock(take.seconds)+'. Cada pessoa tem até '+clock(limit)+'.');
    if(cache.has(slotKey(i))&&!confirm('Substituir a voz local de '+label(i)+' pelo ficheiro escolhido?')){message('Mantivemos a gravação anterior.');return}
    await commit(i,take);
    message(take.quiet?'O áudio parece estar em silêncio. Confirma a gravação antes de exportar.':
      take.seconds<limit-1?'Gravação importada. Faltam '+clock(Math.round(limit-take.seconds))+' para completar esta parte.':'Gravação de '+label(i)+' importada.',take.quiet);
  }catch(e){message(e.name==='EncodingError'?'O navegador não conseguiu ler o áudio. Experimenta WebM, MP3, M4A ou WAV.':e.message,true)}
  finally{busy='';controls()}
}
function release(s){
  clearInterval(s.measure);
  s.stream?.getTracks().forEach(t=>t.stop());
  if(s.ac&&s.ac.state!=='closed') s.ac.close().catch(()=>{});
  cameraPreview.srcObject=null;cameraPreview.hidden=true;
  $('level').style.width='0%';
}
function restore(s){
  if(rec!==s)return;
  rec=null;busy='';$('count').hidden=true;
  video.pause();video.muted=false;video.currentTime=s.start;
  prev=-1;update(s.start);controls();
}
function cancelTake(s,why){
  if(rec!==s)return;
  s.finishing=true;
  if(s.mr?.state==='recording'||s.mr?.state==='paused')s.mr.stop();
  release(s);restore(s);say(why||'Contagem cancelada.',why?'error':'');
}
function volume(s){
  if(!s.ac)return;
  try{
    const audio=s.ac.createMediaStreamSource(s.stream), meter=s.ac.createAnalyser();
    meter.fftSize=1024; audio.connect(meter);
    const buf=new Float32Array(meter.fftSize);
    s.measure=setInterval(()=>{
      meter.getFloatTimeDomainData(buf);
      let rms=0;
      for(const f of buf)rms+=f*f;
      const dB=20*Math.log10(Math.sqrt(rms/buf.length)+.000001);
      const n=s.paused?0:Math.min(100,Math.max(0,(dB+60)*1.75));
      $('level').style.width=n+'%';
    },75);
  }catch{}
}
function micFail(error){
  if(error?.name==='NotAllowedError'||error?.name==='SecurityError')return 'O microfone está bloqueado. Abre a página no Chrome, permite o microfone e tenta novamente.';
  if(error?.name==='NotFoundError') return 'Não foi encontrado nenhum microfone. Liga um microfone ou importa um áudio.';
  if(error?.name==='NotReadableError') return 'O microfone está indisponível. Verifica se outra aplicação o está a usar.';
  return error?.message||'O navegador não conseguiu iniciar a gravação. Experimenta no Chrome ou Edge.';
}
async function startTake(){
  if(busy)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){say('Este navegador não permite gravar aqui. Abre a página no Chrome ou importa o áudio.','error');return}
  if(video.error||!video.readyState){say('O vídeo ainda não está disponível. Verifica a ligação e atualiza a página.','error');return}
  video.pause();stopFraming();clearPreview();message();
  const s={index:part,start:partStart(part),duration:partDuration(part),chunks:[], started:false, paused:false,finishing:false,camera:cameraOption.checked};
  busy='record';rec=s;
  video.muted=true;video.currentTime=s.start;applySpeed();prev=-1;update(s.start);
  controls();say(s.camera?'A pedir acesso à câmara e ao microfone…':'A pedir acesso ao microfone…');
  try{
    try{s.ac=new AudioContext();s.ac.resume().catch(()=>{});}catch{}
    s.stream=await navigator.mediaDevices.getUserMedia({
      video:s.camera?cameraSettings:false,
      audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}
    });
    if(rec!==s){release(s);return}
    if(s.camera){
      cameraPreview.srcObject=s.stream;cameraPreview.hidden=false;
      cameraPreview.play().catch(()=>{});
    }
    const mime=(s.camera
      ?['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm']
      :['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm'])
      .find(t=>MediaRecorder.isTypeSupported(t));
    if(!mime)throw new Error(s.camera?'Este navegador não consegue gravar vídeo. Desmarca «Gravar com câmara» e tenta só com voz.':'Este navegador não consegue gravar áudio.');
    s.mr=new MediaRecorder(s.stream,{mimeType:mime,videoBitsPerSecond:s.camera?400000:undefined,audioBitsPerSecond:s.camera?96000:128000});
    s.done=new Promise(ok=>{s.mr.onstop=()=>{ok();if(rec===s&&s.started&&!s.finishing)finish(s)}});
    s.mr.ondataavailable=e=>{if(e.data.size)s.chunks.push(e.data)};
    s.mr.onerror=()=>{s.problem=true;finish(s)};
    for(const track of s.stream.getTracks())track.addEventListener('ended',()=>{
      if(rec!==s||s.finishing)return;
      s.problem=true;
      if(s.started)finish(s);else cancelTake(s,'O dispositivo desligou-se antes da gravação');
    });
    volume(s);
    $('playback').scrollIntoView({block:'nearest'});
    for(let i=3;i>0;i--){
      if(rec!==s)return;
      $('count').hidden=false;$('count').textContent=i;
      say('A gravação começa em '+i+'…');
      await delay(1000);
    }
    if(rec!==s)return;
    $('count').hidden=true;
    if(document.hidden){cancelTake(s,'Mantém o separador visível para gravar.');return}
    if(!video.readyState||video.error){cancelTake(s,'Não foi possível iniciar o vídeo.');return}
    s.started=true;s.mr.start(1000);
    say('A gravar · '+label(s.index),'live');controls();
    await video.play();
  } catch(e){cancelTake(s,s.camera&&(e?.name==='NotAllowedError'||e?.name==='NotFoundError'||e?.name==='NotReadableError')?'A câmara não está disponível. Desmarca «Gravar com câmara» para gravares só a voz.':micFail(e))}
}
function pauseTake(){
  const s=rec;
  if(!s?.started||s.finishing||s.paused)return;
  s.paused=true;video.pause();
  if(s.mr.state==='recording')s.mr.pause();
  say('Em pausa');controls();
}
async function resumeTake(){
  const s=rec;
  if(!s?.paused||s.finishing)return;
  s.paused=false;
  try{
    if(s.mr.state==='paused')s.mr.resume();
    await video.play();
    if(rec===s&&!s.finishing){say('A gravar · '+label(s.index),'live');controls()}
  }catch{pauseTake();say('Não foi possível retomar. Tenta novamente.','error')}
}
async function finish(s){
  if(!s||s!==rec||s.finishing)return;
  if(!s.started){cancelTake(s,s.problem?'O microfone foi desligado.':'');return}
  s.finishing=true;video.pause();controls();say('A guardar a gravação…');
  const elapsed=video.currentTime-s.start;
  if(s.mr.state!=='inactive')s.mr.stop();
  await s.done;
  release(s);
  try{
    const file=new Blob(s.chunks,{type:s.chunks[0]?.type||s.mr.mimeType});
    if(!file.size)throw new Error('Não foi recebido áudio. Verifica o microfone e tenta outra vez.');
    let item;
    try{item=await inspect(file)}catch{item={blob:file,seconds:elapsed,quiet:true,camera:s.camera}}
    if(s.camera)item.camera=true;
    if(cache.has(slotKey(s.index))&&!confirm('Queres substituir a gravação anterior de '+label(s.index)+' pela nova, com '+clock(Math.round(item.seconds))+'? Se cancelares, a gravação anterior será mantida.')){
      say('Mantivemos a gravação anterior.');return;
    }
    await commit(s.index,item);
    if(s.problem)say('Um dispositivo desligou-se. Guardámos a gravação disponível','error');
    else if(item.quiet)say('Confirma o som da gravação antes de a usar.','error');
    else if(item.seconds<s.duration-1)say('Gravação parcial · '+clock(Math.round(item.seconds)));
    else say('Parte gravada · '+clock(s.duration));
    message('Carrega em Reproduzir para rever a gravação de '+label(s.index)+' no vídeo');
  }catch(e){say(e.message,'error')}
  finally{restore(s)}
}
record.onclick=startTake;hold.onclick=()=>rec?.paused?resumeTake():pauseTake();
stop.onclick=()=>finish(rec);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return;
  stopFraming();
  if(rec?.started)pauseTake();
});
window.addEventListener('beforeunload',event=>{
  if(rec||exporter||(!storage&&cache.size)){event.preventDefault();event.returnValue=''}
});
window.addEventListener('pagehide',()=>{stopFraming();clearPreview();if(rec)release(rec)});

$('export').onclick=async()=>{
  if(busy||slots.some(t=>!t))return;
  const check=slots.flatMap((t,i)=>t.quiet||t.seconds<partDuration(i)-1?[label(i)+' ('+clock(Math.round(t.seconds))+')']:[]);
  if(check.length&&!confirm('Confirma estas vozes curtas ou com pouco som antes de continuar. '+check.join(', ')+'. Os períodos em falta ficam em silêncio. Queres criar o MP4 mesmo assim?'))return;
  stopFraming();busy='export';video.pause();controls();message();resetResult();
  exporter=new AbortController();
  $('exporting').hidden=false;$('cancel-export').hidden=false;
  const advance=(q,text)=>{$('progress').value=q;$('percent').textContent=text+' '+q+'%'};
  try{
    const blob=await exportarFilme(slots,duration,data,advance,exporter.signal);
    downloadURL=URL.createObjectURL(blob);
    $('download').href=downloadURL;$('download').download='CBDC-com-narracao-'+duration*3/60+'min.mp4';
    $('result').hidden=false;
    $('result').scrollIntoView({block:'nearest'});
  }catch(err){
    if(err.name==='AbortError')message('Montagem cancelada. As gravações estão guardadas.');
    else message(err.message,true);
  }finally{
    busy='';exporter=null;$('exporting').hidden=true;$('cancel-export').hidden=true;controls();
  }
};
$('cancel-export').onclick=()=>exporter?.abort();
// Não se envia a pasta. Só se abrem os áudios escolhidos e reconhecidos.
const folderInput=$('folder-files');
if(!('webkitdirectory' in folderInput)){
  $('folder').textContent='Importar vários';
  folderInput.accept='audio/*,.webm,.ogg,.wav,.m4a,.mp3,.flac,.aac';
}
$('folder').onclick=()=>{if(!busy)folderInput.click()};
function classify(file){
  const n=file.name.normalize('NFC');
  if(!/\.(webm|wav|mp3|m4a|aac|ogg|oga|flac|mp4)$/i.test(n))return null;
  const coded=n.match(/^CBDC-(18|20)min-([123])-/i);
  if(coded)return {i:Number(coded[2])-1,d:Number(coded[1])*20};
  if(/\.mp4$/i.test(n))return null;
  const words=n.toLowerCase().split(/[^a-z]+/);
  const hits=ids.filter(id=>words.includes(id));
  if(hits.length!==1)return null;
  const pace=n.match(/\b(18|20)min\b/i);
  return {i:ids.indexOf(hits[0]),d:pace?Number(pace[1])*20:0};
}
function askFiles(groups){
  return new Promise(resolve=>{
    const box=$('choose-files');box.replaceChildren();box.hidden=false;
    const menus=[];
    groups.forEach((g,i)=>{
      if(!g.length)return;
      const row=document.createElement('label');
      const name=document.createElement('strong');name.textContent=label(i);
      const select=document.createElement('select');menus[i]=select;
      if(slots[i])select.add(new Option('Manter a gravação atual','keep'));
      if(g.length>1&&!slots[i])select.add(new Option('Escolher uma gravação…',''));
      g.forEach((f,j)=>select.add(new Option(f.webkitRelativePath||f.name,String(j))));
      row.append(name,select);box.append(row);
    });
    const actions=document.createElement('div');actions.className='tools';
    const choose=document.createElement('button');choose.textContent='Confirmar seleção';choose.className='primary';
    const cancel=document.createElement('button');cancel.textContent='Cancelar';
    function done(value){box.hidden=true;box.replaceChildren();resolve(value)}
    const valid=()=>choose.disabled=menus.some(s=>!s.value);
    menus.forEach(s=>s.onchange=valid);valid();
    cancel.onclick=()=>done(null);
    choose.onclick=()=>done(groups.map((g,i)=>g[menus[i]?.value]||null));
    actions.append(cancel,choose);box.append(actions);
    box.scrollIntoView({block:'nearest'});
  });
}
async function importFolder(files){
  if(busy||!files.length)return;
  const groups=[[],[],[]];
  let other=0;
  for(const file of files){
    const tag=classify(file);
    if(!tag)continue;
    if(tag.d&&tag.d!==duration){other++;continue}
    groups[tag.i].push(file);
  }
  if(!groups.some(g=>g.length)){
    message(other?'Esta pasta só tem gravações de outra duração. Escolhe as do vídeo de 18 minutos':'Não encontrei vozes com nomes reconhecíveis. Usa «Importar voz» na linha de cada pessoa.',true);
    return;
  }
  video.pause();busy='pasta';controls();
  try{
    let chosen=groups.map(g=>g[0]);
    if(groups.some((g,i)=>g.length>1||(g.length&&slots[i]))){
      message('Escolhe uma gravação por pessoa. Podes manter as vozes que já estavam aqui.');
      chosen=await askFiles(groups);
      if(!chosen){message('Importação cancelada.');return}
    }
    const selected=[];
    const problems=[];
    for(const [i,file] of chosen.entries()){
      if(!file)continue;
      message('A verificar a voz de '+label(i)+'…');
      try{
        const t=await inspect(file);
        const limit=partDuration(i);
        if(t.seconds>limit+1){problems.push(label(i)+' ultrapassa '+clock(limit)+'.');continue}
        selected.push([i,t]);
        if(t.quiet)problems.push('Verifica o volume de '+label(i)+'.');
        if(t.seconds<limit-1)problems.push('A gravação de '+label(i)+' está incompleta.');
      }catch{problems.push('Não foi possível ler a voz de '+label(i)+'.')}
    }
    for(const [i,t] of selected)await commit(i,t);
    const missing=slots.flatMap((t,i)=>t?[]:[label(i)]);
    if(missing.length)problems.push('Ainda sem voz de '+missing.join(' e ')+'.');
    const summary=selected.length+' '+(selected.length===1?'gravação importada.':'gravações importadas.');
    const extra=other?' Ignorei os ficheiros de outra duração.':'';
    message(summary+extra+' '+(problems.length?problems.join(' '):'Podes montar o vídeo final.'),problems.length>0);
  }finally{busy='';controls()}
}
folderInput.onchange=()=>{
  const files=Array.from(folderInput.files);
  folderInput.value='';
  importFolder(files).catch(()=>message('Não consegui importar a pasta. Experimenta as vozes em separado.',true));
};

function applyTarget(){
  if(busy)return;
  // As ligações antigas continuam a abrir a pessoa certa.
  const m=location.hash.match(/^#(tiago|rhyan|pedro)(?:-(?:18|20))?$/);
  if(!m)return;
  const index=ids.indexOf(m[1]);
  if(m[0]!=='#'+m[1]+'-18')history.replaceState(null,'','#'+m[1]+'-18');
  jump(partStart(index));
}
function inviteHint(){
  if(invite)$('advice').textContent='Ligação de '+label(invitePart)+' · Só quem tem uma ligação individual pode ver os vídeos do grupo';
}
inviteHint();
window.addEventListener('hashchange',()=>{
  const changed=readInvite();
  inviteHint();
  if($('publish-dialog').open){
    if(changed&&pendingPublication&&!publishing)publicationAccess();
    return;
  }
  applyTarget();syncRemote(true);
});
$('invite').onclick=async()=>{
  if(busy)return;
  const url=new URL(location.href);
  url.search='';
  url.hash=ids[part]+'-'+duration*3/60;
  const who=label(part);
  try{
    await navigator.clipboard.writeText(url.href);
    say('Ligação copiada · '+who);
  }catch{window.prompt('Copia esta ligação para '+who,url.href)}
};
async function loadFilm(){
  busy='load';controls();
  $('loading').hidden=false;$('retry').hidden=true;$('load-progress').hidden=false;
  $('load-text').textContent='A carregar o vídeo…';$('load-progress').value=0;
  try{
    const url=await prepararVideo(n=>{
      $('load-progress').value=n;
      $('load-text').textContent='A carregar o vídeo · '+n+'%';
    });
    await new Promise((ok,no)=>{
      const cleanup=()=>{video.removeEventListener('loadeddata',ready);video.removeEventListener('error',failed)};
      const ready=()=>{cleanup();ok()};
      const failed=()=>{cleanup();no(new Error('Este navegador não conseguiu abrir o vídeo.'))};
      video.addEventListener('loadeddata',ready);
      video.addEventListener('error',failed);
      video.src=url;
    });
    $('loading').hidden=true;
    busy='';controls();showTakeStatus();applyTarget();syncRemote(true);
  }catch{
    $('load-text').textContent='Não foi possível carregar o vídeo.';
    $('load-progress').hidden=true;$('retry').hidden=false;
    say('Confirma a ligação e tenta novamente.','error');
  }
}
$('retry').onclick=loadFilm;

const catalog=[[],[],[]], published=new Map(), selections=new Map();
let checking=false, refreshTime=0;
const DIRECT_MAX=12*1024*1024;
let pendingPublication=null, publishing=false;
let workerRevision='',cameraRevision='',checkingWorker=false;
const aReproduzir=()=>Array.from(document.querySelectorAll('.voice video,.voice audio')).some(a=>!a.paused);
function audioKey(f){return f.sha+':'+f.name}
function currentItem(i){
  const k=slotKey(i), local=cache.get(k), key=selections.get(k);
  if(!key&&local)return local;
  const f=catalog[i].find(f=>audioKey(f)===key)||catalog[i][0];
  return (f?published.get(audioKey(f)):null)||local||null;
}
function repoStatus(text,problem=false){
  $('repo-status').textContent=text.replace(/\.$/,'');
  $('repo-status').className=problem?'problem':'';
}
function displayRemote(){
  const next=parts.map((_,i)=>currentItem(i));
  if(next.some((t,i)=>t!==slots[i]))resetResult();
  const changed=next[part]!==slots[part];
  slots=next;rows();controls();
  if(changed)showTakeStatus();
}
async function loadPublished(f){
  const key=audioKey(f);
  if(!published.has(key)){
    const blob=await repositorioVozes.ler(f,invite);
    const item=await inspect(blob);
    if(item.seconds>partDuration(f.i)+1)throw new Error('Uma gravação publicada ultrapassa a duração da parte.');
    if(f.camera)item.camera=true;
    item.remote=key;
    published.set(key,item);
  }
  return published.get(key);
}
async function syncRemote(force=false,revision='',cameraIndex){
  if(checking||busy||document.hidden||!video.readyState||$('publish-dialog').open)return;
  if(!force&&Date.now()-refreshTime<45000)return;
  if(!force&&aReproduzir())return;
  checking=true;refreshTime=Date.now();
  $('repo-refresh').disabled=true;
  repoStatus('A procurar gravações…');
  try{
    const [vozes,grupo]=await Promise.allSettled([
      repositorioVozes.listar(force,revision),
      invite ? (cameraIndex||repositorioVozes.camaras(invite)) : {files:[],revision:''}
    ]);
    const anteriores=catalog.flat();
    const publicas=vozes.status==='fulfilled'?vozes.value:anteriores.filter(f=>!f.camera);
    const privadas=grupo.status==='fulfilled'?grupo.value.files:anteriores.filter(f=>f.camera);
    const files=[...privadas,...publicas].sort((a,b)=>b.order.localeCompare(a.order)||b.name.localeCompare(a.name));
    if(busy||$('publish-dialog').open)return;
    const groups=parts.map((_,i)=>files.filter(f=>f.i===i&&f.duration===partDuration(i)));
    const updated=groups.some((g,i)=>g.map(audioKey).join('|')!==catalog[i].map(audioKey).join('|'));
    const issues=[];
    for(const [i,g] of groups.entries()){
      if(busy||$('publish-dialog').open)return;
      if(!g.length)continue;
      const chosen=selections.get(slotKey(i));
      const f=g.find(t=>audioKey(t)===chosen)||g[0];
      if(!cache.has(slotKey(i))||chosen){
        repoStatus('A obter a gravação de '+label(i)+'…');
        try{await loadPublished(f)}catch{issues.push(label(i))}
      }
    }
    if(busy||$('publish-dialog').open)return;
    if(revision&&!issues.length&&vozes.status==='fulfilled')workerRevision=revision;
    if(!issues.length&&grupo.status==='fulfilled')cameraRevision=grupo.value.revision;
    const validKeys=new Set(files.map(audioKey));
    for(const key of published.keys())if(!validKeys.has(key))published.delete(key);
    for(const [k,key] of selections)if(!validKeys.has(key))selections.delete(k);
    groups.forEach((g,i)=>catalog[i]=g);
    const n=groups.filter(g=>g.length).length;
    if(updated||parts.some((_,i)=>slots[i]!==currentItem(i)))displayRemote();
    if(issues.length)repoStatus('Não foi possível carregar '+issues.join(' e ')+'. Atualiza as vozes ou escolhe outra versão.',true);
    else if(grupo.status==='rejected')repoStatus(grupo.reason?.name==='Error'?grupo.reason.message:'Não consegui atualizar os vídeos privados. Volta a abrir a tua ligação individual',true);
    else if(vozes.status==='rejected')repoStatus('Não foi possível consultar os áudios públicos. Podes usar as gravações que já estão disponíveis',true);
    else repoStatus((invite?'Grupo · ':'GitHub · ')+n+(invite?' de 3 gravações · ':' de 3 vozes · ')+new Date().toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}));
  }catch(e){
    repoStatus(e.name==='Error'?e.message:'O GitHub não respondeu. Podes gravar localmente e tentar atualizar mais tarde.',true);
  }finally{
    checking=false;
    $('repo-refresh').disabled=!!busy;
    if(busy)repoStatus('Atualiza as vozes quando terminares.');
  }
}
function sourceSelect(i,element){
  const group=catalog[i],local=cache.get(slotKey(i));
  if(!group.length||(!local&&group.length===1&&slots[i]?.remote))return;
  const select=document.createElement('select');
  select.className='source';select.setAttribute('aria-label','Escolher gravação de '+label(i));
  if(local)select.add(new Option('Usar a minha gravação local',''));
  if(!local&&!slots[i])select.add(new Option('Escolher versão…',''));
  group.forEach((f,j)=>{
    let date=f.name.match(/-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})\d{3}Z\./);
    const stamp=date?date[3]+'/'+date[2]+' · '+date[4]+':'+date[5]+':'+date[6]+' UTC':f.name;
    const origem=f.camera?'Grupo · Câmara':'GitHub · Voz';
    const opt=new Option(group.length===1?origem:origem+' · '+stamp,audioKey(f));
    opt.title=f.name;select.add(opt);
  });
  select.value=slots[i]?.remote||'';
  select.onchange=async()=>{
    if(busy)return;
    const f=group.find(t=>audioKey(t)===select.value);
    busy='remote';controls();
    try{
      if(f){
        message('A obter a voz de '+label(i)+'…');
        await loadPublished(f);selections.set(slotKey(i),audioKey(f));
      }else selections.delete(slotKey(i));
      message('Versão de '+label(i)+' selecionada para a montagem.');
    }catch{message('Não consegui obter esta gravação. Atualiza as vozes e tenta de novo.',true)}
    finally{busy='';displayRemote()}
  };
  element.append(select);
}
function publication(i,item,url){
  const camera=!!item.camera||item.blob.type.startsWith('video/');
  if(!camera&&item.blob.size>repositorioVozes.MAX){
    message('O ficheiro ultrapassa os 25 MiB aceites pelo GitHub no navegador. Grava no estúdio ou importa uma versão comprimida',true);
    return;
  }
  const stamp=new Date().toISOString().replace(/[-:.]/g,'');
  const filename=trackName(i)+'-'+stamp+'.'+ext(item.blob);
  pendingPublication={i,item,camera};
  $('public-title').textContent=(camera?'Partilhar a gravação de ':'Publicar voz de ')+label(i);
  $('public-warning').classList.toggle('private',camera);
  $('public-warning').textContent=camera?
    'Quem tiver uma das três ligações individuais pode ver e descarregar a tua imagem e a tua voz. O vídeo fica fora do GitHub':
    'Qualquer pessoa poderá ouvir ou descarregar esta gravação. Mesmo que a apagues, pode ficar uma cópia no histórico do GitHub';
  $('public-detail').textContent=(camera?'Câmara e microfone':'Só voz')+' · '+clock(Math.round(item.seconds))+
    (item.quiet?' · Verifica o som antes de publicar':item.seconds<partDuration(i)-1?' · Gravação incompleta':'');
  if(camera)$('public-file').removeAttribute('href');else $('public-file').href=url;
  $('public-file').download=filename;
  $('published-name').textContent=filename;
  publicationAccess();
  $('publish-dialog').showModal();
}
function publicationAccess(){
  const {i,item,camera}=pendingPublication;
  const tooLarge=item.blob.size>(camera?repositorioVozes.MAX_CAM:DIRECT_MAX);
  const direct=invite&&invitePart===i&&!tooLarge;
  $('invite-url').value='';
  $('invite-recovery').hidden=!!direct||tooLarge;
  $('publish-status').textContent=tooLarge?
    (camera?'O vídeo ultrapassa os 40 MiB. Grava no estúdio ou importa um vídeo mais pequeno':'O envio direto aceita até 12 MiB. Usa o envio manual ou importa um áudio comprimido'):
    direct?(camera?'A imagem vai aparecer num círculo no canto inferior direito':'A voz ficará disponível para o grupo assim que o GitHub confirmar o envio'):
    (invite?'Estás a usar a ligação de '+label(invitePart)+'. ':'')+
    'Cola aqui a ligação individual de '+label(i)+'. Podes continuar sem sair da página nem voltar a gravar';
  $('publish-status').className=direct?'':'problem';
  $('manual-upload').hidden=camera;
  $('manual-upload').open=!camera&&tooLarge;
  $('publish-progress').hidden=true;
  $('send-voice').disabled=!direct;
  $('send-voice').hidden=!direct;
  $('send-voice').textContent=camera?'Partilhar com o grupo':'Publicar diretamente';
}
$('invite-recovery').onsubmit=event=>{
  event.preventDefault();
  if(!pendingPublication||publishing)return;
  const field=$('invite-url'),i=pendingPublication.i;
  let entry=null;
  try{
    const url=new URL(field.value.trim());
    if(url.origin==='https://tiagofrns.github.io'&&/^\/artigo-ca-temp\/(?:index\.html)?$/.test(url.pathname))
      entry=parseInvite(url.hash);
  }catch{}
  field.value='';
  if(!entry||entry.index!==i){
    $('publish-status').textContent=entry?
      'Essa ligação é de '+label(entry.index)+'. Usa a de '+label(i):
      'Copia a ligação completa de '+label(i)+' da mensagem original, incluindo o código depois de #'+ids[i]+'-18/';
    field.focus();
    return;
  }
  setInvite(entry);inviteHint();publicationAccess();
  $('send-voice').focus();
};
async function publicarDireto(){
  const pending=pendingPublication;
  if(publishing||!pending||!invite||invitePart!==pending.i||pending.item.blob.size>(pending.camera?repositorioVozes.MAX_CAM:DIRECT_MAX))return;
  const button=$('send-voice'),status=$('publish-status'),progress=$('publish-progress');
  publishing=true;
  button.disabled=true;progress.hidden=false;progress.removeAttribute('value');
  $('close-publish').disabled=true;$('manual-upload').hidden=true;
  status.className='';status.textContent='A publicar a gravação…';
  let result;
  try{
    result=await repositorioVozes.publicar(ids[pending.i],invite,pending.item.blob,pending.camera);
  }catch(error){
    status.className='problem';
    if(error.status===403){
      status.textContent='O serviço não reconheceu a ligação de '+label(pending.i)+'. Cola a ligação individual original para tentar de novo';
      $('invite-recovery').hidden=false;
      $('send-voice').hidden=true;
      $('invite-url').focus();
      return;
    }
    status.textContent=error?.name==='TimeoutError'?'O envio demorou demasiado. Atualiza as vozes antes de voltares a tentar':
      error?.name==='Error'?error.message:'Não consegui contactar o serviço. A gravação continua neste navegador';
    button.textContent='Tentar novamente';
    return;
  }finally{
    publishing=false;
    progress.hidden=true;button.disabled=false;
    $('close-publish').disabled=false;$('manual-upload').hidden=pending.camera;
  }
  $('publish-dialog').close();
  message(pending.camera?'Gravação de '+label(pending.i)+' partilhada com o grupo':'Voz de '+label(pending.i)+' publicada no GitHub');
  await syncRemote(true,result.commit);
}
$('publish-dialog').oncancel=e=>{if(publishing)e.preventDefault()};
$('publish-dialog').onclose=()=>{pendingPublication=null;$('invite-url').value=''};
$('close-publish').onclick=()=>$('publish-dialog').close();
$('check-publish').onclick=()=>{$('publish-dialog').close();syncRemote(true)};
$('send-voice').onclick=publicarDireto;
$('repo-refresh').onclick=()=>syncRemote(true);
window.addEventListener('focus',()=>{checkWorkerRevision();syncRemote()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncRemote()});
setInterval(()=>syncRemote(),180000);
async function checkWorkerRevision(){
  if(checkingWorker||checking||document.hidden||busy||!video.readyState||$('publish-dialog').open||aReproduzir())return;
  checkingWorker=true;
  try{
    const [state,grupo]=await Promise.all([
      repositorioVozes.estado().catch(()=>null),
      invite?repositorioVozes.camaras(invite).catch(()=>null):null
    ]);
    const revision=state?.revision||'';
    const novasVozes=/^[a-f0-9]{40}$/.test(revision)&&revision!==workerRevision;
    if((novasVozes||(grupo&&grupo.revision!==cameraRevision))&&!aReproduzir())await syncRemote(true,revision,grupo);
  }catch{}
  finally{checkingWorker=false}
}
setInterval(checkWorkerRevision,12000);

tabs();update();rows();controls();say('A preparar o vídeo…');
loadStorage().then(loadFilm);
})();
