# Day 01 pilot smoke

Use a clean checkout and build the site with `npm ci` and `npm run build`. Start `npm run preview` and open <http://127.0.0.1:4173/qa-advent-demo/> in a fresh browser context with the API stopped. Keep browser video and tracing off for automated smoke.

| Scenario | Steps | Expected |
| --- | --- | --- |
| Partial return | Find `QA-1001`, select **Ceramic mug**, choose quantity 1 and read the estimate. Select **Confirm return**. | The preview shows EUR 20.00 for merchandise, EUR 0.00 for the processing fee refund and EUR 20.00 total. History gains `RET-0002` for one mug and EUR 20.00. One mug remains available. |
| Browser persistence | Reload the page after the partial return. | The same history entry and remaining quantity are visible. |
| Expired order | Open sample order `QA-1002`. | **Window closed** is shown, the refund cannot be confirmed and history is empty. |
| Existing return | Open `QA-1003` and select **Fineliner pen**. | History shows `RET-0001`. The quantity dropdown offers 1 and 2. |
| Reset and repeat | Select **Reset demo** and accept the confirmation. Find `QA-1001` again and repeat the partial return. | Reset restores two mugs, clears `QA-1001` history, and preserves `RET-0001` on `QA-1003`. The recreated return has the same ID and EUR 20.00 amount. |

Run `npm test` for the HTTP fixtures, confirmation, reset and error checks. Before publication, use the same browser checklist on the deployed Pages URL and record the commit tested.
