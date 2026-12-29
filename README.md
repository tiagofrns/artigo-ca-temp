# Ensaio e gravação da apresentação sobre CBDC

[Estúdio de gravação](https://tiagofrns.github.io/artigo-ca-temp/) · [Vídeo de 18 minutos](video/CBDC-18-min.mp4)

| Orador | Tempo no vídeo | Ensaio |
| --- | --- | --- |
| Tiago Fernandes | 00:00 a 06:00 | [Abrir a primeira parte](https://tiagofrns.github.io/artigo-ca-temp/#tiago-18) |
| Rhyan Jackson | 06:00 a 12:00 | [Abrir a segunda parte](https://tiagofrns.github.io/artigo-ca-temp/#rhyan-18) |
| Pedro Marques | 12:00 a 18:00 | [Abrir a terceira parte](https://tiagofrns.github.io/artigo-ca-temp/#pedro-18) |

## Como gravar

1. Abre a ligação individual que o Tiago te enviou. Os links da tabela servem para ensaiar. Só a ligação individual te permite publicar sem conta GitHub
2. Clica em **Gravar a minha parte**, permite o acesso ao microfone e espera três segundos
3. Ouve a gravação. Se quiseres partilhá-la, escolhe **Publicar voz** e confirma em **Publicar diretamente**. O áudio segue para [audios](audios)
4. As vozes aparecem automaticamente. Para consultar a pasta de imediato, clica em **Atualizar vozes**. Se houver várias versões, escolhe uma junto ao leitor
5. Com as três vozes selecionadas, clica em **Montar vídeo final** e depois em **Descarregar MP4**. Confirma o som nas passagens de palavra aos 6 e aos 12 minutos

Qualquer pessoa pode ouvir as vozes publicadas e podem ficar cópias no histórico do GitHub. Para montar o vídeo sem publicar a voz de ninguém, usa **Importar pasta** com os três ficheiros de áudio

Guarda a tua ligação individual. Se recarregares a página, volta a abrir essa ligação no mesmo navegador para publicar a gravação local. O botão **Copiar ligação de ensaio** partilha apenas a posição no vídeo

## Artigo

David Chaum, Christian Grothoff e Thomas Moser (2021) ·
*How to Issue a Central Bank Digital Currency* ·
SNB Working Papers 3/2021

## Ficheiros do projeto

O GitHub Pages serve os ficheiros de `gh-pages` e o serviço consulta a pasta pública `main/audios` com acesso de leitura. O estúdio descarrega os áudios diretamente do GitHub. Se o serviço não responder, o estúdio tenta consultar a pasta através da API pública

O diretório `motor` contém o módulo de exportação [@ffmpeg/core 0.12.10](https://registry.npmjs.org/@ffmpeg/core/-/core-0.12.10.tgz) de Jerome Wu e colaboradores, sob [GPL-2.0-or-later](motor/GPL-2.txt). O ficheiro ffmpeg.bin contém o binário WebAssembly comprimido com gzip. [Código e compilação do projeto de origem](https://github.com/ffmpegwasm/ffmpeg.wasm)
