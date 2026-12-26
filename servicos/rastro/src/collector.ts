/**
 * Coletor do Rastro: abre direto https://www.google.com/maps/search/<busca> (sem digitar na caixa de busca).
 *
 * Caminho rápido: o Maps baixa a lista como JSON (/search?tbm=map), ~20 lugares por lote, já com telefone, site,
 * nota e coordenadas. O Rastro lê esses lotes enquanto rola a lista e não abre lugar nenhum.
 * Caminho de reserva: se o JSON não vier ou mudar de formato, abre a página de cada lugar como antes.
 */
import type { Page, Response } from "playwright";
import { mapsBrowser } from "./maps/browser-manager";
import { externalId, extractVisibleBusinessData } from "./maps/parser";
import { placesFromBody, type SeedPlace } from "./maps/payload";
import { acceptNormalConsent, actionRequiredReason, findResultsFeed, getResultCards } from "./maps/selectors";
import { MapsActionRequired, type MapsLead } from "./maps/types";

export type CollectInput = {
  sessionId: string; termo: string; cidade: string; target: number; isCancelled: () => boolean;
  /** placeIds ou links do Maps que já estão na esteira: nem entram na conta. */
  exclude?: Set<string>;
  /** Só quem não tem site próprio (Instagram, WhatsApp, Linktree e afins contam como sem site). */
  semSite?: boolean;
  /** Recebe cada lugar assim que é lido: se a busca estourar o tempo, quem chamou ainda tem o parcial. */
  found?: MapsLead[];
  /** Em volta de um ponto: o Maps abre centrado nele (busca no que está na tela). */
  perto?: { lat: number; lng: number; raioKm: number };
};

/** Zoom do Maps que cobre o raio (igual ao do painel). */
function zoomDoRaio(raioKm: number) {
  return Math.max(8, Math.min(15, Math.round(14.5 - Math.log2(Math.max(1, raioKm) / 1.5))));
}

const NOT_FOUND = /O Google Maps não encontrou|não encontrou resultados|Google Maps can't find|No results found/i;
const END_OF_LIST = /Você chegou ao fim da lista|You've reached the end of the list/i;
/** Link que não é site próprio: para "só sem site", esses continuam sendo oportunidade. */
const NAO_E_SITE = /(^|\.)(instagram\.com|wa\.me|whatsapp\.com|facebook\.com|fb\.com|fb\.me|linktr\.ee|linktree\.com|bio\.link|beacons\.ai|carrd\.co|taplink\.cc|lnk\.bio|msha\.ke|allmylinks\.com|bit\.ly|tinyurl\.com|cutt\.ly|tiktok\.com|youtube\.com|youtu\.be|ifood\.com\.br|anota\.ai|goomer\.app|booksy\.com|trinks\.com|canva\.site|sites\.google\.com|business\.site|wixsite\.com|bestbarbers\.app|appbarber\.com\.br|greenbarber\.com\.br|linksinsta\.me|linkbio\.co|linkme\.bio|instabio\.cc|agendaedu\.com|simplesagenda\.com\.br|agendor\.com\.br)$/i;

const pause = (page: Page, min: number, max: number) => page.waitForTimeout(min + Math.random() * (max - min));

export function temSiteProprio(site?: string) {
  if (!site) return false;
  try { return !NAO_E_SITE.test(new URL(site).hostname.replace(/^www\./, "")); } catch { return false; }
}

async function checkBlocked(page: Page) {
  const reason = await actionRequiredReason(page);
  if (reason) throw new MapsActionRequired(reason);
}

/** Espera o Maps decidir: página de um lugar, lista de resultados ou "nada encontrado". */
async function waitForOutcome(page: Page, timeout = 25_000): Promise<"place" | "list" | "empty"> {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (page.url().includes("/maps/place/") && await page.locator("h1").first().isVisible().catch(() => false)) return "place";
    const feed = await findResultsFeed(page);
    if (feed && await getResultCards(page, feed).count()) return "list";
    const text = await page.locator("body").innerText({ timeout: 2_000 }).catch(() => "");
    if (NOT_FOUND.test(text)) return "empty";
    await page.waitForTimeout(500);
  }
  return "empty";
}

