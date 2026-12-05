'use strict';
const cache = require('../modules/providers/providerPriceCache');
afterEach(() => cache.clearAll());

test('concurrent catalog failures reject callers and allow a clean retry', async () => {
    const adapter = { getProducts: jest.fn()
        .mockRejectedValueOnce(new Error('supplier unavailable'))
        .mockResolvedValueOnce([{ externalProductId: 'item', rawPrice: '0.123456789' }]) };
    const failures = await Promise.allSettled([
        cache.getLivePrice('supplier', 'item', adapter),
        cache.getLivePrice('supplier', 'item', adapter),
    ]);
    expect(failures.map(result => result.status)).toEqual(['rejected', 'rejected']);
    expect(adapter.getProducts).toHaveBeenCalledTimes(1);
    // An unhandled rejection from a detached finally() fails this test in Jest.
    await new Promise(resolve => setImmediate(resolve));
    expect(await cache.getLivePrice('supplier', 'item', adapter)).toBe('0.123456789');
    expect(adapter.getProducts).toHaveBeenCalledTimes(2);
});
