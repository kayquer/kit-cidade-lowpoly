# Laboratório Cidade BR

Na raiz do repositório, com Node.js 22.8 ou superior, execute `npm ci` e depois `npm start`. Abra [o laboratório](http://127.0.0.1:4185/) em um navegador com WebGL 2. As dependências e os modelos são servidos localmente.

Arraste para girar e use a roda ou o gesto de pinça para aproximar. Cada peça é enquadrada separadamente. Para comparar dimensões, use os GLBs na escala original. O link guarda modelo, hora, chuva e pausa. Quem abrir o link precisa ter acesso ao mesmo servidor.

## Animações

Execute `node tools/animate.js` na raiz depois de gerar os modelos no Blender. O script lê o catálogo, preserva os originais e grava em `animated/` as variantes com o clipe **Ciclo**. Ative a repetição na sua engine. Os pivôs pas_ giram no eixo Z local e os gira_ no Y local. As velocidades são ilustrativas. A chuva e a iluminação pertencem apenas ao laboratório.

## Testes

- `npm test` carrega os GLBs, confere miniaturas, triângulos, tamanho, pivôs e continuidade dos ciclos.
- `npx playwright install chromium` instala o navegador para `npm run test:browser`. Também é possível indicar um executável Chromium em CHROME_PATH.

## Montar cidade

Abra o [montador online](https://kayquer.github.io/kit-cidade-lowpoly/lab/cidade.html). A grade tem 9 × 7 lotes. A via circular reserva 20 deles para o trânsito. Nos outros 43, escolha uma das 20 peças, use **Girar** para orientar a próxima peça e clique no lote. Use **Grama** para apagar e **Desfazer** para voltar uma edição. Ruas adicionadas são decorativas e precisam ser alinhadas manualmente.

- Arraste para orbitar e use a roda para aproximar. Em **Passear**, a câmera segue a calçada externa. Arraste para olhar ao redor. **Pausar** para a câmera, enquanto a simulação continua.
- Trânsito e pedestres podem ser ocultados separadamente. **Ciclo** percorre 24 horas em um minuto. Ajustar a hora manualmente interrompe o ciclo.
- A composição fica salva no navegador e endereço atuais. **Copiar bairro** gera um link com as peças e orientações. O destinatário precisa de acesso ao servidor. Para outro computador com o kit, copie o trecho iniciado em #v1= para o fim do endereço do montador local. Uma cópia aberta pelo link só substitui o bairro local mediante confirmação em **Salvar cópia local**.
- **Baixar GLB** exporta os 63 lotes na escala do kit. Veículos, pedestres, câmera e luzes da simulação ficam de fora.

## Versão pública

O [laboratório online](https://kayquer.github.io/kit-cidade-lowpoly/) usa a branch gh-pages. Após instalar as dependências, execute `node tools/pages.js` para gerar os arquivos estáticos em `dist/` para o caminho `/kit-cidade-lowpoly/`. A publicação é manual, separada da branch main.
