/**
 * Les vignettes d'une commande du Studio, en data: comme l'extension les lui donne. Par leur adresse, elles interdiraient l'export :
 * une image d'un autre site verrouille le canvas. Une vignette qui ne répond pas laisse sa case vide.
 */
export const inlineImages = (urls = []) => Promise.all(urls.map((src) => !src || src.startsWith('data:') ? src : new Promise((ok) => {
  const img = Object.assign(new Image(), { crossOrigin: 'anonymous', onerror: () => ok(''), onload: () => {
    const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
    c.getContext('2d').drawImage(img, 0, 0);
    ok(c.toDataURL('image/webp', .92));
  } });
  img.src = src;
})));
