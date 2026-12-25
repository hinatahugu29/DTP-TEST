import { describe, expect, it } from 'vitest';
import {
  extractVariableKeys,
  resolveVariables,
  sanitizeVariableKey,
} from '../variables';

describe('variables resolution engine', () => {
  const fixedDate = new Date(2026, 11, 25); // 2026-12-25 local

  it('resolves built-in system variables', () => {
    const text =
      '{{projectName}} - {{pageName}} ({{page}}/{{pages}}, {{totalPages}}) {{date}} / {{dateJP}} / {{year}}-{{month}}-{{day}}';
    const result = resolveVariables(text, {
      pageIndex: 2,
      totalPages: 5,
      pageName: '第2章',
      projectName: '技術書',
      now: fixedDate,
    });
    expect(result).toBe('技術書 - 第2章 (2/5, 5) 2026-12-25 / 2026年12月25日 / 2026-12-25');
  });

  it('applies precedence: recordVariables > customVariables > systemVariables', () => {
    const result = resolveVariables('{{author}} / {{pageName}}', {
      pageIndex: 1,
      totalPages: 1,
      pageName: 'システム名',
      customVariables: { author: '山田太郎', pageName: 'カスタム名' },
      recordVariables: { author: '佐藤花子' },
      now: fixedDate,
    });
    expect(result).toBe('佐藤花子 / カスタム名');
  });

  it('supports fallback syntax for missing or empty variables', () => {
    const result = resolveVariables('{{company | 所属なし}} / {{dept | 未設定}}', {
      pageIndex: 1,
      totalPages: 1,
      customVariables: { dept: '' },
      now: fixedDate,
    });
    expect(result).toBe('所属なし / 未設定');
  });

  it('preserves unknown tokens without fallback so LaTeX braces remain safe', () => {
    const latex = '\\frac{{a}}{b} + {{unknown}}';
    const result = resolveVariables(latex, {
      pageIndex: 1,
      totalPages: 1,
      now: fixedDate,
    });
    expect(result).toBe('\\frac{{a}}{b} + {{unknown}}');
  });

  it('extracts unique variable keys and sanitizes user keys', () => {
    expect(extractVariableKeys('{{name}} {{ role | guest }} {{name}}')).toEqual(['name', 'role']);
    expect(sanitizeVariableKey('  user name{1} ')).toBe('user_name_1_');
  });
});
