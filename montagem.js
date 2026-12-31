/* A montagem é executada num Worker, sem carregar ficheiros da rede. */
async function montarNoWorker({wasm, video, vozes, duracao, capitulos, camaras}) {
  const temCamara=camaras.some(Boolean);
  const diametro=200, margem=26;
  const progress = (percent, text) => postMessage({percent, text});
  let last = 0;
  let err = [];
  try {
    progress(6,"A preparar o motor de vídeo…");
    const ff = await createFFmpegCore({wasmBinary: wasm});
    ff.setLogger(({message}) => { err.push(message); if (err.length>12) err.shift(); });
    ff.setProgress(({time}) => {
      const percent=Math.max(15,Math.min(96,Math.floor(15+81*time/(duracao*3000000))));
      if (percent > last) { last=percent; progress(percent,temCamara?"A colocar a imagem de cada orador no vídeo…":"A juntar as três vozes ao vídeo…"); }
    });
    ff.FS.writeFile('video.mp4', video, {canOwn:true});
    ff.FS.writeFile('capitulos.txt', new TextEncoder().encode(capitulos));
    const args = ['-loglevel','error'];
    args.push('-i','video.mp4');
    const filters=[];
    vozes.forEach((v,i)=>{
      const filename='voz'+i+'.bin';
      ff.FS.writeFile(filename,v,{canOwn:true});
      args.push('-i',filename);
      // Redefinir a origem de cada voz e limitar cada bloco separadamente.
      filters.push('['+(i+1)+':a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,asetpts=N/SR/TB,apad,atrim=end_sample='+
          (duracao*48000)+',asetpts=N/SR/TB[a'+i+']');
    });
    filters.push('[a0][a1][a2]concat=n=3:v=0:a=1[voz]');
    args.push('-f','ffmetadata','-i','capitulos.txt');
    let imagem='0:v:0';
    if(temCamara){
      // Uma única máscara com transição de um píxel na borda do círculo.
      const mascara=new Uint8Array(diametro*diametro), raio=diametro/2;
      for(let y=0;y<diametro;y++)for(let x=0;x<diametro;x++){
        const d=Math.hypot(x+.5-raio,y+.5-raio);
        mascara[y*diametro+x]=Math.round(255*Math.min(1,Math.max(0,raio+.5-d)));
      }
      ff.FS.writeFile('circulo.gray',mascara);
      let indice=5;
      camaras.forEach((ativa,i)=>{
        if(!ativa)return;
        // A máscara é estática. Uma gravação curta desaparece quando termina.
        args.push('-f','rawvideo','-pixel_format','gray','-video_size',diametro+'x'+diametro,'-i','circulo.gray');
        const inicio=i*duracao, fim=inicio+duracao;
        filters.push('['+(i+1)+":v:0]setpts=PTS-STARTPTS,trim=duration="+duracao+
          ",crop='min(iw,ih)':'min(iw,ih)',scale="+diametro+':'+diametro+':flags=bicubic,setsar=1,format=yuv420p[rosto'+i+']');
        filters.push('[rosto'+i+']['+(indice++)+':v]alphamerge,setpts=PTS+'+inicio+'/TB[cam'+i+']');
        const anterior=imagem==='0:v:0'?'[0:v:0]':imagem;
        imagem='[quadro'+i+']';
        filters.push(anterior+'[cam'+i+']overlay=x=W-w-'+margem+':y=H-h-'+margem+
          ":eof_action=pass:repeatlast=0:enable='gte(t,"+inicio+")*lt(t,"+fim+")'"+imagem);
      });
    }
    args.push('-filter_complex',filters.join(';'),'-map',imagem,'-map','[voz]',
      '-map_metadata','4','-map_chapters','4','-metadata:s:a:0','language=por');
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
// A imagem é mantida na memória para evitar pedidos à rede durante a gravação.
let videoBase;
async function prepararVideo(indicar) {
  const response=await fetch('./video/CBDC-18-min.mp4?v=6');
  if(!response.ok)throw new Error('Não foi possível descarregar o vídeo.');
  const size=Number(response.headers.get('Content-Length'))||28511920;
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
async function motor(signal){
  const [js,wasm]=await Promise.all(['ffmpeg-core.js','ffmpeg.bin'].map(name=>fetch('./motor/'+name,{signal})));
  if(!js.ok||!wasm.ok)throw new Error('Não foi possível carregar o motor de montagem. Confirma a tua ligação e volta a tentar.');
  const script=await js.text();
  const stream=wasm.body.pipeThrough(new DecompressionStream('gzip'));
  const binary=new Uint8Array(await new Response(stream).arrayBuffer());
  return {script,binary};
}
async function exportarFilme(takes,duracao,data,onProgress,signal) {
  if(!window.DecompressionStream||!window.Worker||!window.WebAssembly) throw new Error('Para exportar localmente, abre a página numa versão recente do Chrome ou Edge para computador.');
  onProgress(1,"A descarregar o motor de montagem…");
  const {script,binary:wasm}=await motor(signal);
  signal.throwIfAborted();
  const video=new Uint8Array(await videoBase.arrayBuffer());
  const vozes=await Promise.all(takes.map(async item=>new Uint8Array(await item.blob.arrayBuffer())));
  const camaras=takes.map(item=>!!item.camera);
  const titulos=['O problema e a arquitetura','Assinaturas cegas e pagamento','Validação, troco e limites'];
  let capitulos=';FFMETADATA1\ntitle=Como emitir uma moeda digital de banco central\nartist='+data.speakers.join(', ')+'\n';
  data.speakers.forEach((name,i)=>{
    capitulos+='[CHAPTER]\nTIMEBASE=1/1000\nSTART='+i*duracao*1000+'\nEND='+(i+1)*duracao*1000+'\ntitle='+name+' · '+titulos[i]+'\n';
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
      worker.postMessage({wasm,video,vozes,duracao,capitulos,camaras},[wasm.buffer,video.buffer,...vozes.map(v=>v.buffer)]);
    });
  } finally { worker?.terminate(); URL.revokeObjectURL(url); }
}
