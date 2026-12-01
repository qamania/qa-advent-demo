# Returns rules

The browser and local API use the same synthetic fixtures and a fixed test date of **2026-12-01**.

| Order | Delivered | Lines | Initial history |
| --- | --- | --- | --- |
| `QA-1001` | 2026-11-25 | 2 × `MUG` at EUR 20.00, 1 × `NOTEBOOK` at EUR 12.00 | Empty |
| `QA-1002` | 2026-10-25 | 1 × `TOTE` at EUR 18.00 | Empty. The deadline was 2026-11-24. |
| `QA-1003` | 2026-11-20 | 3 × `PEN` at EUR 6.00 | `RET-0001` records one returned pen. Two remain available. |

## Business rules

- **RET-RULE-01**. Returns are accepted from the UTC delivery date through the date 30 calendar days later, inclusive.
- **RET-RULE-02**. Each return applies to one item and a whole number of units. Available quantity is the purchased quantity minus the quantity in confirmed returns for that item. An expired order cannot be returned even if units are available.
- **RET-RULE-03**. **Demo decision.** The EUR 4.00 processing fee is charged once per order and retained in full on any return. A refund is the item unit price multiplied by the returned quantity. There are no taxes or discounts. For one mug from `QA-1001`, merchandise is EUR 20.00, the fee refund is EUR 0.00 and the total is EUR 20.00.
- **RET-RULE-04**. Confirmation records the refund against the order and reduces the available quantity. Reset in each mode restores its own fixtures and initial history, including `RET-0001` on `QA-1003`.

## Acceptance criteria

- **RET-AC-01**. Given an order that is eligible for return, the customer can select a line item and a quantity up to the number of units still available to return.
- **RET-AC-02**. Before confirmation, show the refund amount for the selected quantity. The estimate applies the fee treatment in RET-RULE-03.
- **RET-AC-03**. On confirmation, add one entry to the order's return history showing the selected line item, quantity, and the same refund amount shown in the preview.

For the requirements-review exercise, give the reviewer the [day 01 story](../examples/day-01/story.md) on its own. Use the criteria and demo rule here to verify the running stand.
