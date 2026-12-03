import { currency, demoDate, isWithinReturnWindow, returnDeadline, returnWindowDays, ReturnError, ReturnsDesk } from '../domain/returns.ts';
import type { Order, ReturnQuote } from '../domain/returns.ts';

const searchParams = new URLSearchParams(window.location.search);
const duplicateReturnScenario = searchParams.get('scenario') === 'duplicate-return';
const duplicateReturnDelayMs = 1000;
const storageKey = duplicateReturnScenario ? 'qa-advent-demo:returns:v1:duplicate-return' : 'qa-advent-demo:returns:v1';
const orderDescriptions: Record<string, string> = {
  'QA-1001': 'Two products',
  'QA-1002': 'Window closed',
  'QA-1003': 'Prior return',
};

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const orderInput = element<HTMLInputElement>('order-id');
const lookupButton = element<HTMLButtonElement>('lookup-button');
const fixtureButtons = element('fixture-buttons');
const lookupMessage = element('lookup-message');
const orderSection = element('order');
const orderTitle = element('order-title');
const returnMessage = element('return-message');
const itemOptions = element('item-options');
const quantityInput = element<HTMLSelectElement>('quantity');
const confirmButton = element<HTMLButtonElement>('confirm-return');
const resetButton = element<HTMLButtonElement>('reset');
const result = element('result');
const history = element('history');

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const moneyFormat = new Intl.NumberFormat('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function date(value: string): string {
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

function money(cents: number): string {
  return `${currency} ${moneyFormat.format(cents / 100)}`;
}

function loadDesk(): ReturnsDesk | undefined {
  try {
    const data = localStorage.getItem(storageKey);
    return new ReturnsDesk(data ? JSON.parse(data) : []);
  } catch {
    return undefined;
  }
}

let desk = loadDesk() ?? new ReturnsDesk();
let selectedOrder: Order | undefined;
let selectedItemId: string | undefined;
let busy = false;
const pendingConfirmations: ReturnQuote[] = [];
let confirmationTimer: number | undefined;

function displayResult(message: string): void {
  result.textContent = message;
  if (message) result.focus();
}

function saveDesk(): string {
  try {
    localStorage.setItem(storageKey, JSON.stringify(desk.savedRequests()));
    return '';
  } catch {
    return ' Changes apply until this page is reloaded because browser storage is unavailable.';
  }
}

async function changeDesk(operation: () => void): Promise<void> {
  if (busy) return;
  busy = true;
  resetButton.disabled = true;
  confirmButton.disabled = true;
  try {
    const update = () => {
      desk = loadDesk() ?? desk;
      operation();
    };
    if (navigator.locks) await navigator.locks.request(storageKey, update);
    else update();
  } finally {
    busy = false;
    resetButton.disabled = false;
    renderQuote();
  }
}

function findOrder(orderId: string): Order | undefined {
  try {
    return desk.getOrder(orderId);
  } catch (error) {
    if (error instanceof ReturnError && error.code === 'ORDER_NOT_FOUND') return undefined;
    throw error;
  }
}

function showOrder(value: string, focusHeading = false): void {
  const orderId = value.trim().toUpperCase();
  selectedOrder = findOrder(orderId);
  selectedItemId = undefined;
  orderInput.value = orderId;
  if (orderId && !selectedOrder) orderInput.setAttribute('aria-invalid', 'true');
  else orderInput.removeAttribute('aria-invalid');
  lookupMessage.textContent = orderId && !selectedOrder ? 'Order not found. Enter an order ID or choose a sample order.' : '';
  lookupMessage.hidden = !lookupMessage.textContent;
  displayResult('');

  const url = new URL(window.location.href);
  if (selectedOrder) url.searchParams.set('order', selectedOrder.id);
  else url.searchParams.delete('order');
  window.history.replaceState(null, '', url);

  for (const button of fixtureButtons.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.order === selectedOrder?.id));
  }
  renderOrder();
  if (focusHeading && selectedOrder) orderTitle.focus();
}

function renderOrder(): void {
  orderSection.hidden = !selectedOrder;
  if (selectedOrder) {
    const order = selectedOrder;
    const open = isWithinReturnWindow(order);
    orderTitle.textContent = order.id;
    const deliveredOn = element<HTMLTimeElement>('delivered-on');
    deliveredOn.dateTime = order.deliveredOn;
    deliveredOn.textContent = date(order.deliveredOn);
    const deadline = element<HTMLTimeElement>('return-deadline');
    deadline.dateTime = returnDeadline(order);
    deadline.textContent = date(deadline.dateTime);
    const windowStatus = element('window-status');
    windowStatus.textContent = open ? 'Window open' : 'Window closed';
    windowStatus.classList.toggle('closed', !open);
    returnMessage.hidden = open;
    returnMessage.textContent = open ? '' : `The ${returnWindowDays}-day return window has ended. This order is ineligible for a refund.`;
    element('order-fee').textContent = money(order.processingFeeCents);
    itemOptions.innerHTML = order.items.map((item) => {
      const available = desk.availableQuantity(order.id, item);
      return `<label class="item-row">
        <span class="item-name"><input type="radio" name="return-item" value="${item.id}"
          ${item.id === selectedItemId ? 'checked' : ''} ${open && available > 0 ? '' : 'disabled'}>
          <span>${item.name}<small>${item.quantity} purchased</small></span>
        </span>
        <span class="available"><span class="sr-only">Available units: </span>${available}</span>
        <span class="money">${money(item.unitPriceCents)}</span>
      </label>`;
    }).join('');
  }
  updateQuantities();
  renderHistory();
}