async function readPlace(page: Page, input: CollectInput, mapsUrl: string) {
  await page.locator("h1").first().waitFor({ state: "visible", timeout: 15_000 }).catch(() => undefined);
  // Endereço e telefone chegam um instante depois do título; lugar sem endereço não segura a busca.
  await page.locator('button[data-item-id="address"], button[aria-label^="Endereço" i], button[aria-label^="Address" i]').first().waitFor({ state: "attached", timeout: 2_500 }).catch(() => undefined);
  return extractVisibleBusinessData(page, { segment: input.termo, locality: input.cidade, country: "BR", mapsUrl });
}

function excluido(input: CollectInput, url: string, id?: string) {
  const ex = input.exclude;
  return !!ex?.size && (ex.has(url) || (!!id && ex.has(id)));
}

export async function collectPlaces(input: CollectInput): Promise<MapsLead[]> {
  const started = Date.now();
  const log = (step: string) => console.log(`[rastro] ${((Date.now() - started) / 1000).toFixed(1)}s ${step}`);
  const page = await mapsBrowser.page(input.sessionId); let retain = false;
  // Campos opcionais ausentes não podem segurar a busca (navegações têm o próprio timeout).
  page.setDefaultTimeout(2_000);
  const base = { segment: input.termo, locality: input.cidade, country: "BR" };
  const leads = input.found ?? [];

  // Lotes JSON da lista, na ordem em que chegam.
  const seeds = new Map<string, SeedPlace>();
  const pending: Promise<void>[] = [];
  const onResponse = (r: Response) => {
    const u = r.url();
    if (!u.includes("tbm=map") || !u.includes("/search")) return;
    pending.push(r.text().then(body => {
      const novos = placesFromBody(body, base);
      for (const p of novos) if (!seeds.has(p.hexId)) seeds.set(p.hexId, p);
      if (novos.length) log(`lote JSON: +${novos.length} (total ${seeds.size})`);
    }).catch(() => undefined));
  };
  page.on("response", onResponse);
  const dentro = (p: SeedPlace) => {
    const c = input.perto;
    if (!c) return true;
    if (p.latitude == null || p.longitude == null) return false;
    const r = Math.PI / 180;
    const x = (p.longitude - c.lng) * r * Math.cos(((p.latitude + c.lat) / 2) * r);
    const y = (p.latitude - c.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371 <= c.raioKm;
  };
  const aceito = (p: SeedPlace) => !excluido(input, p.mapsUrl, p.hexId) && p.operational !== false && (!input.semSite || !temSiteProprio(p.website)) && dentro(p);

  try {
    const p = input.perto;
    const url = p
      ? `https://www.google.com/maps/search/${encodeURIComponent(input.termo)}/@${p.lat},${p.lng},${zoomDoRaio(p.raioKm)}z?hl=pt-BR`
      : `https://www.google.com/maps/search/${encodeURIComponent(`${input.termo} em ${input.cidade}`)}?hl=pt-BR`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await acceptNormalConsent(page);
    await checkBlocked(page);
    log(`busca aberta: ${page.url().slice(0, 120)}`);

    const outcome = await waitForOutcome(page);
    await checkBlocked(page);
    log(`resultado: ${outcome}`);
    if (outcome === "empty" || input.isCancelled()) return leads;
    if (outcome === "place") {
      const lead = await readPlace(page, input, page.url());
      if (lead) leads.push(lead);
      return leads;
    }

    // Rola a lista até ter lugares aceitos suficientes (pelo JSON) ou a lista acabar.
    const links: string[] = []; const vistos = new Set<string>(); let stagnant = 0;
    const aceitos = () => [...seeds.values()].filter(aceito).length;
    while (!input.isCancelled()) {
      await Promise.all(pending.splice(0));
      const feed = await findResultsFeed(page);
      const hrefs = await getResultCards(page, feed).evaluateAll(nodes => nodes.map(n => (n as HTMLAnchorElement).href)).catch(() => [] as string[]);
      const antes = vistos.size + seeds.size;
      for (const href of hrefs) {
        if (!href.includes("/maps/place/")) continue;
        const link = href.split("&")[0];
        if (vistos.has(link)) continue;
        vistos.add(link);
        if (!excluido(input, link, externalId(href))) links.push(link);
      }
      const temos = seeds.size ? aceitos() : links.length;
      // Sem o JSON, em raio, junta links a mais: parte vai cair fora do raio ao abrir.
      const meta = input.perto && !seeds.size ? input.target * 2 : input.target;
      if (temos >= meta || !feed) break;
      const tail = (await feed.innerText().catch(() => "")).slice(-3_000);
      if (END_OF_LIST.test(tail)) break;
      stagnant = vistos.size + seeds.size === antes ? stagnant + 1 : 0;
      // Só sem site rola mais: a maioria dos bem avaliados tem site.
      if (stagnant >= 3 || vistos.size >= (input.semSite ? 120 : Math.max(40, input.target * 3))) break;
      await feed.evaluate(el => el.scrollBy(0, Math.max(500, el.clientHeight * 0.85)));
      await pause(page, 700, 1_400);
    }
    await page.waitForTimeout(400);
    await Promise.all(pending.splice(0));
    // A primeira tela vem dentro do HTML; o JSON só chega ao rolar. Antes de abrir lugar por lugar (lento), rola uma vez e espera o lote.
    if (!seeds.size && !input.isCancelled()) {
      const feed = await findResultsFeed(page);
      if (feed) {
        await feed.evaluate(el => el.scrollBy(0, Math.max(500, el.clientHeight * 0.85))).catch(() => undefined);
        await page.waitForResponse(r => r.url().includes("tbm=map"), { timeout: 3_500 }).catch(() => undefined);
        await page.waitForTimeout(300);
        await Promise.all(pending.splice(0));
        if (seeds.size) log(`JSON chegou ao rolar: ${seeds.size} lugares`);
      }
    }

    if (seeds.size) {
      for (const p of seeds.values()) {
        if (leads.length >= input.target) break;
        if (!aceito(p)) continue;
        const { hexId: _id, ...lead } = p;
        leads.push(lead);
      }
      // Os da primeira tela (no HTML) podem não estar no JSON: só esses ainda precisam ser abertos.
      const faltam = links.filter((l) => !seeds.has(decodeURIComponent(externalId(l) ?? "")));
      if (leads.length >= input.target || !faltam.length) {
        log(`${seeds.size} lugares lidos do JSON, ${leads.length} aceitos, nenhum aberto`);
        return leads;
      }
      links.splice(0, links.length, ...faltam);
      log(`${seeds.size} do JSON (${leads.length} aceitos); abrindo ${faltam.length} da primeira tela`);
    } else log(`JSON indisponível; abrindo ${links.length} lugares um a um`);

    // Reserva: abre lugar por lugar o que o JSON não trouxe.
    for (const url of links) {
      if (leads.length >= input.target || input.isCancelled()) break;
      await pause(page, 400, 900);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => undefined);
      await checkBlocked(page);
      const lead = await readPlace(page, input, url);
      if (input.semSite && temSiteProprio(lead?.website)) { log(`pulado (tem site): ${lead?.companyName}`); continue; }
      if (lead && input.perto && !dentro(lead as SeedPlace)) { log(`pulado (fora do raio): ${lead.companyName}`); continue; }
      if (lead) leads.push(lead);
      log(`lugar ${leads.length}: ${lead?.companyName ?? "(sem título)"}`);
    }
    return leads;
  } catch (error) {
    if (error instanceof MapsActionRequired) retain = true;
    throw error;
  } finally {
    page.off("response", onResponse);
    await mapsBrowser.release(input.sessionId, page, retain);
  }
}
