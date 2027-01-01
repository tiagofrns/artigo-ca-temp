/* A montagem é executada num Worker, sem carregar ficheiros da rede. */
async function montarNoWorker({wasm, video, vozes, capitulos}) {
  const diametro=200, margem=26;
  const totalSegundos=vozes.reduce((soma,v)=>soma+(Number(v.duration)||0),0)||1;
  const temCamara=vozes.some(v=>v.kind==='slides'?v.scenes.some(s=>s.data&&s.camera):!!v.camera);
  const progress=(percent,text)=>postMessage({percent,text});
  let last=0;
  let err=[];
  try {
    progress(6,"A preparar o motor de vídeo…");
    const ff = await createFFmpegCore({wasmBinary: wasm});
    ff.setLogger(({message}) => { err.push(message); if (err.length>12) err.shift(); });
    ff.setProgress(({time}) => {
      const percent=Math.max(15,Math.min(96,Math.floor(15+81*time/(totalSegundos*1000000))));
      if (percent > last) { last=percent; progress(percent,temCamara?"A colocar a imagem de cada orador no vídeo…":"A juntar as três vozes ao vídeo…"); }
    });
    ff.FS.writeFile('video.mp4', video, {canOwn:true});
    ff.FS.writeFile('capitulos.txt', new TextEncoder().encode(capitulos));
    const args = ['-loglevel','error','-i','video.mp4'];
    const filters=[];
    let input=1;
    const partes=[];
    const camadas=[];
    vozes.forEach((v,i)=>{
      if(v.kind==='slides'){
        // Cada cena entra na ordem e com a duração exata do guião. As cenas
        // que ainda não têm gravação ficam em silêncio, sem imagem.
        const blocos=[];
        v.scenes.forEach((s,k)=>{
          const amostras=Math.max(1,Math.round(s.duration*48000));
          const rotulo='a'+i+'_'+k;
          if(s.data){
            const nome='seg'+i+'_'+k+'.bin';
            ff.FS.writeFile(nome,s.data,{canOwn:true});
            args.push('-i',nome);
            const idx=input++;
            const trim=Number(s.trimStart)||0;
            const corteAudio=trim>0.0005?'atrim=start='+trim+',asetpts=PTS-STARTPTS,':'';
            filters.push('['+idx+':a:0]'+corteAudio+'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,asetpts=N/SR/TB,apad,atrim=end_sample='+amostras+',asetpts=N/SR/TB['+rotulo+']');
            if(s.camera)camadas.push({input:idx,start:s.start,end:s.end,duration:s.duration,slides:true,trim});
          }else{
            filters.push('anullsrc=r=48000:cl=mono,aformat=sample_fmts=fltp:channel_layouts=mono,atrim=end_sample='+amostras+',asetpts=N/SR/TB['+rotulo+']');
          }
          blocos.push('['+rotulo+']');
        });
        filters.push(blocos.join('')+'concat=n='+blocos.length+':v=0:a=1[parte'+i+']');
      }else{
        const amostras=Math.max(1,Math.round((Number(v.duration)||0)*48000));
        const nome='voz'+i+'.bin';
        ff.FS.writeFile(nome,v.data,{canOwn:true});
        args.push('-i',nome);
        const idx=input++;
        filters.push('['+idx+':a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,asetpts=N/SR/TB,apad,atrim=end_sample='+amostras+',asetpts=N/SR/TB[parte'+i+']');
        if(v.camera)camadas.push({input:idx,start:v.start,end:v.end,duration:v.duration,slides:false});
      }
      partes.push('[parte'+i+']');
    });
    filters.push(partes.join('')+'concat=n='+partes.length+':v=0:a=1[voz]');
    args.push('-f','ffmetadata','-i','capitulos.txt');
    const metaInput=input++;
    let imagem='0:v:0';
    if(camadas.length){
      // Uma única máscara com transição de um píxel na borda do círculo.
      const mascara=new Uint8Array(diametro*diametro), raio=diametro/2;
      for(let y=0;y<diametro;y++)for(let x=0;x<diametro;x++){
        const d=Math.hypot(x+.5-raio,y+.5-raio);
        mascara[y*diametro+x]=Math.round(255*Math.min(1,Math.max(0,raio+.5-d)));
      }
      ff.FS.writeFile('circulo.gray',mascara);
      camadas.forEach((c,k)=>{
        // A máscara é estática. Uma gravação curta desaparece quando termina.
        args.push('-f','rawvideo','-pixel_format','gray','-video_size',diametro+'x'+diametro,'-i','circulo.gray');
        const mascaraInput=input++;
        const inicio=c.start, fim=c.end;
        const normalizar=c.slides?',fps=20':'';
        const corteVideo=c.trim>0.0005?'trim=start='+c.trim+':duration='+c.duration+',setpts=PTS-STARTPTS':'trim=duration='+c.duration;
        filters.push('['+c.input+":v:0]setpts=PTS-STARTPTS"+normalizar+','+corteVideo+
          ",crop='min(iw,ih)':'min(iw,ih)',scale="+diametro+':'+diametro+':flags=bicubic,setsar=1,format=yuv420p[rosto'+k+']');
        filters.push('[rosto'+k+']['+mascaraInput+':v]alphamerge,setpts=PTS+'+inicio+'/TB[cam'+k+']');
        const anterior=imagem==='0:v:0'?'[0:v:0]':imagem;
        imagem='[quadro'+k+']';
        filters.push(anterior+'[cam'+k+']overlay=x=W-w-'+margem+':y=H-h-'+margem+
          ":eof_action=pass:repeatlast=0:enable='gte(t,"+inicio+")*lt(t,"+fim+")'"+imagem);
      });
    }
    args.push('-filter_complex',filters.join(';'),'-map',imagem,'-map','[voz]',
      '-map_metadata',String(metaInput),'-map_chapters',String(metaInput),'-metadata:s:a:0','language=por');
    if(temCamara){
      args.push('-c:v','libx264','-preset','ultrafast','-crf','19','-pix_fmt','yuv420p','-g','90',
        '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709');
    }else args.push('-c:v','copy');
    args.push('-video_track_timescale','30000','-c:a','aac','-b:a','112k','-threads','1',
      '-movflags','+faststart','final.mp4');
    progress(14,"A preparar as vozes…");
    if (ff.exec(...args)!==0) throw new Error(err.join(' / ') || 'A montagem foi interrompida.');
    progress(98,"A preparar o ficheiro MP4…");
    const mp4=ff.FS.readFile('final.mp4');
    if(!mp4.byteLength||(!temCamara&&mp4.byteLength<video.byteLength*.85)) throw new Error("O ficheiro exportado ficou incompleto.");
    postMessage({mp4},[mp4.buffer]);
  } catch(e) { postMessage({error:String(e.message||e)}); }
}
async function montarParteNoWorker({wasm, segmentos, camera, duracao}) {
  const total=Number(duracao)||1;
  const progress=(percent,text)=>postMessage({percent,text});
  let last=0;
  let err=[];
  try {
    progress(8,'A preparar o motor de vídeo…');
    const ff=await createFFmpegCore({wasmBinary:wasm});
    ff.setLogger(({message})=>{err.push(message);if(err.length>12)err.shift();});
    ff.setProgress(({time})=>{
      const percent=Math.max(15,Math.min(96,Math.floor(15+81*time/(total*1000000))));
      if(percent>last){last=percent;progress(percent,camera?'A juntar os vídeos dos slides…':'A juntar os áudios dos slides…');}
    });
    const args=['-loglevel','error'];
    const filters=[];
    segmentos.forEach((s,k)=>{
      const nome='slide'+k+'.bin';
      ff.FS.writeFile(nome,s.data,{canOwn:true});
      args.push('-i',nome);
      const amostras=Math.max(1,Math.round(s.duration*48000));
      const trim=Number(s.trimStart)||0;
      const corteAudio=trim>0.0005?'atrim=start='+trim+',asetpts=PTS-STARTPTS,':'';
      filters.push('['+k+':a:0]'+corteAudio+'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,asetpts=N/SR/TB,apad,atrim=end_sample='+amostras+',asetpts=N/SR/TB[a'+k+']');
      if(camera){
        const corteVideo=trim>0.0005?'trim=start='+trim+':duration='+s.duration+',setpts=PTS-STARTPTS':'trim=duration='+s.duration;
        filters.push('['+k+':v:0]setpts=PTS-STARTPTS,fps=20,'+corteVideo+',scale=480:360:flags=bicubic,setsar=1,format=yuv420p[v'+k+']');
      }
    });
    if(camera){
      filters.push(segmentos.map((_,k)=>'[v'+k+'][a'+k+']').join('')+'concat=n='+segmentos.length+':v=1:a=1[v][a]');
      args.push('-filter_complex',filters.join(';'),'-map','[v]','-map','[a]',
        '-c:v','libvpx','-b:v','400k','-crf','18','-deadline','realtime','-cpu-used','8','-g','40','-pix_fmt','yuv420p',
        '-c:a','libopus','-b:a','96k','-ar','48000','-ac','1','-threads','1','-f','webm','parte.webm');
    }else{
      filters.push(segmentos.map((_,k)=>'[a'+k+']').join('')+'concat=n='+segmentos.length+':v=0:a=1[a]');
      args.push('-filter_complex',filters.join(';'),'-map','[a]',
        '-c:a','libopus','-b:a','96k','-ar','48000','-ac','1','-threads','1','-vn','-f','webm','parte.webm');
    }
    progress(14,'A juntar os slides…');
    if(ff.exec(...args)!==0)throw new Error(err.join(' / ')||'Não foi possível juntar os slides.');
    progress(98,'A preparar o ficheiro…');
    const file=ff.FS.readFile('parte.webm');
    if(!file.byteLength)throw new Error('O ficheiro exportado ficou vazio.');
    postMessage({file},[file.buffer]);
  } catch(e) { postMessage({error:String(e.message||e)}); }
}
// A imagem é mantida na memória para evitar pedidos à rede durante a gravação.
let videoBase;
async function prepararVideo(indicar) {
  const response=await fetch('./video/CBDC-18-min.mp4?v=7');
  if(!response.ok)throw new Error('Não foi possível descarregar o vídeo.');
  const size=Number(response.headers.get('Content-Length'))||29192702;
  const reader=response.body.getReader(), chunks=[];
  let bytes=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    chunks.push(value);
    bytes+=value.length;
    indicar(Math.min(100,Math.round(100*bytes/size)));
  }
  videoBase=new Blob(chunks,{type:'video/mp4'});
  if(!videoBase.size)throw new Error('O vídeo está vazio.');
  return URL.createObjectURL(videoBase);
}
let motorCache=null;
async function motor(signal){
  if(!motorCache){
    motorCache=(async()=>{
      const [js,wasm]=await Promise.all(['ffmpeg-core.js','ffmpeg.bin'].map(name=>fetch('./motor/'+name,{signal})));
      if(!js.ok||!wasm.ok)throw new Error('Não foi possível carregar o motor de montagem. Confirma a tua ligação e volta a tentar.');
      const script=await js.text();
      const stream=wasm.body.pipeThrough(new DecompressionStream('gzip'));
      const binary=new Uint8Array(await new Response(stream).arrayBuffer());
      return {script,binary};
    })();
    motorCache.catch(()=>{motorCache=null});
  }
  return motorCache;
}
async function exportarFilme(takes,duracao,data,onProgress,signal) {
  if(!window.DecompressionStream||!window.Worker||!window.WebAssembly) throw new Error('Para exportar localmente, abre a página numa versão recente do Chrome ou Edge para computador.');
  onProgress(1,"A descarregar o motor de montagem…");
  const {script,binary}=await motor(signal);
  const wasm=binary.slice();
  signal.throwIfAborted();
  const video=new Uint8Array(await videoBase.arrayBuffer());
  const parteInfo=i=>{
    const p=data.parts?.[i]||{};
    const inicio=Number.isFinite(Number(p.start))?Number(p.start):i*duracao;
    const fim=Number.isFinite(Number(p.end))?Number(p.end):inicio+duracao;
    return {inicio,fim,duracao:fim-inicio};
  };
  const vozes=await Promise.all(takes.map(async (take,i)=>{
    const info=parteInfo(i);
    if(take.kind==='slides'){
      const scenes=[];
      for(const {record,item} of take.scenes){
        scenes.push({
          start:record.start,end:record.end,duration:record.duration,
          camera:item?!!item.camera:false,
          trimStart:item?Number(item.trimStart)||0:0,
          data:item?new Uint8Array(await item.blob.arrayBuffer()):null
        });
      }
      return {kind:'slides',duration:info.duracao,scenes};
    }
    return {kind:'full',duration:info.duracao,start:info.inicio,end:info.fim,camera:!!take.camera,
      data:new Uint8Array(await take.blob.arrayBuffer())};
  }));
  signal.throwIfAborted();
  const titulos=['O problema e a arquitetura','Assinaturas cegas e pagamento','Validação, troco e limites'];
  let capitulos=';FFMETADATA1\ntitle=Como emitir uma moeda digital de banco central\nartist='+data.speakers.join(', ')+'\n';
  data.speakers.forEach((name,i)=>{
    const info=parteInfo(i);
    capitulos+='[CHAPTER]\nTIMEBASE=1/1000\nSTART='+Math.round(info.inicio*1000)+'\nEND='+Math.round(info.fim*1000)+'\ntitle='+name+' · '+titulos[i]+'\n';
  });
  signal.throwIfAborted();
  const url=URL.createObjectURL(new Blob([script,'\n',montarNoWorker.toString(),'\nonmessage=e=>montarNoWorker(e.data);'],{type:'text/javascript'}));
  let worker;
  try {
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(new DOMException('Cancelado','AbortError')),{once:true});
      worker.onmessage=({data:r})=>{
        if(r.mp4) resolve(new Blob([r.mp4],{type:'video/mp4'}));
        else if(r.error) reject(new Error('Não foi possível converter as gravações. Confirma as três gravações e volta a tentar. '+r.error.slice(-260)));
        else onProgress(r.percent,r.text);
      };
      worker.onerror=e=>reject(new Error('A montagem foi interrompida. Fecha outras aplicações ou tenta no Chrome para computador. '+(e.message||'')));
      const transfer=[wasm.buffer,video.buffer];
      vozes.forEach(v=>{
        if(v.kind==='slides')v.scenes.forEach(s=>{if(s.data)transfer.push(s.data.buffer)});
        else transfer.push(v.data.buffer);
      });
      worker.postMessage({wasm,video,vozes,capitulos},transfer);
    });
  } finally { worker?.terminate(); URL.revokeObjectURL(url); }
}
async function montarParteSlides(segmentos,camera,duracao,onProgress,signal){
  if(!window.DecompressionStream||!window.Worker||!window.WebAssembly) throw new Error('Para juntar os slides, abre a página numa versão recente do Chrome ou Edge para computador.');
  const sinal=signal||new AbortController().signal;
  onProgress(1,'A descarregar o motor de montagem…');
  const {script,binary}=await motor(sinal);
  const wasm=binary.slice();
  sinal.throwIfAborted();
  const dados=[];
  for(const s of segmentos){
    dados.push({duration:s.duration,trimStart:Number(s.trimStart)||0,data:new Uint8Array(await s.blob.arrayBuffer())});
  }
  sinal.throwIfAborted();
  const url=URL.createObjectURL(new Blob([script,'\n',montarParteNoWorker.toString(),'\nonmessage=e=>montarParteNoWorker(e.data);'],{type:'text/javascript'}));
  let worker;
  try{
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      sinal.addEventListener('abort',()=>reject(new DOMException('Cancelado','AbortError')),{once:true});
      worker.onmessage=({data:r})=>{
        if(r.file)resolve(new Blob([r.file],{type:camera?'video/webm':'audio/webm'}));
        else if(r.error)reject(new Error('Não foi possível juntar os slides. '+r.error.slice(-260)));
        else onProgress(r.percent,r.text);
      };
      worker.onerror=e=>reject(new Error('Não foi possível juntar os slides. '+(e.message||'')));
      worker.postMessage({wasm,segmentos:dados,camera,duracao},[wasm.buffer,...dados.map(d=>d.data.buffer)]);
    });
  } finally { worker?.terminate(); URL.revokeObjectURL(url); }
}
