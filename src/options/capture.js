/**
 * La petite fenêtre « Autoriser les captures » (Partager un proof, Elite). Chrome ne laisse demander une
 * permission que depuis une page de l'extension, sur un clic : le panneau proof ouvre donc cette fenêtre.
 * Accordée, elle prévient l'onglet du trade (le panneau renvoie tout seul) et se ferme.
 */
import { B } from '../common/shim.js';

const nav = (navigator.language || '').slice(0, 2);
const MORE = {
  pt: {
    title: 'Permitir capturas de tela', why: 'Só uma vez: depois o RoNote captura o trade do seu proof sem perguntar. O Chrome vai mostrar a janela de permissão: aceite.',
    allow: 'Permitir', done: 'Pronto: o proof está sendo enviado, pode voltar ao Roblox.', refused: 'Recusado. Tente de novo ou use o compartilhamento de aba no painel.'
  },
  es: {
    title: 'Permitir capturas', why: 'Solo una vez: así RoNote podrá capturar el trade para tu proof sin preguntar. Chrome mostrará su ventana de permiso: acéptala.',
    allow: 'Permitir', done: 'Listo: se está enviando el proof, puedes volver a Roblox.', refused: 'Rechazado. Reintenta o comparte la pestaña desde el panel.'
  },
  it: {
    title: 'Consenti screenshot', why: 'Una sola volta: poi RoNote cattura il trade per il proof senza chiedere. Chrome mostrerà la richiesta di permesso: accettala.',
    allow: 'Consenti', done: 'Fatto: il proof è in invio, puoi tornare su Roblox.', refused: 'Rifiutato. Riprova, o usa la condivisione scheda nel pannello.'
  },
  id: {
    title: 'Izinkan screenshot', why: 'Sekali saja: RoNote lalu bisa menangkap trade untuk proof tanpa bertanya. Chrome menampilkan jendela izin: terima.',
    allow: 'Izinkan', done: 'Beres: proof sedang dikirim, kamu bisa kembali ke Roblox.', refused: 'Ditolak. Coba lagi, atau pakai berbagi tab di panel.'
  }
};
const TEXT = MORE[nav] ?? (nav === 'de' ? {
  title: 'Screenshots erlauben', why: 'Nur einmal: Danach kann RoNote den Trade für deinen Proof aufnehmen, ohne zu fragen. Chrome zeigt gleich sein Berechtigungsfenster: Bestätige es.',
  allow: 'Erlauben', done: 'Fertig: Der Proof wird gesendet, du kannst zurück zu Roblox.', refused: 'Abgelehnt. Versuch es nochmal oder nutze die Tab-Freigabe im Panel.'
} : nav === 'fr' ? {
  title: 'Autoriser les captures', why: 'Une seule fois : RoNote pourra ensuite capturer le trade pour ton proof sans rien demander. Chrome va afficher sa fenêtre de permission : accepte.',
  allow: 'Autoriser', done: 'C’est bon : le proof part, tu peux revenir sur Roblox.', refused: 'Refusé. Tu peux réessayer, ou utiliser le partage d’onglet du panneau.'
} : {
  title: 'Allow screenshots', why: 'Only once: RoNote can then capture the trade for your proof without asking. Chrome will show its permission window: accept it.',
  allow: 'Allow', done: 'Done: the proof is being sent, you can go back to Roblox.', refused: 'Refused. Try again, or use tab sharing in the panel.'
});
const $ = (id) => document.getElementById(id);
// Chargé à vide par tools/selftest.js : rien à faire sans la page.
if ($('allow')) {
  $('title').textContent = TEXT.title;
  $('why').textContent = TEXT.why;
  $('allow').textContent = TEXT.allow;
  const tabId = Number(new URLSearchParams(location.search).get('tab')) || 0;

  $('allow').addEventListener('click', async () => {
    const ok = await B.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
    $('msg').className = ok ? '' : 'err';
    $('msg').textContent = ok ? TEXT.done : TEXT.refused;
    if (!ok) return;
    if (tabId) B.tabs.sendMessage(tabId, { type: 'ronote:proof-retry' }).catch(() => {});
    setTimeout(() => window.close(), 1200);
  });
}
