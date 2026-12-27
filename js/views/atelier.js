// MON ATELIER : tous les outils avancés, chacun dans son écran.
import { h } from '../ui.js';
import * as store from '../store.js';
import { emptyState } from '../components.js';

export const TOOLS = [
  { id: 'composer', group: 'jour', label: 'Composer une tenue', short: 'Composer', icon: 'wand', home: true, hint: 'Partir d’une pièce, verrouiller, remplacer', load: () => import('./composer.js') },
  { id: 'studio', group: 'jour', label: 'Studio', icon: 'layers', hint: 'Composer librement par glisser-déposer', load: () => import('./studio.js') },
  { id: 'valise', group: 'jour', label: 'Préparer une valise', short: 'Valise', icon: 'suitcase', home: true, hint: 'Peu de pièces, une tenue par jour, selon la météo', load: () => import('./suitcase.js') },
  { id: 'achat', group: 'jour', label: 'Avant d’acheter', short: 'Avant achat', icon: 'bag', home: true, hint: 'Ce qu’une pièce apporterait vraiment', load: () => import('./purchase.js') },
  { id: 'stats', group: 'tri', label: 'Statistiques', icon: 'chart', hint: 'Ports, couleurs, coût par utilisation', load: () => import('./stats.js') },
  { id: 'passeport', group: 'moi', label: 'Passeport', icon: 'passport', hint: 'Vos couleurs, matières et silhouettes en une page', load: () => import('./passport.js') },
  { id: 'conseils', group: 'moi', label: 'Conseils', icon: 'sparkle', hint: 'Visage, occasions, situations, bases', load: () => import('./advices.js') },
  { id: 'historique', group: 'tri', label: 'Tenues portées', icon: 'history', hint: 'Journal des tenues et de vos avis', load: () => import('./worn.js') },
  { id: 'redecouvrir', group: 'tri', label: 'Redécouvrir', icon: 'refresh', hint: 'Les pièces délaissées, avec une tenue pour chacune', load: () => import('./care.js') },
  { id: 'doublons', group: 'tri', label: 'Doublons', icon: 'twins', hint: 'Les pièces qui jouent le même rôle', load: () => import('./care.js') },
  { id: 'revente', group: 'tri', label: 'Préparer la revente', icon: 'tag', hint: 'Annonces Vinted prêtes à coller', load: () => import('./care.js') },
  { id: 'regles', group: 'moi', label: 'Règles de style', icon: 'sliders', hint: 'Couleurs, matières et poids des critères', load: () => import('./rules.js') },
].map(t => ({ ...t, to: `#/atelier/${t.id}` }));

export async function render(el, params, api) {
  const tool = TOOLS.find(t => t.id === params[0]);
  if (tool) {
    if (!store.items().length && !['regles', 'achat', 'conseils'].includes(tool.id)) {
      api.setTopbar({ title: tool.label, back: '#/atelier' });
      el.append(emptyState('Cet outil a besoin de vos vêtements.', 'Ajoutez quelques pièces, puis revenez ici.', h('button.btn', { type: 'button', onclick: () => (location.hash = '#/dressing/ajouter') }, 'Ajouter un vêtement')));
      return;
    }
    return (await tool.load()).render(el, params, api);
  }
  api.setTopbar({ title: 'Outils', back: '#/tenues' });
  const row = (t) => h('button', { type: 'button', onclick: () => (location.hash = t.to) }, t.label, h('small', t.hint));
  el.append(...[['jour', 'S’habiller et voyager'], ['tri', 'Suivre et trier'], ['moi', 'Votre style']].map(([g, title]) => h('section.section', h('h2.eyebrow', title), h('nav.toc', { 'aria-label': title }, TOOLS.filter(t => t.group === g).map(row)))));
}
