# Ensaio e gravação da apresentação sobre CBDC

[Estúdio de gravação](https://tiagofrns.github.io/artigo-ca-temp/) · [Vídeo de 18 minutos](video/CBDC-18-min.mp4)

| Orador | Tempo no vídeo | Ensaio |
| --- | --- | --- |
| Tiago Fernandes | 00:00 a 06:00 | [Abrir a primeira parte](https://tiagofrns.github.io/artigo-ca-temp/#tiago-18) |
| Rhyan Jackson | 06:00 a 12:00 | [Abrir a segunda parte](https://tiagofrns.github.io/artigo-ca-temp/#rhyan-18) |
| Pedro Marques | 12:00 a 18:00 | [Abrir a terceira parte](https://tiagofrns.github.io/artigo-ca-temp/#pedro-18) |

O Tiago tem 12 slides e 51 falas. Os tempos variam com a explicação. O exemplo dos bancos ocupa o slide 4, de 01:19 a 02:09. O Rhyan e o Pedro têm 20 slides de 18 segundos cada, com duas falas de 9 segundos por slide

## Como gravar

1. Abre a tua ligação individual. Os links da tabela são para ensaiar e não dão acesso aos vídeos do grupo
2. Mantém **Gravar com câmara** selecionado. Usa **Testar câmara** para te enquadrares antes de carregar em **Gravar a minha parte**. Permite o acesso à câmara e ao microfone. Tens três segundos para te enquadrares no círculo
3. A imagem aparece no canto inferior direito do leitor assim que terminares. Usa **Reproduzir** para rever a gravação com os diapositivos e escolhe **Publicar para o grupo**. Confirma em **Partilhar com o grupo**. O vídeo e a voz ficam juntos no armazenamento privado do serviço, fora do GitHub
4. As gravações dos outros aparecem automaticamente. Para as consultar de imediato, escolhe **Atualizar gravações**. Se houver várias versões, seleciona uma junto ao leitor. Para retirar uma versão tua, seleciona a cópia do grupo e usa **Apagar do grupo**
5. Com as três gravações selecionadas, escolhe **Montar vídeo final**. Mantém o separador aberto até aparecer **Descarregar MP4**. O círculo no canto inferior direito acompanha a pessoa que fala e muda aos 6 e aos 12 minutos

A fala atual aparece sempre centrada no topo do ecrã, junto à câmara, com a barra de progresso da fala (o que falta até terminar) logo acima e a fala seguinte logo abaixo, para manteres o olhar perto da objetiva tanto no ensaio como durante a gravação.

Para gravares aos poucos, marca **Gravar cada slide separadamente** antes de carregar em **Gravar a partir deste slide**. A gravação continua automaticamente pelos slides seguintes, sem nova contagem; cada slide fica guardado à parte neste navegador. Podes usar **Parar no fim do slide** para acabares no slide atual, **Terminar** para parares de imediato, ou repetir só os slides que quiseres. Os botões numerados na secção **Gravações** permitem saltar entre slides e os slides em falta ficam em silêncio na montagem final. Para **Descarregar** ou **Publicar** uma parte gravada por slides, grava todos os slides com câmara (ou todos só com voz); o estúdio junta-os automaticamente num único ficheiro

Se desmarcares a câmara, podes gravar só a voz. A opção **Publicar voz** continua a enviar esse áudio para o [repositório público](audios), onde qualquer pessoa o pode ouvir e descarregar. Para uma montagem sem envios, usa **Importar pasta** com as três gravações

Guarda a tua ligação individual em privado. Qualquer pessoa com uma das três ligações pode ver e descarregar as gravações do grupo. Se recarregares a página, volta a abrir a tua ligação no mesmo navegador. O botão **Copiar ligação de ensaio** partilha apenas a posição no vídeo

## Artigo

David Chaum, Christian Grothoff e Thomas Moser (2021) ·
*How to Issue a Central Bank Digital Currency* ·
SNB Working Papers 3/2021

## Ficheiros do projeto

O GitHub Pages serve os ficheiros de `gh-pages` e o serviço consulta a pasta pública `main/audios` com acesso de leitura. O estúdio descarrega os áudios diretamente do GitHub. Se o serviço não responder, o estúdio tenta consultar a pasta através da API pública

O diretório `motor` contém o módulo de exportação [@ffmpeg/core 0.12.10](https://registry.npmjs.org/@ffmpeg/core/-/core-0.12.10.tgz) de Jerome Wu e colaboradores, sob [GPL-2.0-or-later](motor/GPL-2.txt). O ficheiro ffmpeg.bin contém o binário WebAssembly comprimido com gzip. [Código e compilação do projeto de origem](https://github.com/ffmpegwasm/ffmpeg.wasm)
