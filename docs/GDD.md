# Mare Tenebrosum — Documento de Design do Jogo (GDD)

Versão de 8 de dezembro de 2026. A versão editável e mais atual deste documento fica no Claude Docs; este arquivo é a cópia de referência para o desenvolvimento.

## Visão geral

Um jogo de estratégia por turnos sobre fundar colônias, construir uma economia e conquistar a independência da metrópole, com visual retrô em pixel art e interface pensada para o celular.

**Pitch:** você parte da Europa com um navio e um punhado de colonos. Explora uma costa desconhecida, funda vilas, negocia com os povos nativos, enriquece com o comércio e, quando a colônia estiver forte o bastante, rompe com o Rei.

**Pilares de design**

- **Economia que se sente nas mãos:** cada recurso vem de um colono trabalhando num lugar visível, e cada venda mexe no preço.
- **Exploração com descoberta real:** o mapa começa em branco e vai sendo desenhado conforme você avança.
- **Tensão crescente com a metrópole:** impostos sobem, a liberdade cresce, e o jogo termina numa guerra pela independência.
- **Partidas que cabem no dia:** turnos curtos, save automático e boa jogabilidade com uma mão.

**Público:** fãs de estratégia por turnos (Civilization, Polytopia, Colonization) e jogadores casuais que gostam de construir e gerenciar.

**Plataformas:** mobile primeiro (iOS e Android), com versão desktop (Steam) e web.

## Inspiração e diferencial

O jogo herda a estrutura do Sid Meier's Colonization (MicroProse, 1994) e se diferencia pelo escopo, pelas nações e pela apresentação.

| Herda do original | Próprio deste jogo |
| --- | --- |
| Colônias com gestão de colonos e prédios | Portugal e Vikings como nações jogáveis |
| Cadeia matéria-prima → manufatura → venda | Campanhas na África e na Oceania, além das Américas |
| Mercado europeu com preços dinâmicos | Mapa como carta náutica que se desenha ao explorar |
| Impostos, boicotes e Rei hostil | Interface feita de objetos da época (livro-razão, diário, selos) |
| Sinos da liberdade e guerra de independência | Mobile primeiro, partidas curtas |

**Propriedade intelectual:** mecânicas de jogo não têm proteção autoral; nome, textos, arte, música e ícones têm. Regra do projeto: nenhum nome, sprite, som ou texto copiado do original.

## Campanhas e épocas

Cada continente é uma campanha separada, com mapa, época e elenco próprios. O lançamento traz só as Américas; os demais chegam como expansões.

| Campanha | Época | Premissa | Lançamento |
| --- | --- | --- | --- |
| Américas | 1492–1800 | A campanha principal, mais próxima do original | Versão 1.0 |
| Vinland | 1000–1250 | História alternativa: e se os nórdicos tivessem ficado? Sem rivais europeus | Expansão 1 (jogável) |
| Oceania | 1770–1900 | Ilhas, navegação longa e isolamento | Expansão 2 (jogável) |
| África | 1450–1900 | Feitorias costeiras e interior difícil de penetrar | Expansão 3, adiada até depois dos testes e da decisão sobre o tom (ver Temas sensíveis) |

**Mapas:** gerados aleatoriamente a partir de regras do continente (clima, relevo, recursos), com opção de um mapa "histórico" aproximado em cada campanha.

**Fim de partida:** independência vencida, autonomia negociada (vitória parcial), derrota para a força expedicionária, ou limite de anos atingido (vitória por pontuação).

**Ruptura por campanha:** o caminho até o fim muda com o continente.

| Campanha | Como se rompe com a metrópole |
| --- | --- |
| Américas | Pela guerra: o Rei manda a força expedicionária inteira |
| Vinland | Pela guerra, mas a metrópole está longe: a força é 40% menor |
| Oceania | Pela guerra, ou por uma petição de governo próprio sem guerra (60% de rebeldes no ritmo normal, 75% no rápido) |

**Ritmo:** a partida nova já vem no ritmo rápido (colonos nascem com menos comida, obras e sinos rendem mais); o normal continua disponível. Os números estão em `docs/EQUILIBRIO.md`.

**Três atos:** depois dos primeiros passos, a campanha mostra a meta do momento num quadro pequeno no mapa.

