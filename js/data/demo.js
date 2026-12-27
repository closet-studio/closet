// Dressing de démonstration : illustrations générées localement (aucune image téléchargée).
// Permet d'essayer immédiatement le styliste ; supprimable en un geste depuis le Profil.
import { COLOR, CAT } from './catalog.js';
import { toBlob } from '../images.js';
import { uid } from '../db.js';

const SHAPES = {
  tshirt: 'M130 70 L170 58 Q200 82 230 58 L270 70 L330 120 L300 160 L268 140 L268 330 L132 330 L132 140 L100 160 L70 120 Z',
  chemise: 'M135 62 L172 52 L200 82 L228 52 L265 62 L318 110 L340 300 L304 306 L272 150 L272 338 L128 338 L128 150 L96 306 L60 300 L82 110 Z',
  pull: 'M132 64 L172 56 Q200 76 228 56 L268 64 L318 110 L342 300 L306 306 L272 156 L272 336 L128 336 L128 156 L94 306 L58 300 L82 110 Z',
  veste: 'M128 60 L170 50 L200 150 L230 50 L272 60 L322 108 L344 312 L306 316 L276 160 L278 344 L122 344 L124 160 L94 316 L56 312 L78 108 Z',
  manteau: 'M132 50 L172 42 L200 140 L228 42 L268 50 L318 98 L340 330 L304 334 L276 150 L284 370 L116 370 L124 150 L96 334 L60 330 L82 98 Z',
  pantalon: 'M140 40 L260 40 L276 360 L222 362 L200 130 L178 362 L124 360 Z',
  short: 'M128 90 L272 90 L290 270 L218 276 L200 168 L182 276 L110 270 Z',
  chaussures: 'M60 250 Q70 205 120 200 L190 196 Q232 168 262 172 Q330 182 344 236 L346 262 Q200 274 60 266 Z',
  baskets: 'M58 240 Q66 196 116 190 L178 184 Q222 150 262 158 Q334 170 346 226 L348 256 Q200 270 58 260 Z',
  bottes: 'M150 70 L240 70 L244 214 Q300 222 336 252 L340 290 Q220 300 140 292 Z',
  montre: 'M170 40 L230 40 L234 140 A62 62 0 0 1 234 260 L230 360 L170 360 L166 260 A62 62 0 0 1 166 140 Z',
  robe: 'M150 50 L172 46 Q200 84 228 46 L250 50 L262 170 L300 368 L100 368 L138 170 Z',
  jupe: 'M144 70 L256 70 L290 330 L110 330 Z',
  top: 'M146 60 L168 60 Q200 110 232 60 L254 60 L270 130 L266 320 L134 320 L130 130 Z',
  escarpins: 'M62 262 Q120 250 176 214 Q236 170 300 150 L336 172 L330 276 L318 276 L312 214 Q250 232 200 262 Q140 276 62 270 Z',
  ballerines: 'M58 250 Q90 224 140 226 Q200 240 262 220 Q312 200 340 214 L344 254 Q200 268 58 260 Z',
  sac: 'M100 160 L300 160 L320 340 L80 340 Z',
  accessoire: 'M40 186 L360 186 L360 214 L40 214 Z',
};

