/**
 * 🧪 testing module
 * @version 1.0.0
 * @date 2026-12-01
 * @license MIT
 * @author Robert Willemelis <github.com/willi84>
 */
import { activate, fetchHandler, install } from './index';

const CACHE_NAME = 'test-cache';
const OLD_CACHE = 'old-cache';
const HOST = 'http://localhost';

const MOCK_VALUE = (value: any) => jest.fn().mockResolvedValue(value);
const REJECTED_VALUE = (error: any) => jest.fn().mockRejectedValue(error);
const REQUEST = (opts: any) => {
    return {
        url: opts.url || HOST,
        method: opts.method || 'GET',
        origin: opts.origin || HOST,
        mode: opts.mode || 'same-origin',
    };
};

const createResponse = (ok = true, status = 200, body = 'cached') => {
    return {
        ok,
        status,
        text: MOCK_VALUE(body),
        clone: jest.fn(),
    };
};
describe('mock ExtendableEvent', () => {
    let extendableEvent: ExtendableEvent;
    let fetchEvent: FetchEvent;
    let cachedResponse: Response;
    let self: ServiceWorkerGlobalScope;
    let spy = jest.spyOn(console, 'warn').mockImplementation();
    const assets = ['/index.html', '/style.css'];
    const localhost = 'http://localhost';
    const putMock = MOCK_VALUE(undefined);
    beforeEach(() => {
        extendableEvent = {
            waitUntil: jest.fn(),
        } as unknown as ExtendableEvent;
        cachedResponse = createResponse() as unknown as Response;
        fetchEvent = {
            request: REQUEST({ mode: 'same-origin' }) as unknown as Request,
            respondWith: jest.fn(),
        } as unknown as FetchEvent;
        self = {
            skipWaiting: jest.fn(),
            location: {
                href: localhost,
                origin: localhost,
            } as Location,
            caches: {
                keys: MOCK_VALUE([CACHE_NAME, OLD_CACHE]),
                delete: MOCK_VALUE(true),
                open: MOCK_VALUE({
                    put: putMock,
                    addAll: MOCK_VALUE(undefined),
                }),
            },
            clients: {
                claim: MOCK_VALUE(undefined),
            },
        } as unknown as ServiceWorkerGlobalScope;
        jest.clearAllMocks();
        spy.mockClear();
    });
    describe('✅️ install()', () => {
        const FN = install;
        it('should cache the specified assets during install', () => {
            FN(extendableEvent, self, CACHE_NAME, assets);
            expect(extendableEvent.waitUntil).toHaveBeenCalled();
            expect(self.skipWaiting).toHaveBeenCalled();
            expect(spy).not.toHaveBeenCalledWith(
                '[sw] cache install failed',
                expect.any(Error)
            );
        });
        it('should throw a warnings when cache open fails', async () => {
            const error = new Error('Cache open failed');
            self.caches.open = REJECTED_VALUE(error);
            FN(extendableEvent, self, CACHE_NAME, assets);
            await jest.mocked(extendableEvent.waitUntil).mock.calls[0][0]; // wait till mock is called
            expect(extendableEvent.waitUntil).toHaveBeenCalled();
            expect(spy).toHaveBeenCalledWith(
                '[sw] cache install failed',
                expect.any(Error)
            );
        });
    });
    describe('✅ activate()', () => {
        it('should claim clients during activate', async () => {
            const FN = activate; // Replace with actual activate function if available
            FN(extendableEvent, self, CACHE_NAME);
            await jest.mocked(extendableEvent.waitUntil).mock.calls[0][0]; // wait till mock is called
            expect(extendableEvent.waitUntil).toHaveBeenCalled();
            expect(self.clients.claim).toHaveBeenCalled();
        });
        it('should delete old caches during activate', async () => {
            const FN = activate;
            FN(extendableEvent, self, CACHE_NAME);
            await jest.mocked(extendableEvent.waitUntil).mock.calls[0][0]; // wait till mock is called
            expect(self.caches.delete).toHaveBeenCalledWith(OLD_CACHE);
        });
    });
    describe('✅ fetchHandler()', () => {
        const FN = fetchHandler;
        it('should respond with cached response if available', async () => {
            // mock event.request
            self.caches.match = MOCK_VALUE(cachedResponse);
            FN(fetchEvent, self, CACHE_NAME);
            expect(fetchEvent.respondWith).toHaveBeenCalled();
        });
        it('should fetch 200 from network if cache is not available', async () => {
            self.caches.match = MOCK_VALUE(undefined);
            global.fetch = MOCK_VALUE(createResponse());
            FN(fetchEvent, self, CACHE_NAME);
            expect(fetchEvent.respondWith).toHaveBeenCalled();
            await jest.mocked(fetchEvent.respondWith).mock.calls[0][0]; // wait till mock is called
            expect(self.caches.open).toHaveBeenCalledWith(CACHE_NAME);
            expect(putMock).toHaveBeenCalledWith(fetchEvent.request, undefined);
        });
        it('should fetch 404 from network if cache is not available', async () => {
            self.caches.match = MOCK_VALUE(undefined);
            global.fetch = MOCK_VALUE(createResponse(false, 404));
            FN(fetchEvent, self, CACHE_NAME);
            expect(fetchEvent.respondWith).toHaveBeenCalled();
        });
        it('should trow a console.warn if cache update fails', async () => {
            const error = new Error('cache update failed');
            // mock
            self.caches.match = MOCK_VALUE(undefined);
            self.caches.open = REJECTED_VALUE(error);
            global.fetch = MOCK_VALUE(createResponse());
            FN(fetchEvent, self, CACHE_NAME);
            await jest.mocked(fetchEvent.respondWith).mock.calls[0][0]; // wait till mock is called
            expect(spy).toHaveBeenCalledWith('[sw] cache update failed', error);
        });
        it('should respond with 503 if network and cache fail', async () => {
            const request = REQUEST({ mode: 'navigate' });
            Object.assign(fetchEvent, { request });
            const originalResponse = global.Response;
            global.Response = jest
                .fn()
                .mockImplementation((body, options) =>
                    createResponse(false, options.status, body)
                ) as unknown as typeof Response;
            try {
                global.fetch = REJECTED_VALUE(new Error('Offline'));
                self.caches.match = MOCK_VALUE(undefined);

                FN(fetchEvent, self, CACHE_NAME);

                const response = await jest.mocked(fetchEvent.respondWith).mock
                    .calls[0][0];
                expect(self.caches.match).toHaveBeenCalledWith('/');
                expect(global.Response).toHaveBeenCalledWith('Offline', {
                    status: 503,
                    headers: {
                        'Content-Type': 'text/plain; charset=utf-8',
                    },
                });
                expect(response.status).toBe(503);
                expect(await response.text()).toBe('Offline');
            } finally {
                global.Response = originalResponse;
            }
        });
        it('should not intercept dev requests', async () => {
            const url = 'http://localhost/browser-sync/';
            const request = REQUEST({ url, mode: 'same-origin' });
            Object.assign(fetchEvent, { request });
            FN(fetchEvent, self, CACHE_NAME);
            expect(fetchEvent.respondWith).not.toHaveBeenCalled();
        });
        it('should not handle cross origin requests', async () => {
            const url = 'http://example.com/';
            const request = REQUEST({ url, mode: 'same-origin' });
            Object.assign(fetchEvent, { request });
            FN(fetchEvent, self, CACHE_NAME);
            expect(fetchEvent.respondWith).not.toHaveBeenCalled();
        });
        it('should not handle requests with non-GET method', async () => {
            const request = REQUEST({ method: 'POST', mode: 'same-origin' });
            Object.assign(fetchEvent, { request });
            FN(fetchEvent, self, CACHE_NAME);
            expect(fetchEvent.respondWith).not.toHaveBeenCalled();
        });
    });
});