| Ato | Metas |
| --- | --- |
| 1 · Chegada | 2 colônias, 5 colonos, 1 obra |
| 2 · Prosperidade | 4 colônias, 16 colonos, 2 personagens no conselho, 25% de rebeldes |
| 3 · Ruptura | 50% de rebeldes, prontidão para a guerra e a declaração |

## Nações colonizadoras

Cada nação tem um bônus que muda o jeito de jogar. Os valores abaixo são propostas iniciais para testar e equilibrar.

Sete nações são jogáveis. Na campanha das Américas, Veneza e os nórdicos entram como história alternativa.

| Nação | Bônus proposto | Estilo |
| --- | --- | --- |
| Portugal | Navios mais rápidos e feitorias costeiras baratas | Comércio marítimo |
| Espanha | Conquistadores fortes contra cidades nativas | Militar |
| Inglaterra | Imigração mais rápida | Crescimento populacional |
| França | Relações melhores com nativos | Diplomacia |
| Holanda | Mercado europeu cai mais devagar | Mercantil |
| Veneza | Banqueiros: mais ouro no início e impostos menores | Financeiro |
| Nórdicos (Vikings) | Unidades resistentes ao frio e ataques costeiros | Exploração agressiva |
| Suécia, Dinamarca, Brandemburgo | — (nações menores, só IA) | Rivais secundários |

### Bandeiras e cores

Cada bandeira é uma adaptação em pixel art (15×10) da bandeira usada na época das navegações. A cor no jogo identifica a nação nas unidades e na interface e foi escolhida para que todas fiquem distintas sobre o pergaminho.

| Nação | Bandeira de época usada como base | Cor no jogo |
| --- | --- | --- |
| Portugal | Bandeira branca com o escudo real das quinas, de D. Manuel I (1495–1521) | Verde |
| Espanha | Cruz de Borgonha, aspa vermelha "raguly" sobre branco, usada pelos navios espanhóis desde 1506 | Ouro |
| Inglaterra | Cruz de São Jorge, vermelha sobre branco, marca dos navios ingleses no séc. XVI | Vermelho |
| França | Estandarte real: lírios dourados sobre azul | Azul |
| Holanda | Prinsenvlag (laranja, branco e azul), da Revolta Holandesa nos anos 1570 | Laranja |
| Veneza | Leão de São Marcos dourado sobre vermelho-escuro, com as franjas dos sestieri | Carmim |
| Nórdicos | Estandarte do corvo, triangular e franjado; não há registro das cores originais, então é uma reconstrução livre | Grafite |

## Povos nativos

Os povos nativos são sociedades com cultura e reação próprias, não obstáculos genéricos. Cada um tem um temperamento, uma especialidade que ensina aos colonos e uma atitude que muda com as ações do jogador.

| Campanha | Exemplos de povos |
| --- | --- |
| Américas | Tupi, Guarani, Astecas, Incas, Iroqueses, Sioux |
| Vinland | Povos do nordeste da América do Norte |
| África | Kongo, Ashanti, Zulu, Iorubá |
| Oceania | Aborígenes australianos, Māori |

**Interações:** comércio, ensino de ofícios, presentes, tratados de terra, missões e conflito.

**Atitude:** um medidor por povo, de amigável a hostil. Cai com ocupação de terras e ataques; sobe com comércio justo e presentes.

**Agenda própria:** cada povo reage como um todo ao que o jogador faz com as suas aldeias.

- **Confederação:** com a atitude média baixa e pelo menos duas aldeias, o povo se une; todas as aldeias passam a atacar, e com mais frequência.
- **Pacto:** com a atitude média alta, o povo pressiona menos e paga melhor no comércio.
- **Crescimento:** povos bem tratados fundam aldeias novas de tempos em tempos (no máximo quatro por povo).
- **Memória:** aldeias destruídas ficam registradas e aparecem no desfecho da partida, em "Os povos da terra".

**Pesquisa:** nomes, culturas e representação visual precisam de pesquisa e, idealmente, de revisão por alguém dessas comunidades antes da publicação.

## Loop principal de jogo

```mermaid
flowchart LR
    Explorar["Explorar<br/><small>revela costa e interior</small>"] --> Fundar["Fundar colônias<br/><small>colonos em terras e prédios</small>"]
    Fundar --> Produzir["Produzir<br/><small>matéria-prima → manufatura</small>"]
    Produzir --> Comerciar["Comerciar<br/><small>Europa, nativos e rivais</small>"]
    Comerciar -- lucro reinvestido --> Explorar
    Produzir --> Sinos["Sinos da liberdade<br/><small>rebeldia acima de 50%</small>"]
    Sinos --> Independencia["Declarar independência<br/><small>o Rei manda suas tropas</small>"]
    Independencia --> Guerra["Guerra final<br/><small>vencer = nova nação</small>"]
```

