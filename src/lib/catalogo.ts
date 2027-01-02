/**
 * Catálogo de integrações: cada provedor, os campos que ele pede e onde achar
 * cada chave. As telas de instalação e de Conexões são montadas daqui; para
 * ligar um provedor novo, basta descrevê-lo aqui e escrever o cliente dele.
 */

export type Campo = {
  id: string;
  rotulo: string;
  /** Guardado cifrado; a tela só mostra os 4 últimos caracteres. */
  secreto?: boolean;
  tipo?: "texto" | "url" | "email" | "booleano" | "lista";
  dica?: string;
  exemplo?: string;
  opcional?: boolean;
  /** Valores sugeridos (a pessoa pode digitar outro). */
  sugestoes?: string[];
};

export type Provedor = {
  id: string;
  nome: string;
  resumo: string;
  /** Onde pegar as chaves. */
  ondePegar?: { texto: string; link: string };
  campos: Campo[];
  /** Precisa rodar um serviço junto (pasta servicos/). */
  servico?: string;
};

export type Grupo = {
  id: GrupoId;
  nome: string;
  pergunta: string;
  /** Um provedor ativo por vez (checkout, WhatsApp) ou um bloco só. */
  multiplo: boolean;
  provedores: Provedor[];
};

export type GrupoId = "checkout" | "whatsapp" | "rastro" | "email" | "ia" | "transcricao" | "voz" | "publicacao";

