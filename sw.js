// Service worker de la Piedra Sheikah: guarda todos los archivos en el celular para que la app
// funcione en modo avión. Estrategia: primero la caché; la red solo para lo que no esté guardado.
importScripts("js/version.js");

const CACHE = "piedra-sheikah-" + self.APP_VERSION;

// Todo lo que la app necesita. Si agregas un archivo a la app, agrégalo aquí también.
const ARCHIVOS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/estilo.css",
  "js/version.js",
  "js/app.js",
  "js/audio.js",
  "js/estado.js",
  "js/eventos.js",
  "js/admin.js",
  "js/runas.js",
  "js/teclado.js",
  "js/escaner.js",
  "js/gps.js",
  "js/sensor.js",
  "js/lider.js",
  "js/camara.js",
  "js/fotos.js",
  "js/zip.js",
  "js/imagenes.js",
  "js/compendio.js",
  "js/escena.js",
  "lib/jsQR.js",
  "lib/gsap.min.js",
  "fonts/cinzel-latin-400-normal.woff2",
  "fonts/cinzel-latin-700-normal.woff2",
  "fonts/eb-garamond-latin-400-normal.woff2",
  "fonts/eb-garamond-latin-400-italic.woff2",
  "img/icono-192.png",
  "img/icono-512.png",
  "img/icono-maskable-512.png",
  "audio/01_princesa_inicio.mp3",
  "audio/02_piedra_adivinanza.mp3",
  "audio/03_piedra_lider.mp3",
  "audio/04_nina_rancho.mp3",
  "audio/05_jefa_gerudo.mp3",
  "audio/06_ganon_risa.mp3",
  "audio/07_ganon_huye.mp3",
  "audio/08_princesa_final.mp3",
  "audio/09_ahora_heroes.mp3",
  "audio/10_narrador_inicio.mp3",
  "audio/11_narrador_codigo.mp3",
  "audio/12_nina_corral.mp3",
  "audio/13_arbol_deku.mp3",
  "audio/14_monje_despierta.mp3",
  "audio/15_monje_despedida.mp3",
  "audio/musica_princesa.mp3",
];

self.addEventListener("install", (e) => {
  // cache: "reload" evita que el navegador entregue copias viejas de su propia caché HTTP.
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(ARCHIVOS.map((a) => fetch(new Request(a, { cache: "reload" })).then((r) => {
        if (!r.ok) throw new Error("No se pudo descargar " + a);
        return c.put(a, r);
      })))
    )
  );
});

self.addEventListener("activate", (e) => {
  // Borra las cachés de versiones anteriores.
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("piedra-sheikah-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "actualizar") self.skipWaiting();
  if (e.data === "version") e.source.postMessage({ tipo: "version", version: self.APP_VERSION, cache: CACHE, archivos: ARCHIVOS });
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // La página (con o sin ?modo=surface) siempre sale de index.html guardado.
    if (e.request.mode === "navigate") {
      const pagina = await cache.match("index.html");
      if (pagina) return pagina;
    }
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    if (guardado) return guardado;
    return fetch(e.request);
  })());
});
