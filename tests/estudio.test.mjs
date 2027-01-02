/** Estúdio de prévias: cores legíveis, arquivos que existem, textos seguros e páginas variadas. */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { arquivosDoEstudio, comFotosJunto } from "../src/lib/endereco-previa.ts";
import { FOTOS } from "../src/lib/estudio/acervo.ts";
import { bairroDe, CAPAS, escolher, lerCardapio, nomeCurto, ramoEstudioDe } from "../src/lib/estudio/escolha.ts";
import { htmlDoEstudio, iniciaisDe, marcaCurta, MODELOS_ESTUDIO, montarPagina, ramoDoEstudio } from "../src/lib/estudio/pagina.ts";
import { RAMOS_ESTUDIO } from "../src/lib/estudio/ramos.ts";
import { comCor, contraste, TEMAS } from "../src/lib/estudio/temas.ts";
import { marcacoes } from "../src/lib/modelos.ts";

const PUBLICO = join(import.meta.dirname, "../public");
const base = { cidade: "Itapema", endereco: "R. 246, 1010 - Meia Praia, Itapema - SC, 88220-000", telefone: "(47) 99999-0000", whatsapp_link: "https://wa.me/5547999990000", tel_link: "tel:+5547999990000", nota: "4,9", avaliacoes: "312" };

const legivel = (c, onde) => {
  for (const [a, b, min, par] of [
    [c.texto, c.fundo, 4.5, "texto/fundo"], [c.texto, c.superficie, 4.5, "texto/superfície"], [c.suave, c.fundo, 4.5, "suave/fundo"], [c.suave, c.superficie, 4.5, "suave/superfície"],
    [c.noForte, c.forte, 4.5, "noForte/forte"], [c.naAcao, c.acao, 4.5, "naAcao/ação"], [c.acao, c.fundo, 3, "ação/fundo"], [c.acao, c.superficie, 3, "ação/superfície"], [c.realce, c.forte, 3, "realce/forte"],
  ]) assert.ok(contraste(a, b) >= min, `${onde}: ${par} ${contraste(a, b).toFixed(2)}`);
  assert.ok(Math.max(contraste(c.realce, "#ffffff"), contraste(c.realce, "#14181b")) >= 4.5, `${onde}: botão da capa`);
};
test("todos os estilos passam no contraste AA, com ou sem a cor da marca", () => {
  for (const [id, t] of Object.entries(TEMAS)) {
    legivel(t.cores, id);
    for (const cor of ["#ff0000", "#ffee00", "#00c2ff", "#101010", "#ffffff", "#7a7a7a", "#0b5f6e", "#ff69b4"]) legivel(comCor(t.cores, cor), `${id} com ${cor}`);
    assert.deepEqual(comCor(t.cores, "azul"), t.cores, "cor que não é hex é ignorada");
  }
});

test("nome, bairro e iniciais saem limpos", () => {
  assert.equal(nomeCurto("Barbearia Bender - Meia Praia - 2ª Avenida", "Itapema", "Meia Praia"), "Barbearia Bender");
  assert.equal(nomeCurto("Mercado Itapema", "Itapema"), "Mercado Itapema");
  assert.equal(nomeCurto("Santa Cuca Itapema", "Itapema"), "Santa Cuca");
  assert.equal(nomeCurto("CANTINHO DA ADRY"), "Cantinho da Adry");
  assert.equal(bairroDe(base.endereco, "Itapema"), "Meia Praia");
  assert.equal(bairroDe("Rua sem bairro, 10", "Itapema"), "");
  for (const [n, i] of [["Barbearia VIP", "BV"], ["Studio de Beleza Katia Rossi", "KR"], ["Mercado Itapema", "MI"], ["Santa Cuca", "SC"], ["Embrazza", "E"], ["100 Luxo Barbers", "1L"]]) assert.equal(iniciaisDe(n), i, n);
});

test("no topo, o nome comprido fica só com a parte própria", () => {
  for (const [n, c] of [["Panificadora e Confeitaria Dom Gabriel", "Dom Gabriel"], ["Restaurante e Petiscaria Frigideiras", "Frigideiras"], ["Cantinho da Adry Mini Mercado", "Cantinho da Adry"], ["La Casareccia Cantina Italiana", "La Casareccia"], ["The Executive Barber Shop", "The Executive"], ["Barbearia VIP", "Barbearia VIP"], ["Restaurante e Churrascaria", "Restaurante e Churrascaria"]]) assert.equal(marcaCurta(n), c);
});

test("o ramo sai da categoria e do nome", () => {
  for (const [c, n, r] of [["Restaurante", "Smoke House Restaurante BBQ", "churrasco"], ["Restaurante", "Bella Pizza", "lanches"], ["Restaurante", "Canoinhas Restaurante e Café", "restaurante"], ["Padaria", "Kipão", "padaria"], ["Barbearia", "Un poco de Estilo", "barbearia"], ["Salão de beleza", "Green Hair", "salao"], ["Supermercado", "Rede Fifo", "mercado"], ["Dentista", "Dra. Ana", null], [null, "Advocacia Souza", null]]) assert.equal(ramoEstudioDe(c, n), r, `${c} ${n}`);
});

test("cardápio próprio substitui o de exemplo", () => {
  const g = lerCardapio("## Cortes\nCorte | Tesoura | 45,00\nBarba\n\n## Vazio\n");
  assert.deepEqual(g.map((x) => [x.nome, x.itens.length]), [["Cortes", 2]]);
  const h = montarPagina("barbearia", { ...base, nome: "Barbearia VIP", cardapio: "Corte | Tesoura | 45,00" });
  assert.match(h, /R\$ 45,00/);
  assert.doesNotMatch(h, /Barba na máquina/);
});