O ciclo econômico (explorar, fundar, produzir, comerciar) se repete a cada turno e financia a expansão. Em paralelo, a produção de sinos acumula liberdade até permitir a ruptura com o Rei, que leva à guerra final.

## Mecânicas

### Mapa

- Grade de tiles quadrados vista de cima, com terrenos (campo, floresta, montanha, pântano, deserto, tundra), rios, costa e oceano.
- Recursos especiais em alguns tiles (minas de prata, cardumes, caça abundante).
- Névoa de guerra: o desconhecido aparece como pergaminho em branco.
- Movimento por pontos; rios e estradas aceleram, florestas e montanhas atrasam.

### Colônias

- Fundadas por qualquer colono num tile livre.
- Cada colono trabalha num tile em volta (produz matéria-prima) ou num prédio (transforma ou gera sinos, cruzes, ferramentas).
- Prédios evoluem em níveis (casa → oficina → fábrica) e custam martelos e ferramentas.
- Comida sustenta a população; excedente gera novos colonos.
- Armazém com capacidade limitada; o excesso estraga.
- **Foco da colônia:** três botões (Comida, Comércio, Sinos) reorganizam todos os colonos de uma vez para aquele objetivo, sem deixar ninguém com fome. O ajuste fino, colono por colono, continua disponível.

### Economia e cadeia produtiva

| Matéria-prima | Manufatura | Prédio |
| --- | --- | --- |
| Cana-de-açúcar | Rum | Destilaria |
| Tabaco | Charutos | Tabacaria |
| Algodão | Tecido | Tecelagem |
| Peles | Casacos | Peleteria |
| Minério | Ferramentas → Mosquetes | Ferraria → Arsenal |
| Madeira | Martelos (construção) | Carpintaria |
| Pau-brasil | Corante | Tinturaria (exclusivo de Portugal) |

### Mercado europeu

- Compra e venda no porto da metrópole, levadas por navio.
- Preços caem quando você vende muito e sobem quando compra; rivais também movem o mercado.
- Imposto sobre cada venda, definido pelo Rei.
- Comerciar direto com nativos ou rivais é uma alternativa ao porto europeu.

### Unidades

- **Colonos:** livres, servos contratados e especialistas (fazendeiro, pescador, lenhador, minerador, ferreiro, estadista, pregador).
- **Especialização:** em escolas, com nativos, ou trabalhando muito tempo na mesma função.
- **Militares:** soldados, dragões (cavalaria) e artilharia; um colono vira soldado ao receber mosquetes.
- **Batedores e pioneiros:** exploram ruínas e constroem estradas, fazendas e desmatam.
- **Transporte:** caravelas, galeões, fragatas (combate) e carroças.

### Metrópole e o Rei

- Imigração: cruzes (geradas por igrejas) trazem colonos da Europa.
- O Rei aumenta impostos ao longo do tempo. Recusar um aumento boicota aquele produto até pagar uma multa.
- O Rei reforça a força expedicionária conforme a colônia cresce.
- Eventos: guerras na Europa arrastam a colônia, pedidos de ouro, favores.
- **Elenco:** o Rei, o piloto e os governadores rivais têm nome próprio (todos inventados) e assinam as cartas que mandam.

### Independência

- Sinos da liberdade aumentam o percentual de rebeldes em cada colônia.
- Com mais de 50% de apoio total, a independência pode ser declarada.
- O Rei envia a força expedicionária (o primeiro desembarque vem dois turnos depois da declaração, para dar tempo de armar as colônias); vence quem esgotar as tropas do Rei, perde quem ficar sem colônias.
- Colônias com alto apoio dão bônus de combate aos defensores.
- **Prontidão para a guerra:** o Conselho compara os soldados do jogador com a força do Rei e diz se a guerra está fraca, arriscada ou pronta. Nas simulações, abaixo de 30% da força do Rei a guerra nunca foi vencida; acima de 50%, nunca foi perdida.
- **Autonomia negociada:** depois de 15 turnos de guerra, quem ainda segura mais colônias que a Coroa pode propor um acordo: governo próprio sob a bandeira do Rei. Conta como vitória parcial.
- **Crônica:** no fim, a partida vira um texto curto com os marcos (chegada, primeira colônia, auge, conselho, povos, declaração e desfecho), que pode ser copiado.

