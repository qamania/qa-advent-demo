export const demoDate = '2026-12-01';
export const returnWindowDays = 30;
export const currency = 'EUR';

export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  id: string;
  deliveredOn: string;
  processingFeeCents: number;
  items: readonly OrderItem[];
}

export interface ReturnRequest {
  orderId: string;
  itemId: string;
  quantity: number;
}

export interface ReturnQuote extends ReturnRequest {
  currency: typeof currency;
  merchandiseCents: number;
  refundedProcessingFeeCents: number;
  refundCents: number;
}

export interface ReturnRecord extends ReturnQuote {
  id: string;
  returnedOn: string;
}

const orders: readonly Order[] = [
  {
    id: 'QA-1001', deliveredOn: '2026-11-25', processingFeeCents: 400,
    items: [
      { id: 'MUG', name: 'Ceramic mug', quantity: 2, unitPriceCents: 2000 },
      { id: 'NOTEBOOK', name: 'Grid notebook', quantity: 1, unitPriceCents: 1200 },
    ],
  },
  {
    id: 'QA-1002', deliveredOn: '2026-10-25', processingFeeCents: 400,
    items: [{ id: 'TOTE', name: 'Canvas tote', quantity: 1, unitPriceCents: 1800 }],
  },
  {
    id: 'QA-1003', deliveredOn: '2026-11-20', processingFeeCents: 400,
    items: [{ id: 'PEN', name: 'Fineliner pen', quantity: 3, unitPriceCents: 600 }],
  },
];

const initialRecords: readonly ReturnRecord[] = [
  {
    id: 'RET-0001', orderId: 'QA-1003', itemId: 'PEN', quantity: 1, returnedOn: '2026-11-23',
    currency, merchandiseCents: 600, refundedProcessingFeeCents: 0, refundCents: 600,
  },
];

type ErrorCode = 'ORDER_NOT_FOUND' | 'ITEM_NOT_FOUND' | 'RETURN_WINDOW_CLOSED' | 'INVALID_QUANTITY';

export class ReturnError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export function returnDeadline(order: Order): string {
  const deadline = new Date(`${order.deliveredOn}T00:00:00Z`);
  deadline.setUTCDate(deadline.getUTCDate() + returnWindowDays);
  return deadline.toISOString().slice(0, 10);
}

export function isWithinReturnWindow(order: Order): boolean {
  return demoDate >= order.deliveredOn && demoDate <= returnDeadline(order);
}

export class ReturnsDesk {
  private records: ReturnRecord[] = [...initialRecords];

  constructor(savedRequests: readonly ReturnRequest[] = []) {
    for (const request of savedRequests) this.confirm(request);
  }

  listOrders(): readonly Order[] {
    return orders;
  }

  getOrder(orderId: string): Order {
    const order = orders.find((entry) => entry.id === orderId);
    if (!order) throw new ReturnError('ORDER_NOT_FOUND', 'Order not found.');
    return order;
  }

  history(orderId: string): ReturnRecord[] {
    return this.records.filter((record) => record.orderId === orderId).map((record) => ({ ...record }));
  }

  availableQuantity(orderId: string, item: OrderItem): number {
    const returned = this.records.reduce((total, record) => {
      return record.orderId === orderId && record.itemId === item.id ? total + record.quantity : total;
    }, 0);
    return item.quantity - returned;
  }

  quote(request: ReturnRequest): ReturnQuote {
    const order = this.getOrder(request.orderId);
    const item = order.items.find((entry) => entry.id === request.itemId);
    if (!item) throw new ReturnError('ITEM_NOT_FOUND', 'Item not found on this order.');
    if (!isWithinReturnWindow(order)) {
      throw new ReturnError('RETURN_WINDOW_CLOSED', `The return window ended on ${returnDeadline(order)}.`);
    }

    const available = this.availableQuantity(order.id, item);
    if (!Number.isInteger(request.quantity) || request.quantity < 1 || request.quantity > available) {
      throw new ReturnError('INVALID_QUANTITY', `Only ${available} remaining ${available === 1 ? 'unit is' : 'units are'} eligible.`);
    }

    const merchandiseCents = request.quantity * item.unitPriceCents;
    return {
      orderId: order.id,
      itemId: item.id,
      quantity: request.quantity,
      currency,
      merchandiseCents,
      refundedProcessingFeeCents: 0,
      refundCents: merchandiseCents,
    };
  }

  confirm(request: ReturnRequest): ReturnRecord {
    const quote = this.quote(request);
    const record = {
      ...quote,
      id: `RET-${String(this.records.length + 1).padStart(4, '0')}`,
      returnedOn: demoDate,
    };
    this.records.push(record);
    return { ...record };
  }

  savedRequests(): ReturnRequest[] {
    return this.records.slice(initialRecords.length).map(({ orderId, itemId, quantity }) => ({ orderId, itemId, quantity }));
  }

  reset(): void {
    this.records = [...initialRecords];
  }
}