const DEMO = [
  { cat: 'tshirt', color: 'blanc', name: 'T-shirt blanc essentiel', material: 'coton', styles: ['casual', 'minimaliste'], seasons: ['printemps', 'ete'], fit: 'droite', brand: 'COS', size: 'M' },
  { cat: 'tshirt', color: 'marine', name: 'T-shirt marine', material: 'coton', styles: ['casual', 'casual-chic'], seasons: ['printemps', 'ete'], fit: 'droite', size: 'M' },
  { cat: 'chemise', color: 'bleu-ciel', name: 'Chemise Oxford bleu ciel', material: 'coton', styles: ['casual-chic', 'business', 'old-money'], seasons: ['printemps', 'automne', 'ete'], fit: 'ajustée', brand: 'Brooks', size: '39' },
  { cat: 'chemise', color: 'blanc', name: 'Chemise en lin blanche', material: 'lin', styles: ['mediterraneen', 'vacances', 'casual-chic'], seasons: ['printemps', 'ete'], fit: 'droite', size: 'M' },
  { cat: 'polo', color: 'marine', name: 'Polo en maille marine', material: 'maille', styles: ['old-money', 'casual-chic', 'mediterraneen'], seasons: ['printemps', 'ete'], fit: 'ajustée', size: 'M' },
  { cat: 'pull', color: 'camel', name: 'Pull col rond camel', material: 'cachemire', styles: ['quiet-luxury', 'old-money', 'casual-chic'], seasons: ['automne', 'hiver'], fit: 'droite', size: 'M' },
  { cat: 'pull', color: 'ecru', name: 'Pull torsadé écru', material: 'laine', styles: ['old-money', 'casual-chic'], seasons: ['automne', 'hiver'], fit: 'droite', size: 'M' },
  { cat: 'sweat', color: 'gris-clair', name: 'Sweat gris chiné', material: 'coton', styles: ['casual', 'streetwear'], seasons: ['automne', 'hiver', 'printemps'], fit: 'ample', size: 'L' },
  { cat: 'veste', color: 'marine', name: 'Blazer marine', material: 'laine', styles: ['business', 'elegant', 'casual-chic', 'old-money'], seasons: ['printemps', 'automne', 'hiver'], fit: 'ajustée', size: '48' },
  { cat: 'manteau', color: 'camel', name: 'Manteau en laine camel', material: 'laine', styles: ['elegant', 'quiet-luxury', 'casual-chic'], seasons: ['automne', 'hiver'], fit: 'droite', size: '48' },
  { cat: 'pantalon', color: 'beige', name: 'Chino beige', material: 'coton', styles: ['casual-chic', 'old-money', 'mediterraneen'], seasons: ['printemps', 'ete', 'automne'], fit: 'droite', size: '42' },
  { cat: 'pantalon', color: 'anthracite', name: 'Pantalon de flanelle anthracite', material: 'laine', styles: ['business', 'elegant', 'quiet-luxury'], seasons: ['automne', 'hiver'], fit: 'droite', size: '42' },
  { cat: 'jean', color: 'denim', name: 'Jean brut droit', material: 'denim', styles: ['casual', 'casual-chic', 'streetwear'], seasons: ['printemps', 'automne', 'hiver'], fit: 'droite', size: '32' },
  { cat: 'short', color: 'beige', name: 'Short en lin sable', material: 'lin', styles: ['vacances', 'mediterraneen'], seasons: ['ete'], fit: 'droite', size: '42' },
  { cat: 'chaussures', color: 'marron', name: 'Mocassins en cuir marron', material: 'cuir', styles: ['old-money', 'casual-chic', 'elegant', 'mediterraneen'], seasons: ['printemps', 'ete', 'automne'], size: '42' },
  { cat: 'baskets', color: 'blanc', name: 'Baskets blanches minimalistes', material: 'cuir', styles: ['casual', 'casual-chic', 'minimaliste', 'streetwear'], seasons: ['printemps', 'ete', 'automne'], size: '42' },
  { cat: 'bottes', color: 'marron', name: 'Bottines en daim marron', material: 'daim', styles: ['casual-chic', 'old-money'], seasons: ['automne', 'hiver'], size: '42' },
  { cat: 'montre', color: 'gris-clair', name: 'Montre acier cadran blanc', material: '', styles: ['elegant', 'business', 'casual-chic', 'old-money'], seasons: [], },
  { cat: 'accessoire', color: 'marron', name: 'Ceinture en cuir marron', material: 'cuir', styles: ['casual-chic', 'old-money', 'business'], seasons: [], },
];

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
  return `rgb(${c.join(',')})`;
}

