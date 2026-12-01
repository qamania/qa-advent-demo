import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import { createApiServer } from '../server/api.ts';

async function startApi(t: TestContext): Promise<string> {
  const server = createApiServer().listen(0, '127.0.0.1');
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await once(server, 'listening');
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function post(url: string, value: unknown): Promise<Response> {
  return fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  });
}

const mugReturn = { orderId: 'QA-1001', itemId: 'MUG', quantity: 1 };

test('lists the three fixtures with the fixed date and seeded return', async (t) => {
  const base = await startApi(t);
  const response = await fetch(`${base}/orders`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.demoDate, '2026-12-01');
  assert.deepEqual(body.orders.map((order: { id: string }) => order.id), ['QA-1001', 'QA-1002', 'QA-1003']);
  assert.deepEqual(body.orders[0].items.map((item: { quantity: number; unitPriceCents: number }) =>
    [item.quantity, item.unitPriceCents]), [[2, 2000], [1, 1200]]);
  assert.equal(body.orders[0].deliveredOn, '2026-11-25');
  assert.equal(body.orders[0].processingFeeCents, 400);
  assert.equal(body.orders[1].returnWindowOpen, false);
  assert.equal(body.orders[2].items[0].availableQuantity, 2);
  assert.equal(body.orders[2].returns[0].id, 'RET-0001');
});

test('records one partial return, updates availability and repeats after reset', async (t) => {
  const base = await startApi(t);
  const response = await post(`${base}/returns`, mugReturn);
  assert.equal(response.status, 201);
  const record = await response.json();
  assert.deepEqual(record, {
    ...mugReturn, id: 'RET-0002', returnedOn: '2026-12-01', currency: 'EUR',
    merchandiseCents: 2000, refundedProcessingFeeCents: 0, refundCents: 2000,
  });
  const orderResponse = await fetch(`${base}/orders/QA-1001`);
  assert.equal(orderResponse.status, 200);
  const order = await orderResponse.json();
  assert.equal(order.items[0].availableQuantity, 1);
  assert.deepEqual(order.returns, [record]);

  const reset = await fetch(`${base}/reset`, { method: 'POST' });
  assert.equal(reset.status, 200);
  const resetOrder = await (await fetch(`${base}/orders/QA-1001`)).json();
  assert.equal(resetOrder.items[0].availableQuantity, 2);
  assert.deepEqual(resetOrder.returns, []);
  const thirdOrder = await (await fetch(`${base}/orders/QA-1003`)).json();
  assert.equal(thirdOrder.returns[0].id, 'RET-0001');
  const retry = await post(`${base}/returns`, mugReturn);
  assert.equal(retry.status, 201);
  assert.deepEqual(await retry.json(), record);
});

test('rejects expired, excessive and fractional quantities without changing data', async (t) => {
  const base = await startApi(t);
  for (const [request, expectedCode] of [
    [{ orderId: 'QA-1002', itemId: 'TOTE', quantity: 1 }, 'RETURN_WINDOW_CLOSED'],
    [{ orderId: 'QA-1003', itemId: 'PEN', quantity: 3 }, 'INVALID_QUANTITY'],
    [{ ...mugReturn, quantity: 0.5 }, 'INVALID_QUANTITY'],
  ] as const) {
    const response = await post(`${base}/returns`, request);
    assert.equal(response.status, 422);
    assert.equal((await response.json()).error.code, expectedCode);
  }
  const orders = (await (await fetch(`${base}/orders`)).json()).orders;
  assert.deepEqual(orders.map((order: { returns: unknown[] }) => order.returns.length), [0, 0, 1]);
});

test('rejects competing returns once the remaining units are exhausted', async (t) => {
  const base = await startApi(t);
  const request = { ...mugReturn, quantity: 2 };
  const responses = await Promise.all([post(`${base}/returns`, request), post(`${base}/returns`, request)]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 422]);
  const order = await (await fetch(`${base}/orders/QA-1001`)).json();
  assert.equal(order.items[0].availableQuantity, 0);
  assert.equal(order.returns.length, 1);
});

test('returns structured errors for unknown items, orders and malformed JSON', async (t) => {
  const base = await startApi(t);
  const order = await fetch(`${base}/orders/QA-0000`);
  assert.equal(order.status, 404);
  assert.equal((await order.json()).error.code, 'ORDER_NOT_FOUND');
  const item = await post(`${base}/returns`, { ...mugReturn, itemId: 'UNKNOWN' });
  assert.equal(item.status, 404);
  assert.equal((await item.json()).error.code, 'ITEM_NOT_FOUND');
  const invalid = await fetch(`${base}/returns`, { method: 'POST', body: '{' });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, 'INVALID_REQUEST');
});
