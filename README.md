# Ensaio e gravação da apresentação sobre CBDC

[Estúdio de gravação](https://tiagofrns.github.io/artigo-ca-temp/) · [Vídeo de 18 minutos](video/CBDC-18-min.mp4)

| Orador | Tempo no vídeo | Ensaio |
| --- | --- | --- |
| Tiago Fernandes | 00:00 a 06:00 | [Abrir a primeira parte](https://tiagofrns.github.io/artigo-ca-temp/#tiago-18) |
| Rhyan Jackson | 06:00 a 12:00 | [Abrir a segunda parte](https://tiagofrns.github.io/artigo-ca-temp/#rhyan-18) |
| Pedro Marques | 12:00 a 18:00 | [Abrir a terceira parte](https://tiagofrns.github.io/artigo-ca-temp/#pedro-18) |

## Como gravar

1. Abre a tua parte e clica em **Gravar a minha parte**. Permite o acesso ao microfone e aguarda três segundos
2. Ouve os seis minutos da tua gravação. Para a partilhares, clica em **Publicar voz**, guarda o ficheiro com o nome sugerido e envia-o para a pasta [audios](audios) no GitHub
3. Clica em **Atualizar vozes** para procurar as gravações do grupo. Se houver várias versões, escolhe a que queres usar em cada linha
4. Com as três vozes selecionadas, clica em **Montar vídeo final** e depois em **Descarregar MP4**. Confirma o som nas passagens de palavra aos 6 e aos 12 minutos

Qualquer pessoa pode ouvir as vozes publicadas no GitHub e podem ficar cópias no histórico do repositório. Para montar o vídeo sem publicar a voz de ninguém, usa **Importar pasta** com os três ficheiros de áudio

## Artigo

David Chaum, Christian Grothoff e Thomas Moser (2021) ·
*How to Issue a Central Bank Digital Currency* ·
SNB Working Papers 3/2021

## Ficheiros do projeto

O GitHub Pages serve os ficheiros de `gh-pages` e o estúdio procura as gravações em `main/audios` através da API pública do GitHub

O diretório `motor` contém o módulo de exportação [@ffmpeg/core 0.12.10](https://registry.npmjs.org/@ffmpeg/core/-/core-0.12.10.tgz) de Jerome Wu e colaboradores, sob [GPL-2.0-or-later](motor/GPL-2.txt). O ficheiro ffmpeg.bin contém o binário WebAssembly comprimido com gzip. [Código e compilação do projeto de origem](https://github.com/ffmpegwasm/ffmpeg.wasm)
