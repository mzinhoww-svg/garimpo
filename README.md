<p align="center"><a href="#bugs-e-prs"><img src="https://img.shields.io/badge/%F0%9F%90%9E%20Bugs%20e%20PRs-leia%20antes%20de%20abrir-ef4444?style=for-the-badge" alt="Bugs e PRs: leia antes de abrir"></a></p>

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-escuro.png">
  <img src="docs/logo.png" alt="garimpo" width="320">
</picture>

**Prospecção do começo ao fim: do Google Maps ao Pix, sem planilha no meio.**

Acha o negócio, gera a prévia, conversa no WhatsApp, rastreia o clique e cobra. Grátis, aberto e com as suas próprias contas.

[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-22c55e?style=flat-square)](./LICENSE)
[![Node 20.19+](https://img.shields.io/badge/node-20.19%2B-3b82f6?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![Next.js 16](https://img.shields.io/badge/next.js-16-111111?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/react-19-4f46e5?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![WhatsApp](https://img.shields.io/badge/WhatsApp-QR%20%2B%20Evolution%20%2B%20Meta%20%2B%20Z--API-25D366?style=flat-square&logo=whatsapp&logoColor=white)](#o-que-o-sistema-reúne)
[![Open source](https://img.shields.io/badge/open%20source-0800-e3ad35?style=flat-square)](#)

<br />

<a href="#instalação-rápida"><img src="https://img.shields.io/badge/%E2%AC%87%20Como%20instalar-1b1f26?style=for-the-badge" alt="Como instalar" height="44" /></a>
&nbsp;
<a href="https://chat.whatsapp.com/GBKvnYBUEaaBqsJtzibh4r?s=cl&p=i&iam=2"><img src="https://img.shields.io/badge/Comunidade%20no%20WhatsApp-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" alt="Comunidade no WhatsApp" height="44" /></a>

</div>

## 🚧 Pedágio

O Garimpo é grátis para sempre. O pedágio não custa nada, só faz isso aqui antes de instalar:

- [ ] [Seguir o @mongarde no X](https://x.com/mongarde)
- [ ] [Cadastrar seu projeto no ranking do Mamãe Virei Dev](https://mamaevireidev.com.br)
- [ ] [Dar uma estrela no Clara Finance](https://github.com/cesaroeduardo/clara-finance?utm_source=mamaevireidev&utm_medium=ranking&utm_campaign=clara-finance&mvd_cid=zVTQdltE9CLQS7Yf), projeto de um amigo
- [ ] [Visitar o deidegraca.com.br](https://deidegraca.com.br)
- [ ] [Entrar na comunidade do X no WhatsApp](https://chat.whatsapp.com/GBKvnYBUEaaBqsJtzibh4r?s=cl&p=i&iam=2)
- [ ] ⭐ Dar uma estrela aqui no Garimpo

Dentro do sistema, a seção **Pedágio** tem os mesmos links. E se o Garimpo te ajudou, [me paga um cafezinho](https://deidegraca.com.br) ☕.

## Instalação rápida

Precisa do [Node.js 20.19+](https://nodejs.org) (Mac, Windows ou Linux).

```bash
git clone https://github.com/matheusmongarde/garimpo.git
cd garimpo
npm install
npm run setup     # escolhe o banco, gera o .env, instala Rastro e WhatsApp
npm run tudo      # sobe o sistema + Rastro + WhatsApp + voz
```

Abra **http://localhost:3000**. A primeira tela cria a sua conta (nome, e-mail, senha) e depois pergunta, um por vez, o checkout, o WhatsApp, o Rastro e o e-mail. Todo passo tem **pular por agora**: dá para ligar depois em **Conexões**.

> Sem paciência? `npm install && npm run dev` já funciona com banco local, sem setup nenhum. Rastro e WhatsApp você liga depois.

**Já tem o Garimpo instalado?** Pare o sistema, faça uma cópia da pasta `dados` e rode `git pull && npm install && npm run setup && npm run tudo`. O banco não é mexido, só ganha colunas e tabelas novas. A página **Obrigado e novidades** avisa quando sai versão nova.

## Atualizações

- **03/12/2026 · v0.3: território, mira, prévias no ar e rastreamento.**
  - **Mapa de oportunidades:** toda busca fica guardada, com mapa de calor e o raio-x de quem ninguém abordou ainda.
  - **Garimpar ao redor:** clique num negócio no mapa, escolha 5, 10, 20 ou 50 km e os nichos (mesmo tipo, outros, mistura ou os seus), e o Garimpo varre a área.
  - **Rastro mais rápido:** lê a lista do Maps direto do JSON, sem abrir lugar por lugar. Ao estourar o tempo, devolve o que já achou em vez de perder tudo.
  - **"Só sem site" de verdade:** Instagram, Facebook, Linktree e WhatsApp não contam como site, e o link aparece clicável no cartão.
  - **Todas as fontes juntas:** Rastro, Google Places, Serper e OpenStreetMap buscam ao mesmo tempo, com o ícone de cada uma, e o repetido vira um lugar só.
  - **Prévias no Cloudflare Pages:** cada prévia vira um site próprio (`negocio.seu-projeto.pages.dev`), no ar mesmo com o seu computador desligado. O passo a passo do token está em Conexões → Publicação.
  - **Rastreamento:** quem abriu cada prévia, onde clicou (mapa de calor em cima da prévia de verdade), até onde rolou e quem foi pro WhatsApp.
  - **Vende qualquer coisa:** em Conta e sistema → "O que você vende" (site, marketing, social media, sistema, produto, serviço). A chance no mapa e a IA se ajustam.
  - **Visual novo:** Visão geral redesenhada, topo com o nome da tela e a pílula claro/escuro, troca de tema sem piscar (inclusive no mapa) e a página **Obrigado e novidades** com as estrelas contando ao vivo.
  - Achados e ideias do [@vallades](https://github.com/vallades) (PRs [#4](https://github.com/matheusmongarde/garimpo/pull/4), [#5](https://github.com/matheusmongarde/garimpo/pull/5) e [#6](https://github.com/matheusmongarde/garimpo/pull/6)), do [@ramosxzz](https://github.com/ramosxzz) ([PR #8](https://github.com/matheusmongarde/garimpo/pull/8)), do [@joaovitormarquesdev](https://github.com/joaovitormarquesdev) ([issue #10](https://github.com/matheusmongarde/garimpo/issues/10) e [PR #11](https://github.com/matheusmongarde/garimpo/pull/11)) e do [@codelemos](https://github.com/codelemos) ([issue #7](https://github.com/matheusmongarde/garimpo/issues/7)). As correções foram reescritas aqui, com teste. Valeu, pessoal!
- **30/11/2026 · v0.2: IA, voz, travas e custos.** Conversas com cara de WhatsApp, áudio transcrito, IA que responde (rascunho ou sozinha) com Claude, ChatGPT, Gemini, Grok, DeepSeek ou OpenRouter, voz grátis no seu computador e ElevenLabs (inclusive a sua voz clonada), travas com teto de gasto e o módulo de Custos. Pedido do [@Casmei](https://github.com/Casmei) nas issues [#1](https://github.com/matheusmongarde/garimpo/issues/1) e [#2](https://github.com/matheusmongarde/garimpo/issues/2). Valeu!

## Sobre

Sistema de prospecção completo, aberto e grátis. Você baixa, sobe onde quiser (seu computador, uma VPS, a Vercel) e liga as suas próprias contas.

> Nada de chave minha aqui dentro: cada pessoa cola as dela no painel, e elas ficam cifradas no seu banco.

## O que o sistema reúne

- **Rastro:** acha negócios no Google Maps com um navegador de verdade, junto com Google Places, Serper e OpenStreetMap.
- **Oportunidades:** o mapa de tudo que você já garimpou, com mapa de calor, filtros e o **Garimpar ao redor** (raio de 5 a 50 km a partir de um negócio).
- **Esteira:** cada negócio anda sozinho: encontrado → prévia pronta → contatado → respondeu → fechado.
- **Prévias:** importe **qualquer página HTML** e ela vira modelo. Cada negócio ganha um link com o nome, telefone, nota e endereço dele, no painel ou no **Cloudflare Pages**.
- **Rastreamento:** quem abriu, onde clicou (mapa de calor), até onde rolou e quanto tempo ficou em cada prévia.
- **Conversas:** com cara de WhatsApp. QR code (Baileys), Evolution API, API oficial da Meta ou Z-API. Toda mensagem passa por travas (modo teste, limite por dia, intervalo entre mensagens frias) e pela lista negra. Áudio chega transcrito; dá para responder em voz.
- **IA nas conversas:** conecte Claude, ChatGPT, Gemini, Grok, DeepSeek, OpenRouter ou qualquer IA compatível. Ela responde em rascunho ou sozinha, dentro das travas, sabendo o que você vende.
- **Voz:** grave áudio, deixe a IA falar (voz grátis no seu computador, ElevenLabs ou a sua voz clonada).
- **Travas e Custos:** cada trava liga e desliga sozinha, com teto de gasto por dia; e cada token gasto aparece em Custos.
- **Lista negra:** o que nunca pode sair num texto. Bloqueia o envio.
- **Skills dos agentes:** os manuais (SKILL.md) que o seu agente lê. Já vem com as 8 skills do [skill-prospeccao](https://github.com/matheusmongarde/skill-prospeccao) e importa qualquer repositório do GitHub.
- **Cobranças:** link de pagamento por Mercado Pago, Stripe, Asaas ou Pix direto (QR com a sua chave). Pagou, o negócio fecha sozinho.
- **API completa:** tudo que o painel faz, um agente (Claude Code, Codex, n8n…) faz por `/api/v1`.

## Prévias no Cloudflare Pages

1. **Conexões → Publicação → Cloudflare Pages.** O botão **Criar o token no Cloudflare** abre a tela do Cloudflare já com a permissão certa: **Account → Cloudflare Pages → Edit**.
2. Cole o **API token** e o **Account ID** e clique em **Testar**. O projeto (`garimpo-previas`, ou o nome que você escolher) é criado na primeira publicação.
3. Em cada prévia, **Publicar no Cloudflare**. Ou ligue **publicar sozinho cada prévia nova**.

O link que vai para o cliente passa a ser o do Cloudflare, e descartar a prévia tira ela do ar lá também. O primeiro acesso a um endereço novo pode levar 1 ou 2 minutos (o Cloudflare emite o certificado).

> Para o **Rastreamento** e o contador de visitas funcionarem nas prévias do Cloudflare, o painel precisa de um endereço público em `https` (Conta e sistema → endereço público). As prévias servidas pelo próprio painel (`/p/...`) já rastreiam sem nada a mais.

## Banco de dados

| Onde roda | Banco | `DATABASE_URL` |
| --- | --- | --- |
| Seu computador, VPS | SQLite (arquivo em `dados/`) | `file:./dados/garimpo.db` |
| Vercel, ou quer na nuvem | Postgres (Supabase, Neon…) | `postgresql://usuario:senha@host:5432/postgres` |

Trocou a URL? Rode `npm run db` (gera o cliente e cria as tabelas).

**Supabase:** Project Settings → Database → Connection string → URI.

## Subir em produção

### VPS (Ubuntu/Debian)

```bash
npm install && npm run setup     # escolha o banco; o endereço público é o seu domínio
npm run build
npm i -g pm2 && pm2 start ecosystem.config.cjs && pm2 save
```

Na VPS sem tela, o Rastro roda escondido (`GOOGLE_MAPS_HEADLESS=1`, já no `ecosystem.config.cjs`). Se o Google pedir captcha, rode uma busca com tela no seu computador para aquecer o perfil.

### Docker

```bash
npm run setup          # só para gerar o .env com os tokens
docker compose up -d
```

### Vertra Cloud

O `Dockerfile` da raiz já serve para a Vertra (plano Pro ou maior): sistema e WhatsApp por QR code no mesmo app, em 512 MB. Crie a imagem a partir deste repositório, depois um app web na porta 3000 com `APP_SECRET`, `WHATSAPP_TOKEN` (aleatórios) e `APP_URL` (o endereço do app). Banco e sessão do WhatsApp ficam no disco persistente, em `/app`. O Rastro e a voz local ficam de fora: rode-os em outra máquina e informe o endereço em **Conexões**.

### Vercel

1. Crie um banco no Supabase e copie a URI.
2. Importe o repositório na Vercel e crie as variáveis `DATABASE_URL` (Postgres) e `APP_SECRET` (32+ caracteres aleatórios).
3. Deploy. Abra o site e crie a conta.

O Rastro (navegador) e o WhatsApp por QR precisam de uma máquina ligada: rode-os no seu computador ou numa VPS e informe o endereço em **Conexões**. Ou use Evolution, Meta ou Z-API no WhatsApp, que não precisam de nada rodando.

## Modelos de prévia

**Estúdio.** Restaurante, churrasco, lanches, padaria, barbearia, salão e mercado já vêm prontos, com fotos, pedido, reserva e agendamento que chegam escritos no WhatsApp. O nome, a especialidade e o bairro decidem estilo, capa, fotos e cardápio, então dois negócios do mesmo ramo não saem iguais. Dá para trocar cor, logotipo, fotos, cardápio e horário em cada prévia. Fotos do Pexels, de uso comercial livre (`src/lib/estudio/acervo.ts`).

Para qualquer outro ramo, importe o seu HTML:

1. **Prévias e modelos → Importar modelo**: arraste um `.html` (CSS dentro do arquivo, imagens por link).
2. O sistema acha o nome, telefone, endereço, link do WhatsApp e do Maps e sugere a troca. Você confirma.
3. Ou escreva direto no HTML: `{{nome}}`, `{{cidade}}`, `{{telefone}}`, `{{whatsapp_link}}`, `{{endereco}}`, `{{nota}}`, `{{avaliacoes}}`, `{{maps_link}}`, `{{categoria}}`, `{{instagram}}`, `{{foto}}`, `{{iniciais}}`, `{{ano}}`.
4. Qualquer nome novo (`{{slogan}}`) vira um campo na hora de gerar.

A prévia fica em `/p/{link}`, conta as visitas e sai do ar depois de 30 dias (ajustável). Ela roda isolada: o HTML importado não alcança o painel.

## Agentes e API

1. **API e chaves → Nova chave** (uma por agente; o nome aparece no histórico).
2. Cole no seu agente:

```
Você opera a prospecção pelo sistema em https://SEU-ENDERECO.
1. Leia GET /api/v1 (o mapa da API) e GET /api/v1/skills?conteudo=1.
2. Siga a skill 00-operador-garimpo e as de prospecção.
3. Use sempre o header Authorization: Bearer <CHAVE>.
```

O mapa (`GET /api/v1`) lista cada rota com exemplo. OpenAPI em `/api/v1/openapi.json`.

| Área | O que dá para fazer |
| --- | --- |
| Negócios | listar, criar (sem duplicar), editar, mover de etapa, anotar |
| Rastro | buscar no Maps e já pôr na esteira |
| Prévias | criar/editar modelos, gerar prévia, mudar status |
| Conversas | enviar texto ou áudio (com travas), ler respostas novas (com transcrição), todas as conversas, mudar as travas |
| IA | ligar/desligar, sugerir, pedir para a IA escrever e mandar, aprovar rascunhos, clonar voz |
| Travas | ver e mudar cada trava (inclui horário e teto de gasto) |
| Custos | resumo por modelo/função/conversa/agente, reportar gasto do agente, tabela de preços |
| Lista negra | listar, adicionar, conferir e limpar um texto |
| Skills | listar, ler, criar, editar, apagar, importar do GitHub |
| Cobranças | criar link, conferir, marcar paga, cancelar |
| Conexões | ver, salvar chaves, testar |
| Sistema | nome, endereço público, trocar senha |

## Webhooks

Em **Conexões**, cada provedor mostra o endereço para colar no painel dele. Sem webhook também funciona: a página de pagamento confere sozinha quando é aberta.

## Esqueci a senha

- Com e-mail (Resend) ligado: **Esqueci a senha** na tela de entrada.
- Sem e-mail: o link aparece no terminal onde o sistema roda, ou rode `npm run senha`.

## Comandos

| Comando | Faz |
| --- | --- |
| `npm run setup` | instalação guiada no terminal |
| `npm run tudo` | sistema + Rastro + WhatsApp juntos (`-- --prod` em produção) |
| `npm run dev` | só o sistema, em desenvolvimento |
| `npm run build && npm start` | produção |
| `npm run db` | aplica o banco depois de trocar a `DATABASE_URL` |
| `npm run senha` | troca a senha de alguém direto no banco |

## Problemas comuns

- **`better-sqlite3` não instala (npm 11 bloqueando scripts):** `npm approve-scripts better-sqlite3 prisma @prisma/engines` e `npm install` de novo.
- **Rastro "fora do ar":** ele está rodando? `npm run tudo`, ou `npm start` dentro de `servicos/rastro`.
- **Captcha do Google:** abra a janela do Chromium do Rastro e resolva. Diminua `RASTRO_LIMITE_HORA` no `servicos/rastro/.env`.
- **Imagem da tela de entrada:** troque `public/entrada.jpg` (ou use .png/.webp).
- **Logo:** os arquivos ficam em `marca/` (símbolo em SVG) e `docs/` (PNG claro e escuro).

## Estrutura

```
src/app/(painel)   telas do painel
src/app/api/v1     API dos agentes
src/lib            regras: conversa, travas, checkout, WhatsApp, prévias, lista negra, skills
prisma/            banco (schema.base.prisma vira SQLite ou Postgres)
servicos/rastro    buscador do Google Maps (Playwright)
servicos/whatsapp  WhatsApp por QR code (Baileys)
skills/            skills que entram na instalação
```

## Tecnologias

- **Painel e API:** Next.js 16, React 19, TypeScript e Tailwind CSS 4.
- **Banco:** Prisma 7 com SQLite (local) ou Postgres (Supabase, Neon).
- **Rastro:** Playwright (Chromium) lendo o Google Maps, mais Google Places, Serper e OpenStreetMap.
- **Mapa:** MapLibre GL.
- **WhatsApp:** Baileys (QR), Evolution API, Meta Cloud API e Z-API.
- **Publicação:** Cloudflare Pages (upload direto, sem `wrangler`).

## Dados e segurança

- O banco local fica em `dados/garimpo.db`. O Garimpo faz uma cópia dele por dia em `dados/copias` (Conta e sistema → Cópia de segurança), com as 7 últimas guardadas e botão para baixar. Guarde uma também fora da máquina.
- Para voltar uma cópia: pare o sistema, guarde o `dados/garimpo.db` atual com outro nome, apague `garimpo.db-journal`, `garimpo.db-wal` e `garimpo.db-shm` se existirem, ponha a cópia no lugar como `dados/garimpo.db`, rode `npm run db` e ligue de novo. Na Vertra, em vez do `npm run db`, apague também `dados/.banco-vertra`: a partida atualiza as tabelas. Use o mesmo `APP_SECRET`, senão as chaves das Conexões precisam ser preenchidas outra vez.
- **Não publique `dados/`, o `.env`, tokens, chaves ou sessões do WhatsApp** em commits, pacotes ou capturas de tela.
- As chaves das conexões ficam cifradas (AES-256) no seu banco; a tela só mostra o final delas.
- As prévias rodam isoladas (sandbox): o HTML importado não alcança o painel. O rastreamento não usa cookie nem guarda dado pessoal de quem visita.

## Projeto

Garimpo é desenvolvido por [Matheus Mongarde](https://github.com/matheusmongarde). MIT: use, mude, venda o seu serviço com ele.

### Agradecimentos

O Garimpo não aceita PR: cada ideia é testada e reescrita aqui, para não quebrar o contexto das atualizações. Mas quem achou o problema ou deu a ideia leva o nome aqui:

- [@Casmei](https://github.com/Casmei): pediu a IA por chave de API e a transcrição de áudio ([issues #1](https://github.com/matheusmongarde/garimpo/issues/1) e [#2](https://github.com/matheusmongarde/garimpo/issues/2)), que viraram a v0.2.
- [@vallades](https://github.com/vallades): busca que não perde tudo no timeout, link do site clicável, redes sociais fora do "só sem site" e o erro de hidratação causado por extensões ([PRs #4](https://github.com/matheusmongarde/garimpo/pull/4), [#5](https://github.com/matheusmongarde/garimpo/pull/5) e [#6](https://github.com/matheusmongarde/garimpo/pull/6)).
- [@ramosxzz](https://github.com/ramosxzz): busca no Maps mais rápida e sem perder resultado no timeout ([PR #8](https://github.com/matheusmongarde/garimpo/pull/8)).
- [@joaovitormarquesdev](https://github.com/joaovitormarquesdev): o diagnóstico completo do "só sem site" vazio e do timeout ([issue #10](https://github.com/matheusmongarde/garimpo/issues/10) e [PR #11](https://github.com/matheusmongarde/garimpo/pull/11)).
- [@codelemos](https://github.com/codelemos): o painel sem JavaScript quando aberto por `127.0.0.1` ([issue #7](https://github.com/matheusmongarde/garimpo/issues/7)).

E obrigado a cada pessoa que deu uma estrela. ⭐

### Comunidade

Entre na [comunidade do X no WhatsApp](https://chat.whatsapp.com/GBKvnYBUEaaBqsJtzibh4r?s=cl&p=i&iam=2) para trocar ideias, tirar dúvidas e receber as novidades primeiro. E não esquece de seguir o [@mongarde](https://x.com/mongarde).

## Bugs e PRs

**Este projeto é de vocês.** O código está inteiro aqui, de graça. Baixe, modifique, adapte para o seu cliente, venda, monte sua empresa em cima dele e vá ganhar dinheiro. Sério, fique à vontade: foi para isso que ele foi aberto.

**Não aceitamos Pull Requests.** 🙏 Não é falta de humildade: PR foge do escopo do projeto e atrapalha o desenvolvimento local. Quer algo diferente? Faça um fork e deixe do seu jeito. Os Pull Requests estão desligados neste repositório.

**Achou um bug ou um problema?** Abra uma [issue](../../issues) contando o que aconteceu e como reproduzir. A gente vai ter o maior prazer do mundo em corrigir. 💚

**Não colocamos empresas comerciais nos nossos projetos.** Todas as funções são grátis, 0800, para todo mundo. Integração, patrocínio ou serviço pago de terceiro não entra, nem por PR nem por issue.

**Bots abrindo PR e issue automática:** economizem seus tokens. Vão ser fechados sem leitura. 😄
