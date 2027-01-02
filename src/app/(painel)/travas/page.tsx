import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ajustarAvisos, ajustarTrava, bloquearNumero, liberarNumero, ligarAvisos, ligarTrava } from "@/acoes/travas";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Icone, type NomeIcone } from "@/components/icones";
import { Interruptor } from "@/components/interruptor";
import { Cabecalho, Campo, dataHora } from "@/components/ui";
import { configAvisos } from "@/lib/config";
import { enviosDeHoje } from "@/lib/conversa";
import { gastoDeHojeUsd, lerPrecos } from "@/lib/custos";
import { db } from "@/lib/db";
import { dentroDoHorario, inicioDoDia } from "@/lib/regras";
import { exigirUsuario } from "@/lib/sessao";
import { numeroLegivel } from "@/lib/telefone";
import { lerTravas, type IdTrava } from "@/lib/travas";

export const metadata = { title: "Travas" };

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function Cartao({ id, ligado, titulo, texto, icone, agora, children }: { id: IdTrava; ligado: boolean; titulo: string; texto: string; icone: NomeIcone; agora?: ReactNode; children?: ReactNode }) {
  return (
    <section className={`caixa flex flex-col p-5 transition-colors ${ligado ? "" : "bg-rebaixo/40"}`}>
      <header className="flex items-start gap-3">
        <span className={`icone-chip ${ligado ? "" : "opacity-50"}`}>
          <Icone nome={icone} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px]">{titulo}</h3>
          <p className="mt-0.5 text-[13px] leading-snug text-tinta-3">{texto}</p>
        </div>
        <Interruptor ligado={ligado} acao={ligarTrava.bind(null, id, !ligado)} rotulo={`${ligado ? "Desligar" : "Ligar"} ${titulo}`} />
      </header>
      {agora && <p className={`mt-3 rounded-lg px-3 py-2 text-[13px] ${ligado ? "bg-acao-suave text-tinta-2" : "bg-rebaixo text-tinta-3"}`}>{agora}</p>}
      {children && (
        <Form acao={ajustarTrava.bind(null, id)} className={`mt-4 flex flex-col gap-3 border-t border-linha pt-4 ${ligado ? "" : "opacity-60"}`}>
          {children}
          <Enviar className="btn btn-linha btn-sm self-start">Salvar</Enviar>
        </Form>
      )}
    </section>
  );
}

function Fixa({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-dashed border-linha-forte p-4">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-tinta-3" />
      <span>
        <span className="block text-[14px] font-semibold">{titulo}</span>
        <span className="block text-[13px] text-tinta-3">{texto}</span>
      </span>
    </li>
  );
}