test("casa que não reserva mesa fica sem reserva, com o horário", () => {
  const v = { ...base, nome: "Restaurante Frigideiras", horario: "Todos os dias, 11:30 às 16:00 e 19:00 às 23:00" };
  assert.match(montarPagina("restaurante", v), /id="reserva"/);
  const h = montarPagina("restaurante", { ...v, reserva: "Não" });
  assert.doesNotMatch(h, /id="reserva"|href="#reserva"|Reservar/);
  assert.match(h, /<dt>Horário<\/dt><dd>Todos os dias, 11:30/);
});

test("barbearia por ordem de chegada não marca hora, e quem não entrega não oferece entrega", () => {
  const b = { ...base, nome: "Barbearia Bender" };
  assert.match(montarPagina("barbearia", b), /Marcar horário/);
  const h = montarPagina("barbearia", { ...b, reserva: "não" }).split("<script>")[0];
  assert.doesNotMatch(h, /Marcar|Marque|hora marcada|name="hora"|data-n="dia"/);
  assert.match(h, /por ordem de chegada/);
  assert.match(h, /name="servico"/);
  const l = { ...base, nome: "Lenha Velha" };
  assert.match(montarPagina("lanches", l), /value="Entrega"/);
  const s = montarPagina("lanches", { ...l, entrega: "não" });
  assert.doesNotMatch(s, /value="Entrega"|Endereço, ponto/);
  assert.match(s, /value="Retirada" checked/);
});

test("toda foto citada existe no acervo e no disco", () => {
  for (const [r, ramo] of Object.entries(RAMOS_ESTUDIO)) for (const e of ramo.especialidades) for (const f of [...e.capas, ...e.apoio, ...e.ambiente.fotos, ...e.grupos.flatMap((g) => g.itens.map((i) => i.foto)).filter(Boolean)]) assert.ok(Object.hasOwn(FOTOS, f), `${r}/${e.id}: ${f}`);
  for (const [f, d] of Object.entries(FOTOS)) for (const a of [`${f}-p.webp`, ...(d[3] ? [`${f}.webp`] : [])]) assert.ok(existsSync(join(PUBLICO, "modelos/estudio", a)), a);
  for (const m of MODELOS_ESTUDIO) for (const estilo of Object.keys(TEMAS)) for (const capa of CAPAS) for (const a of arquivosDoEstudio(montarPagina(ramoDoEstudio(m.html), { ...base, ...m.exemplo, estilo, capa }))) assert.ok(existsSync(join(PUBLICO, a)), a);
});

test("textos e endereços de fora não viram código", () => {
  const h = montarPagina("restaurante", { ...base, nome: `Bar "><script>x()</script>`, frase: "<img src=x onerror=y>", logo: "javascript:alert(1)", fotos: "javascript:x https://a.com/1.jpg", maps_link: "javascript:z", whatsapp_link: "javascript:w", cardapio: "<b>Item</b> | <i>x</i> | 1,00 | javascript:q", cor: "red;}body{display:none" });
  assert.doesNotMatch(h, /<script>x|<img src=x|javascript:|<b>Item|red;/);
  assert.equal(h.match(/<script/g).length, 1);
});

test("negócios do mesmo ramo saem diferentes, e o mesmo negócio sai sempre igual", () => {
  const nomes = ["Kipão", "Santa Rita", "Dom Gabriel", "Nilpães", "Trigo Bom", "Pão da Vila", "Central", "Estrela"];
  const cara = (n) => { const e = escolher("padaria", { ...base, nome: `Padaria ${n}` }); return `${e.temaId} ${e.capa} ${e.daCapa[0]}`; };
  assert.ok(new Set(nomes.map(cara)).size >= 6);
  assert.equal(montarPagina("padaria", { ...base, nome: "Kipão" }), montarPagina("padaria", { ...base, nome: "Kipão" }));
});

test("o modelo guarda só o ramo e mostra os campos", () => {
  assert.equal(ramoDoEstudio(htmlDoEstudio("salao")), "salao");
  assert.equal(ramoDoEstudio("<html><!-- garimpo:estudio=toString --></html>"), null);
  assert.equal(ramoDoEstudio("<html></html>"), null);
  for (const c of ["cor", "fotos", "cardapio", "nome"]) assert.ok(marcacoes(htmlDoEstudio("salao")).includes(c));
});

test("sem nota, sem WhatsApp e sem endereço a página continua inteira", () => {
  for (const r of Object.keys(RAMOS_ESTUDIO)) {
    const h = montarPagina(r, { nome: "Casa", telefone: "(47) 3368-0000", tel_link: "tel:+554733680000" });
    assert.doesNotMatch(h, /undefined|NaN|\{cidade\}|avaliações no Google|href=""/, r);
  }
});

test("na publicação, as fotos vão junto e a imagem do link tem endereço completo", () => {
  const h = montarPagina("mercado", { ...base, nome: "Rede Fifo" });
  const todos = arquivosDoEstudio(h.replace(/<meta property="og:image"[^>]*>/, ""));
  const p = comFotosJunto(h, "https://painel.app", todos);
  assert.equal(p.match(/https:\/\/painel\.app\/modelos/g).length, 1);
  assert.match(p, /property="og:image" content="https:\/\/painel\.app\/modelos\/estudio\/[a-z0-9-]+-og\.jpg"/);
  const semUma = comFotosJunto(h, "https://painel.app", todos.slice(1));
  assert.ok(semUma.includes(`https://painel.app${todos[0]}`));
  const og = /property="og:image" content="([^"]+)"/.exec(h)[1];
  assert.ok(readFileSync(join(PUBLICO, og)).length < 300_000, "o WhatsApp recusa imagem de link grande");
});
