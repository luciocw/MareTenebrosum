# Mare Tenebrosum

> Jogo de estratégia por turnos sobre colonização, com visual retrô em pixel art e interface pensada para o celular.

Você parte da Europa com um navio e um punhado de colonos. Explora uma costa desconhecida, funda vilas, negocia com os povos nativos, enriquece com o comércio e, quando a colônia estiver forte o bastante, rompe com o Rei.

O nome vem de *Mare Tenebrosum*, o "mar tenebroso": o nome medieval do Atlântico desconhecido, além do qual os mapas desenhavam monstros.

**Status:** em pré-produção. O design está definido em [`docs/GDD.md`](docs/GDD.md); o código começa pela Fase 1 do roteiro.

---

## Sumário

- [Conceito](#conceito)
- [Pilares de design](#pilares-de-design)
- [Campanhas](#campanhas)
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

| Campanha | Época | Lançamento |
| --- | --- | --- |
| Américas | 1492–1800 | Versão 1.0 |
| Vinland (história alternativa) | por volta do ano 1000 | Expansão 1 |
| Oceania | 1770–1900 | Expansão 2 |
| África | 1450–1900 | Expansão 3 |

## Tecnologia

Um único código em TypeScript gera as versões web, mobile e desktop. O jogo funciona inteiro offline, sem servidor próprio.

| Camada | Escolha |
| --- | --- |
| Linguagem | TypeScript (modo estrito) |
| Motor de regras | Módulo puro, sem gráficos: estado + regras + IA |
| Mapa | PixiJS ou Phaser (WebGL) — a decidir na Fase 1 |
| Interface | React |
| Mobile | Capacitor (iOS e Android) |
| Desktop | Tauri (Steam) |
| Save | Local, JSON versionado; nuvem via Game Center, Google Play Games e Steam Cloud |

## Estrutura do repositório

```
MareTenebrosum/
├── docs/
│   └── GDD.md        # Documento de design do jogo
├── CLAUDE.md         # Convenções para sessões do Claude Code
└── README.md
```

Estrutura planejada para o código (criada na Fase 1):

```
packages/
├── engine/   # regras, estado do jogo e IA — sem dependência de gráficos
└── client/   # mapa (PixiJS/Phaser) e interface (React)
```

## Como rodar

Ainda não há código executável. Esta seção será preenchida na Fase 1 com os comandos de instalação, desenvolvimento e testes.

## Roteiro

Cada fase termina com algo jogável.

1. **Fundação:** gerador de mapa, unidades andando, turnos, névoa de guerra.
2. **Colônia:** fundar, alocar colonos, produzir, crescer, prédios.
3. **Comércio:** navios, porto europeu, preços dinâmicos, impostos.
4. **Nativos:** aldeias, atitude, comércio, ensino, conflito.
5. **Rivais:** potências com IA, diplomacia básica, combate.
6. **Independência:** sinos, personagens, declaração, guerra final.
7. **Acabamento:** arte final, som, tutorial, equilíbrio, UX mobile.
8. **Lançamento:** testes fechados, lojas, Steam.
9. **Expansões:** Vinland, Oceania, África.

## Convenções

- **Branches:** `main` é estável. Todo trabalho acontece em branches com nomes descritivos, por exemplo `feat/fase-1-gerador-de-mapa` ou `fix/movimento-em-rios`.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- **Código:** TypeScript estrito, sem `any` nem `as`; `async/await`; exports nomeados; early returns.
- **Idioma:** documentação em português; código (nomes de variáveis, funções, tipos) em inglês.

## Licença

Todos os direitos reservados. Este projeto não é open source.
