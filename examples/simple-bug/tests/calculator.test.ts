const { add, subtract, multiply, divide } = require('./src/calculator');

describe('Calculator', () => {
  describe('add', () => {
    test('1 + 2 应该等于 3', () => {
      expect(add(1, 2)).toBe(3);
    });

    test('0 + 0 应该等于 0', () => {
      expect(add(0, 0)).toBe(0);
    });

    test('-1 + 1 应该等于 0', () => {
      expect(add(-1, 1)).toBe(0);
    });
  });

  describe('subtract', () => {
    test('5 - 3 应该等于 2', () => {
      expect(subtract(5, 3)).toBe(2);
    });

    test('0 - 5 应该等于 -5', () => {
      expect(subtract(0, 5)).toBe(-5);
    });
  });

  describe('multiply', () => {
    test('3 * 4 应该等于 12', () => {
      expect(multiply(3, 4)).toBe(12);
    });

    test('0 * 5 应该等于 0', () => {
      expect(multiply(0, 5)).toBe(0);
    });
  });

  describe('divide', () => {
    test('10 / 2 应该等于 5', () => {
      expect(divide(10, 2)).toBe(5);
    });

    test('除以 0 应该抛出异常', () => {
      expect(() => divide(10, 0)).toThrow('除数不能为零');
    });
  });
});