# Laboratório Cidade BR

Na raiz do repositório, com Node.js 22.8 ou superior, execute `npm ci` e depois `npm start`. Abra [o laboratório](http://127.0.0.1:4185/) em um navegador com WebGL 2. As dependências e os modelos são servidos localmente.

Arraste para girar e use a roda ou o gesto de pinça para aproximar. Cada peça é enquadrada separadamente. Para comparar dimensões, use os GLBs na escala original. O link guarda modelo, estilo, posição da divisão, hora, chuva e pausa. Quem abrir o link precisa ter acesso ao mesmo servidor.

## Animações

Execute `node tools/animate.js` na raiz depois de gerar os modelos no Blender. O script lê o catálogo, preserva os originais e grava em `animated/` as variantes com o clipe **Ciclo**. Ative a repetição na sua engine. Os pivôs pas_ giram no eixo Z local e os gira_ no Y local. As velocidades são ilustrativas. A chuva e a iluminação pertencem apenas ao laboratório.

## Estilos e movimentos

Marque **Comparar** para colocar o low poly à esquerda e a variante à direita. Mova a barra horizontal para examinar a mesma peça sob a mesma câmera e luz. No catálogo, filtre o movimento para encontrar portas, cancelas ou outros mecanismos.

Use o seletor de estilo no catálogo ou no montador. O link guarda o estilo escolhido. O bairro exportado é uma cena estática no estilo ativo.

| Estilo | Arquivos | Acabamento |
| --- | --- | --- |
| Low poly | models/ | 207 originais preservados |
| Detalhado | variants/detail/ | 207 versões com bordas chanfradas, curvas mais suaves e detalhes como caixilhos e aros |
| Realista (PBR) | variants/pbr/ | 207 versões estilizadas com UVs, texturas procedurais embutidas, rugosidade e metalicidade por material |

As versões PBR ainda têm a silhueta de uma maquete. Os mapas de cor e de normais dão variação de tom e relevo às superfícies. O nível de detalhe varia conforme a peça. Os limites de 1.500 triângulos e 150 KB são dos originais.

A opção **Só animados** reúne 173 modelos com clipes nos três estilos. O [índice](../variants/index.json) identifica movimentos, número de triângulos e tamanho de cada arquivo. O catálogo usa [variants/motion/](../variants/motion/) para o low poly animado. Os 19 clipes mecânicos anteriores continuam em [animated/](../animated/) para manter os links antigos.

### Ver de perto

Os botões abaixo do modelo aproximam a câmera da peça escolhida. Clique em **Esteiras** novamente para alternar entre as quatro correias da pedreira ou as duas da usina de cana. **Recentrar** volta ao enquadramento geral. O link compartilhado guarda o detalhe selecionado.

- As dez esteiras transportam material na pedreira, na cooperativa de reciclagem, no ecoparque e nas usinas de cana, carvão e biomassa. As cargas fazem um ciclo ilustrativo. A torre de celular tem uma calha fixa de cabos.
- A prefeitura, a escola e o hotel têm cinco bandeiras ao todo. O tecido usa oito formas de onda interpoladas por pesos de morph targets. No estilo PBR, os mapas de cor e de normais representam a trama.
- Selecione **Água em movimento** e use **Ver de perto** para observar as ondas em 44 modelos. Cada estilo contém 71 superfícies animadas. Os clipes dos GLBs individuais deformam a superfície com as bordas fixas. O ritmo varia entre piscinas, rios e quedas de água.
- No laboratório, os estilos Detalhado e Realista acrescentam ondulações de chuva, padrões de luz nas piscinas e espuma na queda da hidrelétrica. O Realista também reflete a cena em tempo real no nível principal da água. Esses efeitos de iluminação e espuma ficam no navegador.
- Há vento em 142 modelos. Árvores, palmeiras, arbustos, capins, mudas e flores usam pivôs na base e fases diferentes conforme a posição. Os grupos se sobrepõem aos de outros movimentos.
- O catálogo também inclui rodas, embarcações, boias, ondas, persianas, portas automáticas, cancelas, rotores e balanços de parquinho. Os semáforos e a iluminação das janelas são efeitos do navegador.

Para regenerar tudo, na raiz, depois de instalar as dependências, use Blender 4.5 e Node.js 22.8 ou superior.

```sh
node tools/animate.js
blender -b --factory-startup --python-exit-code 1 --python src/variantes.py
node tools/variants.js
npm test
```

Para reconstruir uma peça, acrescente `-- veiculos/taxi` à linha do Blender e repita o processamento com Node. O processamento final exige uma árvore de variantes completa. Ao alterar texturas ou curvas, regenere primeiro os GLBs afetados no Blender.

## Testes

- `npm test` carrega os GLBs, confere miniaturas, triângulos, tamanho, pivôs e continuidade dos ciclos.
- `npx playwright install chromium` instala o navegador para `npm run test:browser`. Também é possível indicar um executável Chromium em CHROME_PATH.

## Montar cidade

Abra o [montador local](http://127.0.0.1:4185/lab/cidade.html). Busque uma das 207 peças por nome ou categoria. Escolha **Vista superior** e **Grade** para posicionar com precisão. A seleção acompanha o chão. Os ícones da barra ativam as ferramentas. Passe o mouse sobre um ícone para ler seu nome.

- Arraste com o botão esquerdo para pintar, sobrepor, remover ou plantar em vários lotes. A prévia destaca a seleção. Solte para aplicar tudo em uma operação. Esc cancela o gesto.
- Clique com o botão direito sobre um lote ou mantenha o dedo pressionado na tela para abrir as opções. Escolha a camada para copiar, girar, substituir, remover ou aplicar os valores de escala e posição do painel. **Limpar lote** apaga todas as camadas.
- Para mover a câmera, escolha **Orbitar câmera** ou segure Alt enquanto arrasta. Use a roda para aproximar ou faça pinça no modo de câmera.

- **Modelos de bairro** oferece terreno vazio, circuito e bairro original. Desmarque **Proteger circuito** para editar os 63 lotes. Alterar a base do circuito suspende trânsito, pedestres e passeio até restaurá-la. Vias personalizadas são visuais.
- **Linha**, **Retângulo** e **Traçar rua** aceitam arraste ou dois cliques. A linha percorre X e depois Z. A rua ajusta pontas, curvas e cruzamentos de asfalto vizinhos. Esc cancela o início do traçado.
- **Colocar peça** substitui o lote inteiro. **Sobrepor peça** permite até seis camadas, contando a base. **Copiar peça** recupera os ajustes da camada superior. **Remover camada** retira a última peça e deixa grama ao remover a base.
- Em **Ajustar peça e pincel**, configure escala e deslocamento nos eixos X e Z em centésimos de unidade. Um lote mede duas unidades. Peças grandes são reduzidas para caber antes do ajuste. Não há prevenção de sobreposições. Use **Girar** ou R antes de colocar.
- **Bosque** distribui espécies em lotes de grama livres, com variação de tamanho, posição e orientação. O raio define o alcance em lotes e a densidade controla a probabilidade de preencher cada vizinho.
- **Desfazer** e **Refazer** atuam por operação, inclusive para áreas e modelos completos. O histórico guarda até 100 operações nesta sessão.
- Em **Passear**, a câmera segue a calçada externa. Arraste para olhar ao redor. **Pausar** para a câmera, enquanto a simulação continua.
- Trânsito e pedestres podem ser ocultados separadamente. **Ciclo** percorre 24 horas em um minuto. Ajustar a hora manualmente interrompe o ciclo.
- A composição fica salva no navegador e endereço atuais. **Copiar bairro** gera um link com as peças e orientações. O destinatário precisa de acesso ao servidor. Para outro computador com o kit, copie o trecho iniciado em #v1= ou #v2= para o fim do endereço do montador local. Uma cópia aberta pelo link só substitui o bairro local mediante confirmação em **Salvar cópia local**.
- **Baixar GLB** exporta os 63 lotes com as camadas e escalas aplicadas. Veículos em circulação, pedestres, câmera e luzes da simulação ficam de fora.

## Ambiente e fotografia com ray tracing

[Abrir com o modo ativado](https://kayquer.github.io/kit-cidade-lowpoly/lab/cidade.html?estilo=pbr&rt=1&vista=rua&clima=chuva) · [Testar localmente](http://127.0.0.1:4185/lab/cidade.html?estilo=pbr&rt=1&vista=rua&clima=chuva)

O botão **Ray tracing** ativa ou desativa o painel no montador. A opção funciona nos três estilos e fica desligada por padrão. Use **Ambiente e foto** para reabrir o painel recolhido.

1. Ajuste chuva, umidade, quantidade e extensão das poças. A intensidade máxima molha o piso em cerca de dez segundos de simulação. Pós-chuva começa com o piso molhado e seca em 16 segundos. O controle de umidade seleciona o modo manual.
2. Regule a rugosidade geral ou por material. Clique com o botão direito em um lote e selecione a camada para mudar o acabamento. O link do bairro e o histórico preservam esses acabamentos. Eles aparecem quando o modo está ativo. Estilo, rua e chuva podem ser definidos pelo endereço. Os demais ajustes de ambiente são temporários.
3. Escolha a vista aérea, da rua, livre ou cinematográfica. Na câmera livre, arraste para olhar, use WASD para mover e Q/E para descer ou subir. H alterna a interface. **Passear** continua disponível no circuito original.
4. Escolha uma resolução entre 25% e 100% da resolução do editor. Em **Reflexos**, selecione **Ray tracing na foto** e clique em **Renderizar foto**. Confira o resultado e clique em **Baixar PNG**. O GLB continua sendo uma exportação estática, sem os efeitos de iluminação do navegador.

A prévia animada usa reflexos aproximados e mantém o espelho planar da água em PBR. A foto híbrida preserva a imagem primária rasterizada com as texturas e sombras do editor. Um índice espacial (BVH) é criado no instante da captura, incluindo veículos visíveis e superfícies deformadas. O shader traça uma reflexão nos materiais brilhantes. Os objetos refletidos usam cor, emissão e iluminação simplificadas. A captura limita a cena a 650 mil triângulos e o trabalho de busca por raio a 1.400 nós. Se a cena exceder o limite, reduza o detalhe ou escolha reflexos econômicos. O tempo de captura depende da GPU.

A chuva, os materiais e o cálculo da película de óleo foram adaptados de [Cidade BR · Depois da chuva](https://github.com/kayquer/cidade-br-raytracing) (CC0). Execute `npm run test:studio` com o Chromium configurado em CHROME_PATH para testar a foto e os controles.

## Versão pública

O [laboratório online](https://kayquer.github.io/kit-cidade-lowpoly/) usa a branch gh-pages. Após instalar as dependências, execute `node tools/pages.js` para gerar os arquivos estáticos em `dist/` para o caminho `/kit-cidade-lowpoly/`. A publicação é manual, separada da branch main.

## Pacotes por estilo

Execute `py -3 tools/pacotes.py` no Windows ou `python3 tools/pacotes.py` em Linux e macOS. Os três arquivos ZIP em `packs/` contêm a licença CC0, um catálogo com hashes SHA-256 e 207 GLBs por estilo. Cada pacote inclui a versão com clipe dos 173 modelos animados. O pacote low poly mantém os demais originais. Os arquivos ZIP são gerados localmente e ficam fora do Git.
