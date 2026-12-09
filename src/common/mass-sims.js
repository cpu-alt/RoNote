/*
 * Les trades simulés du mode test du Mass send (background/mass.js, job.test) : leurs chiffres, le texte à
 * coller sur Discord, et le message posté sur un webhook Discord choisi par l'utilisateur. Partagé par la
 * page (mass/mass.js) et le service worker (qui poste chaque trade simulé au fil du test).
 */
import { t } from './i18n.js';
import { fmtFull } from './utils.js';

/** La clé (stockage local) de l'URL du webhook : propre à ce navigateur, jamais synchronisée. */
export const MASS_HOOK = 'massWebhook';
/** Une URL de webhook Discord, et rien d'autre (pas de redirection vers un autre site). */
export const isWebhook = (url) => /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,25}\/[\w-]{20,100}$/.test(String(url || '').trim());

export const simsOf = (j) => (j?.log || []).filter(e => e.kind === 'sim' && e.items);
const sumOf = (list, k) => list.reduce((n, i) => n + (Number(i[k]) || 0), 0);
const pctOf = (a, b) => (a > 0 ? Math.round(((b - a) / a) * 1000) / 10 : 0);
export const sgn = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtFull(Math.abs(n));
export const sgnPct = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' %';

/** Le bilan d'un trade simulé : ce que je gagne en value et au RAP, ce que le joueur voit au RAP. */
export function simNums(e) {
  const gv = sumOf(e.items.give, 'v'), tv = sumOf(e.items.get, 'v'), gr = sumOf(e.items.give, 'r'), tr = sumOf(e.items.get, 'r');
  return { gv, tv, gr, tr, dv: tv - gv, pv: pctOf(gv, tv), dr: tr - gr, theirRap: pctOf(tr, gr) };
}

/** Le texte à coller sur Discord : une ligne par trade, en Markdown. */
export function simText(j) {
  const list = simsOf(j).slice().reverse();
  const tot = list.reduce((a, e) => a + simNums(e).dv, 0);
  const lines = list.map((e, k) => {
    const n = simNums(e), side = (l) => l.map(i => `${i.n} (V ${fmtFull(i.v)} · RAP ${fmtFull(i.r)})`).join(' + ');
    return `${k + 1}. **${e.name || e.uid}** : ${side(e.items.give)} → ${side(e.items.get)} · ${t('toi')} ${sgn(n.dv)} V (${sgnPct(n.pv)}) · ${t('lui')} ${sgnPct(n.theirRap)} RAP`;
  });
  return [`**${t('Test du Mass send')} : ${j.name || ''}** · ${t('{n} trades simulés', { n: list.length })} · ${t('total')} ${sgn(tot)} V`, ...lines].join('\n');
}

// Discord : jamais de mention (@everyone dans un nom d'item ne sonne personne), des champs bornés à ses limites.
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const plain = (s) => String(s || '').replace(/[*_~`|>\\]/g, (c) => '\\' + c);
const WIN = 0x3fbf7f, LOSS = 0xf0565e, NOTE = 0x5b8cff;

/** Le message d'un trade simulé, pour un webhook Discord. `card` : la carte PNG est jointe (trade.png) et dit tout. */
export function simMessage(e, jobName, card = false) {
  const n = simNums(e);
  if (card) {
    return {
      username: 'RoNote', allowed_mentions: { parse: [] },
      embeds: [{
        title: clip(t('Trade simulé · {name}', { name: e.name || String(e.uid) }), 256),
        url: `https://www.roblox.com/users/${Number(e.uid)}/profile`,
        color: n.dv >= 0 ? WIN : LOSS,
        description: `${t('Toi : {d} value ({p})', { d: sgn(n.dv), p: sgnPct(n.pv) })} · ${t('Lui, au RAP : {p}', { p: sgnPct(n.theirRap) })}`,
        image: { url: 'attachment://trade.png' }
      }]
    };
  }
  const side = (l) => clip(l.map(i => `**${plain(i.n)}**${i.p ? ' · projected' : ''}\nV ${fmtFull(i.v)} · RAP ${fmtFull(i.r)}`).join('\n'), 1024);
  return {
    username: 'RoNote', allowed_mentions: { parse: [] },
    embeds: [{
      title: clip(t('Trade simulé · {name}', { name: e.name || String(e.uid) }), 256),
      url: `https://www.roblox.com/users/${Number(e.uid)}/profile`,
      color: n.dv >= 0 ? WIN : LOSS,
      fields: [
        { name: t('Tu donnes'), value: side(e.items.give), inline: true },
        { name: t('Tu reçois'), value: side(e.items.get), inline: true },
        { name: t('Bilan'), value: `${t('Toi : {d} value ({p})', { d: sgn(n.dv), p: sgnPct(n.pv) })}\n${t('Lui, au RAP : {p}', { p: sgnPct(n.theirRap) })}` }
      ],
      footer: { text: clip(t('Test « {name} » · rien n’est parti', { name: jobName || '' }), 2048) },
      timestamp: new Date(e.at || Date.now()).toISOString()
    }]
  };
}

/** Le message de fin d'un test : combien de trades, et le total. */
export function endMessage(job) {
  const list = simsOf(job), tot = list.reduce((a, e) => a + simNums(e).dv, 0);
  return {
    username: 'RoNote', allowed_mentions: { parse: [] },
    embeds: [{
      title: clip(t('Test fini · {name}', { name: job.name || '' }), 256), color: NOTE,
      description: t('{n} trades simulés sur {m} joueurs regardés · au total, toi : {d} de value', { n: list.length, m: job.stats?.examined || 0, d: sgn(tot) }),
      timestamp: new Date().toISOString()
    }]
  };
}

/** Le message envoyé en branchant le webhook, pour vérifier qu'il arrive au bon endroit. */
export const hookHello = () => ({ username: 'RoNote', allowed_mentions: { parse: [] },
  embeds: [{ title: t('RoNote est branché'), description: t('Chaque trade simulé par « Tester » arrivera ici. Rien ne part vers les joueurs.'), color: NOTE }] });

/** Poste sur le webhook (avec `png`, une image jointe : trade.png). Rend true si Discord l'a accepté. */
export async function postHook(url, body, fetchFn = fetch, png = null) {
  if (!isWebhook(url)) return false;
  let init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' };
  if (png) {
    const form = new FormData();
    form.append('payload_json', JSON.stringify({ ...body, attachments: [{ id: 0, filename: 'trade.png' }] }));
    form.append('files[0]', png, 'trade.png');
    init = { method: 'POST', body: form, credentials: 'omit' };
  }
  const r = await fetchFn(String(url).trim(), init);
  return !!r?.ok;
}
