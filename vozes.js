/* Leitura pública no GitHub. Os convites só são enviados ao serviço de gravações. */
const repositorioVozes = (() => {
  const repo='tiagofrns/artigo-ca-temp';
  const caminho='audios';
  const api='https://api.github.com/repos/'+repo+'/contents/'+caminho+'?ref=main';
  const service='https://vozes-cbdc-tiagofrns.bountifulwaffle512.chatgpt.site';
  const MAX=25*1024*1024;
  const tipos={webm:'audio/webm',m4a:'audio/mp4',mp4:'audio/mp4',aac:'audio/aac',mp3:'audio/mpeg',ogg:'audio/ogg',oga:'audio/ogg',wav:'audio/wav',flac:'audio/flac'};
  const nomes=['Tiago-Fernandes','Rhyan-Jackson','Pedro-Marques'];
  const opcoes={credentials:'omit',referrerPolicy:'no-referrer'};
  let ultima=0,proibidoAte=0;
  let ultimoIndice=null;
  function arquivo(item){
    const nome=item.name;
    if(item.type!=='file'||item.size>MAX||item.size<1||!/^[a-f0-9]{40}$/i.test(item.sha))return null;
    const m=/^CBDC-18min-([123])-(Tiago-Fernandes|Rhyan-Jackson|Pedro-Marques)(?:-(\d{8}T\d{9}Z))?(?: ?\((\d+)\))?\.(webm|m4a|mp4|ogg|oga|aac|mp3|wav|flac)$/i.exec(nome);
    if(!m)return null;
    const i=Number(m[1])-1;
    if(nomes[i].toLowerCase()!==m[2].toLowerCase())return null;
    return {i,duration:360,name:nome,sha:item.sha,size:item.size,
      order:(m[3]||'')+String(m[4]||0).padStart(6,'0'),type:tipos[m[5].toLowerCase()]};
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
    ultimoIndice=items.map(arquivo).filter(Boolean).sort((a,b)=>b.order.localeCompare(a.order)||b.name.localeCompare(a.name));
    ultima=Date.now();
    return ultimoIndice;
  }
  async function ler(arquivo){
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
  async function publicar(parte,convite,blob){
    const r=await fetch(service+'/api/voz',{
      ...opcoes,method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
      headers:{'Content-Type':'application/octet-stream','X-Convite':convite,'X-Parte':parte},
      body:blob
    });
    let result={};
    try{result=await r.json()}catch{}
    if(!r.ok)throw new Error(typeof result.error==='string'?result.error:'Não foi possível publicar a gravação');
    if(r.status!==201||!result.name||result.size!==blob.size||!/^[a-f0-9]{40}$/.test(result.commit)||!/^[a-f0-9]{40}$/.test(result.sha))
      throw new Error('O serviço não confirmou o envio. Atualiza as vozes antes de voltares a tentar');
    return result;
  }
  return {listar,ler,estado,publicar,MAX};
})();
