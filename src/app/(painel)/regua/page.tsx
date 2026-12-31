import Link from "next/link";

import { ajustar, ajustarPrecos, aprovar, aprovarNova, devolver, editarTexto, escreverNova, ligar, pausar, pedirNova, pular, recusarNova } from "@/acoes/regua";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Interruptor } from "@/components/interruptor";
import { Aviso, Cabecalho, Caixa, Campo, dataHora, Vazio } from "@/components/ui";
import { configConversa, configPrecos, configRegua } from "@/lib/config";
import { enviosDeHoje } from "@/lib/conversa";
import { db } from "@/lib/db";
import { mesmoPublico, tendencia, type Placar } from "@/lib/aprendizado-regras";
import { filaDaRegua, paradasDaSemana, type ItemRegua } from "@/lib/regua";
import { chaveDe, LACUNAS, SEQUENCIAS, TEXTOS_JA_TEM_LINK, type Sequencia } from "@/lib/regua-regras";
import { quadroDeTextos, type LugarDeTexto } from "@/lib/regua-textos";
import { exigirUsuario } from "@/lib/sessao";
import { lerExtras } from "@/lib/travas";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Régua" };

const NOME_ESTADO: Record<string, string> = { VOCE: "Com você", ESPERA: "Esperando", FIM: "Terminou", DESCARTAR: "Vai para descartado", PAUSADA: "Pausada" };
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Nome({ i }: { i: ItemRegua }) {
  return (
    <span className="min-w-0 flex-1 basis-[220px]">
      <Link href={`/conversas?n=${i.negocio.id}`} className="block truncate text-[14px] font-semibold hover:underline">
        {i.negocio.nome}
      </Link>
      <span className="block text-[13px] text-tinta-3">{i.plano.motivo}</span>
    </span>
  );
}

function Resultados({ p }: { p: Placar }) {
  if (!p.enviados) return <p className="mt-1.5 text-[13px] text-tinta-3">Ainda não saiu.</p>;
  const taxa = p.maduros ? `${Math.round((100 * p.respostas) / p.maduros)}% de resposta (${p.respostas} de ${p.maduros} com o prazo de 7 dias encerrado)` : "resultado sai 7 dias depois do envio";
  const mais = [p.visitas && plural(p.visitas, "viu a prévia", "viram a prévia"), p.vendas && plural(p.vendas, "venda", "vendas"), p.paradas && plural(p.paradas, "pediu para parar", "pediram para parar")].filter(Boolean);
  return <p className="mt-1.5 text-[13px] text-tinta-2">{plural(p.enviados, "envio", "envios")}: {[taxa, ...mais].join("; ")}.</p>;
}

/** Uma versão de um passo: no ar, com sugestão da IA esperando o sim, ou vaga. */
function Lugar({ sequencia, passo, l }: { sequencia: Sequencia; passo: number; l: LugarDeTexto }) {
  const area = (rotulo: string, texto: string) => (
    <Campo rotulo={rotulo}>
      <textarea name="texto" rows={4} maxLength={600} className="campo text-[14px]" defaultValue={texto} />
    </Campo>
  );
  if (l.noAr)
    return (
      <Form key={l.noAr.id} acao={editarTexto.bind(null, l.noAr.id)}>
        {area(`Versão ${l.versao}`, l.noAr.texto)}
        <Resultados p={l.noAr.placar} />
        <Enviar className="btn btn-linha btn-sm mt-2">Salvar</Enviar>
      </Form>
    );
  return (
    <div className="flex flex-col gap-3">
      {l.saiu && (
        <Aviso tipo="alerta">
          A versão {l.versao} saiu do ar em {dataHora(l.saiu.em)}. {l.saiu.motivo} O texto era: “{l.saiu.texto}”
        </Aviso>
      )}
      {l.sugestao ? (
        <>
          <Form key={l.sugestao.id} acao={aprovarNova.bind(null, l.sugestao.id)}>
            {area(`Versão ${l.versao}: sugestão da IA`, l.sugestao.texto)}
            <p className="mt-1.5 text-[13px] text-tinta-3">Só começa a sair depois do seu sim.</p>
            <Enviar className="btn btn-acao btn-sm mt-2">Colocar no ar</Enviar>
          </Form>
          <form action={recusarNova.bind(null, l.sugestao.id)}><Enviar className="btn btn-linha btn-sm">Recusar</Enviar></form>
        </>
      ) : (
        <>
          <Form acao={escreverNova.bind(null, sequencia, passo, l.versao)}>
            {area(`Versão ${l.versao}: texto novo`, "")}
            <Enviar className="btn btn-linha btn-sm mt-2">Colocar no ar</Enviar>
          </Form>
          <Form acao={pedirNova.bind(null, sequencia, passo, l.versao)}>
            <Enviar className="btn btn-linha btn-sm" pendente="Escrevendo…">Pedir uma sugestão à IA</Enviar>
          </Form>
        </>
      )}
    </div>
  );
}

