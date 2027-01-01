# Terra Rasgada

[![Terra Rasgada: o Centro de Sorocaba em um jogo de mundo aberto](public/banner.jpg)](https://terra-rasgada.vercel.app)

**[Jogue agora no navegador](https://terra-rasgada.vercel.app)**, de graça, sem instalar nada e sem criar conta, no computador ou no celular.

Terra Rasgada é um jogo 3D de mundo aberto que se passa no Centro de Sorocaba, SP. Você percorre as ruas reais da cidade, a pé, de bicicleta ou de carro, sozinho ou com outras pessoas: toma um café no bar da esquina, puxa uma roda de samba na praça, faz entregas e dá carona. "Terra rasgada" é o significado de Sorocaba em tupi.

O jogo está em versão beta. O mapa tem 0,2 km²: a Praça Frei Baraúna e os quarteirões em volta, o Largo de São Bento e a Rua de São Bento até a Praça Coronel Fernando Prestes. Ele é pequeno de propósito, para ganhar detalhe antes de crescer. Há pedestres e um ônibus controlados pelo jogo, mas ainda não há trânsito de carros.

![Vista do alto da Praça Frei Baraúna, com o obelisco e o Fórum Velho ao fundo](docs/screenshots/praca-frei-barauna.jpg)

## Conteúdo

- **O jogo:** [recursos](#recursos) · [lugares](#lugares) · [controles](#controles) · [jogar com outras pessoas](#jogar-com-outras-pessoas)
- **O projeto:** [como rodar](#como-rodar) · [como funciona](#como-funciona) · [como gerar o mapa](#como-gerar-o-mapa) · [o que é real e o que é estimado](#o-que-é-real-e-o-que-é-estimado) · [desempenho](#desempenho) · [organização](#organização) · [créditos](#créditos-e-licença-dos-dados)

## Recursos

- **Cidade real:** ruas, relevo e contornos de prédios vêm de dados abertos, e os lugares marcantes foram modelados à mão.
- **A pé ou de carro:** nove modelos, com freio de mão, buzina, faróis e velocímetro.
- **De bicicleta:** de graça em seis pontos, com entregas que rendem mais na chuva.
- **Vida na praça:** sentar, comer, beber, tocar numa roda de samba, dançar, tirar fotos e fazer entregas.
- **Desafios e jogos:** sinuca, dominó, corridas, pega-pega, esconde-esconde, ritmo, fotos, azulejos e um tesouro por dia.
- **Cidade com gente:** pedestres, pombos, ônibus, feira de manhã, samba à tarde, bloco e bar cheio à noite.
- **Multiplayer:** até 32 pessoas na mesma sala, com conversa em balões e carona em todos os bancos.
- **Chuva:** poças, guarda-chuvas, trovões e rua escorregadia, na mesma hora para todos.
- **Manhã, tarde e noite:** a luz muda, e os postes, as janelas e os faróis se acendem.
- **Personagem e garagem:** corpo, rosto, 18 cabelos, roupas, acessórios, pintura, adesivos, rodas e mais.
- **Celular:** controles na tela, em modo paisagem.
- **Minimapa e mapa do Centro**, com os nomes das ruas e dos lugares.
- **Sons criados na hora**, do motor aos pássaros, e de cada lugar: o sino da Catedral nas horas cheias do dia, a conversa do bar e os pregões da feira. Os instrumentos da roda de samba vêm de gravações.

### Dirigir

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dirigir.jpg" alt="Carro esportivo vermelho na Rua Cesário Mota, à tarde" /><br /><sub>Rua Cesário Mota, à tarde</sub></td>
    <td width="50%"><img src="docs/screenshots/dirigir-a-noite.jpg" alt="Carro na mesma rua à noite, com os faróis acesos e o bar iluminado" /><br /><sub>A mesma rua, à noite</sub></td>
  </tr>
</table>

O dia passa durante o jogo: manhã, tarde e noite duram dez minutos cada. Todos na cidade veem a mesma hora, a do relógio do servidor. A duração fica em `src/core/dayCycle.ts`, e as cores de cada hora em `src/render/daylight.ts`.

### Chuva

De tempos em tempos chove por alguns minutos, na mesma hora para todos, pelo relógio do servidor. O chão molha e forma poças, os carros e as bicicletas freiam pior e os pombos somem. Parte dos pedestres abre o guarda-chuva e o resto corre. A Loja 24 horas e o quiosque da praça vendem guarda-chuvas. Debaixo de um telhado não chove. As regras ficam em `src/core/weather.ts`, e o desenho em `src/render/rain.ts`.

### Bicicleta

Há bicicletas de graça em seis pontos, marcados no mapa. E pega ou deixa a bicicleta, que fica onde você parar e aparece para os outros. Perto de um ponto, ela é devolvida.

Com T, na bicicleta, começa o turno de entregas: busque os pedidos em uma loja (de manhã, também na feira) e pare em três portas. Quem chega logo ganha gorjeta, cada rodada paga mais que a anterior, e na chuva o valor sobe 50%. As regras ficam em `src/play/courier.ts`, e os pontos em `src/world/bikes.ts`.

### O que fazer a pé

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/roda.jpg" alt="Sete pessoas em roda na praça, com violão, cavaquinho, pandeiro, surdo, tamborim, cuíca e agogô" /><br /><sub>Roda de samba na Praça Frei Baraúna</sub></td>
    <td width="50%"><img src="docs/screenshots/violao.jpg" alt="Personagem de vestido amarelo toca violão em um banco da praça" /><br /><sub>Violão, com sete acordes</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/bar.jpg" alt="Balcão do bar da esquina com a lista de preços" /><br /><sub>Bar da esquina</sub></td>
    <td width="50%"><img src="docs/screenshots/entregas.jpg" alt="Celular do personagem com três entregas para escolher" /><br /><sub>Entregas, pelo celular</sub></td>
  </tr>
</table>

- **Sentar** em cerca de 200 bancos e cadeiras, ou no chão, pelos gestos.
- **Comer e beber:** cinco lojas vendem café, caldo de cana, coxinha, picolé, flores e outras coisas. O bar da esquina também tem cerveja, copão, caipirinha e cachaça. O copo vazio vai para a lixeira.
- **Roda de samba:** aperte G e escolha entre violão, cavaquinho, pandeiro, surdo, tamborim, cuíca, agogô, timbal e atabaque. Os números tocam acordes ou batidas, e Q toca sozinho uma das músicas feitas para o jogo: três sambas, a marcha do bloco e, no violão e no cavaquinho, mais três. Perto de quem já toca, Q entra na mesma música.
- **Todos no mesmo ritmo:** pela rede viaja só o número da música, e cada jogo calcula as batidas pelo relógio do servidor. Por isso o atraso da conexão não atrapalha a roda. O que é tocado à mão chega com o atraso da rede. As músicas ficam em `shared/samba.ts`.
- **Celular do personagem:** câmera com selfie (a foto é baixada, e G faz dela um cartão-postal com moldura, que no celular pode ser compartilhado), entregas pagas, com gorjeta para quem chega no prazo, chamar o carro para a rua mais próxima e a lista de lugares a conhecer.
- **Gestos:** acenar, bater palmas, dançar, sambar, comemorar, fazer pose, apontar, mandar beijo e sentar no chão. Quem está perto acena de volta ou bate palmas. Na selfie, B muda a pose.

O dinheiro, os lugares e as entregas ficam guardados só neste navegador. Em **Guardar progresso**, no menu, há um código para copiar e colar em outro aparelho. Ele leva tudo menos as fotos do álbum, e fica em `src/core/recovery.ts`. As lojas, as portas de entrega e os lugares para sentar ficam em `src/world/spots.ts`, e as regras em `src/core/activities.ts`.

### Desafios, jogos e trabalho

Quase tudo começa no celular do personagem (T), em **Desafios** e **Jogar com a cidade**.

- **Chapéu na roda:** tocar uma música sozinho (Q) rende gorjetas. Mais gente ouvindo e mais instrumentos diferentes na mesma música aumentam o valor. Cada lugar tem um limite por parte do dia.
- **Desafio de ritmo:** com um instrumento na mão, F mostra as notas que vêm chegando. Aperte o número na hora certa.
- **Contra o relógio:** três percursos de carro e três a pé, com medalhas e recorde pessoal.
- **Fotos:** dez pedidos, como a Catedral à noite. As fotos aceitas vão para o álbum.
- **Azulejos:** dez, espalhados pelo Centro, cada um com uma história de Sorocaba.
- **Tesouro do dia:** três pistas sobre lugares do mapa, iguais para todos, que mudam à meia-noite.
- **Sinuca:** bola 8 nas cinco mesas da garagem ao lado do bar, contra alguém ou contra o pessoal do bar.
- **Dominó:** sente-se a uma mesa de quatro cadeiras e aperte F. O pessoal do bar completa a mesa.
- **Corrida, pega-pega e esconde-esconde:** com quem estiver na cidade. A corrida também pode ser feita sozinho.
- **Táxi:** no seu carro, T começa e termina o turno.
- **Ônibus:** passa pela Rua Cesário Mota, pelo Largo e pela Rua de São Bento. A passagem custa R$ 5, e dá para descer em qualquer ponto.
- **Conversar:** E perto de um pedestre.

| Hora | O que acontece |
| --- | --- |
| Manhã | Feira na Praça Frei Baraúna, dos dois lados do caminho para o Fórum Velho |
| Tarde | Roda de samba no Largo de São Bento, e qualquer um pode entrar |
| Noite | Bloco do Largo até a Praça Frei Baraúna, e bar da esquina cheio |

**Bloco:** toda noite da cidade ele se junta no Largo de São Bento às 18h e vai pela rua até a Praça Frei Baraúna, com estandarte, bateria e confete. Ir junto a pé a maior parte do caminho rende um prêmio, maior para quem vai tocando. O trajeto sai do relógio do servidor (`src/world/bloco.ts`), e o ônibus espera a rua ficar livre.

**Seu próprio cortejo:** toque uma música com Q e ande. Os pedestres por perto vão atrás dançando, e voltam para o caminho deles quando você para de tocar. Sambar e dançar também funcionam andando.

O dinheiro compra comida e também alguns chapéus, roupas, peças do carro e instrumentos, uma vez só. Os preços ficam em `shared/prices.ts`. Quem já usava uma dessas opções continua com ela.

O servidor cuida das partidas (`shared/matches.ts`): guarda as pedras do dominó, calcula as tacadas e decide quem ganhou. Sem servidor, o próprio jogo faz isso. Pedestres, ônibus e eventos não gastam rede: cada jogo calcula onde estão pelo relógio do servidor (`src/world/cast.ts`, `busLine.ts` e `events.ts`). As atividades ficam em `src/play/`.

### Com outras pessoas

![Uma pessoa dirige a picape e outra vai de carona na caçamba, com balões de conversa](docs/screenshots/carona.jpg)

Todos se encontram na mesma cidade, conversam e pegam carona. Os detalhes estão em [Jogar com outras pessoas](#jogar-com-outras-pessoas).

### Personagem e garagem

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/personagem.jpg" alt="Menu de personagem, com miniaturas dos cortes de cabelo" /><br /><sub>Personagem</sub></td>
    <td width="50%"><img src="docs/screenshots/garagem.jpg" alt="Menu da garagem, com oito estilos de carro" /><br /><sub>Garagem</sub></td>
  </tr>
</table>

O menu, na tela inicial ou na pausa, tem duas entradas. Arraste a imagem para girar.

- **Personagem:** corpo feminino ou masculino, porte, altura, pele, olhos, expressão, maquiagem, barba, 18 cabelos, roupas, calçados, chapéus, óculos, brincos, colares e bolsas.
- **Garagem:** nove modelos, pintura, faixas e adesivos, rodas, vidros, bancos, aerofólio, o que vai no teto, luz embaixo do carro e buzina.

Cada opção aparece numa miniatura feita com os modelos do jogo. **Estilos** traz conjuntos prontos para começar, e **Sortear** escolhe tudo ao acaso. Quem entra pela primeira vez recebe um estilo ao acaso.

As opções e os estilos ficam em `shared/look.ts`. Opções novas entram sempre no fim de cada lista, porque as aparências salvas guardam só a posição. Depois de mudar as listas, aumente `PROTOCOL` em `shared/protocol.ts`.

### No celular

![Jogo na tela de um celular deitado, com direcional à esquerda e pedais à direita](docs/screenshots/celular.jpg)

Os controles mudam conforme a situação: a pé são ações, e no carro viram pedais. Veja [como jogar no celular](#controles-no-celular).

## Lugares

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/largo-de-sao-bento.jpg" alt="Largo de São Bento, com o mosteiro ao fundo" /><br /><sub>Largo de São Bento</sub></td>
    <td width="50%"><img src="docs/screenshots/catedral.jpg" alt="Catedral e a Praça Coronel Fernando Prestes" /><br /><sub>Catedral e Praça Cel. Fernando Prestes</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/forum-velho.jpg" alt="Fachada do Fórum Velho vista da praça" /><br /><sub>Fórum Velho</sub></td>
    <td width="50%"><img src="docs/screenshots/noite-do-alto.jpg" alt="Praça Frei Baraúna à noite, vista do alto" /><br /><sub>Praça Frei Baraúna, à noite</sub></td>
  </tr>
</table>

Também foram feitos à mão a Praça Carlos de Campos, o Edifício Antares, o quarteirão do bar da esquina e a loja de conveniência da Rua Cesário Mota. Conhecer cada um dos sete lugares marcados no mapa rende um dinheiro.

![Mapa do Centro, com os nomes das ruas e dos lugares](docs/screenshots/mapa.jpg)

## Controles

| Tecla | A pé | No carro |
| --- | --- | --- |
| Mouse | Olhar em volta | Olhar em volta |
| W A S D ou setas | Andar | Acelerar, frear, dar ré e virar |
| Shift | Correr | |
| Espaço | Pular e, na sinuca, segurar para a força e soltar | Freio de mão |
| E | Entrar no carro, pegar carona, sentar, comprar, entregar, conversar, pegar o ônibus, jogar sinuca | Sair, com o carro quase parado |
| T | Celular | Começar ou parar o turno de táxi |
| G | Pegar ou guardar um instrumento | |
| B | Gestos | |
| Q | Beber, comer ou, com um instrumento, entrar na roda e tocar sozinho | |
| X | Largar o que está na mão | |
| 1 a 9 | Escolher uma opção ou tocar um acorde ou uma batida (com Shift, dedilhado) | |
| F | Desafio de ritmo, com um instrumento, ou dominó, sentado a uma mesa | Trocar de lugar, na carona |
| H | | Buzina |
| / ou Enter | Conversar | Conversar |
| M | Mapa do Centro | Mapa do Centro |
| N | Ligar ou desligar o som | Ligar ou desligar o som |
| K | Mostrar ou esconder as teclas na tela | Mostrar ou esconder as teclas na tela |
| Tab | Ver quem está na cidade | Ver quem está na cidade |
| Esc | Pausar | Pausar |

Ficou preso? No menu do Esc, **Renascer** leva você, ou o carro que dirige, à rua mais próxima.

De bicicleta, W A S D pedala para onde a câmera olha, Shift acelera, Espaço freia, H toca a campainha, T começa ou para as entregas e E desce.

O volume, a velocidade do mouse, as teclas na tela, a conversa e os gráficos se ajustam em **Ajustes**, no menu.

### Gráficos

A qualidade vai de Baixa a Ultra e muda na hora, sem recarregar. Também dá para escolher cada parte:

| Opção | Baixa | Média | Alta | Ultra |
| --- | --- | --- | --- | --- |
| Resolução, em pixels por quadro | até 0,5 milhão | até 0,8 milhão | até 2 milhões | até 8 milhões |
| Sombras | desligadas | simples | nítidas | muito nítidas |
| Detalhes ao longe | até 50 m | até 110 m | até 110 m | até 220 m |

O computador começa em Alta, e o celular em Média. Por padrão, o jogo também baixa a resolução quando fica lento, o que se desliga ali mesmo. Os valores ficam em `GRAPHICS`, em `src/config/tuning.ts`.

Durante o jogo, a barra de baixo mostra só as teclas que servem para algo naquele momento. Andar, correr e pular saem dela depois de um pouco de uso, e K, apertado duas vezes, traz tudo de volta. O minimapa gira com a câmera e mostra o seu carro e as pessoas por perto. A pé, uma marca mostra onde o carro ficou e a que distância. O nome da praça aparece quando você chega a ela.

Os sons (motor, buzina, pneus, batidas, passos, portas, pássaros e vento) são criados pelo navegador na hora, sem arquivos de áudio. Os instrumentos usam gravações, em `public/sounds/`.

### Controles no celular

O jogo é jogado com o aparelho deitado. No Android, ele abre em tela cheia e vira sozinho ao tocar em **Jogar**. O iPhone não permite isso a um site: vire o aparelho e, para ter a tela cheia, use Compartilhar e **Adicionar à Tela de Início**.

- **Lado esquerdo:** arraste para andar ou virar o carro. Até a borda, corre.
- **Lado direito:** arraste para olhar em volta.
- **Botões:** são as mesmas ações da barra de teclas e mudam conforme a situação. No carro, viram pedais.

O celular começa com a qualidade Média e reduz mais a resolução se os quadros atrasarem. Os toques ficam em `src/controls/touch.ts`.

Opções na URL:

- `?debug` mostra FPS, draw calls, triângulos e colisores. A tecla C liga e desliga os colisores.
- `?hora=21.5` para o dia em uma hora, de 0 a 24.
- `?chuva=1` para chover sempre, e `?chuva=0` para nunca chover.
- `?livre` troca o jogo por uma câmera que voa: WASD para mover, Q e E para descer e subir, Shift para acelerar.

## Jogar com outras pessoas

O multiplayer precisa de um servidor pequeno, que vem no projeto. No `npm run dev` ele já está ligado: abra o jogo em duas janelas para ver.

Para jogar com quem está na mesma rede:

```bash
npm run build
npm start -- --host
```

O terminal mostra o endereço para os outros abrirem. O Windows pode pedir para liberar o Node.js no firewall. Sem `--host`, só o seu computador acessa. Para mudar a porta, use `--port 8081`.

- Cabem 32 pessoas. Cada uma vê o nome, a aparência e o carro das outras. A tecla Tab mostra quem está na cidade.
- **Conversa:** aperte / ou Enter, escreva e aperte Enter. A mensagem vai para todos, aparece no canto e num balão sobre a cabeça de quem falou. São até 120 letras, e o servidor segura quem manda muitas seguidas.
- **Carona:** perto do carro de outra pessoa, aperte E. Todos os lugares funcionam: a picape leva um passageiro na cabine e dois na caçamba, o conversível e o esportivo levam um, e os outros carros levam três. F troca de lugar. O servidor decide quem fica em cada banco.
- Ninguém bloqueia nem empurra ninguém: os jogadores e os carros dos outros são atravessáveis.
- Se o servidor cair, o jogo continua sozinho e tenta voltar. Quem perde a conexão por até 8 segundos volta para o mesmo lugar, inclusive no banco do carro.
- O nome e a aparência ficam salvos só no seu navegador. O servidor não guarda nada em disco e não tem contas nem senhas: qualquer pessoa com o endereço entra.
- O servidor confere o formato das mensagens e limita a quantidade, mas confia na posição que cada jogo informa. Para um jogo de competição, isso não bastaria.

### Na Vercel

O `vercel.json` publica o jogo e o servidor juntos: `api/multiplayer.ts` roda a mesma sala do `npm start` numa função com WebSocket. Para publicar, use `vercel deploy --prod`.

- Cada conexão dura no máximo 5 minutos na Vercel. O jogo abre outra aos 4 minutos, sem ninguém sair do lugar.
- A sala fica na memória de uma instância. Quando várias pessoas entram no mesmo instante, a Vercel abre várias instâncias, cada uma com a sua sala. Por isso o jogo procura as outras salas de tempos em tempos e muda para a mais cheia, até todos ficarem juntos. Quem está de carona, ou levando alguém, espera a viagem acabar. Para ter uma sala única desde o início seria preciso um serviço externo, como o Redis, ou um servidor sempre ligado.

### Em outra hospedagem

Para usar o jogo em uma hospedagem estática com o servidor em outro lugar, gere com o endereço dele: `MULTIPLAYER_URL=wss://exemplo.com/multiplayer npm run build`.

## Como rodar

Requer Node.js 22.18 ou mais novo e um navegador com WebGL 2, no computador ou no celular.

```bash
npm install
npm run dev
```

Abra o endereço que aparece no terminal e clique em **Jogar**. O mapa já vem no repositório.

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Gera a versão estática em `dist/` |
| `npm run preview` | Serve a versão de `dist/`, sem multiplayer |
| `npm start` | Serve a versão de `dist/` com multiplayer |
| `npm run typecheck` | Verifica os tipos |
| `npm test` | Roda os testes |

A pasta `dist/` funciona em qualquer hospedagem de arquivos estáticos, para jogar sozinho.

## Como funciona

```mermaid
flowchart LR
  subgraph antes [Antes do jogo, uma vez]
    dados[OpenStreetMap, Overture Maps, GHSL e SRTM] --> pipeline[tools/map]
    mao[Lugares e fichas feitos à mão] --> pipeline
    pipeline --> blocos[Blocos em public/map]
  end
  blocos --> jogo[Jogo no navegador: Three.js e Rapier]
  jogo <-->|WebSocket| sala[Servidor: sala na memória]
  sala <--> outros[Outros jogadores]
```

- **Tudo é geometria e cor gerada por código:** não há modelos 3D, texturas nem sons em arquivo.
- **A física roda em passo fixo** no navegador de cada pessoa, e o servidor repassa posições, conversa, gestos, acordes e batidas.
- **Os testes simulam o jogo no mapa real:** andam, dirigem, sentam, compram e entregam, e conferem erros do mapa, como muros abertos, canteiros afundados e objetos dentro de outros.

## Como gerar o mapa

O jogo não consulta nenhum serviço de mapas. Um pipeline separado baixa e converte os dados:

```bash
npm run map:fetch   # baixa para .cache/ o mapa (Overpass API), o relevo (OpenTopoData), os prédios (Overture Maps) e as alturas (GHSL)
npm run map:build   # converte para public/map/ e mostra um relatório
```

O `map:fetch` não baixa de novo se o cache existir. Para atualizar, use `npm run map:fetch -- --force`.

Para gerar o mapa só com os prédios que existem no OpenStreetMap, use `npm run map:build -- --only-osm`. Para usar também os do Overture, mas sem inventar nenhum, use `-- --no-fill`. Os testes esperam o mapa completo.

O resultado são 9 blocos de 250 m em JSON e um `manifest.json`. As coordenadas estão em metros, com origem na praça: X aponta para leste, Z para sul e Y é a elevação em relação à praça. O formato está descrito em `shared/mapFormat.ts`.

O limite do mapa segue as ruas externas, listadas em `OUTER_STREETS`, em `tools/map/config.ts`, e passa 30 m além delas, atrás das construções do outro lado. Para mudar a área, edite essa lista. Se ela passar de `MAP_BOUNDS`, aumente-o também e rode `npm run map:fetch -- --force`.

O relatório conta o que foi descartado e mostra a área construída de cada bloco.

### Fichas das construções

Para corrigir uma construção sem programar, rode `npm run dev` e abra `/fichas.html`. A página mostra o mapa com as construções numeradas por rua. Clique em uma, preencha o que souber (tipo, andares, cores, telhado, entrada, ramo e toldo) e salve. O que ficar vazio continua por conta do jogo. Também dá para marcar que não existe nada ali ou desenhar uma construção que falta. Depois, clique em "Atualizar o jogo", que roda o `map:build`.

As fichas ficam em `tools/map/facades.json`, e o formato está em `shared/facade.ts`. A página só funciona no servidor de desenvolvimento e no próprio computador. Lugares feitos à mão não usam ficha.

## O que é real e o que é estimado

- **Do OpenStreetMap:** traçado, nome e sentido das ruas, lado das calçadas quando há essa informação, contorno de 127 prédios, tipo de parte do comércio, semáforos, praças, áreas verdes e água.
- **Relevo:** vem do SRTM, com um ponto a cada 25 m, suavizado para apagar o efeito dos prédios sobre a medição do satélite. A diferença entre o ponto mais baixo e o mais alto dos blocos é de 44 m.
- **Lugares feitos à mão:** Largo de São Bento, Praça Frei Baraúna com o obelisco, Fórum Velho, Catedral, Praça Cel. Fernando Prestes, Biblioteca Infantil e o bar da esquina da Praça Frei Baraúna, com a floricultura e a garagem de sinuca. As formas e cores seguem fotos, mas as medidas são aproximadas. A posição de jardins, caminhos, palmeiras, bancos, bustos e pergolado também é aproximada. O interior da garagem de sinuca segue fotos de quem frequenta o lugar, com o número e a posição das mesas aproximados; o do bar segue só o que se vê da rua. Os letreiros não usam o nome real dos comércios. Nenhuma foto é usada no jogo. O Mercado Municipal, o relógio da Praça Nicolau Scarpa, o Palacete Scarpa e a Estação Ferroviária continuam no código, fora da área atual, e voltam quando o mapa crescer.
- **Praça Frei Baraúna:** é onde o jogo começa e o lugar mais detalhado. O eixo da Rua Cesário Mota ao Fórum, a entrada pela Rua Frei Baraúna, o obelisco, o mosaico do calçadão, a banca, o ponto de ônibus, o ponto de táxi e as fachadas em volta seguem fotos e imagens aéreas e de rua. A entrada do lado do bar e a posição de cada árvore, canteiro e banco são aproximados.
- **Quarteirão do bar:** os quatro lados seguem imagens aéreas e de rua: as lojas, o estacionamento com o mural das máquinas de costura, a loja de tecidos e o terreno gramado na Rua Cesário Mota; a casa antiga ao lado da igreja, os muros pintados e a casa amarela no Largo de São Bento; os muros com grafite da Rua Doutor Arthur Martins; e os portões e a grade da Praça Frei Baraúna. As medidas, os desenhos dos murais e dos grafites e a posição de cada árvore são aproximados.
- **Largo de São Bento:** o jardim elevado com mureta de pedra e escada, o ponto de táxi, o mosteiro em obras com tapumes, os murais e as fachadas do outro lado da rua seguem imagens de rua e aéreas. As medidas, os desenhos e a posição de cada árvore são aproximados, e os letreiros são genéricos.
- **Praça Carlos de Campos:** a praça no encontro com a Rua Cesário Mota, com a construção de azulejo vermelho, as vagas, os canteiros, o estacionamento da esquina com seus muros e as fachadas em volta, segue imagens de rua de 2024 e 2025. As medidas, a largura de cada fachada, a altura das torres e a posição de cada árvore são aproximadas, e os letreiros são genéricos.
- **Jardim do Fórum Velho:** os três caminhos, as laterais do prédio, as árvores grandes e os canteiros seguem imagens de rua de 2025, e o pátio de trás, a imagem aérea. As medidas e a posição das árvores menores são aproximadas. Nas imagens, parte do chão é de terra; aqui, é tudo grama.
- **Loja de conveniência:** a esquina das ruas Cesário Mota e José Antônio Ferreira Prestes segue imagens de rua de 2025 e a imagem aérea. As medidas são aproximadas, e o letreiro é genérico.
- **Edifício Antares:** na Rua Doutor Arthur Martins, 63. Os andares em degraus, a torre lisa e as antenas seguem fotos, e a posição, o número e a imagem aérea. As medidas são aproximadas.
- **Fichas:** as construções com ficha usam as respostas dadas em `/fichas.html`. A ficha diz de onde veio a informação.
- **Objetos de rua:** vagas pintadas, placas de estacionamento, postes com transformador e fios, orelhões, bueiros, lixeiras e sibipirunas são distribuídos por regras, não por levantamento. As regras de estacionamento de cada rua não são as reais.
- **Faixas de pedestre:** ficam em cada rua que sai de um cruzamento, no primeiro trecho reto de guia a guia. Só duas estão no OSM; as outras são plausíveis, não levantadas.
- **Estacionamentos da Rua Padre Luiz:** o contorno vem do OSM e da imagem aérea. As vagas pintadas e a entrada do que fica ao sul são aproximadas.
- **Largura das ruas:** quando o OSM não traz a medida, ela sai do número de faixas mais comum na rua (3,3 m cada) e de uma folga para estacionar, que cresce com a importância da via. Por isso uma rua principal, como a Cesário Mota, é mais larga que uma residencial. Os prédios reais limitam o alargamento, e as esquinas são arredondadas.
- **Do Overture Maps:** contorno de outros 261 prédios reais que o OSM não tem, traçados por computador em imagens aéreas (Google Open Buildings e Microsoft). Quase todos são retângulos simples. Onde há conflito, vale primeiro o que foi feito à mão, depois o OSM e só então o Overture: os contornos são recortados e, se sobra pouco, descartados. Eles têm `traced: true` nos blocos.
- **Prédios gerados:** os lotes que continuam vazios nas duas fontes recebem casas, lojas, muros e edifícios plausíveis, mas inventados. Com os poucos volumes que completam os lugares feitos à mão, são 213, fora os trechos de muro. Eles têm `generated: true` nos blocos.
- **Altura dos prédios:** 33 têm altura ou número de andares no OSM. Os outros usam uma estimativa, sempre a mesma para cada prédio, que considera a área, a forma, os vizinhos com altura conhecida e a região. A região vem do GHSL, que dá a altura média em quadrados de cerca de 90 m. Aqui ele marca mais ou menos o dobro das alturas do OSM, então serve só para indicar onde fica a parte alta do Centro.
- **Largura das ruas:** vem do número de faixas ou de um padrão por tipo de rua. Onde um prédio dos dados avançava sobre a pista, ele foi recortado.
- **Aparência:** fachadas, telhados, letreiros, postes, árvores, bancos e faixas de pedestre são criados pelo jogo. Os letreiros mostram só o ramo da loja, sem marcas nem nomes reais.
- **Horizonte:** o relevo além da área do jogo é real, mas os prédios ali são blocos decorativos.

## Desempenho

As medições abaixo são de versões anteriores, com o mapa de até 1,25 km². O mapa atual ainda não foi medido.

Medido em 29/12/2026 no build de produção, em 1920 × 1080, com a câmera parada em cada ponto:

| Lugar | Quadro típico | 95% dos quadros em até | GPU por quadro |
| --- | --- | --- | --- |
| Rua Sete de Setembro | 8,3 ms (120 FPS) | 8,9 ms | 6,5 ms |
| Rua Leite Penteado | 8,3 ms (120 FPS) | 11,7 ms | 11,1 ms |
| Rua Padre Luiz, com quase todo o mapa à frente | 15,3 ms (65 FPS) | 23,0 ms | 12,5 ms |

- **Máquina:** notebook com AMD Ryzen 5 7520U, vídeo integrado AMD Radeon, 6 GB de memória utilizável, Windows 10 e Chrome 159. A tela limita o jogo a 120 FPS.
- **Depois dessa medição**, os objetos distantes ficaram mais simples, o que cortou pela metade os triângulos nas duas últimas ruas, e as sombras passaram a ser atualizadas em quadros alternados. O ganho ainda não foi medido com a máquina livre.
- **Com a memória do computador esgotada por outros programas**, o jogo caiu para 12 a 30 FPS. Se estiver lento, feche outros programas e abas.
- **Resolução automática:** quando o FPS cai, o jogo reduz a resolução até 70% e volta a subir quando há folga.
- **Depois dos lugares feitos à mão**, a versão nova e a anterior foram comparadas em cinco pontos, em 1920 × 1080: as duas ficaram entre 10 e 13 ms por quadro (valor mediano), sem diferença além da variação da medição.
- **Praça Frei Baraúna**, depois de detalhada: de 13 a 16 ms por quadro (valor mediano) em seis pontos, em 1920 × 1080, com pouca memória livre no computador. Um em cada dez quadros passou de 22 a 37 ms, conforme o ponto. Medido no servidor de desenvolvimento.
- **Quarteirão do bar**, depois de detalhado: de 8 a 18 ms por quadro (valor mediano) em sete pontos, em 1920 × 1080, no build de produção. A versão anterior ficou na mesma faixa nas mesmas vistas. Com cerca de 500 MB de memória livre, um em cada dez quadros passou de 10 a 29 ms, e a variação entre rodadas foi maior que a diferença entre as versões.
- **Largo de São Bento e objetos de rua:** de 12 a 13 ms por quadro (valor mediano) em cinco pontos, em 1920 × 1080, no build de produção, igual à versão anterior na mesma hora. Nas rodadas com o computador ocupado, as duas versões ficaram entre 12 e 28 ms, quase sempre com a nova mais lenta.
- **Rio, prédios do Overture e mapa 25% maior:** de 12 a 16 ms por quadro (valor mediano) em cinco pontos, em 1920 × 1080, no build de produção, com nove em cada dez quadros em até 22 ms. A versão anterior, medida na mesma hora, foi no máximo 1,5 ms mais rápida nos mesmos pontos. O computador tinha cerca de 250 MB de memória livre.
- **Multiplayer:** na praça, em 1920 × 1080, com o `npm start`, o quadro típico foi de 13,4 ms sozinho e de 15,4 ms com 31 jogadores simulados em volta. O servidor rodava no mesmo computador.
- **Texturas com relevo** (asfalto, pedra, grama, reboco, telhas e folhas): em quatro pontos, em 1920 × 1080, o quadro passou de cerca de 12 para 15 ms (valor mediano, nas rodadas mais estáveis).
- **Carregamento inicial:** 5,5 MB no mapa atual. Quase tudo é o motor de física.

## Organização

```
tools/map/   pipeline do mapa (Node)
server/      servidor do multiplayer
api/         o mesmo servidor, como função da Vercel
shared/      formato dos blocos, mensagens e aparências, usados por mais de uma parte
src/
  audio/     sons
  config/    ajustes do carro, do personagem e das câmeras
  core/      loop de passo fixo, regras e ligação entre as partes
  world/     leitura do mapa, busca de ruas, encaixe no relevo
  landmarks/ modelos dos lugares reais, usados no desenho e na colisão
  physics/   Rapier: cenário, personagem e carro
  render/    cena, materiais, malhas e modelos
  controls/  teclado, mouse, toque e câmeras
  survey/    página das fichas das construções
  play/      desafios, jogos, táxi e música
  net/       conexão com o servidor e os outros jogadores
  ui/        painel, personalização, HUD, conversa, mapas e debug
tests/       testes, incluindo simulações no mapa real
docs/        imagens deste README
```

Para detalhar mais um lugar real, edite `tools/map/places.ts` (posição, piso e jardins) e os modelos em `src/landmarks/` (forma), e rode `npm run map:build`. A Praça Frei Baraúna e o ponto inicial do jogo ficam em `tools/map/barauna.ts`, o quarteirão do bar, em `tools/map/barBlock.ts`, o Largo de São Bento, em `tools/map/largo.ts`, a Praça Carlos de Campos, em `tools/map/carlos.ts`, o Edifício Antares, em `tools/map/antares.ts`, e os fundos do Fórum Velho, em `tools/map/forum.ts`. A forma do jardim elevado do largo fica em `shared/largoTerrace.ts`, porque o mapa e os modelos a usam.

Para mudar a sensação de dirigir ou andar, edite `src/config/tuning.ts`.

## Créditos e licença dos dados

Dados do mapa: **© colaboradores do OpenStreetMap**, disponíveis sob a [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Veja [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).

Contornos de prédios: **[Overture Maps Foundation](https://overturemaps.org)**, também sob a ODbL, com dados do OpenStreetMap, do Google Open Buildings (CC BY 4.0) e da Microsoft (ODbL).

Os arquivos em `public/map/` são um banco de dados derivado dessas fontes e também estão sob a ODbL. Ao redistribuí-los, mantenha a atribuição e a mesma licença.

Alturas médias por região: GHS-BUILT-H R2023A, do [Global Human Settlement Layer](https://human-settlement.emergency.copernicus.eu), Comissão Europeia, Joint Research Centre, sob a [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Relevo: SRTM GL1, da NASA, de domínio público, obtido pelo [OpenTopoData](https://www.opentopodata.org).

Referências dos lugares feitos à mão: fotos do [Wikimedia Commons](https://commons.wikimedia.org) e do blog [Nenê de Sorocaba](https://nenedesorocaba.blogspot.com/2019/04/andando-por-sorocaba-mosteiro-sao-bento.html), textos do [Visite Sorocaba](https://visite.sorocaba.sp.gov.br/visite/praca-frei-barauna/) e do [iPatrimônio](https://www.ipatrimonio.org/sorocaba-antigo-forum/), e imagens aéreas da Esri e do Google Maps, com o Street View, para conferir as posições e as fachadas.

Cordas do violão e do cavaquinho: Fluid (R3) General MIDI SoundFont, de Frank Wen, nos arquivos do [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), sob a [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/us/). Os arquivos foram só renomeados. As do cavaquinho são de um violão de aço, com o timbre ajustado no jogo.

Percussão, cortada e com o volume ajustado:

- **Pandeiro:** [pandeiro A collection](https://freesound.org/s/844751/), de MeanRaccoon (CC0), e o rufo, [pandeiro_trill](https://freesound.org/s/182569/), de Paulo_Gonçalves ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
- **Tamborim:** [tamborim B collection](https://freesound.org/s/844754/), de MeanRaccoon (CC0).
- **Surdo:** [AKG 414 Surdo Processed](https://freesound.org/s/394583/), de igorfiche01 (CC0). O toque grave é a mesma gravação, mais lenta.
- **Cuíca:** [Cuica 1](https://freesound.org/s/653555/), de jackpatrick889 (CC0), com a altura alterada para cada toque.
- **Agogô:** [Versilian Community Sample Library](https://github.com/sgossner/VCSL) (CC0).
- **Atabaque:** tumba, conga e quinto da mesma biblioteca (CC0), parentes próximos dele.
- **Timbal:** um djembê, em [small-djembe-various-sounds](https://freesound.org/s/651232/), de trubalesk, e [Djembe Slap](https://freesound.org/s/659910/), de PanPiper5 (CC0).

Letras: [Bungee](https://github.com/djrrb/Bungee) e [Barlow Semi Condensed](https://github.com/jpt/barlow), sob a [SIL Open Font License 1.1](https://openfontlicense.org).

Feito com [Three.js](https://threejs.org), [Rapier](https://rapier.rs) e [Vite](https://vite.dev).

### Histórias dos azulejos

Os textos ficam em `src/play/quests.ts` e foram conferidos nestas fontes:

- [Assembleia Legislativa de São Paulo](https://www.al.sp.gov.br/noticia/?id=275585) e [IBGE](https://biblioteca.ibge.gov.br/visualizacao/dtb/saopaulo/sorocaba.pdf): origem do nome e fundação.
- Artigos de Aluísio de Almeida na Revista de História da USP ([1](https://www.revistas.usp.br/revhistoria/article/download/128468/125313/), e os de número 123658, 123717 e 128824): mosteiro, praça, cruz, feira de muares e ferrovia.
- [Carta de João XXIII, de 1960](https://www.vatican.va), "Praecipuo pietatis": Nossa Senhora da Ponte.
- [Redalyc](https://www.redalyc.org/pdf/2850/285022860008.pdf): usina de Itupararanga.
- Wikipédia, em inglês: [Sorocaba](https://en.wikipedia.org/wiki/Sorocaba) e [a Catedral](https://en.wikipedia.org/wiki/Sorocaba_Metropolitan_Cathedral).
