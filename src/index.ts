// use current version
import { version } from './../package.json';

/**
 * 🎯 Install service worker and cache core assets
 * @param {ExtendableEvent} event ➡️ the install event
 * @param {ServiceWorkerGlobalScope} self ➡️ the service worker global scope
 * @param {string} CACHE_NAME ➡️ the cache name
 * @param {string[]} CORE_ASSETS ➡️ the core assets to cache
 * @returns {void} 📤
 */
export const install = (
    event: ExtendableEvent,
    self: ServiceWorkerGlobalScope,
    CACHE_NAME: string,
    CORE_ASSETS: string[]
) => {
    event.waitUntil(
        self.caches
            .open(CACHE_NAME)
            .then((cache) =>
                Promise.all(
                    CORE_ASSETS.map((asset) =>
                        cache.add(asset).catch((error) => {
                            // eslint-disable-next-line no-console
                            console.warn(`[sw] couldn't cache ${asset}`, error);
                        })
                    )
                )
            )
            .catch((error) => {
                // eslint-disable-next-line no-console
                console.warn('[sw] cache install failed', error);
            })
    );
    self.skipWaiting();
};

/**
 * 🎯 Activate service worker and clean up old caches
 * @param {ExtendableEvent} event ➡️ the activate event
 * @param {ServiceWorkerGlobalScope} self ➡️ the service worker global scope
 * @param {string} CACHE_NAME ➡️ the cache name
 * @returns {void} 📤
 */
export const activate = (
    event: ExtendableEvent,
    self: ServiceWorkerGlobalScope,
    CACHE_NAME: string
) => {
    event.waitUntil(
        self.caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME)
                        .map((key) => self.caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
};

/**
 * 🎯 Handle fetch events and serve cached assets or fallback
 * @param {FetchEvent} event ➡️ the fetch event
 * @param {ServiceWorkerGlobalScope} self ➡️ the service worker global scope
 * @param {string} CACHE_NAME ➡️ the cache name
 * @returns {void} 📤
 */
export const fetchHandler = (
    event: FetchEvent,
    self: ServiceWorkerGlobalScope,
    CACHE_NAME: string
) => {
    const { request } = event;

    // only handle GET requests
    if (request.method !== 'GET') {
        return;
    }

    const requestUrl = new URL(request.url);
    // only handle requests to the same origin
    if (requestUrl.origin !== self.location.origin) {
        return;
    }

    // Don't intercept development infrastructure
    if (
        requestUrl.pathname.startsWith('/browser-sync/') ||
        requestUrl.pathname.startsWith('/__vite')
    ) {
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(
            // try network first for navigation requests
            fetch(request).catch(async () => {
                const fallback = await self.caches.match('/');
                // return cached fallback if available
                return (
                    fallback ||
                    new Response('Offline', {
                        status: 503,
                        headers: {
                            'Content-Type': 'text/plain; charset=utf-8',
                        },
                    })
                );
            })
        );
        return;
    }

    event.respondWith(
        self.caches.match(request).then((cachedResponse) => {
            // return cached response if available
            if (cachedResponse) {
                return cachedResponse;
            }

            // return non-200 network response as is
            return fetch(request).then((networkResponse) => {
                if (!networkResponse || networkResponse.status !== 200) {
                    return networkResponse;
                }

                // cache the network response for future use
                const responseClone = networkResponse.clone();
                self.caches
                    .open(CACHE_NAME)
                    .then((cache) => cache.put(request, responseClone))
                    .catch((error) => {
                        // eslint-disable-next-line no-console
                        console.warn('[sw] cache update failed', error);
                    });
                return networkResponse;
            });
        })
    );
};

/**
 * 🎯 Sends the current service worker version in response to a GET_VERSION message.
 * @param {ExtendableMessageEvent} event ➡️ The message event containing the GET_VERSION request.
 * @returns {void} 📤 Sends the SW_VERSION message if the event type is GET_VERSION.
 */
export const sendVersion = (event: ExtendableMessageEvent) => {
    if (event.data?.type === 'GET_VERSION') {
        event.source?.postMessage({
            type: 'SW_VERSION',
            version,
        });
    }
};