export default async function PaginaRegua() {
  await exigirUsuario();
  const agora = new Date();
  const [c, conversa, extras, hoje, fila, textos, wa, precos] = await Promise.all([configRegua(), configConversa(), lerExtras(), enviosDeHoje(), filaDaRegua(), quadroDeTextos(), situacaoWhatsapp(), configPrecos()]);
  const [semana, saidas] = await Promise.all([paradasDaSemana(c), db.toque.count({ where: { status: { not: "PULADO" } } })]);

  const agendadas = fila.flatMap((i) => (i.plano.estado === "AGENDADA" ? [{ ...i, plano: i.plano }] : []));
  const daVez = (i: (typeof agendadas)[number]) => i.negocio.regua?.chave === chaveDe(i.plano);
  const revisao = agendadas.filter((i) => i.negocio.regua?.estado === "REVISAO" && daVez(i));
  const aprovadas = agendadas.filter((i) => i.negocio.regua?.estado === "APROVADA" && daVez(i));
  const paradas = fila.filter((i) => i.plano.estado === "VOCE" || i.plano.estado === "PAUSADA");
  const resto = fila.filter((i) => i.plano.estado === "ESPERA" || i.plano.estado === "FIM" || i.plano.estado === "DESCARTAR");
  const seguras = [conversa.pausado && "os robôs estão pausados em Travas", wa.estado !== "conectado" && "o WhatsApp não está conectado", extras.limiteDia && hoje >= conversa.limiteDia && "o limite de hoje acabou"].filter(Boolean);
  const { inicio, fim } = extras.horario;
  const vagos = textos.filter((t) => t.lugares.some((l) => !l.noAr));
  const parados = vagos.filter((t) => t.lugares.every((l) => !l.noAr));
  const nomeDo = (t: (typeof textos)[number]) => `${SEQUENCIAS[t.sequencia].nome}, ${SEQUENCIAS[t.sequencia].passos[t.passo - 1].toLowerCase()}`;

  return (
    <>
      <Cabecalho titulo="Régua" sub="Retoma sozinha quem não respondeu, viu a prévia, sumiu, recebeu o preço ou está com um Pix em aberto. Para na hora quando a pessoa responde." />

      <section className="caixa mb-6 p-5">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px]">{c.ligada ? "Régua ligada" : "Régua desligada"}</h2>
            <p className="mt-1 text-[14px] text-tinta-3">
              {c.ligada
                ? `Hoje: ${hoje} de ${conversa.limiteDia} envios automáticos. Envia das ${inicio} às ${fim}, na hora de cada cliente, fora de feriados e vésperas de Natal e Ano Novo.`
                : "Nada sai por aqui. A lista abaixo é a simulação de quem receberia o quê e quando."}
            </p>
          </div>
          <Interruptor ligado={c.ligada} acao={ligar.bind(null, !c.ligada)} rotulo={`${c.ligada ? "Desligar" : "Ligar"} a régua`} />
        </div>
        <div className="mt-4 flex flex-col gap-2">
          {c.parada && <Aviso tipo="erro">Ela se desligou em {dataHora(c.parada.em)}. {c.parada.motivo}</Aviso>}
          {c.ligada && seguras.length > 0 && <Aviso tipo="alerta">Nada sai agora: {seguras.join("; ")}.</Aviso>}
          {saidas < c.revisar && <Aviso>{c.ligada ? "" : "Ao ligar, "}{c.ligada ? "As" : "as"} primeiras {c.revisar} mensagens só saem depois do seu sim. Já saíram {saidas}.</Aviso>}
          {parados.length > 0 && <Aviso tipo="erro">Sem texto no ar, estes passos esperam: {parados.map(nomeDo).join("; ")}. <a href="#textos" className="underline">Ver os textos</a></Aviso>}
          {vagos.length > parados.length && <Aviso tipo="alerta">Só uma versão no ar em: {vagos.filter((t) => !parados.includes(t)).map(nomeDo).join("; ")}. <a href="#textos" className="underline">Ver os textos</a></Aviso>}
        </div>
        <p className="mt-4 text-[13px] text-tinta-3">
          Últimos 7 dias: {plural(semana.contatados, "contato", "contatos")}, {plural(semana.pediram, "pedido", "pedidos")} para parar. Passando de 5%, com pelo menos 20 contatos, a régua se desliga e avisa você.
        </p>
      </section>

      {(revisao.length > 0 || aprovadas.length > 0) && (
        <Caixa titulo={`Para aprovar (${revisao.length})`} sub={aprovadas.length ? `${plural(aprovadas.length, "aprovada espera", "aprovadas esperam")} a vez.` : "Edite se quiser. Depois do sim, cada uma sai na vez dela."} className="mb-6">
          <ul className="divide-y divide-linha">
            {revisao.map((i) => (
              <li key={i.negocio.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                <div className="flex"><Nome i={i} /></div>
                <Form acao={aprovar.bind(null, i.negocio.id, i.negocio.regua!.chave!)}>
                  <textarea name="texto" rows={4} aria-label={`Mensagem para ${i.negocio.nome}`} className="campo text-[14px]" defaultValue={i.negocio.regua!.texto ?? ""} />
                  <Enviar className="btn btn-acao btn-sm mt-2">Aprovar</Enviar>
                </Form>
                <div className="flex flex-wrap gap-2">
                  <form action={pular.bind(null, i.negocio.id)}><Enviar className="btn btn-linha btn-sm">Pular este passo</Enviar></form>
                  <form action={pausar.bind(null, i.negocio.id)}><Enviar className="btn btn-linha btn-sm">Pausar negócio</Enviar></form>
                </div>
              </li>
            ))}
            {!revisao.length && <li className="text-[14px] text-tinta-3">Nada esperando você.</li>}
          </ul>
        </Caixa>
      )}

      <Caixa titulo={`${c.ligada ? "Próximas mensagens" : "Simulação"} (${agendadas.length})`} sub="A data é a mais cedo possível. O limite por dia e o intervalo podem empurrar para depois." className="mb-6">
        {agendadas.length ? (
          <ul className="divide-y divide-linha">
            {agendadas.slice(0, 200).map((i) => (
              <li key={i.negocio.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <Nome i={i} />
                <span className="num text-[13px] text-tinta-2">{i.plano.quando <= agora ? "Na vez" : dataHora(i.plano.quando)}</span>
                <span className="flex gap-2">
                  <form action={pular.bind(null, i.negocio.id)}><Confirmar className="btn btn-linha btn-sm" texto="Pular mesmo?">Pular</Confirmar></form>
                  <form action={pausar.bind(null, i.negocio.id)}><Enviar className="btn btn-linha btn-sm">Pausar</Enviar></form>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Vazio icone="repetir" titulo="Ninguém para retomar" texto="Quem recebeu a primeira mensagem aparece aqui com a data da próxima." />
        )}
      </Caixa>

      {paradas.length > 0 && (
        <Caixa titulo={`Fora da régua (${paradas.length})`} sub="A régua não escreve para estes até você devolver." className="mb-6">
          <ul className="divide-y divide-linha">
            {paradas.map((i) => (
              <li key={i.negocio.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <Nome i={i} />
                {!i.negocio.conversaPausada && !i.plano.motivo.startsWith("A pessoa escreveu") && (
                  <form action={devolver.bind(null, i.negocio.id)}><Confirmar className="btn btn-linha btn-sm" texto="Devolver mesmo?">Devolver para a régua</Confirmar></form>
                )}
              </li>
            ))}
          </ul>
        </Caixa>
      )}

      {resto.length > 0 && (
        <details className="caixa mb-6 p-5">
          <summary className="cursor-pointer text-[15px] font-semibold">Esperando ou terminados ({resto.length})</summary>
          <ul className="mt-3 divide-y divide-linha">
            {resto.map((i) => (
              <li key={i.negocio.id} className="flex flex-wrap items-center gap-x-4 py-3">
                <Nome i={i} />
                <span className="text-[13px] text-tinta-3">{NOME_ESTADO[i.plano.estado]}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <h2 id="textos" className="mb-1 scroll-mt-24 text-[17px]">Textos</h2>
      <p className="mb-2 max-w-[72ch] text-[14px] text-tinta-3">As versões A e B se revezam até cada uma ter 30 envios com o prazo de 7 dias encerrado. Daí em diante, a que recebe mais respostas sai mais, e a outra fica com pelo menos 20%. Uma versão sai do ar quando perde com clareza, a partir de 60 envios, ou quando mais de 5% pedem para parar, a partir de 20. Editar um texto recomeça a contagem dele.</p>
      <p className="mb-2 max-w-[72ch] text-[14px] text-tinta-3">Quem já recebeu o link do exemplo não recebe de novo no primeiro toque de quem não respondeu. No lugar da versão A ou B sai uma destas, fora da comparação: {TEXTOS_JA_TEM_LINK.map((t) => `“${t}”`).join(" ou ")}</p>
      <p className="mb-4 max-w-[72ch] text-[14px] text-tinta-3">Use as lacunas {LACUNAS.map((l) => `[${l}]`).join(", ")}: elas são preenchidas em cada envio. [preço] só funciona nas ofertas e [data e hora], nas ofertas e no Pix.</p>
      <div className="mb-8 flex flex-col gap-4">
        {(Object.keys(SEQUENCIAS) as Sequencia[]).reverse().map((s) => {
          const passos = textos.filter((t) => t.sequencia === s);
          return (
            <details key={s} className="caixa p-5" open={passos.some((t) => vagos.includes(t))}>
              <summary className="cursor-pointer text-[15px] font-semibold">{SEQUENCIAS[s].nome}</summary>
              {passos.map((t) => {
                const [a, b] = t.lugares;
                return (
                  <div key={t.passo} className="mt-5">
                    <h3 className="text-[14px]">{SEQUENCIAS[s].passos[t.passo - 1]}, dia {SEQUENCIAS[s].dias[t.passo - 1]}{s === "PIX" && t.passo === 2 ? ", ou 6 horas antes se o Pix vencer antes" : ""}</h3>
                    {a.noAr && b.noAr && a.noAr.placar.enviados + b.noAr.placar.enviados > 0 && <p className="mt-1 text-[13px] text-tinta-3">{mesmoPublico(a.noAr.texto, b.noAr.texto) ? tendencia(a.noAr.placar, b.noAr.placar) : "As duas versões vão para públicos diferentes (uma só serve a quem tem prévia nova): elas se revezam, sem comparação."}</p>}
                    <div className="mt-2 grid gap-4 md:grid-cols-2">
                      {t.lugares.map((l) => <Lugar key={l.versao} sequencia={s} passo={t.passo} l={l} />)}
                    </div>
                  </div>
                );
              })}
            </details>
          );
        })}
      </div>

      <Caixa titulo="Preços" sub="A IA e a régua só dizem estes valores, um degrau por vez, e cada um uma vez só. O último só sai na conversa, para quem diz que o preço ainda impede." className="mb-6">
        <Form acao={ajustarPrecos} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {precos.degraus.map((d, i) => (
              <div key={i} className="flex flex-col gap-3">
                <Campo rotulo={i ? `Desconto ${i} (R$)` : "Preço cheio (R$)"}><input name={`valor${i}`} type="number" min={1} defaultValue={Math.round(d.valor / 100)} className="campo num" /></Campo>
                {i ? (
                  <Campo rotulo="Vale por (horas)"><input name={`horas${i}`} type="number" min={1} max={720} defaultValue={d.horas ?? 48} className="campo num" /></Campo>
                ) : (
                  <Campo rotulo="Entrega em até (dias)"><input name="prazoDias" type="number" min={1} max={90} defaultValue={precos.prazoDias} className="campo num" /></Campo>
                )}
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="ligado" defaultChecked={precos.ligado} className="accent-[var(--acao)]" /> Conferir os preços antes de cada envio automático</label>
          <Enviar className="btn btn-linha btn-sm self-start">Salvar</Enviar>
        </Form>
      </Caixa>

      <Caixa titulo="Ajustes" sub={`O limite por dia fica em Travas. Ao ligar, ele começa em ${c.ritmo[0]}, passa a ${c.ritmo[1]} na segunda semana e a ${c.ritmo[2]} na terceira.`}>
        <Form acao={ajustar} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Campo rotulo="Envios com o seu sim"><input name="revisar" type="number" min={0} max={500} defaultValue={c.revisar} className="campo num" /></Campo>
            <Campo rotulo="Contatos novos (% do limite)"><input name="novosPct" type="number" min={0} max={100} defaultValue={c.novosPct} className="campo num" /></Campo>
            <Campo rotulo="Intervalo mínimo (min)"><input name="minMin" type="number" min={1} max={120} defaultValue={Math.round(c.intervaloMinSeg / 60)} className="campo num" /></Campo>
            <Campo rotulo="Intervalo máximo (min)"><input name="maxMin" type="number" min={1} max={240} defaultValue={Math.round(c.intervaloMaxSeg / 60)} className="campo num" /></Campo>
          </div>
          <Enviar className="btn btn-linha btn-sm self-start">Salvar</Enviar>
        </Form>
      </Caixa>
    </>
  );
}