function updateQuantities(): void {
  const order = selectedOrder;
  const item = order?.items.find((entry) => entry.id === selectedItemId);
  const available = order && item && isWithinReturnWindow(order) ? desk.availableQuantity(order.id, item) : 0;
  const choices = Array.from({ length: available }, (_, index) => new Option(String(index + 1), String(index + 1)));
  if (choices.length === 0) {
    const hint = order && !isWithinReturnWindow(order) ? 'Return window closed' : 'Select an item';
    choices.push(new Option(hint, ''));
  }
  quantityInput.replaceChildren(...choices);
  quantityInput.disabled = available === 0;
  renderQuote();
}

function currentQuote(): ReturnQuote | undefined {
  if (!selectedOrder || !selectedItemId || !quantityInput.value) return;
  try {
    return desk.quote({ orderId: selectedOrder.id, itemId: selectedItemId, quantity: Number(quantityInput.value) });
  } catch (error) {
    if (error instanceof ReturnError) return;
    throw error;
  }
}

function confirmReturn(quote: ReturnQuote): void {
  try {
    const record = desk.confirm(quote);
    selectedItemId = undefined;
    renderOrder();
    displayResult(`Return ${record.id} confirmed. Refund: ${money(record.refundCents)}.${saveDesk()}`);
  } catch (error) {
    if (!(error instanceof ReturnError)) throw error;
    selectedItemId = undefined;
    renderOrder();
    displayResult(error.message);
  }
}

function queueTrainingConfirmation(quote: ReturnQuote): void {
  pendingConfirmations.push(quote);
  confirmationTimer ??= window.setTimeout(() => {
    confirmationTimer = undefined;
    const confirmations = pendingConfirmations.splice(0);
    void changeDesk(() => {
      for (const confirmation of confirmations) confirmReturn(confirmation);
    });
  }, duplicateReturnDelayMs);
}

function renderQuote(): void {
  const quote = currentQuote();
  element('merchandise').textContent = quote ? money(quote.merchandiseCents) : 'Pending';
  element('fee-refund').textContent = quote ? money(quote.refundedProcessingFeeCents) : 'Pending';
  element('refund').textContent = quote ? money(quote.refundCents) : 'Pending';
  confirmButton.disabled = busy || !quote;
}

function renderHistory(): void {
  const order = selectedOrder;
  const records = order ? desk.history(order.id).reverse() : [];
  if (!order || records.length === 0) {
    history.textContent = order ? 'No returns recorded for this order.' : 'Find an order to view its return history.';
    return;
  }
  history.innerHTML = `<ul class="history-list">${records.map((record) => {
    const item = order.items.find((entry) => entry.id === record.itemId);
    return `<li>
      <span>${record.quantity} × ${item?.name}<small>${record.id}, ${date(record.returnedOn)}</small></span>
      <span class="money">${money(record.refundCents)}</span>
    </li>`;
  }).join('')}</ul>`;
}

const dateElement = element<HTMLTimeElement>('demo-date');
dateElement.dateTime = demoDate;
dateElement.textContent = date(demoDate);
fixtureButtons.innerHTML = desk.listOrders().map(({ id }) => `
  <button type="button" data-order="${id}" aria-pressed="false">
    <strong>${id}</strong><span>${orderDescriptions[id]}</span>
  </button>`).join('');

fixtureButtons.addEventListener('click', (event) => {
  const orderId = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-order]')?.dataset.order;
  if (orderId) showOrder(orderId);
});

element<HTMLFormElement>('lookup-form').addEventListener('submit', (event) => {
  event.preventDefault();
  showOrder(orderInput.value, true);
});

itemOptions.addEventListener('change', (event) => {
  selectedItemId = (event.target as HTMLInputElement).value;
  updateQuantities();
  displayResult('');
});

quantityInput.addEventListener('change', renderQuote);

element<HTMLFormElement>('return-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (busy) return;
  const quote = currentQuote();
  if (!quote) return;
  if (duplicateReturnScenario) queueTrainingConfirmation(quote);
  else void changeDesk(() => confirmReturn(quote));
});

resetButton.addEventListener('click', () => {
  if (!window.confirm('Reset all orders and return history to the sample data?')) return;
  window.clearTimeout(confirmationTimer);
  confirmationTimer = undefined;
  pendingConfirmations.length = 0;
  void changeDesk(() => {
    desk.reset();
    const storageNotice = saveDesk();
    showOrder('QA-1001');
    displayResult(`Sample data restored.${storageNotice}`);
  });
});

window.addEventListener('storage', (event) => {
  if (event.key !== storageKey) return;
  const updatedDesk = loadDesk();
  if (!updatedDesk) return;
  desk = updatedDesk;
  selectedItemId = undefined;
  displayResult('');
  renderOrder();
});

for (const control of [orderInput, lookupButton, resetButton]) control.disabled = false;
element('training-scenario').hidden = !duplicateReturnScenario;
showOrder(searchParams.get('order') ?? 'QA-1001');
