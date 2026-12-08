# Revisão geral pré-MVP (Fase 8)

Revisão de todo o código, das interações, da interface e da usabilidade, feita em dezembro de 2026 ao fim das fases 1 a 7.

## Como foi feita

- **Motor:** leitura das regras, 100 testes unitários e um novo teste de partidas longas ao acaso (`fuzz.test.ts`). Ele joga 150 turnos com um jogador desastrado, em três seeds, e confere a cada turno que:
  - não há unidades duplicadas nem fora do mapa;
  - nenhum navio "fantasma" carrega unidades;
  - ouro e estoques nunca ficam negativos;
  - o save continua válido.
- **IA:** simulação de 80 turnos em várias seeds, acompanhando colônias, unidades e ouro dos rivais.
- **Cliente:** todos os fluxos testados no navegador, em computador (1280×860) e celular (390×844):
  - partida nova e dicas;
  - colônia;
  - Europa e carta do Rei;
  - aldeias;
  - diplomacia e combate;
  - conselho, declaração e fim de partida.

  Nenhum erro de console apareceu.
- **Tipagem e estilo:** TypeScript estrito, sem `any` nem `as`, lint limpo e CI verde em todas as PRs.

## Corrigido nesta revisão

| Problema | Correção |
| --- | --- |
| Enter ou Espaço num botão focado faziam a ação do botão **e** também encerravam o turno ou pulavam a unidade. | Os atalhos de teclado ignoram teclas vindas de botões e campos, e também quando há uma tela aberta. |
| Esc não fechava o menu ☰. | Agora fecha. |
| Colonos da IA ficavam parados na colônia quando não havia trabalho livre (Fase 7). | Agora saem para fundar outra colônia. |
| A força do Rei desembarcava e atacava no mesmo turno da declaração (Fase 6). | O Rei dá dois turnos de folga, e as tropas que acabaram de desembarcar só marcham no turno seguinte. |

## Problemas conhecidos (não bloqueiam o MVP)

1. **A IA não usa o navio depois do primeiro desembarque.** Se ela desembarca numa ilha pequena, os colonos ficam presos lá. O resultado é que um dos rivais às vezes cresce pouco (1 a 2 colônias em 80 turnos).
2. **A IA não comercia de verdade.** Ela vende o excedente de forma abstrata, sem navios na rota da Europa.
3. **Saves de versões antigas são descartados.** A cada nova versão do save, a partida em andamento some (hoje estamos na v6). Isso é aceitável em desenvolvimento, mas antes do lançamento precisamos de migrações de save.
4. **Foco do teclado nas telas.** As telas sobrepostas não prendem o foco nem o devolvem ao fechar. Isso atrapalha quem joga só com teclado ou com leitor de tela.
5. **Música em aba escondida.** A música continua agendada com a aba em segundo plano (o navegador reduz a frequência, mas não para).
6. **O bilhete do piloto cobre parte do mapa no celular** até ser dispensado.

## Sugestões antes do MVP, por prioridade

### Essenciais

1. ✅ **IA com navio de transporte:** o navio busca colonos que esperam numa colônia costeira e os leva a lugares novos; sem lugar conhecido, explora a costa. A IA sem colônia depois de 6 turnos aceita qualquer terreno que não seja montanha. Em 30 seeds, cada rival tem de 1 a 6 colônias aos 80 turnos (mediana 3; antes, alguns ficavam com 0 ou 1). As viagens de comércio continuam abstratas.
2. ✅ **Migração de saves:** o save fica numa chave fixa, e `migrations.ts` converte versões antigas, uma por vez, a partir da v6.
3. ⏳ **Equilíbrio do fim de jogo com partidas reais:** tamanho da força do Rei, custo dos personagens e o limite de 1800. Depende de partidas de teste de verdade.
4. ✅ **Seletor de idioma** (Português / English) na tela inicial e no menu, salvo para as próximas partidas.

### Importantes

5. **Mais de um save** (três espaços) e exportar/importar a partida em arquivo.
6. **Foco e acessibilidade das telas:** prender o foco, devolvê-lo ao fechar e garantir contraste mínimo nos textos pequenos em itálico.
7. **Pausar a música** quando a aba fica escondida.
8. **Resumo do turno:** um quadro com o que aconteceu no turno dos rivais e do Rei, além da linha do diário.
9. **Desfazer o último movimento** (só movimento, sem combate) para toques errados no celular.

### Desejáveis

10. **PWA instalável e jogável offline**, o primeiro passo rumo às lojas.
11. **Arte final encomendada** e trilha sonora gravada, substituindo a arte e o som sintetizados atuais (tudo original).
12. **Estatísticas de fim de partida:** gráfico de colônias, ouro e rebeldia ao longo dos anos.
13. **Modo "IA contra IA" no cliente**, para assistir e ajustar o equilíbrio.