export function drawPiece(d, S = 600) {
  const k = S / 400;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, S, S);
  g.scale(k, k);
  const hex = COLOR[d.color].hex;
  const path = new Path2D(SHAPES[d.cat] || SHAPES[{ jean: 'pantalon', polo: 'tshirt', sweat: 'pull', blouse: 'chemise' }[d.cat]]);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.12)'; g.shadowBlur = 18; g.shadowOffsetY = 8;
  const grad = g.createLinearGradient(60, 40, 340, 360);
  grad.addColorStop(0, shade(hex, 1.08)); grad.addColorStop(1, shade(hex, 0.86));
  g.fillStyle = grad; g.fill(path);
  g.restore();
  g.strokeStyle = shade(hex, d.color === 'blanc' || d.color === 'ecru' ? 0.82 : 0.7); g.lineWidth = 2; g.stroke(path);
  g.strokeStyle = shade(hex, 0.72); g.lineWidth = 1.6;
  // Détails
  const line = (pts) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
  if (d.cat === 'chemise') { line([200, 82, 200, 338]); for (let y = 110; y < 330; y += 36) { g.beginPath(); g.arc(206, y, 2.5, 0, 7); g.stroke(); } line([172, 52, 186, 96, 200, 82, 214, 96, 228, 52]); }
  if (d.cat === 'polo') { line([200, 82, 200, 130]); line([172, 58, 186, 92, 200, 82, 214, 92, 228, 58]); }
  if (d.cat === 'pull') { line([128, 322, 272, 322]); line([62, 288, 100, 294]); line([338, 288, 300, 294]); if (d.material === 'laine') for (let x = 150; x <= 250; x += 25) line([x, 90, x + 6, 150, x, 210, x + 6, 270, x, 320]); }
  if (d.cat === 'sweat') { line([128, 322, 272, 322]); g.strokeRect(160, 230, 80, 50); }
  if (d.cat === 'veste' || d.cat === 'manteau') { const b = d.cat === 'veste' ? 150 : 140; line([170, 50, 186, b + 20, 200, b]); line([230, 50, 214, b + 20, 200, b]); line([200, b, 200, d.cat === 'veste' ? 344 : 370]); [b + 50, b + 90].forEach(y => { g.beginPath(); g.arc(208, y, 3, 0, 7); g.stroke(); }); }
  if (d.cat === 'pantalon' || d.cat === 'jean') { line([140, 62, 260, 62]); line([200, 62, 200, 130]); if (d.cat === 'jean') { g.strokeStyle = '#C7A15A'; line([148, 70, 170, 110]); line([252, 70, 230, 110]); } }
  if (d.cat === 'short') { line([128, 112, 272, 112]); line([200, 112, 200, 168]); }
  if (d.cat === 'baskets') { g.fillStyle = '#F2F2EE'; g.fillRect(58, 246, 290, 14); g.strokeStyle = '#BDBDB6'; line([180, 200, 220, 214]); line([196, 188, 236, 204]); }
  if (d.cat === 'chaussures') { g.fillStyle = shade(hex, 0.55); g.fillRect(60, 258, 286, 8); line([190, 198, 236, 210]); }
  if (d.cat === 'bottes') { g.fillStyle = shade(hex, 0.55); g.fillRect(140, 284, 200, 8); }
  if (d.cat === 'montre') { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(200, 200, 48, 0, 7); g.fill(); g.strokeStyle = '#7A7A7A'; g.lineWidth = 3; g.stroke(); g.lineWidth = 2.4; line([200, 200, 200, 166]); line([200, 200, 224, 210]); }
  if (d.cat === 'sac') { g.beginPath(); g.moveTo(150, 160); g.quadraticCurveTo(200, 70, 250, 160); g.lineWidth = 8; g.strokeStyle = shade(hex, 0.7); g.stroke(); }
  if (d.cat === 'accessoire') { g.strokeStyle = '#B7A57A'; g.lineWidth = 4; g.strokeRect(300, 180, 30, 40); }
  return c;
}

export async function drawnImages(d) {
  return { image: await toBlob(drawPiece(d), 'image/jpeg', 0.86), thumb: await toBlob(drawPiece(d, 440), 'image/jpeg', 0.8) };
}

export async function demoItems() {
  const now = Date.now();
  const out = [];
  let i = 0;
  for (const d of DEMO) {
    const { image, thumb } = await drawnImages(d);
    const cat = CAT[d.cat];
    out.push({
      id: uid(), createdAt: now - (i++) * 60000, updatedAt: now, demo: true,
      image, thumb, original: image,
      name: d.name, category: d.cat, brand: d.brand || '', size: d.size || '',
      colors: [d.color], material: d.material, styles: d.styles, seasons: d.seasons, fit: d.fit || cat.fit || '',
      formality: Math.round((cat.formality[0] + cat.formality[1]) / 2), features: ['Uni'], notes: '',
      wearCount: 0, lastWorn: null,
    });
  }
  return out;
}
