# Mare Tenebrosum

> Jogo de estratégia por turnos sobre colonização, com visual retrô em pixel art e interface pensada para o celular.

Você parte da Europa com um navio e um punhado de colonos. Explora uma costa desconhecida, funda vilas, negocia com os povos nativos, enriquece com o comércio e, quando a colônia estiver forte o bastante, rompe com o Rei.

O nome vem de *Mare Tenebrosum*, o "mar tenebroso": o nome medieval do Atlântico desconhecido, além do qual os mapas desenhavam monstros.

**Status:** Fases 1 a 8 concluídas, mais as campanhas Vinland e Oceania da Fase 10 — o jogo está completo de ponta a ponta, com som e tutorial, e passou pela revisão pré-MVP ([`docs/REVISAO.md`](docs/REVISAO.md)): mapa gerado por seed, colônias, comércio com a Europa, povos nativos, potências rivais com IA e a guerra de independência. O design completo está em [`docs/GDD.md`](docs/GDD.md).

---

## Sumário

- [Conceito](#conceito)
- [Pilares de design](#pilares-de-design)
- [Campanhas](#campanhas)
- [Nações](#nações)
- [Tecnologia](#tecnologia)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Como rodar](#como-rodar)
- [Roteiro](#roteiro)
- [Convenções](#convenções)
- [Licença](#licença)

## Conceito

Inspirado na estrutura de *Sid Meier's Colonization* (MicroProse, 1994): colônias com gestão de colonos e prédios, cadeia produtiva, mercado europeu com preços dinâmicos, impostos do Rei e a guerra de independência como arco final.

O que é próprio deste jogo:

- Portugal e Vikings como nações jogáveis.
- Campanhas na África e na Oceania, além das Américas.
- O mapa como uma **carta náutica viva**, desenhada a tinta conforme você explora.
- Interface feita de objetos da época: livro-razão, diário de bordo, cartas do Rei, selos de cera.
- Mobile primeiro, com partidas curtas e jogáveis com uma mão.

Nenhum nome, arte, som ou texto do jogo original é usado.

## Pilares de design

1. **Economia que se sente nas mãos:** cada recurso vem de um colono trabalhando num lugar visível, e cada venda mexe no preço.
2. **Exploração com descoberta real:** o mapa começa em branco e vai sendo desenhado.
3. **Tensão crescente com a metrópole:** impostos sobem, a liberdade cresce, e tudo termina numa guerra pela independência.
4. **Partidas que cabem no dia:** turnos curtos e save automático.

## Campanhas

| Campanha | Época | Situação |
| --- | --- | --- |
| Américas | 1492–1800 | Jogável |
| Vinland (história alternativa) | 1000–1250 | Jogável |
| Oceania | 1770–1900 | Jogável |
| África | 1450–1900 | Adiada: o tom do tema da escravidão será decidido depois dos testes |

A campanha é escolhida na tela inicial ("Que mar atravessar?").

## Nações

Sete nações jogáveis. Cada bandeira foi adaptada para pixel art (15×10) a partir da bandeira usada na época das navegações:

| Nação | Bandeira de época usada como base | Cor no jogo |
| --- | --- | --- |
| Portugal | Bandeira branca com o escudo real das quinas (D. Manuel I, 1495–1521) | Verde |
| Espanha | Cruz de Borgonha: aspa vermelha "raguly" sobre branco (desde 1506) | Ouro |
| Inglaterra | Cruz de São Jorge: vermelha sobre branco | Vermelho |
| França | Estandarte real: lírios dourados sobre azul | Azul |
| Holanda | Prinsenvlag: laranja, branco e azul (anos 1570) | Laranja |
| Veneza | Leão de São Marcos dourado sobre vermelho-escuro, com franjas | Carmim |
| Nórdicos (Vikings) | Estandarte do corvo, triangular e franjado (reconstrução livre) | Grafite |

As cores do jogo foram escolhidas para que todas as nações fiquem distintas sobre o pergaminho do mapa. Os desenhos estão em [`packages/client/src/nations.ts`](packages/client/src/nations.ts).

## Tecnologia

Um único código em TypeScript gera as versões web, mobile e desktop. O jogo funciona inteiro offline, sem servidor próprio.

| Camada | Escolha |
| --- | --- |
| Linguagem | TypeScript (modo estrito) |
| Motor de regras | Módulo puro, sem gráficos: estado + regras + IA |
| Mapa | PixiJS 8 (WebGL), pixel art gerada por código |
| Interface | React |
| Mobile | Capacitor (iOS e Android) |
| Desktop | Tauri (Steam) |
| Save | Local, JSON versionado; nuvem via Game Center, Google Play Games e Steam Cloud |

## Estrutura do repositório

```
MareTenebrosum/
├── docs/
│   ├── GDD.md                 # Documento de design do jogo
│   └── REVISAO.md             # Revisão pré-MVP: achados e sugestões
├── packages/
│   ├── engine/                # Regras, estado e IA — sem gráficos, roda em Node
│   │   └── src/
│   │       ├── generate.ts    # Gerador de mapa por seed
│   │       ├── movement.ts    # Movimento, embarque/desembarque, portos, A*
│   │       ├── colony.ts      # Fundar colônia, trabalho, armar/dar baixa
│   │       ├── production.ts  # Produção, construção, crescimento, estrago
│   │       ├── economy.ts     # Bens, rendimentos e prédios
│   │       ├── cargo.ts       # Carga de bens nos navios
│   │       ├── market.ts      # Preços do mercado europeu
│   │       ├── europe.ts      # Viagens, comércio, impostos, recrutamento
│   │       ├── natives.ts     # Aldeias, atitude, ensino, comércio, conflito
│   │       ├── ai.ts          # IA das potências rivais
│   │       ├── diplomacy.ts   # Paz, guerra e tensão
│   │       ├── campaigns.ts   # Campanhas: época, mapa, nações e povos
│   │       ├── combat.ts      # Combate e conquista de colônias
│   │       ├── fathers.ts     # Personagens históricos do conselho
│   │       ├── independence.ts # Rebeldia, declaração e força expedicionária
│   │       ├── turn.ts        # Fim de turno e ordens de destino
│   │       ├── fog.ts         # Névoa de guerra
│   │       ├── save.ts        # Save versionado e validado
│   │       └── *.test.ts      # Testes unitários
│   └── client/                # Jogo jogável no navegador
│       └── src/
│           ├── map/           # Renderização do mapa em PixiJS
│           ├── ui/            # Interface em React
│           ├── state/         # Estado da interface, save, sons e tutorial
│           ├── audio/         # Efeitos e música sintetizados
│           ├── i18n/          # Textos em pt-BR e inglês
│           └── nations.ts     # Bandeiras e cores das nações
├── CLAUDE.md                  # Convenções para sessões do Claude Code
└── README.md
```

## Jogar agora

O jogo é publicado automaticamente a cada integração na `main`:

**https://luciocw.github.io/MareTenebrosum/**

Ele abre em qualquer navegador, no computador ou no celular. No celular, use "Adicionar à tela de início" para ter um ícone, como um app. O save fica no próprio navegador.

## Como rodar

Requer [Node.js](https://nodejs.org/) 20 ou mais recente.

```bash
npm install        # instala as dependências
npm run dev        # abre o jogo em http://localhost:5173
npm run check      # typecheck + lint + testes
npm run build      # gera a versão final em packages/client/dist
```

### Como jogar

| Ação | Celular | Desktop |
| --- | --- | --- |
| Selecionar unidade | Tocar na unidade | Clicar, ou `N`/`Tab` para a próxima |
| Mover | Tocar no destino: o caminho aparece em vermelho com os turnos; tocar de novo confirma. Ou arrastar a unidade até o destino | Igual, ou setas e teclado numérico (diagonais) |
| Explorar sozinha | Ordem "Explorar": a unidade (de terra ou navio) segue para o desconhecido a cada turno, até não haver mais nada ao alcance | `X` |
| Ver o que há num lugar | Segurar o dedo sobre o lugar (sobre uma unidade: todas as ordens dela) | Clique direito |
| Desfazer movimento | Botão "Desfazer movimento" (se nada novo foi revelado) | `Z` |
| Desembarcar | Selecionar a carga no painel e tocar na terra vizinha | Igual, ou setas |
| Embarcar | Mover a unidade de terra para o navio | Igual |
| Aguardar | Botão "Aguardar" | `W` |
| Fortificar / sair da fortificação | Botão "Fortificar" (unidade de terra) | `F` |
| Fim do turno | Selo de lacre (avisa se há unidades sem ordens) | `Espaço` ou `Enter` (aperte de novo para confirmar) |
| Zoom | Pinça | Roda do mouse, `+` / `−` ou botões |
| Sair da partida | Menu ☰ → Sair para a tela inicial (a partida fica salva) | Igual |
| Ver todos os atalhos | Menu ☰ → Atalhos de teclado | `?` ou `H` |
| Fundar colônia | Botão "Fundar colônia" com um **colono livre** em terra (soldados, servos, condenados e convertidos não fundam) | Igual |
| Abrir colônia | Tocar na colônia | Clicar, `Esc` fecha |
| Mudar trabalho | Na colônia: tocar no colono e depois no tile ou oficina | Igual |
| Ir ao porto de origem | "Voltar a …" em qualquer lugar: o navio vai sozinho até o alto-mar e zarpa (ou "Navegar para …" já no alto-mar) | `O` |
| Porto europeu | Botão "Europa" na barra do topo | Igual |
| Aldeia nativa | Tocar na aldeia: a unidade selecionada vai até ela e o diálogo abre | Igual |
| Diplomacia | Botão ⚔ / "Diplomacia" na barra do topo | Igual |
| Atacar | Com um soldado ao lado, tocar na unidade ou colônia inimiga (só em guerra) | Igual |

A partida é salva automaticamente no navegador a cada ação.

### Gabinete de diplomacia e mundo conhecido

- As potências rivais só aparecem no gabinete depois que você avista uma colônia delas (ou abre embaixada, ou entra em guerra).
- **Mundo conhecido:** lista as aldeias e as colônias estrangeiras já avistadas, com o humor de cada aldeia, o que ela vende e o que quer. No topo, um resumo do que as aldeias mais procuram, para saber o que comprar na metrópole. Tocar numa linha mostra o lugar no mapa.

## Guerra no mar

- **Fragata** (drakkar em Vinland), à venda na metrópole por 4.000: navio de guerra com 2 espaços de porão. Caravelas e outros mercantes não atacam.
- Com a fragata selecionada, toque num navio inimigo vizinho para atacar (só em guerra).
- Quem perde afunda (35% de chance) ou volta avariado à colônia costeira mais próxima, onde fica 5 turnos no estaleiro e perde a carga. Sem colônia costeira, afunda. O vencedor fica com a carga que couber no porão.
- Em guerra e com ouro sobrando, as potências rivais compram fragatas e caçam navios inimigos.

### Corsários

- **Corsário** à venda na metrópole por 3.000: navio sem bandeira que ataca o comércio de qualquer potência **sem declarar guerra**.
- A cada ataque há 40% de chance de ser reconhecido. Reconhecido, a tensão com a vítima sobe 25 pontos (e pode virar guerra). Não reconhecido, ninguém sabe a quem culpar.
- Qualquer navio de guerra pode atacar um corsário, mesmo sem guerra.
- As rivais também põem corsários no mar a partir do turno 30 (mais cedo as nações corsárias). No mapa, o corsário aparece sem as cores da nação.

## Tratados de fronteira

- No gabinete de diplomacia, **Propor tratado de fronteira** com uma rival em paz. Ela aceita se a tensão estiver abaixo de 50; ao assinar, a tensão cai 15.
- Com o tratado, nenhum dos dois funda colônia a menos de 3 casas das colônias do outro, e o atrito de fronteira cai pela metade. A IA respeita o tratado.
- Fundar dentro da zona do outro quebra o tratado: o jogo avisa antes, e confirmando, a tensão sobe 40. O cartão do toque longo mostra quando uma casa está na zona.
- O tratado também pode ser rompido formalmente (a tensão sobe 10). Uma guerra encerra o tratado.

## Troca e venda de colônias

- No gabinete de diplomacia, **Negociar colônias** com uma rival em paz (tensão abaixo de 50).
- **Vender:** a rival oferece um preço por cada colônia sua, pelo tamanho (colonos, prédios, armazém) e pela distância das colônias dela: perto vale mais, longe vale menos. A colônia vai com quem trabalha nela e as unidades de terra no lugar; os navios ficam com você. A última colônia não se vende.
- **Comprar:** a rival pede 50% a mais do que a colônia vale para ela e nunca vende a última.
- **Trocar:** marque uma colônia sua e uma deles. A rival só aceita se o que recebe valer pelo menos 20% a mais.
- Cada negócio fechado baixa um pouco a tensão.

## Alianças com aldeias

- Com uma aldeia **amigável**, a ordem **Propor aliança** custa 300 de ouro em presentes.
- Os guerreiros aliados ajudam a defender as colônias a até 5 casas da aldeia (defesa ×1,5) e atacam colônias de quem estiver em guerra com você (25% de chance por turno).
- A cada 10 turnos a aldeia pede um presente de 100. O botão aparece no diálogo da aldeia e no Mundo conhecido do gabinete de diplomacia. Sem o presente em 5 turnos, ou se a amizade cair, a aliança acaba.

## Equilíbrio

- A rebeldia sobe um pouco mais rápido (150 sinos por rebelde) e a força do Rei é um pouco maior.
- Na **Oceania** cada ano tem duas estações (dois turnos), para dar tempo de crescer até a independência.
- As rivais param de se espalhar depois de 10 colônias, e os soldados delas que estão fortificados ficam de guarda.
- Detalhes, números e como rodar as simulações em [`docs/EQUILIBRIO.md`](docs/EQUILIBRIO.md).

## Rumores, ruínas e escola

- **Rumores:** algumas casas de terra têm ruínas desenhadas no mapa. A primeira unidade de terra que chega descobre o que há ali: ouro, ruínas de uma cidade antiga (muito ouro), um sobrevivente que vira colono, um mapa da região, nada, ou uma emboscada.
  - Na emboscada, a unidade se perde; o soldado resiste.
  - O batedor tem mais sorte e corre menos risco.
  - Quem está em **Explorar** desvia para checar rumores próximos.
- **Escola** (64 martelos e 30 ferramentas): um especialista dá aulas. A cada 6 turnos a escola forma alguém da colônia, nesta ordem: condenado vira servo, servo vira livre, e colono livre sem ofício aprende o ofício do professor.

## Cartas de evento

- A partir do turno 6, de vez em quando (no máximo uma a cada 8 turnos), chega uma carta com uma situação e 2 ou 3 escolhas.
- São oito cartas: tempestade no mar, colheita farta, febre na colônia, desertor rival com mapas, mercador estrangeiro, pedido de capela, presentes de uma aldeia amiga e veio de prata.
- Cada escolha tem consequência: ouro, comida, sinos de liberdade, tensão com rivais, amizade das aldeias, carga perdida ou imposto. As escolhas que custam ouro ficam desativadas quando falta dinheiro.

## Expedição e desafio do dia

- **Expedição:** na tela inicial, escolha "Expedição" em vez de "Partida completa". É uma partida curta, de 40 turnos (a barra do topo mostra "Turno 12/40"), que termina com a pontuação. Explorar o mapa também soma pontos.
- **Desafio do dia:** uma expedição com a mesma seed, campanha e nação para todo mundo naquele dia. A tela inicial mostra o seu recorde de hoje, e no fim dá para copiar o resultado e mandar para os amigos.

## Escolta e preço por porto

- **Escolta:** com uma fragata (ou drakkar) selecionada, a ordem **Escoltar** escolhe outro navio seu. A fragata o segue a cada turno; quando estão juntos, é ela quem defende contra corsários e navios inimigos. "Parar escolta" ou qualquer ordem manual libera a fragata.
- **Preço por porto:** cada colônia rival tem gosto próprio (paga de 70% a 140% do preço) e paga mais pelo que tem pouco no armazém. As aldeias também variam um pouco entre si.
  - O botão de venda mostra o preço por unidade.
  - No Mundo conhecido (gabinete de diplomacia), cada colônia rival mostra os dois bens que ela paga melhor.

## Dois jogadores, gráfico e conquistas

- **Dois no mesmo aparelho:** na tela inicial, escolha "Dois no mesmo aparelho" e a coroa do segundo jogador. Cada um joga a sua vez. Entre as vezes, uma tela cobre o mapa e pede para passar o celular. O mundo (rivais, aldeias, ano) anda depois que os dois jogam. Com dois jogadores há uma rival da IA a menos.
- **Fim de partida:** gráfico de colonos e colônias ao longo dos turnos (um retrato a cada 5 turnos) e, no modo a dois, o placar dos dois jogadores.
- **Conquistas:** dez metas guardadas no aparelho, de partida em partida (por exemplo: 5 colônias, metade do mapa, 10.000 de ouro, independência, terminar um desafio do dia). As novas aparecem no fim da partida, e a lista completa fica no menu.

## Instalar como app e levar a partida

- **Instalar:** o jogo pode ficar na tela inicial como um app e abre sem internet depois da primeira visita.
  - **iPhone/iPad (Safari):** Compartilhar → "Adicionar à Tela de Início".
  - **Android (Chrome):** menu ⋮ → "Instalar app".
  - **Mac:** no Safari, Arquivo → "Adicionar ao Dock"; no Chrome, o ícone de instalar na barra de endereço.
- **Levar a partida para outro aparelho:** no menu ☰, "Levar a partida para outro aparelho". Baixe o arquivo `.mtsave` ou copie o código (começa com `MT1:`). No outro aparelho, abra pela tela inicial, em "Abrir partida de outro aparelho".

## Primeiros passos (tutorial guiado)

- Na primeira partida, um guia no canto superior esquerdo mostra o próximo objetivo: desembarcar um colono, fundar a colônia, pôr um segundo colono para trabalhar, escolher uma obra e mandar o navio de volta à Europa.
- Cada passo se marca sozinho quando acontece no jogo. Toque no guia para ver a lista inteira.
- O guia some enquanto o piloto dá uma dica, e pode ser ocultado. "Rever as dicas do piloto", no menu, recomeça o guia também.

## Estações e clima

- Cada turno é uma estação: primavera, verão, outono e inverno, em ciclo. A barra do topo mostra a estação; em vermelho quando ela tem efeito no jogo (toque para ver qual).
- **Inverno rigoroso:** em Vinland, no mapa todo; nas Américas, só no terço norte. A terra rende 1 de comida a menos por colono (o mar não congela) e unidades rápidas perdem um passo.
- **Tempestades:** no verão da Oceania, os navios perdem um passo.
- Ninguém fica parado: o clima nunca tira o último passo de uma unidade. O diário avisa quando a estação difícil chega.

## Necessidades dos colonos

- Colônias com 5 colonos ou mais pedem bens manufaturados: 1 por turno a cada 4 colonos (5–7 colonos pedem 1, 8–11 pedem 2…).
- Servem rum, charutos, pano ou casacos. A colônia usa primeiro o que tiver mais no armazém.
- **Atendida:** cada bem entregue rende 2 sinos da liberdade a mais.
- **Sem os bens:** a colônia para de crescer (a comida fica guardada) e o diário avisa. Quando os bens chegam, ela volta a crescer.
- A tela da colônia, na parte do armazém, mostra o pedido e se está sendo atendido. Só vale para jogadores humanos.

## Pedidos da Coroa

- A partir do turno 10, no máximo a cada 15 turnos, o Rei manda uma carta com um pedido de prazo curto (10 turnos). Pode ser vender uma carga na metrópole, fundar uma colônia nova, aumentar o número de colonos trabalhando ou descobrir mais casas do mapa.
- **Aceitar:** um lembrete aparece no canto da tela com o progresso e os turnos restantes. Cumprido o pedido, o Rei manda ouro ou baixa o imposto em 2 pontos. Não cumprido, o imposto sobe 2 pontos.
- **Recusar:** o imposto sobe 1 ponto.
- Depois da declaração de independência, o Rei não pede mais nada.

## Funções dos personagens

- **Quem funda colônias:** só colonos livres. Soldados guardam e conquistam; numa colônia podem dar baixa e virar colonos.
- **Prática:** quem colhe o mesmo bem por 8 turnos seguidos pode virar especialista nele (produz o dobro). A ficha da unidade mostra a prática acumulada.
- **Tempo de serviço:** trabalhando numa colônia, o condenado vira servo em 10 turnos e o servo vira colono livre em 12. Convertidos seguem convertidos (rendem mais no campo).

## Colônias (Fase 2)

- Colonos trabalham nos 8 tiles em volta (comida, madeira, minério, açúcar, tabaco, algodão, peles) ou nas oficinas, que transformam matéria-prima em manufatura (madeira → martelos, minério → ferramentas → mosquetes, açúcar → rum, tabaco → charutos, algodão → tecido, peles → casacos).
- O tile da colônia produz sozinho comida e um bem secundário.
- Cada colono come 2 de comida por turno; 200 de comida acumulada geram um novo colono, e a falta de comida mata um.
- Martelos constroem obras: docas (para pescar), paliçada, armazém (mais espaço), arsenal e as melhorias das oficinas — algumas pedem ferramentas.
- O que passa da capacidade do armazém estraga.
- Soldados podem dar baixa (os mosquetes vão para o armazém) e colonos podem se armar.
- Colônias no litoral funcionam como porto: navios atracam, desembarcam e embarcam gente.

### Comércio (Fase 3)

- Navios carregam bens: cada 100 unidades ocupam um espaço do porão, dividido com os passageiros.
- **Carroça:** construída na colônia (40 martelos, no máximo uma por colônia). Leva até 200 unidades de bens por terra, entre colônias e até as aldeias do interior, onde dá para negociar como com um navio.
- **Imigração:** as docas da Europa têm sempre 6 candidatos, cada um com seu preço:
  - colono livre;
  - servo contratado (barato, rende 2/3 nas oficinas);
  - condenado (muito barato, rende metade);
  - especialistas (agricultor, pescador, lenhador, mineiro, caçador, plantadores), mais caros;
  - pioneiro, que já vem com 60 ferramentas.

  Cada colônia reza um pouco, e pregadores na capela ou igreja rezam mais. As cruzes trazem o primeiro da fila de graça.
- **Rotas automáticas** (`A` ou botão "Rota automática"): navios e carroças repetem uma volta de paradas. Em cada parada, descarregam (ou vendem, na Europa) o que não está marcado e carregam (ou compram) o que está marcado. Ao comprar, a rota guarda 300 de ouro de reserva. Uma ordem manual tira a unidade da rota.
- **Aldeias, além de comércio, presentes e ofícios:**
  - **missão:** o colono fica na aldeia, a amizade sobe e às vezes chegam **convertidos**, que rendem +1 no campo e metade nas oficinas;
  - **comprar terras:** 300 de ouro, e suas colônias por perto deixam de irritar a aldeia;
  - **presente em bens**, que vale bem mais quando é o que a aldeia procura;
  - **guia:** a aldeia amiga cede um batedor por 400 de ouro;
  - **tributo:** um soldado exige ouro, a aldeia guarda rancor e não paga de novo tão cedo.
- **Diplomacia com rivais:**
  - **embaixada** (500 de ouro): mostra o tesouro do rival e revela as colônias dele;
  - **presente em ouro:** cada 20 de ouro baixa 1 ponto de tensão;
  - **pedidos dos governadores rivais:** quando a tensão sobe, um governador pode pedir ouro; pagar acalma, recusar irrita;
  - **comércio:** em tempo de paz, navios e carroças vendem bens a colônias rivais vizinhas, a 80% do preço europeu e sem imposto.
- **Pioneiros:** um colono pega ferramentas no armazém (`T`) e melhora a terra, gastando 20 ferramentas por trabalho:
  - **estrada** (`R`, 2 turnos): andar entre tiles com estrada custa um terço; colônias contam como estrada;
  - **arar** (`P`, 4 turnos): +1 de comida e da lavoura no tile;
  - **derrubar mata** (`L`, 4 turnos): a floresta vira planície e rende 40 de madeira para a colônia vizinha.
- No campo, escolha o que cada colono produz (comida, madeira, peles…) pelos botões "Produzir" que aparecem ao selecioná-lo.
- Do alto-mar a leste, o navio navega para a Europa (2 turnos) e volta ao ponto de onde saiu.
- No porto europeu (Lisboa, Sevilha, Londres, La Rochelle, Amsterdã, Veneza ou Bergen) se vende e compra: vender muito derruba o preço, comprar muito sobe, e com o tempo os preços voltam ao normal.
- O Rei cobra imposto sobre as vendas e, conforme o comércio cresce, manda uma carta pedindo aumento. Recusar boicota o bem até pagar a multa.
- No cais europeu se contratam colonos (cada vez mais caros), soldados, batedores e caravelas.
- Bônus já ativos: navios portugueses andam mais, Veneza começa com mais ouro e negocia impostos menores, e o mercado holandês cai à metade da velocidade.

### Povos nativos (Fase 4)

- Aldeias e cidades de seis povos espalhadas pelo continente, de norte a sul: Lakota, Haudenosaunee, Mexicas, Incas, Tupi e Guarani.
- Cada aldeia tem uma atitude (amigável, cautelosa, tensa ou hostil), mostrada por um sinal colorido no mapa. Ela volta aos poucos ao temperamento do povo e cai quando colônias se instalam perto demais.
- O batedor fala com o chefe (presente em ouro, histórias que revelam o mapa ou só boas-vindas).
- O colono aprende o ofício da aldeia e vira especialista: produz o dobro daquele bem. Cada aldeia ensina uma vez, e só se não estiver desconfiada.
- Navios comerciam com aldeias costeiras: vendem a carga (o que a aldeia procura vale o dobro, e ela paga menos quando já comprou muito) e compram o que ela produz.
- Presentes em ouro melhoram a relação.
- O soldado pode atacar: a vitória saqueia ouro, mas o povo inteiro passa a odiar a colônia; a derrota custa as armas.
- Aldeias hostis atacam colônias próximas e levam bens; paliçada ou soldados na colônia repelem o ataque.

### Rivais europeus (Fase 5)

- Duas potências rivais, escolhidas pela seed entre Portugal, Espanha, Inglaterra, França e Holanda, chegam mais ao norte e mais ao sul e jogam pela IA: desembarcam, fundam e expandem colônias, constroem, recrutam colonos e guarnecem com soldados.
- Relações de paz ou guerra com cada rival. Colônias perto das deles aumentam a tensão; passando do limite, o rival declara guerra. A paz só é aceita depois que a guerra esfria.
- Combate: soldados atacam unidades e colônias inimigas. Colônia dá +50% de defesa (paliçada, +100%), colinas e florestas também ajudam. Soldado que perde fica sem armas; colônia sem soldados que perde o combate é tomada, com quem está nela.
- Unidades e colônias estrangeiras só aparecem onde as nossas enxergam.

### Independência (Fase 6)

- Colonos no **paço municipal** viram estadistas e tocam sinos da liberdade (a **gráfica** ajuda). Os sinos aumentam o percentual de rebeldes de cada colônia.
- Os sinos também atraem **personagens históricos** para o conselho (botão "Conselho" no topo): escolha entre três candidatos; cada um dá um bônus permanente — Anchieta, Fernão Dias, Gusmão, Tiradentes, Franklin, Paine, Pocahontas, Bolívar, Nassau, Revere, Hudson e De Soto.
- Com 50% de rebeldes na nação, a independência pode ser declarada. O comércio com a Europa acaba e, dois turnos depois, o Rei começa a desembarcar a força expedicionária ao lado da maior colônia.
- Colônias rebeldes defendem melhor quanto maior a rebeldia. Vence quem esgotar a força do Rei; perde quem ficar sem colônias. Em 1800 a partida termina por pontuação.

### Acabamento (Fase 7)

- **Som:** efeitos e uma música discreta de alaúde, todos sintetizados na hora com Web Audio (nenhum arquivo de áudio, nada copiado de outro jogo). Liga e desliga no menu ☰.
- **Tutorial:** o piloto dá uma dica curta por vez, no momento em que ela faz sentido (desembarque, primeira colônia, comércio, nativos, conselho, rivais, declaração). As dicas podem ser revistas pelo menu.
- **Menu do jogo** (☰): som, dicas e nova partida, deixando a barra do topo mais leve no celular.
- **Equilíbrio:** a IA recruta colonos com mais frequência quando tem ouro sobrando, e colonos sem trabalho saem para fundar novas colônias. A força do Rei dá dois turnos de folga após a declaração.

### Revisão pré-MVP (Fase 8)

Revisão completa de código, interações e usabilidade, com um teste de partidas longas ao acaso e todos os fluxos testados no computador e no celular. Achados, correções e sugestões priorizadas estão em [`docs/REVISAO.md`](docs/REVISAO.md).

Depois da revisão vieram os itens essenciais:
- a IA leva colonos de navio para novas terras;
- os saves antigos são migrados em vez de apagados;
- há um seletor de idioma (Português / English) na tela inicial e no menu.

### Campanhas (Fase 10)

- **Vinland (1000–1250):** e se os nórdicos e seus vizinhos do Atlântico tivessem ficado? Joga-se com Nórdicos, Normandos, Francos, Bretões, Irlandeses, Anglo-saxões ou Bascos, sempre contra dois rivais. O mapa é frio, com tundra ao norte e florestas ao sul. Os povos são Beothuk, Mi'kmaq e Innu, e o conselho tem um elenco próprio: Leif Eriksson, Freydís, Karlsefni, Gudrid, Bjarni, Snorri, Erik, Thorvald e Aud.
- **Oceania (1770–1900):** um arquipélago, com trópicos ao norte e ilhas frias ao sul. Joga-se com Inglaterra, França, Holanda, Espanha, Portugal, Estados Unidos, Rússia ou Alemanha, contra dois rivais. Os povos são Māori, Aborígenes australianos e Taitianos; os personagens incluem Cook, Tupaia, Bennelong, Macquarie, La Pérouse, Chisholm, Parkes, Lalor, Wakefield e Flinders. As colônias têm nomes da época.
- Cada personagem tem um dos 12 efeitos do conselho; o efeito é o mesmo em qualquer campanha.
- Cada nação tem uma vantagem própria: navegadores, conquistadores, imigração, diplomatas, mercado, banqueiros, saqueadores, crescimento, pesca, peles ou indústria.
- O save passou para a v7, e saves v6 abrem automaticamente como partidas nas Américas.

## Roteiro

O plano da próxima atualização (celular primeiro, combate naval, corsários, tratados, troca de colônias, alianças nativas e equilíbrio) está em [`docs/PLANO-PROXIMA-ATUALIZACAO.md`](docs/PLANO-PROXIMA-ATUALIZACAO.md).

Cada fase termina com algo jogável.

1. **Fundação:** gerador de mapa, unidades andando, turnos, névoa de guerra.
2. **Colônia:** fundar, alocar colonos, produzir, crescer, prédios.
3. **Comércio:** navios, porto europeu, preços dinâmicos, impostos.
4. **Nativos:** aldeias, atitude, comércio, ensino, conflito.
5. **Rivais:** potências com IA, diplomacia básica, combate.
6. **Independência:** sinos, personagens, declaração, guerra final.
7. **Acabamento:** arte final, som, tutorial, equilíbrio, UX mobile.
8. **Revisão geral (pré-MVP):** revisão completa de código, interações, UI e UX; caça a falhas e erros; melhorias e sugestões antes do MVP.
9. **Lançamento:** testes fechados, lojas, Steam.
10. **Expansões:** Vinland e Oceania jogáveis; África adiada.

## Convenções

- **Branches:** `main` é estável. Todo trabalho acontece em branches com nomes descritivos, por exemplo `feat/fase-1-gerador-de-mapa` ou `fix/movimento-em-rios`.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- **Código:** TypeScript estrito, sem `any` nem `as`; `async/await`; exports nomeados; early returns.
- **Idioma:** documentação em português; código (nomes de variáveis, funções, tipos) em inglês.

## Licença

Todos os direitos reservados. Este projeto não é open source.
