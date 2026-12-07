const Decimal = require('decimal.js');
Decimal.set({ precision: 24, rounding: Decimal.ROUND_HALF_UP });

function money(value = 0) { return new Decimal(value || 0).toDecimalPlaces(2); }
function add(...values) { return values.reduce((sum, value) => sum.plus(money(value)), money(0)); }
function subtract(a, b) { return money(a).minus(money(b)).toDecimalPlaces(2); }
function multiply(a, b) { return money(a).times(new Decimal(b || 0)).toDecimalPlaces(2); }
function percentage(amount, rate) { return money(amount).times(new Decimal(rate || 0)).dividedBy(100).toDecimalPlaces(2); }
function toMinorUnits(value) { return money(value).times(100).toInteger().toNumber(); }
function fromMinorUnits(value) { return new Decimal(value || 0).dividedBy(100).toDecimalPlaces(2); }

module.exports = { money, add, subtract, multiply, percentage, toMinorUnits, fromMinorUnits };
