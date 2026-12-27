// STYLISTE IA : conversation avec le styliste personnel.
import { h, icon, toast, confirmSheet, fill, openSheet, pickImages } from '../ui.js';
import * as store from '../store.js';
import { reply, analyzeOutfitPhoto } from '../chat.js';
import { getWeather } from '../weather.js';
import { lookCard } from '../components.js';

// Ce que l'on demande vraiment à un styliste. Les questions précises s'écrivent en bas.
const QUESTIONS = [
  ['Je sors ce soir', 'Propose-moi une tenue élégante pour sortir ce soir'],
  ['J’ai un rendez-vous professionnel', 'Propose-moi une tenue pour un rendez-vous professionnel'],
  ['Je vais à un mariage', 'Trouve-moi une tenue pour un mariage'],
  ['Quelles couleurs me vont ?', 'Quelles couleurs me vont le mieux ?'],
  ['Comment me mettre en valeur ?', 'Comment mettre ma silhouette en valeur ?'],
  ['Que me manque-t-il ?', 'Que me manque-t-il dans mon dressing ?'],
];

export async function render(el, params, { setTopbar }) {
  const ai = store.settings().ai;
  const aiOn = ai?.enabled && ai.apiKey;
  setTopbar({
    eyebrow: aiOn ? 'Claude, avec votre clé' : 'Répond sans connexion',
    title: 'Styliste',
    actions: [h('button.link', { type: 'button', 'aria-label': 'Effacer la conversation', onclick: async () => {
      if (!(await store.chatHistory()).length) { toast('La conversation est déjà vide'); return; }
      if (await confirmSheet({ title: 'Effacer la conversation ?', message: 'L’historique des échanges sera supprimé. Vos looks enregistrés sont conservés.', confirm: 'Effacer', danger: true })) {
        await store.clearChat(); fill(thread); fill(older); window.scrollTo(0, 0);
      }
    } }, 'Effacer')],
  });

  const thread = h('div.chat'), older = h('div'), top = h('div.ask-top');
  const input = h('input.input', { type: 'text', placeholder: 'Écrire au styliste', 'aria-label': 'Écrire au styliste', enterkeyhint: 'send', autocomplete: 'off' });
  const sendBtn = h('button.icon-btn', { type: 'submit', 'aria-label': 'Envoyer' }, icon('send'));
  const photoBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Analyser une photo de tenue', title: 'Analyser une photo de tenue', onclick: () => analyzePhoto() }, icon('camera'));
  const form = h('form.composer', { onsubmit: (e) => { e.preventDefault(); input.blur(); send(input.value); } }, photoBtn, input, sendBtn);
  fill(top, QUESTIONS.map(([label, prompt]) => h('button', { type: 'button', onclick: () => send(prompt) }, label)));
  el.append(top, older, thread, h('div.chat-pad'), form);

  let contextItemId = params[1] || null;
  let weather = null;
  getWeather().then(w => { weather = w; }).catch(() => {});
  let busy = false;

  // Les derniers échanges restent sous la main, les plus anciens se rouvrent à la demande
  const history = await store.chatHistory();
  const LAST = 4, cut = history.length > LAST + 2 ? Math.max(0, history.findLastIndex((m, i) => m.role === 'me' && i <= history.length - LAST)) : 0;
  history.slice(cut).forEach(add);
  if (cut) fill(older, h('button.text-btn', { type: 'button', style: { marginTop: '40px' }, onclick: (e) => { e.currentTarget.remove(); const keep = [...thread.childNodes]; fill(thread); history.slice(0, cut).forEach(add); thread.append(...keep); } }, 'Relire toute la conversation'));

  /** La question arrive en haut de l'écran : la réponse se lit dans l'ordre. */
  function scroll(qa) { const pad = el.querySelector('.chat-pad'); pad.style.height = `${Math.max(84, innerHeight - 160 - qa.offsetHeight)}px`; requestAnimationFrame(() => qa.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); }

  /** Ajoute un message : une question ouvre un échange, la réponse s'y range. */
  function add(m) {
    if (m.role === 'me') { const qa = h('article.qa', h('h2.q', m.text.replace(/^📷\s*/, ''))); thread.append(qa); return qa; }
    const last = thread.lastElementChild || thread.appendChild(h('article.qa'));
    last.append(answer(m));
    return last;
  }

  /** Réponse mise en page : « Pourquoi : … » devient un intertitre. */
  function answer(m) {
    const lines = (m.text || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      const x = /^(?:• )?([A-ZÀ-Ý][^:.]{1,34}) : (.+)$/.exec(l);
      return x ? h('p', h('b', x[1]), x[2][0].toUpperCase() + x[2].slice(1)) : h('p', l.replace(/^• /, ''));
    });
    const wrap = h('div', h('div.a', lines, m.notice ? h('p.small.muted', m.notice) : null, m.source && !/local/i.test(m.source) ? h('span.src', m.source) : null));
    if (m.outfits?.length) wrap.append(...m.outfits.filter(o => o.itemIds.some(id => store.getItem(id))).map(o => lookCard(o)));
    if (m.chips?.length) wrap.append(h('div.follow', m.chips.map(c => h('button', {
      type: 'button',
      onclick: () => {
        if (c.action === 'add') { location.hash = '#/dressing/ajouter'; return; }
        if (c.action?.startsWith('guide:')) { location.hash = `#/atelier/conseils/${c.action.slice(6)}`; return; }
        if (c.action === 'guide') { location.hash = '#/profil/style'; return; }
        if (c.anchorId) contextItemId = c.anchorId;
        send(c.prompt);
      },
    }, c.label))));
    return wrap;
  }

  async function send(text) {
    text = (text || '').trim();
    if (!text || busy) return;
    busy = true; sendBtn.disabled = true;
    input.value = '';
    const qa = add(await store.addChat({ role: 'me', text }));
    const typing = h('div.a.typing', { role: 'status', 'aria-label': 'Le styliste répond' }, h('span'), h('span'), h('span'));
    qa.append(typing); scroll(qa);
    try {
      const prior = (await store.chatHistory()).slice(0, -1);
      const r = await reply(text, { weather, contextItemId, history: prior });
      const saved = await store.addChat({ role: 'ai', ...r });
      typing.replaceWith(answer(saved));
    } catch (e) {
      typing.replaceWith(h('div.a', h('p', `La réponse n’a pas abouti : ${e.message}`)));
    } finally {
      busy = false; sendBtn.disabled = false; scroll(qa);
    }
  }

  /** Analyse d'une photo de tenue : nécessite Claude et l'accord explicite de l'utilisateur pour chaque photo. */
  async function analyzePhoto() {
    if (busy) return;
    const cfg = store.settings().ai;
    if (!(cfg?.enabled && cfg.apiKey)) {
      openSheet({ title: 'Analyse de tenue', content: (b, close) => b.append(
        h('p.small', 'Envoyez la photo d’une tenue portée : le styliste analyse coupe, proportions, couleurs, matières et cohérence, puis propose des améliorations avec vos propres pièces.'),
        h('p.small.muted', 'Cette fonction utilise le styliste IA (Claude, avec votre clé personnelle, paiement à l’usage). Le moteur local ne sait pas analyser une photo.'),
        h('button.btn.block', { type: 'button', style: { marginTop: '16px' }, onclick: () => { close(); location.hash = '#/profil/reglages'; } }, 'Configurer le styliste IA'),
      ) });
      return;
    }
    const [file] = await pickImages({ multiple: false });
    if (!file) return;
    const preview = URL.createObjectURL(file);
    const note = h('input.input', { type: 'text', placeholder: 'Contexte (facultatif) : dîner, bureau, mariage…', maxlength: 120 });
    const ok = await new Promise(resolve => {
      let done = false;
      const close = openSheet({ title: 'Envoyer cette photo ?', onClose: () => { if (!done) resolve(false); }, content: h('div',
        h('img', { src: preview, alt: '', style: { width: '100%', maxHeight: '320px', objectFit: 'contain', borderRadius: 'var(--r-md)', background: 'var(--board)' } }),
        h('label.field', { style: { marginTop: '12px' } }, h('span', 'Contexte'), note),
        h('p.small.muted', 'Cette photo sera envoyée à Anthropic (Claude) pour être analysée. Elle n’est pas conservée dans l’application.'),
        h('div.stack', { style: { marginTop: '14px' } },
          h('button.btn.block', { type: 'button', onclick: () => { done = true; close(); resolve(true); } }, 'J’accepte, analyser'),
          h('button.btn.block.secondary', { type: 'button', onclick: () => close() }, 'Annuler'))) });
    });
    if (!ok) { URL.revokeObjectURL(preview); return; }
    busy = true; sendBtn.disabled = true; photoBtn.disabled = true;
    const label = note.value.trim() ? `Analyse ma tenue (${note.value.trim()})` : 'Analyse ma tenue';
    const me = await store.addChat({ role: 'me', text: label });
    const qa = add(me); qa.firstElementChild.prepend(h('img', { src: preview, alt: 'Photo de tenue' }));
    const typing = h('div.a.typing', h('span'), h('span'), h('span'));
    qa.append(typing); scroll(qa);
    try {
      const r = await analyzeOutfitPhoto(file, note.value.trim());
      const saved = await store.addChat({ role: 'ai', ...r });
      typing.replaceWith(answer(saved));
    } catch (e) {
      typing.replaceWith(h('div.a', `Analyse impossible : ${e.message}`));
    } finally {
      busy = false; sendBtn.disabled = false; photoBtn.disabled = false; scroll(qa);
    }
  }

  // Message pré-rempli depuis l'accueil ou une fiche vêtement.
  if (params[0]) {
    const prompt = params[0];
    window.history.replaceState(null, '', '#/styliste');
    setTimeout(() => send(prompt), 150);
  }
}
