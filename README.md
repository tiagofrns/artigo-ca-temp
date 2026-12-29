# Ensaio e gravação da apresentação sobre CBDC

[Abrir o estúdio](https://tiagofrns.github.io/artigo-ca-temp/)

| Orador | 18 minutos | 20 minutos |
| --- | --- | --- |
| Tiago Fernandes | [00:00 a 06:00](https://tiagofrns.github.io/artigo-ca-temp/#tiago-18) | [00:00 a 06:40](https://tiagofrns.github.io/artigo-ca-temp/#tiago-20) |
| Rhyan Jackson | [06:00 a 12:00](https://tiagofrns.github.io/artigo-ca-temp/#rhyan-18) | [06:40 a 13:20](https://tiagofrns.github.io/artigo-ca-temp/#rhyan-20) |
| Pedro Marques | [12:00 a 18:00](https://tiagofrns.github.io/artigo-ca-temp/#pedro-18) | [13:20 a 20:00](https://tiagofrns.github.io/artigo-ca-temp/#pedro-20) |

## Gravar em computadores diferentes

1. Escolham todos a mesma duração. Cada pessoa abre a sua ligação e clica em **Gravar a minha parte**. Permite o acesso ao microfone e aguarda três segundos.
2. Ouve a gravação. Para a partilhares, seleciona **Publicar voz**, descarrega o ficheiro com o nome proposto e envia-o para [audios](audios) na página de envio do GitHub. Confirma **Commit changes** no ramo `main` com a tua conta de colaborador.
3. A página consulta a pasta pública ao abrir e periodicamente. Para procurar novas versões, clica em **Atualizar vozes**. Uma gravação local tem prioridade até escolheres outra versão.
4. Com as três vozes selecionadas, clica em **Montar vídeo final** e guarda o MP4. Confirma o som e as passagens de palavra antes da entrega.

A gravação e a montagem decorrem no navegador. Apenas os áudios que forem enviados para o repositório se tornam públicos e permanecem no histórico do Git. Podem também usar a importação individual ou por pasta sem publicar as vozes.

## Artigo

David Chaum, Christian Grothoff e Thomas Moser (2021). *How to Issue a Central Bank Digital Currency*. SNB Working Papers 3/2021.

## Implementação

O GitHub Pages serve os ficheiros estáticos de `gh-pages`. O estúdio lê os áudios de `main/audios` pela API pública do GitHub. Para testar localmente, sirvam a raiz por HTTP em localhost ou por HTTPS. É necessária permissão do navegador para o microfone.

O diretório `motor` contém o módulo de exportação [@ffmpeg/core 0.12.10](https://registry.npmjs.org/@ffmpeg/core/-/core-0.12.10.tgz) de Jerome Wu e colaboradores, sob [GPL-2.0-or-later](motor/GPL-2.txt). O ficheiro ffmpeg.bin contém o binário WebAssembly comprimido com gzip. [Código e compilação do projeto de origem](https://github.com/ffmpegwasm/ffmpeg.wasm).
