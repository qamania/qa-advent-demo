# RET-01 — Return part of an order

As a customer, I want to return part of a delivered order and see how much I will receive before I confirm.

## Acceptance criteria

- **RET-AC-01** — Given an order that is eligible for return, the customer can select a line item and a quantity up to the number of units still available to return.
- **RET-AC-02** — Before confirmation, show the refund amount for the selected quantity. The original order includes a handling fee charged once per order.
- **RET-AC-03** — On confirmation, add one entry to the order's return history showing the selected line item, quantity, and the same refund amount shown in the preview.

## Synthetic order

Review date: 2026-12-01. The fixture marks order `QA-1001` eligible for return. It was delivered on 2026-11-25 and has no previous returns.

| Line item | Quantity | Unit price |
|-----------|---------:|-----------:|
| Mug       |        2 | EUR 20.00  |
| Notebook  |        1 | EUR 12.00  |

Original order handling fee: EUR 4.00. The fixture has no taxes or discounts. The customer selects one mug.
