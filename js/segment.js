// Détourage par IA, exécuté localement (facultatif).
// Modèle RMBG-1.4 de BRIA AI (licence gratuite pour un usage personnel, non commercial),
// via Transformers.js. Le modèle (~45 Mo) est téléchargé une seule fois depuis Hugging Face
// puis conservé par le navigateur : ensuite tout fonctionne hors connexion.
// Les photos ne quittent jamais l'appareil : seul le modèle est téléchargé.

const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2';
const MODEL = 'briaai/RMBG-1.4';

let loading = null;

/** Charge (une fois) la bibliothèque et le modèle. `onProgress(pct)` reçoit 0-100 pendant le téléchargement. */
export function loadSegmenter(onProgress) {
  if (!loading) {
    loading = (async () => {
      const T = await import(/* @vite-ignore */ LIB);
      T.env.allowLocalModels = false;
      T.env.useBrowserCache = true; // modèle gardé dans le cache du navigateur (hors connexion ensuite)
      const files = {};
      const progress_callback = (p) => {
        if (!onProgress || p.status !== 'progress' || !p.total) return;
        files[p.file] = [p.loaded, p.total];
        const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
        onProgress(Math.round((l / t) * 100));
      };
      const model = await T.AutoModel.from_pretrained(MODEL, { config: { model_type: 'custom' }, dtype: 'q8', progress_callback });
      const processor = await T.AutoProcessor.from_pretrained(MODEL, {
        config: {
          do_normalize: true, do_pad: false, do_rescale: true, do_resize: true,
          image_mean: [0.5, 0.5, 0.5], image_std: [1, 1, 1], feature_extractor_type: 'ImageFeatureExtractor',
          resample: 2, rescale_factor: 1 / 255, size: { width: 1024, height: 1024 },
        },
      });
      return { T, model, processor };
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

/**
 * Masque alpha (0-255) de l'objet principal, à la taille du canvas fourni.
 * @param {HTMLCanvasElement|OffscreenCanvas} cv
 * @returns {Promise<Uint8Array>}
 */
export async function segment(cv) {
  const { T, model, processor } = await loadSegmenter();
  const ctx = cv.getContext('2d');
  const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
  const rgb = new Uint8ClampedArray(cv.width * cv.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) { rgb[j] = data[i]; rgb[j + 1] = data[i + 1]; rgb[j + 2] = data[i + 2]; }
  const image = new T.RawImage(rgb, cv.width, cv.height, 3);
  const { pixel_values } = await processor(image);
  const { output } = await model({ input: pixel_values });
  const mask = await T.RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(cv.width, cv.height);
  return mask.data instanceof Uint8Array ? mask.data : Uint8Array.from(mask.data);
}
