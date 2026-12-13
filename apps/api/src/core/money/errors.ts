export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
export class CurrencyMismatchError extends MoneyError {}
export class AmountOutOfRangeError extends MoneyError {}
export class InvalidMoneyError extends MoneyError {}