export default async function PaginaTravas() {
  await exigirUsuario();
  const [t, hoje, iaHoje, usd, precos, avisos, ultimoAviso, parados, totalParados] = await Promise.all([
    lerTravas(),
    enviosDeHoje(),
    db.evento.count({ where: { porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
    gastoDeHojeUsd(),
    lerPrecos(),
    configAvisos(),
    db.aviso.findFirst({ orderBy: { criadoEm: "desc" } }),
    db.pediuParar.findMany({ orderBy: { criadoEm: "desc" }, take: 100 }),
    db.pediuParar.count(),
  ]);
  const avisando = avisos.ligado && !!avisos.numero;
  const gastoReais = usd * precos.dolar;
  const ligadas = Object.values(t).filter((x) => x.ligado).length;
  const noHorario = dentroDoHorario(t.horario);

  return (
    <>
      <Cabecalho
        sobre="Operação"
        titulo="Travas"
        sub={`Cada trava liga, desliga e se ajusta sozinha. Valem para os agentes pela API e para a IA; você enviando pelo painel só passa pela lista negra, pelo modo teste e por quem pediu para parar. ${ligadas} de ${Object.keys(t).length} ligadas.`}
      />

      <h2 className="mb-3 text-[17px]">Envio</h2>
      <div className="escalonado mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao id="pausa" ligado={t.pausa.ligado} icone="escudo" titulo="Pausar os robôs" texto="Agentes e IA não enviam nada. A IA vira rascunho para você aprovar." agora={t.pausa.ligado ? "Pausado: nada sai sozinho." : "Rodando."} />
        <Cartao id="modoTeste" ligado={t.modoTeste.ligado} icone="alvo" titulo="Modo teste" texto="Só sai mensagem para os números abaixo. Vale até para você no painel." agora={t.modoTeste.ligado ? `${t.modoTeste.numeros.length} ${t.modoTeste.numeros.length === 1 ? "número" : "números"} liberados.` : "Desligado: envia para qualquer lead."}>
          <Campo rotulo="Números de teste" dica="Um por linha, com DDD.">
            <textarea name="numeros" rows={3} className="campo num text-[14px]" defaultValue={t.modoTeste.numeros.join("\n")} />
          </Campo>
        </Cartao>
        <Cartao id="limiteDia" ligado={t.limiteDia.ligado} icone="relogio" titulo="Limite por dia" texto="Contatos novos e retomadas por dia, somando agentes, régua e IA. Responder a quem escreveu, ou ao robô de atendimento que acabou de responder, não conta." agora={`${hoje} de ${t.limiteDia.valor} hoje.`}>
          <Campo rotulo="Mensagens por dia">
            <input name="valor" type="number" min={1} max={1000} defaultValue={t.limiteDia.valor} className="campo num" />
          </Campo>
        </Cartao>
        <Cartao id="espacamento" ligado={t.espacamento.ligado} icone="repetir" titulo="Intervalo entre primeiras mensagens" texto="Espaço aleatório entre um primeiro contato e outro, para não parecer disparo." agora={`Entre ${Math.round(t.espacamento.minSeg / 60)} e ${Math.round(t.espacamento.maxSeg / 60)} min.`}>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Mínimo (s)">
              <input name="minSeg" type="number" min={30} defaultValue={t.espacamento.minSeg} className="campo num" />
            </Campo>
            <Campo rotulo="Máximo (s)">
              <input name="maxSeg" type="number" min={30} defaultValue={t.espacamento.maxSeg} className="campo num" />
            </Campo>
          </div>
        </Cartao>
        <Cartao
          id="horario"
          ligado={t.horario.ligado}
          icone="relogio"
          titulo="Horário de envio"
          texto="Fora deste horário, e em feriado nacional, não sai contato novo nem retomada. Quem escreve continua recebendo resposta. Vale a hora de cada cliente, pela cidade ou pelo DDD."
          agora={t.horario.ligado ? `${noHorario ? "Agora, em Cuiabá: dentro do horário." : "Agora, em Cuiabá: fora do horário."} ${t.horario.inicio} às ${t.horario.fim}, ${t.horario.dias.map((d) => DIAS[d]).join(", ")}.` : "Desligado: envia a qualquer hora."}
        >
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Das">
              <input name="inicio" type="time" defaultValue={t.horario.inicio} className="campo num" />
            </Campo>
            <Campo rotulo="Até">
              <input name="fim" type="time" defaultValue={t.horario.fim} className="campo num" />
            </Campo>
          </div>
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="mb-1.5 text-[13px] font-semibold text-tinta-2">Dias</legend>
            {DIAS.map((d, i) => (
              <label key={d} className="cursor-pointer rounded-full border border-linha px-3 py-1 text-[13px] has-[:checked]:border-acao has-[:checked]:bg-acao has-[:checked]:text-acao-texto">
                <input type="checkbox" name="dias" value={i} defaultChecked={t.horario.dias.includes(i)} className="sr-only" />
                {d}
              </label>
            ))}
          </fieldset>
        </Cartao>
      </div>

      <h2 className="mb-3 text-[17px]">IA nas conversas</h2>
      <div className="escalonado mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao id="iaPorConversa" ligado={t.iaPorConversa.ligado} icone="conversas" titulo="Mensagens da IA por conversa" texto="Depois disso, no mesmo dia, a IA para e avisa você naquela conversa." agora={`Até ${t.iaPorConversa.valor} por conversa por dia.`}>
          <Campo rotulo="Por conversa, por dia">
            <input name="valor" type="number" min={1} max={50} defaultValue={t.iaPorConversa.valor} className="campo num" />
          </Campo>
        </Cartao>
        <Cartao id="iaPorDia" ligado={t.iaPorDia.ligado} icone="robo" titulo="Mensagens da IA por dia" texto="Total da IA no dia, somando todas as conversas." agora={`${iaHoje} de ${t.iaPorDia.valor} hoje.`}>
          <Campo rotulo="Total por dia">
            <input name="valor" type="number" min={1} max={1000} defaultValue={t.iaPorDia.valor} className="campo num" />
          </Campo>
        </Cartao>
        <Cartao id="iaAtraso" ligado={t.iaAtraso.ligado} icone="relogio" titulo="Espera antes de responder" texto="A IA espera um tempo aleatório, como gente. Desligada, responde em ~3 s." agora={`Entre ${t.iaAtraso.minSeg} e ${t.iaAtraso.maxSeg} s.`}>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Mínimo (s)">
              <input name="minSeg" type="number" min={5} defaultValue={t.iaAtraso.minSeg} className="campo num" />
            </Campo>
            <Campo rotulo="Máximo (s)">
              <input name="maxSeg" type="number" min={5} defaultValue={t.iaAtraso.maxSeg} className="campo num" />
            </Campo>
          </div>
        </Cartao>
      </div>

      <h2 className="mb-3 text-[17px]">Pessoas</h2>
      <div className="mb-10 grid gap-4 md:grid-cols-2">
        <section className="caixa flex flex-col p-5">
          <header className="flex items-start gap-3">
            <span className={`icone-chip ${avisando ? "" : "opacity-50"}`}>
              <Icone nome="conversas" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[16px]">Avisar no meu WhatsApp</h3>
              <p className="mt-0.5 text-[13px] leading-snug text-tinta-3">Mensagem na hora quando alguém pede uma pessoa, quer fechar ou a IA não consegue seguir. Sai do número conectado para o seu pessoal.</p>
            </div>
            <Interruptor ligado={avisos.ligado} acao={ligarAvisos.bind(null, !avisos.ligado)} rotulo={`${avisos.ligado ? "Desligar" : "Ligar"} avisos no meu WhatsApp`} />
          </header>
          <p className={`mt-3 rounded-lg px-3 py-2 text-[13px] ${avisando ? "bg-acao-suave text-tinta-2" : "bg-rebaixo text-tinta-3"}`}>
            {!avisos.numero ? "Falta o seu número." : !avisos.ligado ? "Desligado." : !ultimoAviso ? "Ligado. Nenhum aviso ainda." : ultimoAviso.status === "FALHOU" ? `O último aviso não saiu: ${ultimoAviso.erro}` : `Último aviso: ${dataHora(ultimoAviso.criadoEm)}.`}
          </p>
          <Form acao={ajustarAvisos} className="mt-4 flex flex-col gap-3 border-t border-linha pt-4">
            <Campo rotulo="Seu WhatsApp pessoal" dica="Com DDD. Use um número diferente do conectado.">
              <input name="numero" inputMode="tel" className="campo num" defaultValue={avisos.numero ? numeroLegivel(avisos.numero) : ""} />
            </Campo>
            <label className="flex items-center gap-2 text-[13px] text-tinta-2">
              <input type="checkbox" name="testar" value="1" /> Mandar um teste ao salvar
            </label>
            <Enviar className="btn btn-linha btn-sm self-start">Salvar</Enviar>
          </Form>
        </section>

        <section className="caixa flex flex-col p-5">
          <h3 className="text-[16px]">Pediram para parar</h3>
          <p className="mt-0.5 text-[13px] leading-snug text-tinta-3">Nada sai para estes números, nem à mão, mesmo que o negócio seja apagado e cadastrado de novo. {totalParados} {totalParados === 1 ? "número" : "números"}.</p>
          {parados.length > 0 && (
            <ul className="mt-3 max-h-72 divide-y divide-linha overflow-y-auto border-y border-linha">
              {parados.map((p) => (
                <li key={p.chave} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="num block text-[14px]">{p.chave.includes("@") ? p.chave : numeroLegivel(p.chave)}</span>
                    <span className="block truncate text-[12px] text-tinta-3">{dataHora(p.criadoEm)}{p.motivo ? ` · ${p.motivo}` : ""}</span>
                  </span>
                  <form action={liberarNumero.bind(null, p.chave)}>
                    <Confirmar className="btn btn-linha btn-sm" texto="Liberar mesmo?">Liberar</Confirmar>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <Form acao={bloquearNumero} className="mt-4 flex flex-col gap-3">
            <Campo rotulo="Incluir um número">
              <input name="numero" inputMode="tel" className="campo num" placeholder="(65) 99999-0000" />
            </Campo>
            <Enviar className="btn btn-linha btn-sm self-start">Incluir</Enviar>
          </Form>
        </section>
      </div>

      <h2 className="mb-3 text-[17px]">Dinheiro</h2>
      <div className="escalonado mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao
          id="teto"
          ligado={t.teto.ligado}
          icone="dinheiro"
          titulo="Teto de gasto por dia"
          texto="Bateu o valor, IA, transcrição e voz paga param até amanhã. A voz grátis continua."
          agora={
            <>
              Hoje: <strong>{brl(gastoReais)}</strong>
              {t.teto.ligado ? ` de ${brl(t.teto.reaisDia)}` : ""}.{" "}
              <Link href="/custos" className="link">
                Ver custos
              </Link>
            </>
          }
        >
          <Campo rotulo="Teto em R$ por dia">
            <input name="reaisDia" type="number" step="0.5" min={0.5} defaultValue={t.teto.reaisDia} className="campo num" />
          </Campo>
        </Cartao>
      </div>

      <h2 className="mb-3 text-[17px]">Sempre ligadas</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Fixa titulo="Lista negra" texto="Nenhum texto com termo proibido sai sem você marcar 'enviar mesmo assim'. Edite em Lista negra." />
        <Fixa titulo="Pediu para parar" texto='Quem diz "não tenho interesse" ou "pare de mandar" nunca mais recebe mensagem, nem à mão.' />
        <Fixa titulo="Pediu uma pessoa" texto="Quem pede para falar com gente sai da IA e vem para você." />
        <Fixa titulo="Robô de atendimento" texto="Resposta automática (menu, ausência) não conta como resposta de gente. A IA tenta chegar a uma pessoa, no máximo 3 vezes." />
      </ul>
    </>
  );
}
