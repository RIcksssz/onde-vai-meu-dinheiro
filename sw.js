// Permite instalar o aplicativo e abrir sem internet.
// Sempre tenta a rede primeiro; a cópia guardada só é usada quando a rede falha.
// Os gastos não passam por aqui: ficam no localStorage.
"use strict";

const PREFIXO = "ondevaimeudinheiro-";
const CACHE = `${PREFIXO}1`;
const ARQUIVOS = [
  "./",
  "index.html",
  "style.css",
  "lib.js",
  "app.js",
  "manifest.webmanifest",
  "icons/icone-192.png",
  "icons/icone-512.png",
  "icons/icone-maskable-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ARQUIVOS.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes.filter((n) => n.startsWith(PREFIXO) && n !== CACHE).map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function redePrimeiro(pedido) {
  const cache = await caches.open(CACHE);
  try {
    const resposta = await fetch(pedido, { cache: "no-cache" });
    if (resposta.ok) await cache.put(pedido, resposta.clone());
    return resposta;
  } catch (erro) {
    const guardada = await cache.match(pedido, { ignoreSearch: true });
    if (guardada) return guardada;
    throw erro;
  }
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET" || !pedido.url.startsWith(self.registration.scope)) return;
  evento.respondWith(redePrimeiro(pedido));
});
