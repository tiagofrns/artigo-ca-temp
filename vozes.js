/* Leitura pública da pasta de vozes. A escrita é confirmada no próprio GitHub. */
const repositorioVozes = (() => {
  const repo='tiagofrns/artigo-ca-temp';
  const caminho='audios';
  const api='https://api.github.com/repos/'+repo+'/contents/'+caminho+'?ref=main';
  const MAX=25*1024*1024;
  const tipos={webm:'audio/webm',m4a:'audio/mp4',mp4:'audio/mp4',aac:'audio/aac',mp3:'audio/mpeg',ogg:'audio/ogg',oga:'audio/ogg',wav:'audio/wav',flac:'audio/flac'};
  const nomes=['Tiago-Fernandes','Rhyan-Jackson','Pedro-Marques'];
  const opcoes={credentials:'omit',referrerPolicy:'no-referrer'};
  let ultima=0,proibidoAte=0;
  let ultimoIndice=null;
  function arquivo(item){
    const nome=item.name;
    if(item.type!=='file'||item.size>MAX||item.size<1||!/^[a-f0-9]{40}$/i.test(item.sha))return null;
    const m=/^CBDC-(18|20)min-([123])-(Tiago-Fernandes|Rhyan-Jackson|Pedro-Marques)(?:-(\d{8}T\d{9}Z))?(?: ?\((\d+)\))?\.(webm|m4a|mp4|ogg|oga|aac|mp3|wav|flac)$/i.exec(nome);
    if(!m)return null;
    const i=Number(m[2])-1;
    if(nomes[i].toLowerCase()!==m[3].toLowerCase())return null;
    return {i,duration:Number(m[1])*20,name:nome,sha:item.sha,size:item.size,
      order:(m[4]||'')+String(m[5]||0).padStart(6,'0'),type:tipos[m[6].toLowerCase()]};
  }
  async function listar(forcar){
    if(!forcar&&ultimoIndice&&Date.now()-ultima<45000)return ultimoIndice;
    if(Date.now()<proibidoAte)throw new Error('O GitHub atingiu o limite de consultas. Tenta novamente mais tarde ou importa as vozes localmente.');
    const r=await fetch(api,{...opcoes,cache:'no-store',signal:AbortSignal.timeout(20000)});
    if(!r.ok){
      if(r.status===403||r.status===429)proibidoAte=Date.now()+180000;
      throw new Error('Não foi possível consultar a pasta do GitHub. Podes continuar a gravar e voltar a atualizar mais tarde.');
    }
    const items=await r.json();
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
  return {listar,ler,MAX};
})();
