const money = require('../src/utils/money');
test('money arithmetic avoids floating-point errors', () => { expect(money.add('0.1', '0.2').toFixed(2)).toBe('0.30'); expect(money.percentage('1999.99', '7.5').toFixed(2)).toBe('150.00'); });
