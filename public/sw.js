// A versão anterior do site instalava um Service Worker. Este remove-o e limpa o que ficou guardado.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const nome of await caches.keys()) await caches.delete(nome)
  await self.registration.unregister()
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url)
})()))
