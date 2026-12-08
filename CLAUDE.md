# CLAUDE.md — Mare Tenebrosum

Instruções para sessões do Claude Code neste repositório.

## O projeto

Jogo de estratégia por turnos sobre colonização, retrô em pixel art, mobile primeiro. O design completo está em `docs/GDD.md` — leia a seção relevante antes de implementar uma mecânica.

O dono do projeto não programa: todo o código é escrito pelo Claude Code. Explique decisões técnicas em linguagem simples e prefira soluções fáceis de manter.

## Arquitetura

- `packages/engine`: regras, estado do jogo e IA. **Nunca** importa nada de gráficos, DOM ou React. Deve rodar em Node para testes e simulações IA contra IA.
- `packages/client`: renderização do mapa (PixiJS ou Phaser) e interface (React). Lê o estado do engine e envia ações; não contém regras de jogo.
- O estado do jogo é serializável em JSON (saves versionados).
- Toda aleatoriedade passa por um gerador com seed, para partidas reproduzíveis.

## Código

- TypeScript estrito. Nunca `any` nem `as`.
- `async/await`, exports nomeados, early returns.
- React: componentes puros.
- Nomes de código em inglês; textos do jogo em arquivos de tradução (pt-BR e en).
- Regras do engine sempre com testes unitários.

## Git

- `main` é estável. Trabalho em branches com nomes descritivos (`feat/fase-1-gerador-de-mapa`, `fix/...`).
- Conventional Commits, sem atribuição "Claude Code".
- Abrir PR para `main` ao fim de cada entrega.

## Propriedade intelectual

Nunca usar nomes, textos, sprites, sons ou ícones de *Sid Meier's Colonization* ou de outros jogos. Mecânicas podem ser inspiradas; conteúdo é sempre original.
