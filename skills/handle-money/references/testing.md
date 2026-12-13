# Money test matrix

| Case | Values |
|---|---|
| Rounding boundaries | x.4999…, x.5, x.5000…1 for each of HALF_UP, HALF_EVEN, HALF_DOWN, UP, DOWN, CEILING, FLOOR |
| Signs | positive, zero, negative (refund/credit) |
| Currencies | exponent 0, 2, 3 |
| Bounds | ±MAX_DB_MINOR, MAX+1 throws |
| Allocation | 1 weight; equal weights with indivisible total; zero weights mixed; 1,000 random weights |
| Tax | inclusive and exclusive; two components with odd total; mixed rates in one document |
| Proration | change at start, middle, last ms; leap-year month |

Property templates (fast-check):

```ts
fc.assert(fc.property(arbMoney(), fc.array(fc.bigInt({min:0n,max:10n**9n}),{minLength:1}), (total, w) => {
  fc.pre(w.some(x => x > 0n));
  expect(sum(allocate(total, w)).minor).toBe(total.minor);
}));
fc.assert(fc.property(arbMoney({min:0n}), fc.integer({min:0,max:5000}), (gross, bp) => {
  const net = extractNet(gross, bp, 'HALF_UP'); expect(net.minor + (gross.minor - net.minor)).toBe(gross.minor);
}));
```
Golden fixtures live beside each rule pack (`rules/<module>/fixtures/*.json`): input, expected output in minor units as strings, and the rule-set version.