### Personagens históricos

- Os sinos também atraem personagens, que entram no "conselho" da colônia e dão bônus permanentes.
- Cada campanha tem seu elenco, incluindo figuras locais (por exemplo, nas Américas portuguesas: um jesuíta, um bandeirante, um senhor de engenho).
- Escolha entre dois ou três candidatos por vez, para criar decisões.

## Temas sensíveis e tom

O jogo trata a colonização como história com custo humano, sem celebrar nem caricaturar. O tom é de jogo de estratégia sério, com momentos de humor nos eventos e nas cartas do Rei.

- **Escravidão e tráfico:** não vira mecânica de lucro jogável. A decisão de como reconhecê-la (texto histórico, eventos, consequências) precisa estar fechada antes da campanha da África.
- **Nativos:** retratados com agenda própria, capazes de vencer, negociar e resistir; sem estereótipos visuais.
- **Religião:** missões e cruzes funcionam como mecânica, sem julgamento de crenças.
- **Classificação etária:** mirar 12+ nas lojas (violência leve e estilizada).

## Direção de arte e UX

O conceito visual é **"o mapa é uma carta náutica viva"**: pixel art retrô com acabamento de manuscrito de época, e nenhum elemento com cara de app genérico.

### Primeiro contato

- A partida abre com o navio atravessando a neblina; a costa surge desenhada a tinta, traço por traço.
- O desconhecido é pergaminho em branco, com rosa dos ventos, monstros marinhos e anotações nas bordas.
- O menu inicial é a mesa do capitão: carta aberta, bússola, livro-razão e lacre.

### Interface como objetos de época

| Tela | Objeto |
| --- | --- |
| Economia e mercado | Livro-razão com colunas à mão |
| Eventos e histórico | Diário de bordo |
| Tratados e diplomacia | Pergaminho com selo de cera |
| Mensagens do Rei | Carta com caligrafia e brasão |
| Conselho de personagens | Retratos em pixel art pendurados |

### Estilo visual

- Pixel art em baixa resolução (base 320×180, ampliada sem borrão), paleta limitada por campanha.
- Toques modernos: mar animado, ciclo de dia e noite, clima e estações, luz suave nas vilas à noite.
- Colônia como diorama: a vila em pixel art com os colonos trabalhando de verdade; tocar num colono abre suas opções.
- Tipografia: uma fonte pixel para números e uma fonte de estilo manuscrito ou xilogravura para títulos.
- Proibido: cartões arredondados, degradês, vidro fosco, ícones genéricos de biblioteca.

### UX mobile-first

- Jogável com uma mão: tocar seleciona, arrastar move, segurar abre detalhes.
- Turno rápido: botão "próxima unidade" e fim de turno sempre no polegar.
- **Painel de ordens recolhível:** uma aba na borda do painel o reduz a uma faixa com a unidade e o fim do turno, deixando cerca de 80% da tela para o mapa (63% com o painel aberto). A escolha fica guardada no aparelho.
- **Abertura enxuta:** a tela de partida nova mostra um resumo da viagem e o botão de zarpar na primeira tela; as escolhas ficam atrás de "personalizar". No celular o mapa abre um nível de zoom mais afastado.
- **Ordens seguras:** "Explorar" some do navio enquanto há passageiros a bordo, para ninguém ficar preso no mar.
- Save automático a cada turno; retomar a partida em um toque.
- No desktop, a mesma interface ganha atalhos de teclado, mouse e tela mais ampla.
- Tutorial embutido na primeira partida, contado pelo diário de bordo, sem telas de texto longas.

**Arte final:** a definição do estilo por um pixel artist humano fica para depois do protótipo jogável; até lá, assets provisórios.

## Som e música

- Trilha em estilo chiptune com instrumentos de época (alaúde, flauta, percussão), com um tema por campanha.
- A música muda de humor conforme o momento: exploração, paz, guerra, independência.
- Efeitos curtos e reconhecíveis: pena riscando papel, moedas, sino, canhão, ondas.
- Ambiente sonoro no mapa: mar, floresta e vila, variando com o zoom.

## IA

A IA começa com regras simples e legíveis ("se acontece X, faz Y") e ganha camadas conforme os testes mostram onde está fraca. É a parte de maior risco do projeto.

