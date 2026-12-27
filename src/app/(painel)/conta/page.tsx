import { copiarAgora } from "@/acoes/copias";
import { novoUsuario, removerUsuario, salvarConta, salvarOQueVende, salvarSistema, trocarSenha } from "@/acoes/material";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { Avatar, Cabecalho, Campo, dataHora } from "@/components/ui";
import { configGeral, configOferta } from "@/lib/config";
import { listarCopias } from "@/lib/copias";
import { TIPOS_OFERTA } from "@/lib/oferta";
import { db, ehSqlite } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Conta e sistema" };

export default async function Conta() {
  const eu = await exigirUsuario();
  const [geral, usuarios, oferta, seguranca] = await Promise.all([configGeral(), db.usuario.findMany({ orderBy: { criadoEm: "asc" }, select: { id: true, nome: true, email: true } }), configOferta(), listarCopias()]);
  const tipoOferta = TIPOS_OFERTA.find((x) => x.id === oferta.tipo) ?? TIPOS_OFERTA[0];
  const ultima = seguranca.copias[0];
  return (
    <div className="max-w-[860px]">
      <Cabecalho sobre="Sistema" titulo="Conta e sistema" />

      <section className="caixa mb-8 flex items-center gap-4 p-5">
        <Avatar nome={eu.nome} tamanho={56} />
        <div className="min-w-0">
          <p className="display text-[20px]">{eu.nome}</p>
          <p className="truncate text-[14px] text-tinta-3">{eu.email}</p>
        </div>
      </section>

      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-tinta-3">Você</h2>
      <div className="flex flex-col gap-3">
        <Expansivel icone="usuario" titulo="Nome e e-mail" resumo={`${eu.nome} · ${eu.email}`}>
          <Form acao={salvarConta} fecharAoSalvar className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome">
              <input name="nome" defaultValue={eu.nome} className="campo" />
            </Campo>
            <Campo rotulo="E-mail de acesso">
              <input name="email" type="email" defaultValue={eu.email} className="campo" />
            </Campo>
            <div className="sm:col-span-2">
              <Enviar>Salvar</Enviar>
            </div>
          </Form>
        </Expansivel>
        <Expansivel icone="cadeado" titulo="Senha" resumo="Trocar a senha derruba as outras sessões abertas." acao="Trocar">
          <Form acao={trocarSenha} limparAoSalvar className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Senha atual">
              <input name="atual" type="password" className="campo" autoComplete="current-password" />
            </Campo>
            <Campo rotulo="Senha nova" dica="8 caracteres ou mais.">
              <input name="nova" type="password" className="campo" autoComplete="new-password" minLength={8} />
            </Campo>
            <div className="sm:col-span-2">
              <Enviar>Trocar senha</Enviar>
            </div>
          </Form>
        </Expansivel>
      </div>

      <h2 className="mb-3 mt-10 text-[13px] font-semibold uppercase tracking-[0.08em] text-tinta-3">Sistema</h2>
      <div className="flex flex-col gap-3">
        <Expansivel icone="alvo" titulo="O que você vende" resumo={oferta.descricao ? `${tipoOferta.nome} · ${oferta.descricao.slice(0, 70)}` : tipoOferta.nome}>
          <Form acao={salvarOQueVende} fecharAoSalvar className="flex flex-col gap-4">
            <p className="text-[14px] text-tinta-3">O Garimpo serve para vender qualquer coisa para negócios locais. Isso muda o que conta como lead quente no mapa e o que a IA fala nas conversas.</p>
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-2 text-[13px] font-medium">Ramo</legend>
              {TIPOS_OFERTA.map((x) => (
                <label key={x.id} className="flex cursor-pointer items-start gap-2.5 rounded-[12px] border border-linha p-3 has-[:checked]:border-acao has-[:checked]:bg-rebaixo">
                  <input type="radio" name="tipo" value={x.id} defaultChecked={x.id === oferta.tipo} className="mt-1 accent-[var(--acao)]" />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium">{x.nome}</span>
                    <span className="block text-[12px] text-tinta-3">Lead quente: {x.quente}.</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Campo rotulo="O que você vende, do seu jeito" dica="Vai para a IA: preço, prazo, o que está incluso. Ela não inventa nada além disso.">
              <textarea name="descricao" rows={3} maxLength={1200} defaultValue={oferta.descricao} className="campo" placeholder={tipoOferta.exemplo} />
            </Campo>
            <Campo rotulo="Para quem" dica="Que tipo de negócio você quer achar.">
              <input name="publico" maxLength={400} defaultValue={oferta.publico} className="campo" placeholder="Ex.: clínicas, academias e restaurantes da minha cidade" />
            </Campo>
            <div>
              <Enviar>Salvar</Enviar>
            </div>
          </Form>
        </Expansivel>
        <Expansivel icone="brilho" titulo="Nome e endereço" resumo={`${geral.nomeSistema} · ${geral.appUrl || "endereço descoberto sozinho"}`}>
          <Form acao={salvarSistema} fecharAoSalvar className="flex flex-col gap-4">
            <Campo rotulo="Nome do sistema" dica="Aparece no menu, na tela de entrada e nos e-mails.">
              <input name="nomeSistema" defaultValue={geral.nomeSistema} className="campo" />
            </Campo>
            <Campo rotulo="Endereço público" dica="Onde o sistema está no ar. Vai nos links de prévia, pagamento e webhooks.">
              <input name="appUrl" defaultValue={geral.appUrl} className="campo num text-[14px]" placeholder="https://garimpo.seudominio.com" />
            </Campo>
            <Campo rotulo="Prévia fica no ar por (dias)">
              <input name="validade" type="number" min={1} max={365} defaultValue={geral.validadePreviaDias} className="campo num w-32" />
            </Campo>
            <div>
              <Enviar>Salvar</Enviar>
            </div>
          </Form>
        </Expansivel>
        <div className="caixa flex items-center gap-3.5 px-5 py-4">
          <span className="icone-chip icone-chip-sm">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <ellipse cx="12" cy="5" rx="8" ry="3" />
              <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="display text-[16px]">Banco de dados</p>
            <p className="text-[13px] text-tinta-3">{ehSqlite() ? "SQLite local, na pasta dados/." : "Postgres."} Para trocar, mude a DATABASE_URL no .env e rode npm run db.</p>
          </div>
        </div>
        {seguranca.disponivel && (
          <Expansivel icone="escudo" titulo="Cópia de segurança" acao="Ver cópias" resumo={ultima ? `Última: ${dataHora(ultima.em)}${ultima.negocios === null ? "" : ` · ${ultima.negocios} negócios`}` : "A primeira sai em instantes."}>
            <div className="flex flex-col gap-4">
              <p className="text-[14px] text-tinta-3">Toda madrugada o Garimpo copia o banco inteiro e confere a cópia. Ficam as 7 últimas diárias e as 5 últimas feitas à mão. Áudios e a conexão do WhatsApp não entram.</p>
              {seguranca.falha && (
                <p role="alert" className="text-[14px] text-erro">
                  A cópia de {dataHora(seguranca.falha.em)} falhou: {seguranca.falha.erro}. O sistema tenta de novo a cada hora.
                </p>
              )}
              {seguranca.copias.length > 0 && (
                <ul className="divide-y divide-linha rounded-[12px] border border-linha">
                  {seguranca.copias.map((c) => (
                    <li key={c.arquivo} className="flex items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-medium">{dataHora(c.em)}</span>
                        <span className="block text-[13px] text-tinta-3">
                          {c.diaria ? "Diária" : "Feita à mão"} · {c.negocios === null ? "não abriu" : `${c.negocios} negócios`} · {(c.bytes / 1_048_576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB
                        </span>
                      </span>
                      <a href={`/api/v1/copias/${c.arquivo}`} download={c.arquivo} className="btn btn-linha btn-sm" aria-label={`Baixar a cópia de ${dataHora(c.em)}`}>
                        Baixar
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              <Form acao={copiarAgora}>
                <Enviar pendente="Copiando…">Fazer cópia agora</Enviar>
              </Form>
              <p className="text-[13px] text-tinta-3">O arquivo tem os dados de todos os contatos: guarde em lugar seguro. As chaves das Conexões vão cifradas e só abrem com o mesmo APP_SECRET.</p>
            </div>
          </Expansivel>
        )}
      </div>

      <div className="mb-3 mt-10 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-tinta-3">Quem entra no painel</h2>
        <Gaveta rotulo="Adicionar pessoa" botao="btn btn-linha btn-sm" icone="mais" titulo="Adicionar pessoa" descricao="Ela entra com este e-mail e senha e vê tudo.">
          <Form acao={novoUsuario} fecharAoSalvar className="flex flex-col gap-4">
            <Campo rotulo="Nome">
              <input name="nome" className="campo" />
            </Campo>
            <Campo rotulo="E-mail">
              <input name="email" type="email" className="campo" />
            </Campo>
            <Campo rotulo="Senha inicial">
              <input name="senha" type="password" className="campo" autoComplete="new-password" />
            </Campo>
            <Enviar className="btn btn-acao btn-lg">Adicionar</Enviar>
          </Form>
        </Gaveta>
      </div>
      <ul className="caixa divide-y divide-linha">
        {usuarios.map((u) => (
          <li key={u.id} className="flex items-center gap-3.5 px-5 py-3.5">
            <Avatar nome={u.nome} tamanho={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{u.nome}</span>
              <span className="block truncate text-[13px] text-tinta-3">{u.email}</span>
            </span>
            {u.id === eu.id ? (
              <span className="selo">você</span>
            ) : (
              <form action={removerUsuario.bind(null, u.id)}>
                <Confirmar>Remover</Confirmar>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
