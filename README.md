# Terra Rasgada

Jogo 3D de exploração no navegador que se passa no Centro de Sorocaba, SP. Você percorre as ruas reais da cidade, a pé ou de carro. Não há missões, trânsito nem outros personagens.

"Terra rasgada" é o significado de Sorocaba em tupi.

Esta versão é um protótipo com 1 km² em volta da Praça Coronel Fernando Prestes.

## Como rodar

Requer Node.js 22.18 ou mais novo e um navegador de computador com WebGL 2.

```bash
npm install
npm run dev
```

Abra o endereço que aparece no terminal e clique em **Explorar**. O mapa já vem no repositório.

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Gera a versão estática em `dist/` |
| `npm run preview` | Serve a versão de `dist/` |
| `npm run typecheck` | Verifica os tipos |
| `npm test` | Roda os testes |

A pasta `dist/` funciona em qualquer hospedagem de arquivos estáticos.

## Controles

| Tecla | A pé | No carro |
| --- | --- | --- |
| Mouse | Olhar em volta | Olhar em volta |
| W A S D ou setas | Andar | Acelerar, frear, dar ré e virar |
| Shift | Correr | |
| Espaço | Pular | Freio de mão |
| E | Entrar no carro | Sair, com o carro quase parado |
| R | Voltar à rua mais próxima | Voltar à rua mais próxima |
| Esc | Pausar | Pausar |

Opções na URL:

- `?debug` mostra FPS, draw calls, triângulos e colisores. A tecla C liga e desliga os colisores.
- `?livre` troca o jogo por uma câmera que voa: WASD para mover, Q e E para descer e subir, Shift para acelerar.

## Como gerar o mapa

O jogo não consulta o OpenStreetMap. Um pipeline separado baixa e converte os dados:

```bash
npm run map:fetch   # baixa da Overpass API para .cache/osm/
npm run map:build   # converte para public/map/ e mostra um relatório
```

O `map:fetch` não baixa de novo se o cache existir. Para atualizar, use `npm run map:fetch -- --force`.

O resultado são 16 blocos de 250 m em JSON e um `manifest.json`. As coordenadas estão em metros, com origem na praça: X aponta para leste, Z para sul e Y é a elevação, por enquanto sempre 0. O formato está descrito em `shared/mapFormat.ts`.

O relatório conta o que foi descartado e mostra a área construída de cada bloco.

## O que é real e o que é estimado

- **Do OpenStreetMap:** traçado e nome das ruas, contorno dos prédios, praças, áreas verdes e água.
- **Altura dos prédios:** 162 dos 619 têm altura ou número de andares no OSM. Os outros usam um valor estimado, sempre o mesmo para cada prédio.
- **Largura das ruas:** vem do número de faixas ou de um padrão por tipo de rua. Por isso, alguns prédios avançam um pouco sobre a pista.
- **Prédios que faltam:** 9 dos 16 blocos têm menos de 10% de área construída no OSM. Os vazios ficam como terra; nada foi inventado para preenchê-los.
- **Decoração:** calçadas, janelas, telhados e a posição das árvores são criados pelo jogo.

## Desempenho

Medido em 29/12/2026 no build de produção, em 1920 × 1080:

| Situação | FPS médio | 99% dos quadros em até |
| --- | --- | --- |
| Correndo a pé | 120 | 10,6 ms |
| Dirigindo | 120 | 10,7 ms |

- **Máquina:** notebook com AMD Ryzen 5 7520U, vídeo integrado AMD Radeon, 6 GB de memória utilizável, Windows 10 e Chrome 159.
- **Limite:** 120 FPS é o teto imposto pela tela. Cada quadro usa cerca de 6 ms de GPU e 2 ms de CPU.
- **Com outros programas pesados abertos**, a mesma máquina chegou a cair para a faixa de 30 a 45 FPS.
- **Carregamento inicial:** 5,3 MB, ou 1,9 MB com compressão gzip. Quase tudo é o motor de física.

## Organização

```
tools/map/   pipeline do mapa (Node)
shared/      formato dos blocos, usado pelo pipeline e pelo jogo
src/
  config/    ajustes do carro, do personagem e das câmeras
  core/      loop de passo fixo, regras e ligação entre as partes
  world/     leitura do mapa, busca de ruas, árvores
  physics/   Rapier: cenário, personagem e carro
  render/    cena, materiais, malhas e modelos
  controls/  teclado, mouse e câmeras
  ui/        painel, HUD e debug
tests/       testes, incluindo simulações no mapa real
```

Para mudar a sensação de dirigir ou andar, edite `src/config/tuning.ts`.

## Créditos e licença dos dados

Dados do mapa: **© colaboradores do OpenStreetMap**, disponíveis sob a [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Veja [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).

Os arquivos em `public/map/` são um banco de dados derivado do OpenStreetMap e também estão sob a ODbL. Ao redistribuí-los, mantenha a atribuição e a mesma licença.

Feito com [Three.js](https://threejs.org), [Rapier](https://rapier.rs) e [Vite](https://vite.dev).