| Agente | O que decide | Versão inicial |
| --- | --- | --- |
| Potências rivais | Onde fundar colônias, o que produzir, quando comerciar e guerrear | Prioridades fixas por nação (ex.: Espanha expande e ataca, Holanda comercia) |
| Povos nativos | Comerciar, ensinar, exigir, atacar | Medidor de atitude + gatilhos por evento |
| O Rei | Impostos, eventos, tamanho da força expedicionária | Regras ligadas à riqueza e ao tamanho do jogador |

**Tamanho das rivais:** cada rival funda até 10 colônias de 4 colonos; no teto, as colônias crescem até 8 colonos. Colono sem vaga vai embora e a rival para de recrutar, para não acumular gente parada.

**Níveis de dificuldade:** ajustam bônus da IA, impostos e força expedicionária, não a inteligência em si.

**Teste automatizado:** partidas IA contra IA rodando sem gráficos, milhares de vezes, para medir equilíbrio da economia e das nações.

## Tecnologia, plataformas e infraestrutura

Um único código em TypeScript gera as versões web, mobile e desktop, e o jogo funciona inteiro offline, sem servidor próprio.

| Camada | Escolha proposta |
| --- | --- |
| Linguagem | TypeScript com tipagem estrita |
| Motor de regras | Módulo puro, sem gráficos: estado do jogo + regras + IA, testável isoladamente |
| Renderização do mapa | PixiJS (ou Phaser), em WebGL |
| Interface (painéis, menus) | React |
| Mobile | Capacitor (iOS e Android) |
| Desktop | Tauri (Steam: Windows, macOS, Linux) |
| Save | Local, em JSON versionado |
| Save na nuvem | Game Center, Google Play Games e Steam Cloud |
| Testes | Unitários no motor de regras + simulações IA contra IA |

**Servidor, banco de dados e login:** não são necessários no lançamento. Só entram se houver multiplayer, ranking global ou conta entre plataformas.

**Alternativa:** o motor Godot exporta nativamente para todas as plataformas. Fica como plano B se o desempenho no celular com a pilha web não for suficiente.

## Roteiro de desenvolvimento

Cada fase termina com algo jogável. A arte fica provisória até a fase 7.

1. **Fundação:** gerador de mapa, unidades andando, turnos, névoa de guerra.
2. **Colônia:** fundar, alocar colonos, produzir, crescer, prédios.
3. **Comércio:** navios, porto europeu, preços dinâmicos, impostos.
4. **Nativos:** aldeias, atitude, comércio, ensino, conflito.
5. **Rivais:** potências com IA, diplomacia básica, combate.
6. **Independência:** sinos, personagens, declaração, guerra final. Aqui o jogo está completo de ponta a ponta.
7. **Acabamento:** arte final, som, tutorial, equilíbrio, UX mobile.
8. **Revisão geral (pré-MVP):** revisão completa de tudo o que foi feito — todo o código, todas as interações, UI e UX —, caça a falhas, erros e pontos fracos, melhorias e sugestões a incluir antes do MVP.
9. **Lançamento:** testes fechados, lojas, Steam, página do jogo.
10. **Expansões:** Vinland, Oceania, África.

## Publicação e monetização

O objetivo é publicar; o modelo de negócio ainda está em aberto.

| Modelo | Como funciona | Observação |
| --- | --- | --- |
| Pago (premium) | Compra única | Bem aceito na Steam e por fãs de estratégia |
| Grátis + desbloqueio | Primeira campanha ou parte dela grátis; o resto pago | Comum no mobile; atrai mais downloads |
| Expansões pagas | Cada continente novo vendido à parte | Combina com o plano de campanhas |

**Canais:** App Store, Google Play, Steam e itch.io (para testes públicos).

## Questões em aberto

- [x] Nome do jogo: **Mare Tenebrosum** (nome medieval do Atlântico desconhecido). Falta confirmar disponibilidade nas lojas, na Steam e de domínio.
- [ ] Idiomas do lançamento (português e inglês no mínimo?).
- [ ] Modelo de monetização.
- [ ] Tom e tratamento da escravidão, antes da campanha da África.
- [ ] PixiJS ou Phaser para o mapa.
- [ ] Contratação de pixel artist e de música, e em que fase.
- [ ] Tamanho de mapa e duração-alvo de uma partida.
