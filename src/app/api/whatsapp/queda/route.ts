import { enderecoPublico, integracao } from "@/lib/config";
import { iguais } from "@/lib/cripto";
import { EmailIndisponivel, enviarEmailAdmin } from "@/lib/email";

export const dynamic = "force-dynamic";

/** O serviço servicos/whatsapp avisa que caiu. Vai por e-mail: pelo WhatsApp não sairia. */
export async function POST(req: Request) {
  const v = await integracao("whatsapp", "baileys");
  const token = String(v?.token ?? process.env.WHATSAPP_TOKEN ?? "");
  if (!token || !iguais(req.headers.get("x-whatsapp-token") ?? "", token)) return Response.json({ ok: false }, { status: 401 });
  const { motivo } = (await req.json()) as { motivo?: string };
  const encerrada = motivo === "sessao_encerrada";
  const link = `${await enderecoPublico(req)}/conexoes`;
  try {
    await enviarEmailAdmin(
      "O WhatsApp do Garimpo caiu",
      `<p>${encerrada ? "O WhatsApp encerrou a conexão do Garimpo. Para voltar, leia o QR code de novo." : "O Garimpo está sem conexão com o WhatsApp há alguns minutos e continua tentando voltar."}</p><p>Até lá nada é enviado nem recebido.</p><p><a href="${link}">Abrir Conexões</a></p>`,
    );
  } catch (e) {
    // Sem e-mail ligado não adianta tentar de novo; outro erro, o serviço repete.
    if (!(e instanceof EmailIndisponivel)) throw e;
    console.error("[whatsapp] queda sem aviso:", e.message);
    return Response.json({ ok: false, motivo: "sem_email" });
  }
  return Response.json({ ok: true });
}
