import type { TemaId } from "./temas.ts";

/**
 * O conteúdo de cada tipo de negócio no Estúdio. Nada aqui afirma algo sobre o negócio:
 * itens e fotos são exemplos (a página diz isso), sem preço, horário ou depoimento inventado.
 */
export type Item = { nome: string; texto: string; foto?: string; preco?: string };
export type Grupo = { nome: string; itens: Item[] };
export type Especialidade = {
  id: string;
  /** Procurado no nome e na categoria, sem acento e em minúsculas. */
  quando?: RegExp;
  /** O {cidade} some quando o negócio não tem cidade. */
  frase: string;
  capas: string[];
  apoio: string[];
  ambiente: { titulo: string; texto: string; fotos: string[] };
  grupos: Grupo[];
  temas?: TemaId[];
};
export type Ramo = {
  nome: string;
  resumo: string;
  tipo: "pedido" | "agenda";
  temas: TemaId[];
  rotulos: { secao: string; nota: string; botao: string; barra: string; abrir: string; mensagem: string };
  modos?: string[];
  reserva?: boolean;
  livre?: boolean;
  exemplo: Record<string, string>;
  especialidades: Especialidade[];
};

const i = (nome: string, texto: string, foto?: string): Item => ({ nome, texto, foto });

const BEBIDAS: Grupo = { nome: "Bebidas", itens: [i("Caipirinha", "Limão, hortelã e gelo", "caipirinha-limoes"), i("Chope", "Tirado na hora", "chope"), i("Refrigerante", "Lata ou garrafa", "refrigerante")] };
const pedido = { secao: "Cardápio", botao: "Ver o cardápio", barra: "Ver pedido", abrir: "Seu pedido", mensagem: "Oi! Quero pedir:", nota: "Cardápio de exemplo. Os pratos, as fotos e os preços da casa entram aqui." };
const MODOS = ["Entrega", "Retirada", "Comer no local"];

