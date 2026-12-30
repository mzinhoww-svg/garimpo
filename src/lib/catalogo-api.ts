/**
 * Mapa da API: o agente lê isto em GET /api/v1 antes de tudo.
 * Também gera o /api/v1/openapi.json.
 */
export type RotaApi = { metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; caminho: string; area: string; faz: string; corpo?: Record<string, unknown>; consulta?: Record<string, string> };

export const ROTAS: RotaApi[] = [
  // Negócios
  { area: "negocios", metodo: "GET", caminho: "/api/v1/negocios", faz: "Lista negócios da esteira.", consulta: { etapa: "ENCONTRADO|PREVIA_PRONTA|CONTATADO|RESPONDEU|FECHADO|DESCARTADO", q: "busca por nome/cidade", limite: "1-200 (padrão 50)" } },
  { area: "negocios", metodo: "POST", caminho: "/api/v1/negocios", faz: "Cria um negócio. Se já existir com o mesmo placeId ou WhatsApp, devolve o existente (novo: false).", corpo: { nome: "Marcenaria Tavares", whatsapp: "19998765432", cidade: "Campinas", categoria: "Barbearia", endereco: "Rua X, 10", site: null, instagram: "@marcenariatavares", nota: 4.8, avaliacoes: 120, linkMaps: "https://maps…", placeId: "ChIJ…", observacoes: "achado pelo agente" } },
  { area: "negocios", metodo: "GET", caminho: "/api/v1/negocios/{id}", faz: "Ficha completa: dados, histórico, conversa, prévias e cobranças." },
  { area: "negocios", metodo: "PATCH", caminho: "/api/v1/negocios/{id}", faz: "Atualiza dados do negócio. retomarEm (AAAA-MM-DD, ou AAAA-MM-DDTHH:MM para uma hora exata) marca quando a IA volta a falar com quem só mandou resposta automática (null desmarca; enviar uma mensagem também desmarca).", corpo: { whatsapp: "19998765432", observacoes: "…", conversaPausada: false, retomarEm: "2027-01-05" } },
  { area: "negocios", metodo: "DELETE", caminho: "/api/v1/negocios/{id}", faz: "Apaga o negócio e tudo dele." },
  { area: "negocios", metodo: "POST", caminho: "/api/v1/negocios/{id}/etapa", faz: "Move de etapa. FECHADO aceita valorFechado em centavos; DESCARTADO aceita motivo.", corpo: { etapa: "DESCARTADO", motivo: "sem_interesse|nao_respondeu|sem_whatsapp|fora_do_perfil|outro", valorFechado: 49700 } },
  { area: "negocios", metodo: "POST", caminho: "/api/v1/negocios/{id}/notas", faz: "Anota algo no histórico.", corpo: { texto: "Dono só atende depois das 18h." } },
  { area: "negocios", metodo: "POST", caminho: "/api/v1/negocios/{id}/ligacoes", faz: "Anota uma ligação. Se a pessoa atendeu, a régua para para este negócio até alguém devolver.", corpo: { atendeu: true, texto: "Pediu para mandar o link de novo." } },
  // Rastro
  { area: "rastro", metodo: "POST", caminho: "/api/v1/rastro", faz: "Busca em todas as fontes ligadas ao mesmo tempo (Rastro, Google Places, Serper, OpenStreetMap) e junta os repetidos. fontes=[...] limita a algumas. Com tipo: vários lugares; com nome: um negócio. adicionar=true já põe na esteira (sem duplicar). semSite=true traz só quem não tem site próprio. Tudo o que vier fica guardado em Oportunidades. Demora de 2 s (só APIs) a 3 min (Rastro).", corpo: { tipo: "barbearia", cidade: "Campinas", limite: 5, semSite: true, adicionar: true } },
  { area: "rastro", metodo: "POST", caminho: "/api/v1/rastro", faz: "Garimpar ao redor: com perto={lat,lng,raioKm} (1 a 100 km) busca o tipo em volta do ponto, em todas as fontes, e só devolve quem cai dentro do raio (limite até 40). cidade fica opcional; origem dá nome ao ponto na busca guardada. Rode uma vez por nicho para cobrir vários.", corpo: { tipo: "pet shop", perto: { lat: -22.8936, lng: -47.0525, raioKm: 10 }, origem: "Clínica Vida", limite: 20 } },
  { area: "rastro", metodo: "GET", caminho: "/api/v1/oportunidades", faz: "Memória de Oportunidades: todo lugar que alguma busca já trouxe (com fontes, quantas vezes apareceu e etapa na esteira) e o histórico de buscas. Filtros: ?cidade=…&busca={id}." },
  { area: "rastro", metodo: "DELETE", caminho: "/api/v1/oportunidades/buscas/{id}", faz: "Apaga uma busca da memória. Lugares achados só por ela vão junto; os que estão na esteira ficam." },
  // Modelos e prévias
  { area: "previas", metodo: "GET", caminho: "/api/v1/modelos", faz: "Lista os modelos de prévia e as variáveis de cada um." },
  { area: "previas", metodo: "POST", caminho: "/api/v1/modelos", faz: "Cria um modelo a partir de um HTML (use {{nome}}, {{cidade}}… ou passe trocas).", corpo: { nome: "Clínica clara", html: "<!doctype html>…{{nome}}…", trocas: [{ de: "Clínica Exemplo", para: "nome" }] } },
  { area: "previas", metodo: "GET", caminho: "/api/v1/modelos/{id}", faz: "Modelo com HTML, variáveis e textos candidatos a variável." },
  { area: "previas", metodo: "PATCH", caminho: "/api/v1/modelos/{id}", faz: "Muda nome, HTML, trocas ou liga/desliga.", corpo: { html: "…", trocas: [], ativo: true } },
  { area: "previas", metodo: "DELETE", caminho: "/api/v1/modelos/{id}", faz: "Apaga o modelo (e as prévias dele)." },
  { area: "previas", metodo: "GET", caminho: "/api/v1/previas", faz: "Lista prévias.", consulta: { negocioId: "opcional" } },
  { area: "previas", metodo: "POST", caminho: "/api/v1/previas", faz: "Gera a prévia de um negócio. Sem modeloId, o Estúdio escolhe a página pelo ramo (restaurante, churrasco, lanches, padaria, barbearia, salão ou mercado) e monta estilo, fotos e cardápio pelo nome. Nos modelos do Estúdio, valores aceita frase, cor (#hex da marca), estilo, capa (cheia, dividida ou mosaico), logo e fotos (https, uma por linha), cardapio (uma linha por item: Nome | descrição | preço | foto; ## abre um grupo), horario, reserva (\"não\" tira a reserva de mesa) e sobre: só o que for verdade. Devolve o link público. Move o negócio para Prévia pronta.", corpo: { negocioId: "…", modeloId: "opcional", valores: { frase: "Corte na hora marcada", cor: "#0b5f6e", cardapio: "## Cortes\nCorte | Tesoura ou máquina | 45,00" } } },
  { area: "previas", metodo: "PATCH", caminho: "/api/v1/previas/{id}", faz: "Muda o status, o modelo ou os valores da prévia, no mesmo link. modeloId \"estudio\" escolhe a página nova pelo ramo; valores substitui os anteriores; mande publicar=true junto para atualizar a página no ar. publicar=true põe (ou atualiza) no Cloudflare Pages e devolve o link de lá; publicar=false tira do ar. DESCARTADA também tira do ar.", corpo: { status: "RASCUNHO|ENVIADA|APROVADA|DESCARTADA", modeloId: "estudio", valores: {}, publicar: true } },
  // Conversas
  { area: "conversas", metodo: "GET", caminho: "/api/v1/conversas/situacao", faz: "Daria para enviar agora? Mostra a trava que bloqueia e o estado do WhatsApp.", consulta: { negocioId: "obrigatório" } },
  { area: "conversas", metodo: "POST", caminho: "/api/v1/conversas/enviar", faz: "Envia pelo WhatsApp passando por todas as travas e pela lista negra. Erro 409 traz o motivo (pausado, modo_teste, limite_diario, espacamento, lista_negra, conversa_parada, pediu_parar, preco, tem_site, limite_novos, fora_do_horario, consulta_falhou, envio_incerto…). envio_incerto: pode ter saído, não repita.", corpo: { negocioId: "…", texto: "Oi, Renata! Vi a marcenaria no Maps…" } },
  { area: "conversas", metodo: "GET", caminho: "/api/v1/conversas/novas", faz: "Respostas que chegaram desde um momento (para o agente responder). Automáticas vêm marcadas. Áudio vem com midia=\"audio\", transcricao e midiaUrl.", consulta: { desde: "ISO 8601 (padrão: 24 h atrás)", automaticas: "1 para incluir" } },
  { area: "conversas", metodo: "POST", caminho: "/api/v1/conversas/audio", faz: "Envia nota de voz. JSON {negocioId, texto}: a Voz ligada (grátis, ElevenLabs, OpenAI) fala o texto. multipart {negocioId, gravacao}: manda um áudio gravado.", corpo: { negocioId: "…", texto: "Oi, Renata! Fiz uma prévia do site de vocês, posso te mandar?" } },
  { area: "conversas", metodo: "POST", caminho: "/api/v1/conversas/transcrever", faz: "Transcreve de novo um áudio recebido (Conexões → Transcrição).", corpo: { eventoId: "…" } },
  { area: "conversas", metodo: "GET", caminho: "/api/v1/conversas/todas", faz: "Todas as conversas do WhatsApp, inclusive de quem não está na esteira (tipo avulsa). Com ?id= de uma avulsa, traz as mensagens.", consulta: { id: "opcional" } },
  { area: "conversas", metodo: "POST", caminho: "/api/v1/conversas/avulsas/{id}/enviar", faz: "Responde numa conversa avulsa (lista negra e modo teste valem). audio=true manda em voz.", corpo: { texto: "…", audio: false } },
  { area: "conversas", metodo: "POST", caminho: "/api/v1/conversas/avulsas/{id}/negocio", faz: "Põe a conversa avulsa na esteira: vira negócio com as mensagens.", corpo: { nome: "Marcenaria Tavares" } },
  { area: "ia", metodo: "GET", caminho: "/api/v1/conversas/ia", faz: "Como a IA interna conversa (modo, voz, instruções, limites) e qual IA/voz está ligada." },
  { area: "ia", metodo: "PUT", caminho: "/api/v1/conversas/ia", faz: "Liga/desliga a IA interna. modo: desligado|rascunho|automatico. voz: nunca|espelhar|sempre.", corpo: { modo: "rascunho", voz: "espelhar", instrucoes: "Faço site com agendamento para clínicas por R$ 1.200…", limitePorConversa: 6, limiteDia: 60, atrasoMinSeg: 25, atrasoMaxSeg: 90 } },
  { area: "ia", metodo: "POST", caminho: "/api/v1/conversas/ia/sugerir", faz: "A IA conectada escreve a próxima mensagem para um negócio, sem enviar.", corpo: { negocioId: "…" } },
  { area: "ia", metodo: "POST", caminho: "/api/v1/conversas/ia/escrever", faz: "Pedir para a IA: diga o que falar, ela escreve no tom da conversa e envia (audio=true manda em voz; enviar=false só devolve o texto).", corpo: { negocioId: "…", instrucao: "confirma o valor e pergunta se dá pra ligar amanhã", audio: true } },
  { area: "ia", metodo: "POST", caminho: "/api/v1/voz/clonar", faz: "Clona a sua voz na ElevenLabs (plano pago lá). multipart: nome + amostras (1 a 5 áudios, ~1-2 min no total). A voz nova já fica ligada." },
  { area: "ia", metodo: "GET", caminho: "/api/v1/conversas/rascunhos", faz: "Rascunhos que a IA deixou para aprovar." },
  { area: "ia", metodo: "POST", caminho: "/api/v1/conversas/rascunhos/{id}", faz: "Aprova (envia, com texto editado ou não) ou descarta um rascunho.", corpo: { acao: "enviar|descartar", texto: "opcional", audio: false } },
  { area: "conversas", metodo: "GET", caminho: "/api/midia/{arquivo}", faz: "Arquivo de áudio de uma mensagem (o midiaUrl)." },
  { area: "conversas", metodo: "GET", caminho: "/api/v1/conversas/travas", faz: "Travas de envio (pausa, modo teste, limite por dia, intervalo)." },
  { area: "conversas", metodo: "PUT", caminho: "/api/v1/conversas/travas", faz: "Muda as travas.", corpo: { pausado: false, somenteTeste: true, numerosTeste: ["11999990000"], limiteDia: 20, intervaloMinSeg: 180, intervaloMaxSeg: 480 } },
  // Travas
  { area: "travas", metodo: "GET", caminho: "/api/v1/travas", faz: "Todas as travas, cada uma com ligado e os valores dela (pausa, modoTeste, limiteDia, espacamento, horario, iaPorConversa, iaPorDia, iaAtraso, teto)." },
  { area: "travas", metodo: "PUT", caminho: "/api/v1/travas", faz: "Muda uma trava só.", corpo: { id: "horario", ligado: true, inicio: "08:00", fim: "19:00", dias: [1, 2, 3, 4, 5] } },
  { area: "travas", metodo: "GET", caminho: "/api/v1/bloqueios", faz: "Números que pediram para parar. Nada sai para eles, nem à mão. Só o painel libera." },
  { area: "travas", metodo: "POST", caminho: "/api/v1/bloqueios", faz: "Inclui um número na lista de quem pediu para parar.", corpo: { numero: "65999990000", motivo: "pediu por telefone" } },
  { area: "travas", metodo: "GET", caminho: "/api/v1/avisos", faz: "Aviso no WhatsApp pessoal do dono: configuração e os últimos 30 avisos, com o estado de cada um." },
  { area: "travas", metodo: "PUT", caminho: "/api/v1/avisos", faz: "Liga, desliga ou muda o número dos avisos. testar=true manda uma mensagem de teste.", corpo: { ligado: true, numero: "65999990000", testar: true } },
  // Régua
  { area: "regua", metodo: "GET", caminho: "/api/v1/regua", faz: "Régua de comunicação: ligada ou não, limites e, de cada negócio, a próxima mensagem (sequência, passo, data) ou por que ela não sai." },
  { area: "regua", metodo: "PATCH", caminho: "/api/v1/regua", faz: "Muda quanto do limite diário de envios pode ir para contatos novos, de 0 a 100%. Só quando o dono pedir. Os outros ajustes da régua são só no painel.", corpo: { novosPct: 30 } },
  { area: "regua", metodo: "GET", caminho: "/api/v1/regua/textos", faz: "Textos de cada passo (versões A e B), quantas vezes cada um saiu e o que trouxe em até 7 dias: resposta, visita, proposta, venda e pedido para parar. Mostra também o que saiu do ar e a sugestão da IA que espera o dono. Mudar texto é só no painel." },
  { area: "regua", metodo: "POST", caminho: "/api/v1/regua/{negocioId}", faz: "Mexe na régua de um negócio. pausar: segura. devolver: volta para a régua (também depois de alguém assumir a conversa). pular: marca o passo da vez como feito, sem enviar. Ligar a régua e aprovar textos é só no painel.", corpo: { acao: "pausar|devolver|pular" } },
  // Vendas
  { area: "vendas", metodo: "GET", caminho: "/api/v1/vendas", faz: "O caminho do primeiro contato ao pagamento: totais, taxas, desconto médio e custo por venda, abertos por ramo, cidade, semana, faixa ou sequência. Cada negócio conta no período do primeiro contato. Com lista, devolve também os negócios por trás do número.", consulta: { p: "semana|4sem|13sem|tudo", de: "2027-01-04", ate: "2027-01-10", ramo: "dentista", cidade: "cuiaba", sequencia: "SEM_RESPOSTA", versao: "A|B", faixa: "manha|almoco|tarde|noite", por: "ramo|cidade|semana|faixa|sequencia", lista: "contatados|link|viram|responderam|proposta|pagaram|pararam|desconto|ligacoes|recebidos" } },
  // Custos
  { area: "custos", metodo: "GET", caminho: "/api/v1/custos", faz: "Quanto a IA, a transcrição e a voz gastaram: por modelo, função, conversa, agente externo e dia.", consulta: { periodo: "hoje|7d|30d|mes" } },
  { area: "custos", metodo: "POST", caminho: "/api/v1/custos", faz: "O agente externo reporta o que gastou (soma na chave dele).", corpo: { modelo: "claude-sonnet-5-5", tokensEntrada: 12000, tokensSaida: 900, custoUsd: null, negocioId: "opcional", descricao: "respondi 3 leads" } },
  { area: "custos", metodo: "GET", caminho: "/api/v1/custos/precos", faz: "Tabela de preços usada no cálculo." },
  { area: "custos", metodo: "PUT", caminho: "/api/v1/custos/precos", faz: "Muda preços (manda só o que mudar).", corpo: { dolar: 5.4, ia: { "claude-sonnet-5-5": { entrada: 2, saida: 10 } } } },
  // Lista negra
  { area: "lista-negra", metodo: "GET", caminho: "/api/v1/lista-negra", faz: "Itens ativos, separados em termos proibidos e regras de escrita." },
  { area: "lista-negra", metodo: "POST", caminho: "/api/v1/lista-negra", faz: "Adiciona um item.", corpo: { termo: "alavancar", tipo: "PALAVRA|FRASE|REGEX|REGRA", substituicao: "aumentar", motivo: "jargão" } },
  { area: "lista-negra", metodo: "PATCH", caminho: "/api/v1/lista-negra/{id}", faz: "Liga, desliga ou edita.", corpo: { ativo: false } },
  { area: "lista-negra", metodo: "DELETE", caminho: "/api/v1/lista-negra/{id}", faz: "Apaga o item." },
  { area: "lista-negra", metodo: "POST", caminho: "/api/v1/lista-negra/checar", faz: "Confere um texto antes de enviar.", corpo: { texto: "…" } },
  { area: "lista-negra", metodo: "POST", caminho: "/api/v1/lista-negra/limpar", faz: "Troca o que tem substituição e diz o que sobrou.", corpo: { texto: "…" } },
  // Skills
  { area: "skills", metodo: "GET", caminho: "/api/v1/skills", faz: "Lista as skills ativas (nome, descrição). conteudo=1 traz o SKILL.md inteiro.", consulta: { conteudo: "1 para incluir o texto", todas: "1 para incluir desligadas" } },
  { area: "skills", metodo: "GET", caminho: "/api/v1/skills/{slug}", faz: "Uma skill com o SKILL.md e os arquivos de apoio." },
  { area: "skills", metodo: "POST", caminho: "/api/v1/skills", faz: "Cria ou substitui uma skill.", corpo: { slug: "abordagem-clinicas", conteudo: "---\nname: …\ndescription: …\n---\n# …", referencias: [{ nome: "exemplos.md", conteudo: "…" }] } },
  { area: "skills", metodo: "PUT", caminho: "/api/v1/skills/{slug}", faz: "Edita uma skill (conteúdo, nome, descrição, ativa).", corpo: { conteudo: "…", ativa: true } },
  { area: "skills", metodo: "DELETE", caminho: "/api/v1/skills/{slug}", faz: "Apaga a skill." },
  { area: "skills", metodo: "POST", caminho: "/api/v1/skills/importar", faz: "Importa todas as skills de um repositório do GitHub.", corpo: { repo: "https://github.com/dono/repo", token: "opcional, só para privado" } },
  // Cobranças
  { area: "cobrancas", metodo: "GET", caminho: "/api/v1/cobrancas", faz: "Lista cobranças.", consulta: { status: "ABERTA|PENDENTE|PAGA|CANCELADA|SUBSTITUIDA|EXPIRADA", negocioId: "opcional" } },
  { area: "cobrancas", metodo: "POST", caminho: "/api/v1/cobrancas", faz: "Cria um link de pagamento no checkout ligado. valor em centavos. Com negocioId, só o valor em vigor do negócio (campo preco em GET /negocios/{id}).", corpo: { titulo: "Site profissional", valor: 49700, negocioId: "…", email: "cliente@email.com", nomeCliente: "Renata Tavares", descricao: "…", validadeDias: 7 } },
  { area: "cobrancas", metodo: "GET", caminho: "/api/v1/cobrancas/{id}", faz: "Uma cobrança (pergunta ao provedor se já foi paga)." },
  { area: "cobrancas", metodo: "PATCH", caminho: "/api/v1/cobrancas/{id}", faz: "Marca como paga (Pix direto) ou cancela.", corpo: { status: "PAGA|CANCELADA" } },
  // Conexões e sistema
  { area: "conexoes", metodo: "GET", caminho: "/api/v1/conexoes", faz: "Provedores ligados e campos preenchidos (segredos só com os 4 últimos caracteres)." },
  { area: "conexoes", metodo: "PUT", caminho: "/api/v1/conexoes/{grupo}/{provedor}", faz: "Salva as chaves de um provedor e liga. grupo: checkout|whatsapp|rastro|email|ia|transcricao|voz.", corpo: { valores: { accessToken: "APP_USR-…" }, ativar: true } },
  { area: "conexoes", metodo: "POST", caminho: "/api/v1/conexoes/{grupo}/{provedor}/testar", faz: "Testa as chaves salvas." },
  { area: "sistema", metodo: "GET", caminho: "/api/v1/sistema", faz: "Nome, endereço público e números da semana." },
  { area: "sistema", metodo: "PUT", caminho: "/api/v1/sistema", faz: "Muda nome do sistema, endereço público e validade das prévias.", corpo: { nomeSistema: "Garimpo", appUrl: "https://…", validadePreviaDias: 30 } },
  { area: "sistema", metodo: "POST", caminho: "/api/v1/sistema/senha", faz: "Troca a senha de um usuário do painel (exige a senha atual).", corpo: { email: "voce@email.com", senhaAtual: "…", novaSenha: "…" } },
  { area: "sistema", metodo: "GET", caminho: "/api/v1/copias", faz: "Cópias do banco guardadas (7 diárias e 5 feitas à mão), com tamanho e quantos negócios cada uma tem." },
  { area: "sistema", metodo: "POST", caminho: "/api/v1/copias", faz: "Faz uma cópia do banco agora e confere." },
  { area: "sistema", metodo: "GET", caminho: "/api/v1/copias/{arquivo}", faz: "Baixa uma cópia (arquivo SQLite). Tem os dados de todos os contatos: guarde em lugar seguro." },
];

export const AREAS: Record<string, string> = {
  negocios: "Esteira: cada negócio, a etapa e o histórico.",
  rastro: "Achar negócios no Google Maps.",
  previas: "Modelos (HTML) e prévias geradas para cada negócio.",
  conversas: "WhatsApp com travas: o único caminho de envio.",
  "lista-negra": "O que nunca pode sair num texto.",
  skills: "Manuais dos agentes (SKILL.md).",
  cobrancas: "Links de pagamento no checkout ligado.",
  ia: "A IA interna que responde as conversas (rascunho ou automático) e a voz.",
  conexoes: "Chaves de checkout, WhatsApp, Rastro, e-mail, IA, transcrição e voz.",
  regua: "Retomadas automáticas: quem não respondeu, viu a prévia, sumiu, recebeu o preço ou está com Pix em aberto.",
  vendas: "Do primeiro contato ao pagamento: quantos passam em cada etapa e quanto custa cada venda.",
  travas: "Cada trava liga e desliga sozinha: pausa, modo teste, limites, horário, IA e teto de gasto.",
  custos: "Gasto com IA, transcrição e voz, e o que os agentes externos reportam.",
  sistema: "Ajustes gerais e senha.",
};
