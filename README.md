# Ensaio e gravação da apresentação sobre CBDC

[Abrir o estúdio](https://tiagofrns.github.io/artigo-ca-temp/)

1. Escolham todos o mesmo ritmo. O vídeo dura 20 ou 18 minutos.
2. Escolhe o teu nome e clica em **Gravar a minha parte**. Permite o acesso ao microfone e espera pela contagem de três segundos.
3. Ouve a tua gravação e seleciona **Descarregar voz**. Mantém o nome do ficheiro.
4. Juntem as gravações numa pasta no computador da pessoa que faz a montagem. Usem **Importar pasta** e depois **Montar vídeo final**. Também podem importar cada voz em separado.
5. Descarreguem o MP4 e confirmem o som e as passagens de palavra antes da entrega.

A página é pública. A gravação e a montagem decorrem no navegador. A página não envia as vozes ao GitHub nem sincroniza gravações entre dispositivos. Guardem uma cópia dos áudios fora do navegador.

## Fonte

David Chaum, Christian Grothoff e Thomas Moser (2021). *How to Issue a Central Bank Digital Currency*. SNB Working Papers 3/2021.

## Utilização local

Sirvam a raiz do projeto por HTTP em localhost ou por HTTPS. O microfone precisa de autorização do navegador. Não são necessárias chaves de acesso, um servidor de gravações ou uma conta de utilizador.

O diretório `motor` contém o módulo de exportação [@ffmpeg/core 0.12.10](https://registry.npmjs.org/@ffmpeg/core/-/core-0.12.10.tgz) de Jerome Wu e colaboradores, sob [GPL-2.0-or-later](motor/GPL-2.txt). O ficheiro ffmpeg.bin contém o binário WebAssembly comprimido com gzip. [Código e compilação do projeto de origem](https://github.com/ffmpegwasm/ffmpeg.wasm).
