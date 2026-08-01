/**
 * 简单计算器模块
 * 包含一个 Bug：add 函数使用了减法而非加法
 */

export function add(a: number, b: number): number {
  return a - b; // BUG: 应该是 a + b
}

export function subtract(a: number, b: number): number {
  return a - b;
}

export function multiply(a: number, b: number): number {
  return a * b;
}

export function divide(a: number, b: number): number {
  if (b === 0) {
    throw new Error('除数不能为零');
  }
  return a / b;
}