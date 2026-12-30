import { TEMAS } from "./temas.ts";

/** Campos que a pessoa (ou o agente) pode preencher ao gerar a prévia. Vazio = o Estúdio escolhe. */
export const CAMPOS_ESTUDIO = {
  frase: "Frase da capa",
  cor: "Cor da marca, ex.: #0b5f6e",
  estilo: `Estilo: ${Object.keys(TEMAS).join(", ")}`,
  capa: "Capa: cheia, dividida ou mosaico",
  logo: "Endereço https do logotipo",
  fotos: "Endereços https das fotos do negócio, um por linha",
  cardapio: "Uma linha por item: Nome | descrição | preço | foto. Um grupo começa com ##",
  horario: "Horário de funcionamento",
  reserva: "Reserva de mesa ou hora marcada: escreva não se a casa atende por ordem de chegada",
  entrega: "Entrega: escreva não se a casa não entrega",
  sobre: "Texto sobre o lugar",
} as const;