export const GRUPOS: Grupo[] = [
  {
    id: "checkout",
    nome: "Checkout",
    pergunta: "Onde você recebe os pagamentos?",
    multiplo: true,
    provedores: [
      {
        id: "mercadopago",
        nome: "Mercado Pago",
        resumo: "Pix na hora e cartão em até 12x. Confirma o pagamento sozinho pelo webhook.",
        ondePegar: { texto: "Suas integrações → Credenciais de produção", link: "https://www.mercadopago.com.br/developers/panel/app" },
        campos: [
          { id: "accessToken", rotulo: "Access token", secreto: true, exemplo: "APP_USR-…" },
          { id: "webhookSecret", rotulo: "Assinatura secreta do webhook", secreto: true, opcional: true, dica: "Em Webhooks → Assinatura secreta. Sem ela, o pagamento é conferido direto na API." },
        ],
      },
      {
        id: "stripe",
        nome: "Stripe",
        resumo: "Cartão do mundo todo, Apple Pay e Google Pay pelo Checkout da Stripe.",
        ondePegar: { texto: "Developers → API keys", link: "https://dashboard.stripe.com/apikeys" },
        campos: [
          { id: "secretKey", rotulo: "Secret key", secreto: true, exemplo: "sk_live_…" },
          { id: "webhookSecret", rotulo: "Signing secret do webhook", secreto: true, opcional: true, exemplo: "whsec_…", dica: "Evento checkout.session.completed apontando para /api/webhooks/stripe." },
          { id: "moeda", rotulo: "Moeda", exemplo: "brl", opcional: true },
        ],
      },
      {
        id: "asaas",
        nome: "Asaas",
        resumo: "Pix, boleto e cartão. Bom para quem já emite nota pelo Asaas.",
        ondePegar: { texto: "Integrações → Chave de API", link: "https://www.asaas.com/customerApiAccessToken/index" },
        campos: [
          { id: "apiKey", rotulo: "Chave de API", secreto: true, exemplo: "$aact_…" },
          { id: "sandbox", rotulo: "Usar o sandbox (teste)", tipo: "booleano", opcional: true },
          { id: "webhookToken", rotulo: "Token do webhook", secreto: true, opcional: true, dica: "O mesmo token que você puser no webhook do Asaas (/api/webhooks/asaas)." },
        ],
      },
      {
        id: "pix_manual",
        nome: "Pix direto",
        resumo: "Sem intermediário: gera o QR do Pix com a sua chave. Você confirma o pagamento à mão.",
        campos: [
          { id: "chave", rotulo: "Chave Pix", exemplo: "e-mail, celular, CPF/CNPJ ou aleatória" },
          { id: "nome", rotulo: "Nome de quem recebe", exemplo: "Maria Souza" },
          { id: "cidade", rotulo: "Cidade", exemplo: "São Paulo" },
        ],
      },
    ],
  },
  {
    id: "whatsapp",
    nome: "WhatsApp",
    pergunta: "Por onde o sistema conversa no WhatsApp?",
    multiplo: true,
    provedores: [
      {
        id: "baileys",
        nome: "Baileys (QR code)",
        resumo: "Seu próprio número, conectado por QR code. Grátis. Roda o serviço servicos/whatsapp junto.",
        servico: "servicos/whatsapp",
        campos: [
          { id: "url", rotulo: "Endereço do serviço", tipo: "url", exemplo: "http://127.0.0.1:4320" },
          { id: "token", rotulo: "Token do serviço", secreto: true, dica: "O mesmo WHATSAPP_TOKEN do servicos/whatsapp/.env (o setup gera os dois iguais)." },
        ],
      },
      {
        id: "evolution",
        nome: "Evolution API",
        resumo: "Servidor de WhatsApp que você já tem rodando (self-hosted ou contratado).",
        ondePegar: { texto: "Documentação da Evolution API", link: "https://doc.evolution-api.com" },
        campos: [
          { id: "url", rotulo: "URL da Evolution", tipo: "url", exemplo: "https://evolution.seudominio.com" },
          { id: "apiKey", rotulo: "API key", secreto: true },
          { id: "instancia", rotulo: "Nome da instância", exemplo: "prospeccao" },
        ],
      },
      {
        id: "meta",
        nome: "API oficial da Meta",
        resumo: "WhatsApp Cloud API. Sem risco de bloqueio, mas a 1ª mensagem precisa de template aprovado.",
        ondePegar: { texto: "Meta for Developers → WhatsApp → Configuração da API", link: "https://developers.facebook.com/apps" },
        campos: [
          { id: "phoneNumberId", rotulo: "Phone number ID", exemplo: "1234567890" },
          { id: "token", rotulo: "Token de acesso permanente", secreto: true },
          { id: "verifyToken", rotulo: "Verify token do webhook", dica: "Qualquer texto; use o mesmo ao cadastrar /api/whatsapp/meta na Meta." },
          { id: "appSecret", rotulo: "App secret", secreto: true, opcional: true, dica: "Confere a assinatura das mensagens que chegam." },
          { id: "template", rotulo: "Template da 1ª mensagem", opcional: true, dica: "Nome do template aprovado (com 1 variável de texto). Vazio = envia texto livre." },
        ],
      },
      {
        id: "zapi",
        nome: "Z-API",
        resumo: "WhatsApp por QR code em servidor brasileiro, pago por instância.",
        ondePegar: { texto: "Painel da Z-API → Instâncias", link: "https://app.z-api.io" },
        campos: [
          { id: "instancia", rotulo: "ID da instância" },
          { id: "token", rotulo: "Token da instância", secreto: true },
          { id: "clientToken", rotulo: "Client-Token (segurança da conta)", secreto: true, opcional: true },
        ],
      },
    ],
  },
  {
    id: "rastro",
    nome: "Rastro",
    pergunta: "Onde o Rastro procura negócios? Todas as fontes que você ligar buscam juntas.",
    multiplo: true,
    provedores: [
      {
        id: "rastro",
        nome: "Rastro (Chromium grátis)",
        resumo: "Busca negócios no Google Maps com um Chromium de verdade. Grátis, roda no seu computador ou na VPS (servicos/rastro).",
        servico: "servicos/rastro",
        campos: [
          { id: "url", rotulo: "Endereço do Rastro", tipo: "url", exemplo: "http://127.0.0.1:4310" },
          { id: "token", rotulo: "Token do Rastro", secreto: true, dica: "O mesmo RASTRO_TOKEN do servicos/rastro/.env." },
        ],
      },
      {
        id: "google_places",
        nome: "Google Places API",
        resumo: "Busca oficial no Google Maps em 1–2 s, sem abrir Chromium. Já traz telefone, site, nota e coordenadas.",
        ondePegar: { texto: "Google Cloud → Places API (New) → Credenciais", link: "https://console.cloud.google.com/apis/credentials" },
        campos: [
          { id: "apiKey", rotulo: "API key do Google Places", secreto: true, exemplo: "AIzaSy…" },
        ],
      },
      {
        id: "serper",
        nome: "Serper (Google Maps API)",
        resumo: "Busca rápida no Google Maps via HTTP (1–2 s, sem Chromium). Tem créditos grátis pra começar.",
        ondePegar: { texto: "Serper → API Key", link: "https://serper.dev/api-key" },
        campos: [
          { id: "apiKey", rotulo: "API key do Serper", secreto: true, exemplo: "a1b2c3…" },
        ],
      },
      {
        id: "osm",
        nome: "OpenStreetMap (grátis, sem Chromium)",
        resumo: "100% grátis via Overpass API, sem chave e sem Chromium. Instantâneo no mapa, mas no Brasil tem menos telefones e sem notas do Google.",
        campos: [
          { id: "servidor", rotulo: "Servidor Overpass (opcional)", tipo: "url", opcional: true, exemplo: "https://overpass-api.de/api/interpreter", dica: "Deixe em branco para usar o servidor público padrão." },
        ],
      },
    ],
  },
  {
    id: "email",
    nome: "E-mail",
    pergunta: "Por onde sai o e-mail de recuperar senha?",
    multiplo: false,
    provedores: [
      {
        id: "resend",
        nome: "Resend",
        resumo: "Envia o link de \"esqueci a senha\" e os avisos de pagamento.",
        ondePegar: { texto: "Resend → API Keys", link: "https://resend.com/api-keys" },
        campos: [
          { id: "apiKey", rotulo: "API key", secreto: true, exemplo: "re_…" },
          { id: "remetente", rotulo: "Remetente", tipo: "email", exemplo: "Garimpo <avisos@seudominio.com>", dica: "Domínio verificado no Resend. Para testar: onboarding@resend.dev" },
        ],
      },
    ],
  },
  {
    id: "ia",
    nome: "IA",
    pergunta: "Qual IA escreve as respostas das conversas?",
    multiplo: true,
    provedores: [
      {
        id: "anthropic",
        nome: "Claude (Anthropic)",
        resumo: "Escreve como gente, segue bem as skills e a lista negra. O mais seguro para conversa de venda.",
        ondePegar: { texto: "Console da Anthropic → API keys", link: "https://console.anthropic.com/settings/keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk-ant-…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "claude-sonnet-5-5", sugestoes: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"], dica: "Haiku é o mais barato; Sonnet é o equilíbrio." },
        ],
      },
      {
        id: "openai",
        nome: "ChatGPT (OpenAI)",
        resumo: "Os modelos GPT pela API da OpenAI.",
        ondePegar: { texto: "OpenAI → API keys", link: "https://platform.openai.com/api-keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk-…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "gpt-5-mini", sugestoes: ["gpt-5-mini", "gpt-5", "gpt-4.1"] },
        ],
      },
      {
        id: "google",
        nome: "Gemini (Google)",
        resumo: "Gemini pelo Google AI Studio. Tem cota grátis para começar.",
        ondePegar: { texto: "Google AI Studio → Get API key", link: "https://aistudio.google.com/apikey" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "AIza…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "gemini-2.5-flash", sugestoes: ["gemini-2.5-flash", "gemini-2.5-pro"] },
        ],
      },
      {
        id: "xai",
        nome: "Grok (xAI)",
        resumo: "Os modelos Grok pela API da xAI.",
        ondePegar: { texto: "console.x.ai → API keys", link: "https://console.x.ai" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "xai-…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "grok-4.3", sugestoes: ["grok-4.3", "grok-4.7"] },
        ],
      },
      {
        id: "deepseek",
        nome: "DeepSeek",
        resumo: "Barato e bom em português. Não lê imagem.",
        ondePegar: { texto: "DeepSeek → API keys", link: "https://platform.deepseek.com/api_keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk-…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "deepseek-v4-flash", sugestoes: ["deepseek-v4-flash", "deepseek-v4-pro"] },
        ],
      },
      {
        id: "openrouter",
        nome: "OpenRouter",
        resumo: "Uma chave só para Claude, GPT, Gemini, Llama e centenas de outros.",
        ondePegar: { texto: "OpenRouter → Keys", link: "https://openrouter.ai/settings/keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk-or-…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "anthropic/claude-sonnet-5.5", sugestoes: ["anthropic/claude-sonnet-5.5", "openai/gpt-5-mini", "google/gemini-2.5-flash"] },
        ],
      },
      {
        id: "compativel",
        nome: "Outra (compatível com OpenAI)",
        resumo: "Qualquer endpoint /chat/completions: Groq, Ollama, LM Studio, Together, um servidor seu.",
        campos: [
          { id: "url", rotulo: "Endereço base", tipo: "url", exemplo: "http://127.0.0.1:11434/v1", dica: "Até o /v1 (sem /chat/completions)." },
          { id: "chave", rotulo: "Chave de API", secreto: true, opcional: true, dica: "Ollama e LM Studio não pedem." },
          { id: "modelo", rotulo: "Modelo", exemplo: "llama3.3" },
        ],
      },
    ],
  },
  {
    id: "transcricao",
    nome: "Transcrição",
    pergunta: "Quem transforma os áudios recebidos em texto?",
    multiplo: true,
    provedores: [
      {
        id: "groq",
        nome: "Groq (Whisper)",
        resumo: "Whisper large v3 turbo: transcreve um áudio de 1 min em menos de 1 s, quase de graça.",
        ondePegar: { texto: "Groq Console → API Keys", link: "https://console.groq.com/keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "gsk_…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "whisper-large-v3-turbo", sugestoes: ["whisper-large-v3-turbo", "whisper-large-v3"], opcional: true },
        ],
      },
      {
        id: "elevenlabs",
        nome: "ElevenLabs (Scribe)",
        resumo: "Scribe v2: o mais preciso em português com sotaque e barulho de fundo. Mesma chave da voz.",
        ondePegar: { texto: "ElevenLabs → Developers → API Keys", link: "https://elevenlabs.io/app/developers/api-keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk_…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "scribe_v2", sugestoes: ["scribe_v2", "scribe_v1"], opcional: true },
        ],
      },
      {
        id: "openai",
        nome: "OpenAI",
        resumo: "gpt-transcribe da OpenAI. Bom e simples se você já tem a chave.",
        ondePegar: { texto: "OpenAI → API keys", link: "https://platform.openai.com/api-keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk-…" },
          { id: "modelo", rotulo: "Modelo", exemplo: "gpt-transcribe", sugestoes: ["gpt-transcribe", "gpt-4o-mini-transcribe", "whisper-1"], opcional: true },
        ],
      },
      {
        id: "deepgram",
        nome: "Deepgram",
        resumo: "Nova-3, rápido e com crédito grátis na criação da conta.",
        ondePegar: { texto: "Deepgram Console → API Keys", link: "https://console.deepgram.com" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true },
          { id: "modelo", rotulo: "Modelo", exemplo: "nova-3", opcional: true },
        ],
      },
      {
        id: "compativel",
        nome: "Whisper próprio",
        resumo: "Um servidor seu compatível com /audio/transcriptions (faster-whisper-server, LocalAI, Speaches).",
        campos: [
          { id: "url", rotulo: "Endereço base", tipo: "url", exemplo: "http://127.0.0.1:8000/v1" },
          { id: "chave", rotulo: "Chave de API", secreto: true, opcional: true },
          { id: "modelo", rotulo: "Modelo", exemplo: "Systran/faster-whisper-large-v3", opcional: true },
        ],
      },
    ],
  },
  {
    id: "voz",
    nome: "Voz",
    pergunta: "Quem fala quando o sistema manda áudio?",
    multiplo: true,
    provedores: [
      {
        id: "local",
        nome: "Voz grátis (no seu computador)",
        resumo: "5 vozes em português que rodam na sua máquina: sem chave, sem token, sem custo. Roda o serviço servicos/voz junto.",
        servico: "servicos/voz",
        campos: [
          { id: "url", rotulo: "Endereço do serviço", tipo: "url", exemplo: "http://127.0.0.1:4330" },
          { id: "token", rotulo: "Token do serviço", secreto: true, dica: "O mesmo VOZ_TOKEN do servicos/voz/.env (o setup gera os dois iguais)." },
          { id: "voz", rotulo: "Voz", exemplo: "dii", sugestoes: ["dii", "faber", "jeff", "cadu", "miro"], dica: "dii: feminina · faber: masculina aguda · jeff: média · cadu: grave · miro: bem grave." },
          { id: "velocidade", rotulo: "Velocidade", opcional: true, exemplo: "1.0", sugestoes: ["0.9", "1.0", "1.1", "1.2"] },
        ],
      },
      {
        id: "elevenlabs",
        nome: "ElevenLabs",
        resumo: "A voz mais natural em português. Use uma voz da biblioteca ou clone a sua.",
        ondePegar: { texto: "ElevenLabs → Developers → API Keys", link: "https://elevenlabs.io/app/developers/api-keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk_…" },
          { id: "voz", rotulo: "ID da voz", exemplo: "JBFqnCBsd6RMkjVDRZzb", dica: "Em Voices → ⋯ → Copy voice ID. O teste lista as vozes da sua conta." },
          { id: "modelo", rotulo: "Modelo", exemplo: "eleven_v3", sugestoes: ["eleven_v3", "eleven_multilingual_v2", "eleven_flash_v2_5"], opcional: true, dica: "v3 é o mais expressivo; flash é o mais rápido e barato." },
        ],
      },
      {
        id: "openai",
        nome: "OpenAI",
        resumo: "Vozes prontas da OpenAI. Mais barato, menos natural em português.",
        ondePegar: { texto: "OpenAI → API keys", link: "https://platform.openai.com/api-keys" },
        campos: [
          { id: "chave", rotulo: "Chave de API", secreto: true, exemplo: "sk-…" },
          { id: "voz", rotulo: "Voz", exemplo: "coral", sugestoes: ["coral", "nova", "shimmer", "alloy", "ash", "sage", "verse", "onyx"] },
          { id: "modelo", rotulo: "Modelo", exemplo: "gpt-4o-mini-tts", opcional: true },
          { id: "jeito", rotulo: "Jeito de falar", opcional: true, exemplo: "Fale como um brasileiro simpático, sem pressa." },
        ],
      },
    ],
  },
  {
    id: "publicacao",
    nome: "Publicação",
    pergunta: "Onde as prévias ficam no ar?",
    multiplo: false,
    provedores: [
      {
        id: "cloudflare_pages",
        nome: "Cloudflare Pages",
        resumo: "Cada prévia vira um site próprio em seu-projeto.pages.dev, grátis, rápido e no ar mesmo com o seu computador desligado.",
        ondePegar: { texto: "Cloudflare → criar token com Cloudflare Pages: Edit (abre já preenchido)", link: "https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%22page%22%2C%22type%22%3A%22edit%22%7D%5D&name=Garimpo%20-%20pr%C3%A9vias" },
        campos: [
          { id: "accountId", rotulo: "Account ID", exemplo: "0123456789abcdef0123456789abcdef", dica: "Na página inicial do Cloudflare, menu ⋯ da conta → Copy account ID (ou na lateral de Workers & Pages)." },
          { id: "apiToken", rotulo: "API token", secreto: true, dica: "Account → Cloudflare Pages → Edit. Veja o passo a passo acima." },
          { id: "projeto", rotulo: "Nome do projeto", exemplo: "garimpo-previas", opcional: true, dica: "Letras minúsculas, números e hífen. Se não existir, o Garimpo cria. Vazio = garimpo-previas." },
          { id: "automatico", rotulo: "Publicar sozinho cada prévia nova", tipo: "booleano", opcional: true },
        ],
      },
    ],
  },
];

export const grupo = (id: GrupoId) => GRUPOS.find((g) => g.id === id)!;
export const provedor = (g: GrupoId, id: string) => grupo(g).provedores.find((p) => p.id === id) ?? null;
