import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import { demoDate, isWithinReturnWindow, returnDeadline, ReturnError, ReturnsDesk } from '../src/domain/returns.ts';
import type { Order, ReturnRequest } from '../src/domain/returns.ts';

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

function fail(response: ServerResponse, status: number, code: string, message: string): void {
  send(response, status, { error: { code, message } });
}

function orderSnapshot(desk: ReturnsDesk, order: Order) {
  return {
    ...order,
    returnDeadline: returnDeadline(order),
    returnWindowOpen: isWithinReturnWindow(order),
    items: order.items.map((item) => ({ ...item, availableQuantity: desk.availableQuantity(order.id, item) })),
    returns: desk.history(order.id),
  };
}

async function readReturnRequest(request: IncomingMessage): Promise<ReturnRequest | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= 4096) chunks.push(chunk);
  }
  if (size > 4096) return;

  const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (
    value && typeof value === 'object' && typeof value.orderId === 'string'
    && typeof value.itemId === 'string' && typeof value.quantity === 'number'
  ) {
    return { orderId: value.orderId, itemId: value.itemId, quantity: value.quantity };
  }
}

export function createApiServer() {
  const desk = new ReturnsDesk();

  return createServer(async (request, response) => {
    const path = request.url?.split('?')[0];
    try {
      if (request.method === 'GET' && path === '/orders') {
        return send(response, 200, { demoDate, orders: desk.listOrders().map((order) => orderSnapshot(desk, order)) });
      }
      if (request.method === 'GET' && path?.startsWith('/orders/') && !path.slice(8).includes('/')) {
        const order = desk.getOrder(decodeURIComponent(path.slice(8)));
        return send(response, 200, orderSnapshot(desk, order));
      }
      if (request.method === 'POST' && path === '/returns') {
        const input = await readReturnRequest(request);
        if (!input) return fail(response, 400, 'INVALID_REQUEST', 'Provide orderId, itemId and a numeric quantity in a JSON body up to 4 KiB.');
        return send(response, 201, desk.confirm(input));
      }
      if (request.method === 'POST' && path === '/reset') {
        desk.reset();
        return send(response, 200, { demoDate });
      }
      fail(response, 404, 'ROUTE_NOT_FOUND', 'Route not found.');
    } catch (error) {
      if (error instanceof ReturnError) {
        const status = error.code === 'ORDER_NOT_FOUND' || error.code === 'ITEM_NOT_FOUND' ? 404 : 422;
        return fail(response, status, error.code, error.message);
      }
      if (error instanceof SyntaxError || error instanceof URIError) {
        return fail(response, 400, 'INVALID_REQUEST', 'Request contains invalid JSON or an invalid order ID.');
      }
      if (!response.destroyed) fail(response, 500, 'INTERNAL_ERROR', 'The demo API could not process the request.');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? '3000');
  createApiServer().listen(port, '127.0.0.1', () => {
    console.log(`QA Advent API listening on http://127.0.0.1:${port}`);
  });
}
