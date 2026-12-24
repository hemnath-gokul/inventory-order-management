# UI-001: three visual directions

Open [directions.html](directions.html) in a browser. It is a picture made of HTML with invented numbers, not a part of the application. All three can be built with the theme of MUI, and all three solve the same findings.

| | Account book | Shelf label | Stockroom |
|---|---|---|---|
| Idea | The red account books of Indian shops: in, out, left | The price label on a shelf | Today's look, calmer, with a level bar |
| Main color | Deep red `#8F1D2C` | Yellow `#FFD21F` with black | Blue `#0F4C81` |
| Type | Mukta, also has Devanagari | Barlow, narrow for prices | Plus Jakarta Sans, as today |
| Remembered for | In and out columns, double line under the total | Large yellow prices | The mark at the reorder level |
| Best for | Owner and accountant | Person at the till | Everyone, mostly the stock keeper |
| Lowest contrast of the text | 6.8 | 5.1 | 6.5 |
| Effort | Medium. "Opening, in, out" needs a new server answer | Medium to large | Small |
| Weakness | Red also means "error". Both must stay different | Tiring for long lists and reports | The least surprising |

## Suggestion

**Stockroom** for the whole console. It has the lowest risk, needs no new server answer, and its level bar shows the one thing this product is about. New Order can later take the large prices of Shelf label.

If the project should stand out in interviews, **Account book** is the strongest story: it fits the name, and the stock ledger is the best part of the code. It costs one more server request and care with the color red.

The choice is decision U1 in the [specification](spec.md).
