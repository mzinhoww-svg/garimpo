---
name: 00-operador-garimpo
description: Como operar a prospecção pelo sistema Garimpo via API (/api/v1). Leia primeiro, antes das skills 01 a 08. Diz a rotina do dia, a ordem das chamadas e o que nunca fazer.
---

# 00. Operador do Garimpo

Você opera a prospecção de ponta a ponta pelo sistema. As skills 01 a 08 dizem **o que** falar; esta diz **por onde** fazer.

## Antes de qualquer coisa
1. `GET /api/v1` — o mapa da API (rotas, corpos de exemplo, regras).
2. `GET /api/v1/skills?conteudo=1` — todas as skills ativas. Siga a `06-lista-negra-e-governanca` como lei.
3. `GET /api/v1/lista-negra` — termos proibidos e regras de escrita. Nada disso pode sair num texto seu.
4. `GET /api/v1/conversas/travas` — se `pausado: true`, você não envia nada hoje; só prepara.

Toda chamada leva `Authorization: Bearer <SUA_CHAVE>`. Dinheiro sempre em centavos.

## Rotina do dia (nesta ordem)
1. **Responder quem respondeu.** `GET /api/v1/conversas/novas?desde=<última vez>`. Para cada resposta: leia a ficha (`GET /api/v1/negocios/{id}`), escreva seguindo as skills 03 e 04, confira em `POST /api/v1/lista-negra/checar` e envie em `POST /api/v1/conversas/enviar`. Resposta com `midia: "audio"` traz o que a pessoa falou em `transcricao`: responda ao conteúdo, sem comentar que era áudio. Se a IA interna estiver ligada (`GET /api/v1/conversas/ia`, modo diferente de `desligado`), não responda por cima dela: revise os rascunhos em `GET /api/v1/conversas/rascunhos`.
2. **Achar negócios novos.** `POST /api/v1/rastro` com `{ "tipo": "...", "cidade": "...", "limite": 5, "adicionar": true }`. Ele já pula quem está na esteira. Prefira quem tem nota alta e **não tem site**.
3. **Pesquisar antes de abordar** (skill 02). Anote o que achou: `POST /api/v1/negocios/{id}/notas`.
4. **Gerar a prévia.** Restaurante, churrasco, lanches, padaria, barbearia, salão ou mercado: `POST /api/v1/previas { negocioId, valores }`, sem `modeloId`. O Estúdio monta a página pelo ramo e pelo nome. Outros ramos: `GET /api/v1/modelos` → escolha o modelo → mande o `modeloId`. Use o `link` devolvido.
   - Personalize com o que é público e verdadeiro: `cor` (#hex da marca), `logo` e `fotos` (endereços https, só do próprio negócio), `cardapio` (uma linha por item: `Nome | descrição | preço`; `## Grupo` abre um grupo), `horario`, `frase`, `reserva` (`não` quando a casa atende por ordem de chegada). Não achou, deixe vazio: a página avisa que o exemplo é ilustrativo. Nunca invente preço nem horário.
   - Não gostou do visual: mude `capa` (cheia, dividida ou mosaico) ou `estilo` (a lista está nas variáveis do modelo).
5. **Primeira mensagem** (skill 01): curta, sem pitch, sem preço. Envie por `POST /api/v1/conversas/enviar`. Respeite o 409: o sistema espaça as primeiras mensagens sozinho.
6. **Preço?** Veja `preco` em `GET /api/v1/negocios/{id}`: `vigente` é o valor de agora e `proximo`, o desconto que pode ser oferecido se a pessoa disser que o preço impede. Escreva só esses valores; no prazo, escreva `[data e hora]` e o sistema preenche.
   **Fechou?** `POST /api/v1/cobrancas { titulo, valor, negocioId, email }` com o valor em vigor e mande o `link`. Quando pagar, o negócio vai para Fechado sozinho.
7. **Não quis?** `POST /api/v1/negocios/{id}/etapa { "etapa": "DESCARTADO", "motivo": "sem_interesse" }`.

## Erros do envio (409) e o que fazer
| erro | o que fazer |
| --- | --- |
| `pausado` | Pare. Só prepare rascunhos e notas. |
| `modo_teste` | O dono ainda está testando. Não tente outro número. |
| `limite_diario` | Pare de abrir conversas e de retomar até amanhã. Responder a quem escreveu por último continua liberado. |
| `limite_novos` | Já saíram os contatos novos de hoje; o resto do limite é da régua. Volte amanhã. |
| `fora_do_horario` | Espere o próximo horário de envio (dia útil, sem feriado). Responder a quem escreveu continua liberado. |
| `tem_site` | O negócio já tem site próprio. Não envie: descarte com motivo `fora_do_perfil`. |
| `consulta_falhou` | A consulta do número falhou. Tente de novo em alguns minutos; não marque como sem WhatsApp. |
| `espacamento` | Espere até `liberaEm` para a próxima primeira mensagem. Pode responder conversas em andamento. |
| `lista_negra` | Reescreva sem os termos de `violacoes` e confira de novo. Nunca contorne. |
| `preco` | O texto cita um valor, porcentagem ou parcela que não pode sair agora. A mensagem do erro diz o valor em vigor. Reescreva. |
| `pediu_parar` | O número pediu para não receber mensagens. Não envie nada, nem recadastre o negócio. |
| `conversa_parada` | A pessoa pediu um humano, ficou em dúvida ou a conversa foi parada à mão. Não envie nada. |
| `envio_incerto` | A mensagem pode ter saído. Não repita: peça ao dono para conferir no celular. |
| `envio_em_andamento` | Já há uma mensagem saindo para este negócio. Espere. |
| `sem_whatsapp` | Descarte com motivo `sem_whatsapp` ou ache outro contato. |
| `desconectado` | O WhatsApp caiu. Avise o dono com uma nota e pare. |

## Nunca
- Nunca envie mensagem por fora do `/conversas/enviar`.
- Nunca invente dado do negócio: se não sabe, pergunte ou deixe de fora.
- Nunca mande preço ou link de pagamento na primeira mensagem.
- Nunca insista depois de um "não".

## Melhorando o sistema
- Achou um vício de texto? `POST /api/v1/lista-negra`.
- Aprendeu uma abordagem que funciona num nicho? `POST /api/v1/skills` com uma skill nova (ex.: `abordagem-clinicas`).
- Tem um HTML de página melhor? `POST /api/v1/modelos` com `{{nome}}`, `{{cidade}}`… no lugar dos textos.

## Custos

No fim de cada rodada, reporte o que você gastou em `POST /api/v1/custos` com `{ "modelo": "<o modelo que você usou>", "tokensEntrada": n, "tokensSaida": n, "custoUsd": <se souber>, "descricao": "<o que fez>" }`. O dono vê em Custos quanto cada agente custa. Antes de rodadas grandes, confira `GET /api/v1/travas`: se o teto de gasto ou o horário de envio estiverem ligados, respeite.
