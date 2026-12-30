# Locked decisions — Garimpo

| locked | key | value | scope |
| --- | --- | --- | --- |
| 2026-11-24 | preço | grátis para sempre, MIT; o "preço" é seguir @mongarde no X | projeto |
| 2026-11-24 | visual | identidade própria; nada de cores nem composição do Olimpo/Mamãe Virei Dev; limpo, sem cara de IA | design |
| 2026-11-24 | instalação | baixa do GitHub, roda em Mac/Windows/Linux/VPS/Vercel; toda chave entra pelo painel | produto |
| 2026-11-24 | integrações | checkout, WhatsApp, banco e e-mail trocáveis; nada fixo num provedor | produto |
| 2026-11-24 | API | tudo que o painel faz, a API faz (inclui skills, lista negra, conexões, senha) | API |
| 2026-11-30 | modelos de prévia | clínica, editorial e bento da Korely vêm prontos; importar HTML continua | prévias |
| 2026-11-30 | travas | módulo próprio (Travas); cada trava liga, desliga e se ajusta sozinha | produto |
| 2026-11-30 | custos | módulo Custos mede tokens e custo por IA, modelo, função, conversa e agente externo | produto |
| 2026-12-03 | rastro fontes | Rastro (scraper), Google Places e OpenStreetMap (e Serper) buscam juntos; repetidos viram um lugar só | rastro |
| 2026-12-03 | oportunidades | toda busca fica guardada com todos os lugares, mesmo fora da esteira; é o mapa de calor/detetive do território | oportunidades |
| 2026-12-03 | PRs externos | nada no GitHub sem pedido; PR/issue de terceiros não é verdade: conferir no código e implementar o melhor sem quebrar | projeto |
| 2026-12-03 | tema | pílula lua/sol no topo (padrão do Zapflow); troca com um fade só, sem piscar; o mapa segue o tema do painel | interface |
| 2026-12-03 | garimpar ao redor | negócio do mapa vira alvo; raio 5/10/20/50 km; mesmo tipo, outros nichos ou mistura; só entra quem cai no raio; API faz igual (perto) | oportunidades |
| 2026-12-03 | topo | barra no estilo do Zapflow: nome da tela + data à esquerda, pílula de tema no meio, atalhos redondos; páginas sem sobrelinha/título repetido | interface |
| 2026-12-03 | prévias no ar | Cloudflare Pages (upload direto): cada prévia num branch próprio, <slug>.<projeto>.pages.dev; descartar tira do ar | prévias |
| 2026-12-03 | oferta | o Garimpo vende qualquer coisa: "O que você vende" muda a chance no mapa e o que a IA fala | produto |
| 2026-12-03 | novidades | página Obrigado com estrelas ao vivo e as novidades de cada versão; bolinha no topo até ver | comunidade |
| 2026-12-03 | topo alinhado | pílula de tema sempre no centro exato (grade 1fr·auto·1fr em toda largura); botões redondos 38 px que não encolhem; Conexões em grade 4×2 |
| 2026-12-03 | menu lateral | rola também recolhido (etiqueta fixed), item da tela atual sempre visível, compacta em tela baixa |
| 2026-12-03 | token Cloudflare | passo a passo + desenho do formulário + link que abre o token já com Cloudflare Pages · Edit |
| 2026-12-03 | SMS/Zenvia | DESCARTADO: não existe chave compartilhada do dono para outras pessoas; cada um liga a sua |
| 2026-12-03 | PageCraft nas prévias | FUTURO, não neste commit |
| 2026-12-03 | rastreamento | script mínimo na prévia (sendBeacon, sem cookie): abriu, clique com posição, rolagem, tempo; página /rastreamento com mapa de calor sobre a prévia real; visita logada não conta |
| 2026-12-03 | visão geral | composição da referência: cartão de números + etapas com rostos, cartão do faturado com azulejos, abas flutuantes e painel noturno com lista e detalhe |
| 2026-12-03 | topo à prova de cache | grade e tamanhos do topo em style inline: não somem se o CSS do dev chegar velho |
| 2026-12-03 | cafezinho | cartão na página Obrigado: xícara com vapor (CSS puro) e link para deidegraca.com.br |
| 2026-12-03 | busca → oportunidades | o Rastro mostra novos x já conhecidos e linka /oportunidades?busca=<id> já filtrado; Oportunidades se atualiza ao voltar para a aba |
| 2026-12-30 | Estúdio de prévias | o modelo guarda só o ramo; a página é montada na hora por `src/lib/estudio` (19 estilos, 3 capas, fotos por especialidade, pedido e agenda no WhatsApp); fotos e fontes sobem junto no Cloudflare; prévias antigas não mudam |