export const RAMOS_ESTUDIO: Record<string, Ramo> = {
  restaurante: {
    nome: "Estúdio · restaurante",
    resumo: "Cardápio com fotos, pedido e reserva de mesa pelo WhatsApp. Muda conforme o nome: frutos do mar, cantina, comida brasileira.",
    tipo: "pedido",
    temas: ["mare", "cantina", "azulejo", "noite"],
    rotulos: pedido,
    modos: MODOS,
    reserva: true,
    exemplo: { nome: "Restaurante Orla Azul", categoria: "Restaurante de frutos do mar" },
    especialidades: [
      {
        id: "mar",
        quando: /petiscaria|frutos do mar|peixe|pescad|camar|\borla\b|\bmar\b|maritim|ostra|praia bar/,
        frase: "Camarão, peixe e petiscos para dividir em {cidade}.",
        temas: ["mare", "azulejo", "noite"],
        capas: ["camarao-fritas", "peixe-camarao", "camarao-travessa", "camarao-tabua"],
        apoio: ["caipirinha", "lula-crocante", "mesa-mar", "peixe-inteiro"],
        ambiente: { titulo: "Mesa posta, mar por perto", texto: "As fotos do salão, da varanda e da equipe entram aqui, para quem escolhe onde comer pelo celular.", fotos: ["varanda-mar", "mesa-mar", "caipirinha", "chope"] },
        grupos: [
          { nome: "Para dividir", itens: [i("Tábua de camarão", "Camarões grelhados, fritas e arroz", "camarao-fritas"), i("Lula à dorê", "Anéis crocantes e molho da casa", "lula-crocante"), i("Fritas da casa", "Porção para a mesa", "fritas")] },
          { nome: "Pratos", itens: [i("Peixe com camarões", "Filé grelhado e camarões salteados", "peixe-camarao"), i("Peixe inteiro na grelha", "Com limão e ervas", "peixe-inteiro"), i("Filé com fritas", "Para quem prefere carne", "file-fritas")] },
          BEBIDAS,
          { nome: "Sobremesas", itens: [i("Pudim de leite", "Com bastante calda", "pudim"), i("Bolo de chocolate", "Fatia generosa", "bolo-chocolate"), i("Café", "Expresso ou coado", "croissant-cafe")] },
        ],
      },
      {
        id: "italiana",
        quando: /cantina|italia|massas|trattoria|spaghet|nonn[ao]|pasta\b|casarecc/,
        frase: "Massa, molho e vinho à mesa em {cidade}.",
        temas: ["cantina", "noite", "vinho"],
        capas: ["espaguete-burrata", "massas", "espaguete", "lasanha"],
        apoio: ["tiramisu", "mesa-noite", "lasanha", "pizza-margherita"],
        ambiente: { titulo: "Um jantar sem pressa", texto: "As fotos do salão, da cozinha e da adega entram aqui, para a reserva começar pelos olhos.", fotos: ["salao-restaurante", "mesa-noite", "massas", "tiramisu"] },
        grupos: [
          { nome: "Massas", itens: [i("Espaguete com burrata", "Molho de tomate e manjericão", "espaguete-burrata"), i("Lasanha da casa", "Bolonhesa e queijo gratinado", "lasanha"), i("Rigatoni ao pesto", "Manjericão, castanha e queijo", "massas")] },
          { nome: "Entradas", itens: [i("Tábua de queijos", "Com azeitonas e frutas", "queijos"), i("Salada verde", "Folhas, tomate e azeite", "salada"), i("Pão da casa", "Quente, com azeite", "pao-artesanal")] },
          { nome: "Do forno", itens: [i("Pizza margherita", "Tomate, mussarela e manjericão", "pizza-margherita"), i("Pizza de pepperoni", "Massa fina", "pizza-pepperoni"), i("Filé grelhado", "Com batatas", "file-grelhado")] },
          { nome: "Dolci", itens: [i("Tiramisù", "Café, mascarpone e cacau", "tiramisu"), i("Bolo de chocolate", "Fatia", "bolo-chocolate"), i("Pudim de leite", "Com calda", "pudim")] },
        ],
      },
      {
        id: "brasileira",
        frase: "Comida de verdade, do almoço ao jantar, em {cidade}.",
        temas: ["azulejo", "cantina", "vinho", "mare"],
        capas: ["bife-molho", "file-grelhado", "prato-feito", "feijoada"],
        apoio: ["pudim", "salada", "caipirinha", "fritas"],
        ambiente: { titulo: "Senta que tem mesa", texto: "As fotos do salão, da cozinha e da equipe entram aqui, para o cliente já chegar se sentindo em casa.", fotos: ["salao-restaurante", "salao-varanda", "feijoada", "caipirinha"] },
        grupos: [
          { nome: "Pratos", itens: [i("Bife com fritas", "Molho à parte e salada", "bife-molho"), i("Prato feito", "Arroz, feijão, carne, ovo e couve", "prato-feito"), i("Feijoada", "Farofa, couve e laranja", "feijoada")] },
          { nome: "Para começar", itens: [i("Fritas da casa", "Porção para a mesa", "fritas"), i("Salada", "Folhas, tomate e molho", "salada"), i("Lula à dorê", "Com molho da casa", "lula-crocante")] },
          BEBIDAS,
          { nome: "Sobremesas", itens: [i("Pudim de leite", "Com bastante calda", "pudim"), i("Bolo de chocolate", "Fatia generosa", "bolo-chocolate"), i("Café", "Expresso ou coado", "croissant-cafe")] },
        ],
      },
    ],
  },
  churrasco: {
    nome: "Estúdio · churrascaria e BBQ",
    resumo: "Fogo, cortes e costela em fotos grandes, com pedido e reserva. BBQ e churrascaria têm cardápios diferentes.",
    tipo: "pedido",
    temas: ["brasa", "rotulo", "vinho"],
    rotulos: pedido,
    modos: MODOS,
    reserva: true,
    exemplo: { nome: "Smoke 47 BBQ", categoria: "Churrascaria" },
    especialidades: [
      {
        id: "bbq",
        quando: /bbq|barbec|smoke|burger|burguer|steak/,
        frase: "Costela, burger e fumaça em {cidade}.",
        temas: ["brasa", "rotulo"],
        capas: ["fogo", "costela-molho", "burger-duplo", "bife-grelha"],
        apoio: ["burger-bacon", "chope", "costela-legumes", "fritas"],
        ambiente: { titulo: "O fogo trabalha antes de você chegar", texto: "As fotos da grelha, do salão e da equipe entram aqui.", fotos: ["churrasco-fogo", "chope", "costela-molho", "salao-restaurante"] },
        grupos: [
          { nome: "Do fogo", itens: [i("Costela ao barbecue", "Com molho da casa e fritas", "costela-molho"), i("Bife na grelha", "No ponto que você pedir", "bife-grelha"), i("Linguiça na brasa", "Porção para dividir", "linguica")] },
          { nome: "Burgers", itens: [i("Duplo com bacon", "Dois discos, cheddar e bacon", "burger-duplo"), i("Burger da casa", "Pão, carne e queijo", "burger-bacon"), i("Fritas", "Porção", "fritas")] },
          BEBIDAS,
        ],
      },
      {
        id: "churrascaria",
        frase: "Carne na brasa para a mesa inteira em {cidade}.",
        capas: ["grelha-mista", "churrasco-fogo", "bife-grelha", "file-grelhado"],
        apoio: ["caipirinha", "linguica", "salada", "chope"],
        ambiente: { titulo: "Mesa grande é bem-vinda", texto: "As fotos da churrasqueira, do salão e do buffet entram aqui.", fotos: ["salao-restaurante", "fogo", "grelha-mista", "caipirinha"] },
        grupos: [
          { nome: "Da brasa", itens: [i("Cortes na grelha", "Os cortes da casa, no ponto", "grelha-mista"), i("Costela", "Assada devagar", "costela-legumes"), i("Linguiça", "Porção para dividir", "linguica")] },
          { nome: "Acompanhamentos", itens: [i("Salada", "Folhas e tomate", "salada"), i("Fritas", "Porção para a mesa", "fritas"), i("Prato completo", "Arroz, feijão, carne e couve", "prato-feito")] },
          BEBIDAS,
          { nome: "Sobremesas", itens: [i("Pudim de leite", "Com calda", "pudim"), i("Bolo de chocolate", "Fatia", "bolo-chocolate"), i("Café", "Expresso ou coado", "croissant-cafe")] },
        ],
      },
    ],
  },
  lanches: {
    nome: "Estúdio · hamburgueria e pizzaria",
    resumo: "Cardápio de delivery com fotos grandes e pedido no WhatsApp. Reconhece pizza e burger pelo nome.",
    tipo: "pedido",
    temas: ["rotulo", "brasa", "azulejo", "cantina"],
    rotulos: pedido,
    modos: MODOS,
    exemplo: { nome: "Bairro Burger", categoria: "Hamburgueria" },
    especialidades: [
      {
        id: "pizza",
        quando: /pizz|esfih|forneria/,
        frase: "Pizza de forno quente, na mesa ou em casa, em {cidade}.",
        temas: ["cantina", "azulejo", "rotulo"],
        capas: ["pizza-lenha", "pizza-forno", "pizza-margherita", "pizza-pepperoni"],
        apoio: ["pizza-fatias", "chope", "tiramisu", "pizza-margherita"],
        ambiente: { titulo: "Do forno para a mesa", texto: "As fotos do forno, do salão e da equipe entram aqui.", fotos: ["pizza-forno", "salao-restaurante", "pizza-fatias", "chope"] },
        grupos: [
          { nome: "Pizzas", itens: [i("Pepperoni", "Mussarela e pepperoni", "pizza-pepperoni"), i("Margherita", "Tomate e manjericão", "pizza-margherita"), i("Da casa", "O sabor que é a sua cara", "pizza-fatias")] },
          { nome: "Entradas", itens: [i("Fritas", "Porção para a mesa", "fritas"), i("Salada", "Folhas e tomate", "salada"), i("Tábua de queijos", "Com azeitonas", "queijos")] },
          BEBIDAS,
        ],
      },
      {
        id: "burger",
        frase: "Burger alto, queijo derretido e fritas em {cidade}.",
        temas: ["rotulo", "brasa", "azulejo"],
        capas: ["burger-duplo", "burger-bacon"],
        apoio: ["fritas", "milkshake", "costela-molho", "chope"],
        ambiente: { titulo: "Feito na chapa, na hora", texto: "As fotos da cozinha, do salão e da equipe entram aqui.", fotos: ["salao-restaurante", "chope", "burger-bacon", "fritas"] },
        grupos: [
          { nome: "Burgers", itens: [i("Duplo com bacon", "Dois discos, cheddar e bacon", "burger-duplo"), i("Clássico", "Pão, carne e queijo", "burger-bacon"), i("Costela desfiada", "Com molho barbecue", "costela-prato")] },
          { nome: "Acompanhamentos", itens: [i("Fritas da casa", "Porção", "fritas"), i("Anéis crocantes", "Com molho", "lula-crocante"), i("Salada", "Folhas e tomate", "salada")] },
          { nome: "Bebidas", itens: [i("Milk-shake", "Baunilha, chocolate ou morango", "milkshake"), i("Refrigerante", "Lata ou garrafa", "refrigerante"), i("Chope", "Tirado na hora", "chope")] },
        ],
      },
    ],
  },
  padaria: {
    nome: "Estúdio · padaria e confeitaria",
    resumo: "Vitrine de produtos com encomenda por data. Muda entre padaria, confeitaria e cafeteria conforme o nome.",
    tipo: "pedido",
    temas: ["fornada", "emporio", "azulejo"],
    rotulos: { secao: "Monte sua encomenda", botao: "Fazer encomenda", barra: "Ver encomenda", abrir: "Sua encomenda", mensagem: "Oi! Quero encomendar:", nota: "Vitrine de exemplo. Os produtos, as fotos e os preços da casa entram aqui." },
    modos: ["Retirar na loja", "Receber em casa"],
    exemplo: { nome: "Panificadora Aurora", categoria: "Padaria" },
    especialidades: [
      {
        id: "confeitaria",
        quando: /^(?!.*(panific|padaria)).*(cake|bolos?\b|doce|confeit|doceria|brigad|cuca)|bolos? (&|e) bolos?/,
        frase: "Bolos e doces por encomenda em {cidade}.",
        temas: ["confeito", "emporio", "azulejo"],
        capas: ["bolo-morango", "bolo-branco", "bolo-floral", "cupcakes-rosa"],
        apoio: ["brigadeiro", "cupcakes-frutas", "brigadeiros-mesa", "bolo-floral"],
        ambiente: { titulo: "Cada festa pede um bolo", texto: "As fotos dos seus bolos prontos entram aqui, separadas por tema, para a cliente escolher sem precisar perguntar.", fotos: ["bolo-andares", "bolo-floral", "cupcakes-frutas", "brigadeiros-mesa"] },
        grupos: [
          { nome: "Bolos de festa", itens: [i("Bolo com flores", "Escolha recheio e tamanho", "bolo-branco"), i("Bolo de morango", "Creme e fruta fresca", "bolo-morango"), i("Bolo decorado", "No tema da festa", "bolo-floral")] },
          { nome: "Doces", itens: [i("Brigadeiros", "Cento, sabores sortidos", "brigadeiro"), i("Cupcakes", "Caixa com cobertura colorida", "cupcakes-rosa"), i("Cupcake de chocolate", "Unidade", "cupcake")] },
          { nome: "Para o café", itens: [i("Bolo de chocolate", "Fatia ou inteiro", "bolo-chocolate"), i("Croissant", "Com amêndoas", "croissant-cafe"), i("Pão de queijo", "Porção", "pao-queijo")] },
        ],
      },
      {
        id: "cafeteria",
        quando: /cafeteria|\bcafe\b|coffee/,
        frase: "Pão fresco, café e uma mesa boa em {cidade}.",
        capas: ["croissant-mao", "pao-rustico", "croissant-cafe", "vitrine-croissant"],
        apoio: ["pao-artesanal", "maos-massa", "pao-queijo-cesta", "croissant-cafe"],
        ambiente: { titulo: "Fica para o café", texto: "As fotos do balcão, das mesas e da produção entram aqui.", fotos: ["vitrine-padaria", "padeiro", "croissant-mao", "pao-artesanal"] },
        grupos: [
          { nome: "Pães", itens: [i("Pão de fermentação natural", "Casca firme, miolo macio", "pao-rustico"), i("Croissant", "Folhado na manteiga", "croissant-forma"), i("Pão artesanal", "Inteiro ou fatiado", "pao-artesanal")] },
          { nome: "Café da manhã", itens: [i("Café com croissant", "Para comer aqui", "croissant-cafe"), i("Pão de queijo", "Porção", "pao-queijo-cesta"), i("Bolo de chocolate", "Fatia", "bolo-chocolate")] },
          { nome: "Encomendas", itens: [i("Bolo inteiro", "Escolha o sabor", "bolo-morango"), i("Salgados", "Cento", "coxinha"), i("Doces", "Cento", "brigadeiro")] },
        ],
      },
      {
        id: "paes",
        frase: "Pão quente, bolo e salgado para levar em {cidade}.",
        capas: ["vitrine-croissant", "pao-rustico", "vitrine-padaria", "pao-artesanal"],
        apoio: ["pao-queijo-cesta", "coxinha", "maos-massa", "bolo-morango"],
        ambiente: { titulo: "Das mãos ao balcão", texto: "As fotos da produção, da vitrine e da equipe entram aqui.", fotos: ["padeiro", "vitrine-doces", "maos-massa", "balcao-salgados"] },
        grupos: [
          { nome: "Pães", itens: [i("Pão da casa", "Inteiro ou fatiado", "pao-artesanal"), i("Pão de queijo", "Porção", "pao-queijo-cesta"), i("Croissant", "Simples ou recheado", "croissant-cafe")] },
          { nome: "Bolos e doces", itens: [i("Bolo de festa", "Escolha recheio e tamanho", "bolo-morango"), i("Brigadeiros", "Cento", "brigadeiro"), i("Bolo de chocolate", "Fatia ou inteiro", "bolo-chocolate")] },
          { nome: "Salgados", itens: [i("Salgados para festa", "Cento, sabores sortidos", "balcao-salgados"), i("Coxinha", "Unidade", "coxinha"), i("Folhados", "Unidade", "vitrine-croissant")] },
        ],
      },
    ],
  },
  barbearia: {
    nome: "Estúdio · barbearia",
    resumo: "Agendamento em passos, com serviços em fotos, dia e horário, que chega pronto no WhatsApp.",
    tipo: "agenda",
    temas: ["navalha", "oficina", "classico"],
    rotulos: { secao: "Marque seu horário", botao: "Marcar horário", barra: "Marcar", abrir: "Seu horário", mensagem: "Oi! Quero marcar um horário:", nota: "Serviços e horários de exemplo. Os da casa, com preços e os barbeiros, entram aqui." },
    exemplo: { nome: "Barbearia Cais 9", categoria: "Barbearia" },
    especialidades: [
      {
        id: "barbearia",
        frase: "Corte e barba com hora marcada em {cidade}.",
        capas: ["barbearia-verde", "cadeiras-couro", "barbearia-tijolo", "barbearia-salao", "barbearia-azul"],
        apoio: ["degrade", "corte-tesoura", "barba-maquina", "navalha-pincel", "risca"],
        ambiente: { titulo: "O corte fala por você", texto: "As fotos dos cortes feitos na casa entram aqui, para o cliente chegar sabendo o que quer.", fotos: ["degrade", "corte-tesoura", "barba-toalha", "cadeira-vermelha"] },
        grupos: [{ nome: "Serviços", itens: [i("Corte", "Tesoura, máquina ou degradê", "corte-tesoura"), i("Barba", "Navalha e toalha quente", "barba-toalha"), i("Corte e barba", "Os dois no mesmo horário", "degrade"), i("Corte infantil", "Com paciência", "risca"), i("Acabamento", "Pezinho e contorno", "navalha-nuca"), i("Barba na máquina", "Aparar e desenhar", "barba-maquina")] }],
      },
    ],
  },
  salao: {
    nome: "Estúdio · salão de beleza",
    resumo: "Serviços em fotos e pedido de horário em passos. Muda entre cabelo e beleza completa conforme o nome.",
    tipo: "agenda",
    temas: ["espelho", "vitrine", "jardim"],
    rotulos: { secao: "Peça seu horário", botao: "Pedir horário", barra: "Pedir horário", abrir: "Seu horário", mensagem: "Oi! Quero pedir um horário:", nota: "Serviços e horários de exemplo. Os do salão, com preços e as profissionais, entram aqui." },
    exemplo: { nome: "Studio Marina Leal", categoria: "Salão de beleza" },
    especialidades: [
      {
        id: "beleza",
        quando: /beauty|studio|estudio|estetic|beleza|unha|nail|manicure|esmalter/,
        frase: "Cabelo, unhas e sobrancelha no mesmo lugar em {cidade}.",
        capas: ["salao-espelhos", "manicure", "cabelo-ondas", "salao-claro"],
        apoio: ["esmalte", "sobrancelha", "penteado-flores", "mechas"],
        ambiente: { titulo: "Trabalhos que viram indicação", texto: "As fotos dos trabalhos do salão entram aqui, para a cliente escolher antes de chegar.", fotos: ["penteado-flores", "esmalte", "cabelo-ondas", "salao-claro"] },
        grupos: [{ nome: "Serviços", itens: [i("Escova", "Lisa ou com ondas", "cabelo-ondas"), i("Mãos e pés", "Esmaltação e cuidado", "esmalte"), i("Sobrancelha", "Design e acabamento", "sobrancelha"), i("Mechas", "Com avaliação do fio", "mechas"), i("Corte", "Conversa antes da tesoura", "corte-loiro"), i("Penteado", "Festa e casamento", "penteado-flores")] }],
      },
      {
        id: "cabelo",
        frase: "Corte, cor e mechas com hora marcada em {cidade}.",
        capas: ["cabelo-ondas", "salao-claro", "corte-loiro", "salao-espelhos"],
        apoio: ["mechas", "corte-ponta", "cabelo-liso", "lavatorio"],
        ambiente: { titulo: "Do lavatório ao espelho", texto: "As fotos de antes e depois do salão entram aqui, para a cliente chegar decidida.", fotos: ["mechas-papel", "lavatorio", "cabelo-liso", "salao-espelhos"] },
        grupos: [{ nome: "Serviços", itens: [i("Corte", "Conversa antes da tesoura", "corte-loiro"), i("Mechas", "Com avaliação do fio", "mechas"), i("Coloração", "Raiz ou cabelo todo", "mechas-papel"), i("Escova", "Lisa ou com ondas", "cabelo-ondas"), i("Tratamento", "Lavagem e hidratação", "lavatorio"), i("Penteado", "Festa e casamento", "penteado-flores")] }],
      },
    ],
  },
  mercado: {
    nome: "Estúdio · mercado e mercearia",
    resumo: "Setores com fotos, busca e lista de compras que chega pronta no WhatsApp.",
    tipo: "pedido",
    temas: ["feira", "sacola", "venda"],
    rotulos: { secao: "Monte sua lista", botao: "Montar a lista", barra: "Ver lista", abrir: "Sua lista", mensagem: "Oi! Minha lista de compras:", nota: "Produtos de exemplo. As ofertas, as marcas e os preços do mercado entram aqui." },
    modos: ["Entregar em casa", "Buscar no mercado"],
    livre: true,
    exemplo: { nome: "Mercado Bom Vizinho", categoria: "Mercado" },
    especialidades: [
      {
        id: "mercado",
        frase: "Faça a lista no celular e mande direto para o mercado em {cidade}.",
        capas: ["feira", "legumes", "hortifruti", "gondola-verde"],
        apoio: ["frutas", "acougue", "ovos", "pao-artesanal"],
        ambiente: { titulo: "Do hortifrúti ao açougue", texto: "As fotos das gôndolas, das ofertas da semana e da equipe entram aqui.", fotos: ["gondola-verde", "acougue", "frutas", "corredor"] },
        grupos: [
          { nome: "Hortifrúti", itens: [i("Legumes", "Batata, cenoura, pimentão", "legumes"), i("Frutas", "As da estação", "frutas"), i("Verduras", "Alface, couve, cheiro-verde", "hortifruti")] },
          { nome: "Açougue e frios", itens: [i("Carne bovina", "Diga o corte e o peso", "carne"), i("Linguiça", "Para o churrasco", "linguica"), i("Queijos", "Peça ou fatiado", "queijos")] },
          { nome: "Mercearia", itens: [i("Arroz e feijão", "Diga a marca", "graos"), i("Café", "Moído ou em grãos", "cafe-graos"), i("Ovos", "Dúzia ou cartela", "ovos")] },
          { nome: "Padaria e bebidas", itens: [i("Pão", "Fresco do dia", "pao-artesanal"), i("Leite", "Integral ou desnatado", "leite"), i("Bebidas", "Água, suco e refrigerante", "bebidas")] },
          { nome: "Casa", itens: [i("Limpeza", "Sabão, detergente, esponja", "limpeza"), i("Higiene e papel", "Papel, sabonete, creme dental")] },
        ],
      },
    ],
  },
};
export type RamoId = keyof typeof RAMOS_ESTUDIO;

/** Fotos reais da cidade, para a seção de endereço. */
export const CIDADES: Record<string, string[]> = { itapema: ["itapema-orla", "itapema-predios", "itapema-amanhecer"] };
