/* Leitura pública no GitHub. Os convites só são enviados ao serviço de gravações. */
const repositorioVozes = (() => {
  const repo='tiagofrns/artigo-ca-temp';
  const caminho='audios';
  const api='https://api.github.com/repos/'+repo+'/contents/'+caminho+'?ref=main';
  const service='https://vozes-cbdc-tiagofrns.bountifulwaffle512.chatgpt.site';
  const MAX=25*1024*1024, MAX_CAM=40*1024*1024;
  const tipos={webm:'audio/webm',m4a:'audio/mp4',mp4:'audio/mp4',aac:'audio/aac',mp3:'audio/mpeg',ogg:'audio/ogg',oga:'audio/ogg',wav:'audio/wav',flac:'audio/flac'};
  const nomes=['Tiago-Fernandes','Rhyan-Jackson','Pedro-Marques'];
  const opcoes={credentials:'omit',referrerPolicy:'no-referrer'};
  let ultima=0,proibidoAte=0;
  let ultimoIndice=null;
  function arquivo(item,privado=false){
    const nome=item.name;
    const validSha=privado?/^[a-f0-9]{64}$/i:/^[a-f0-9]{40}$/i;
    if(item.type!=='file'||item.size>(privado?MAX_CAM:MAX)||item.size<1||!validSha.test(item.sha))return null;
    const m=/^CBDC-18min-([123])-(Tiago-Fernandes|Rhyan-Jackson|Pedro-Marques)(?:-(\d{8}T\d{9}Z))?(?: ?\((\d+)\))?\.(webm|m4a|mp4|ogg|oga|aac|mp3|wav|flac)$/i.exec(nome);
    if(!m)return null;
    const i=Number(m[1])-1;
    if(nomes[i].toLowerCase()!==m[2].toLowerCase())return null;
    const ext=m[5].toLowerCase();
    if(privado&&!['mp4','webm'].includes(ext))return null;
    return {i,duration:360,name:nome,sha:item.sha,size:item.size,camera:privado,
      order:(m[3]||'')+String(m[4]||0).padStart(6,'0'),type:privado?"video/"+ext:tipos[ext]};
  }
  async function listar(forcar,revision){
    if(!forcar&&ultimoIndice&&Date.now()-ultima<45000)return ultimoIndice;
    // A aplicação mantém um índice comum para colegas na mesma rede.
    // Se o serviço falhar, o estúdio continua a conseguir ler a pasta pública.
    let items;
    try{
      const index=await fetch(service+'/api/vozes',{...opcoes,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
      if(index.ok)items=await index.json();
    }catch{}
    if(!Array.isArray(items)){
      if(Date.now()<proibidoAte)throw new Error('O GitHub atingiu o limite de consultas. Tenta novamente mais tarde ou importa as vozes localmente.');
      const url=revision ? api+'&publicacao='+encodeURIComponent(revision) : api;
      const r=await fetch(url,{...opcoes,cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(!r.ok){
        if(r.status===403||r.status===429)proibidoAte=Date.now()+180000;
        throw new Error('Não foi possível consultar a pasta do GitHub. Podes continuar a gravar e voltar a atualizar mais tarde.');
      }
      items=await r.json();
    }
    if(!Array.isArray(items))throw new Error('A pasta pública está indisponível.');
    ultimoIndice=items.map(item=>arquivo(item)).filter(Boolean).sort((a,b)=>b.order.localeCompare(a.order)||b.name.localeCompare(a.name));
    ultima=Date.now();
    return ultimoIndice;
  }
  // Os convites só seguem para o serviço, nunca no nome ou no endereço.
  async function grupo(convite,nome='',method='GET',parte='',body){
    if(!/^[A-Za-z0-9_-]{43}$/.test(convite))throw new Error('Abre a tua ligação individual para acederes às gravações com imagem');
    const headers={'X-Convite':convite};
    if(parte)headers['X-Parte']=parte;
    if(body)headers['Content-Type']='application/octet-stream';
    const url=service+'/api/camara'+(nome?'/'+encodeURIComponent(nome):'');
    const r=await fetch(url,{...opcoes,method,headers,body,redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(body||nome?180000:15000)});
    if(!r.ok){
      let detail;
      try{detail=await r.json()}catch{}
      throw Object.assign(new Error(typeof detail?.error==='string'?detail.error:'Não foi possível aceder à gravação privada'),{status:r.status});
    }
    return r;
  }
  async function camaras(convite){
    const data=await (await grupo(convite)).json();
    if(!Array.isArray(data.files)||typeof data.revision!=='string')throw new Error('Não consegui obter a lista de gravações privadas');
    return {revision:data.revision,files:data.files.map(item=>arquivo(item,true)).filter(Boolean)};
  }
  async function apagarCamara(parte,convite,f){
    if(!f.camera)throw new Error('Escolhe uma gravação com câmara');
    await grupo(convite,f.name,'DELETE',parte);
  }
  async function ler(arquivo,convite){
    if(arquivo.camera){
      const response=await grupo(convite,arquivo.name);
      const b=await response.blob();
      if(b.size!==arquivo.size||b.size>MAX_CAM)throw new Error('O envio da gravação ficou incompleto');
      const hash=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());
      const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      if(hex!==arquivo.sha)throw new Error('A gravação recebida não coincide com a original');
      return new File([b],arquivo.name,{type:arquivo.type});
    }
    const url='https://raw.githubusercontent.com/'+repo+'/main/'+caminho+'/'+encodeURIComponent(arquivo.name)+'?v='+arquivo.sha;
    const r=await fetch(url,{...opcoes,signal:AbortSignal.timeout(60000)});
    if(!r.ok)throw new Error('O GitHub ainda não disponibilizou a gravação. Volta a atualizar.');
    const b=await r.blob();
    if(b.size!==arquivo.size||b.size>MAX)throw new Error('O áudio mudou no GitHub. Atualiza as vozes antes de montar.');
    return new File([b],arquivo.name,{type:arquivo.type});
  }
  async function estado(){
    const r=await fetch(service+'/api/estado',{...opcoes,cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw new Error('O serviço de publicação não respondeu');
    const s=await r.json();
    return {ready:s?.ready===true,revision:typeof s?.revision==='string'?s.revision:''};
  }
  async function publicar(parte,convite,blob,camera){
    if(camera){
      if(blob.size>MAX_CAM)throw new Error('O vídeo ultrapassa os 40 MiB');
      const response=await grupo(convite,'','POST',parte,blob);
      const result=await response.json();
      if(response.status!==201||result.size!==blob.size||!arquivo({...result,type:'file'},true)||!result.revision)
        throw new Error('O serviço não confirmou o envio. Atualiza as gravações antes de voltares a tentar');
      return result;
    }
    if(blob.type.startsWith('video/'))throw new Error('Uma gravação com imagem só pode ser enviada para o grupo');
    const r=await fetch(service+'/api/voz',{
      ...opcoes,method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
      headers:{'Content-Type':'application/octet-stream','X-Convite':convite,'X-Parte':parte},
      body:blob
    });
    let result={};
    try{result=await r.json()}catch{}
    if(!r.ok)throw Object.assign(new Error(typeof result.error==='string'?result.error:'Não foi possível publicar a gravação'),{status:r.status});
    if(r.status!==201||!result.name||result.size!==blob.size||!/^[a-f0-9]{40}$/.test(result.commit)||!/^[a-f0-9]{40}$/.test(result.sha))
      throw new Error('O serviço não confirmou o envio. Atualiza as vozes antes de voltares a tentar');
    return result;
  }
  return {listar,ler,estado,publicar,camaras,apagarCamara,MAX,MAX_CAM};
})();
