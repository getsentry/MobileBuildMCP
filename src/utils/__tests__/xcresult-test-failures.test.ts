import { describe, expect, it } from 'vitest';
import {
  parseXcresultFailureMessage,
  parseXcresultTestSummaryCounts,
} from '../xcresult-test-failures.ts';

describe('parseXcresultTestSummaryCounts', () => {
  it('uses top-level declaration counts instead of device run counts', () => {
    const summary = JSON.stringify({
      totalTestCount: 16,
      passedTests: 16,
      failedTests: 0,
      skippedTests: 0,
      devicesAndConfigurations: [
        {
          totalTestCount: 19,
          passedTests: 19,
          failedTests: 0,
          skippedTests: 0,
        },
      ],
    });

    expect(parseXcresultTestSummaryCounts(summary)).toEqual({
      counts: { passed: 16, failed: 0, skipped: 0 },
      isEmpty: false,
    });
  });

  it.each([
    { totalTestCount: 0, skippedTests: 0, isEmpty: true },
    { totalTestCount: undefined, skippedTests: 0, isEmpty: false },
    { totalTestCount: 1, skippedTests: 0, isEmpty: false },
    { totalTestCount: 0, skippedTests: 1, isEmpty: false },
  ])(
    'checks for an explicit empty result ($totalTestCount total, $skippedTests skipped)',
    ({ totalTestCount, skippedTests, isEmpty }) => {
      const summary = JSON.stringify({
        totalTestCount,
        passedTests: 0,
        failedTests: 0,
        skippedTests,
      });
      expect(parseXcresultTestSummaryCounts(summary)?.isEmpty).toBe(isEmpty);
    },
  );

  it('returns null for malformed JSON summary output', () => {
    expect(parseXcresultTestSummaryCounts('warning: no summary available')).toBeNull();
    expect(parseXcresultTestSummaryCounts('')).toBeNull();
  });
});

describe('parseXcresultFailureMessage', () => {
  it('preserves locations from multi-line Swift Testing failure messages', () => {
    const parsed = parseXcresultFailureMessage(
      'CalculatorServiceTests.swift:37: Expectation failed: (calculator.display → "0") == "999": // This test is designed to fail to test error reporting\n' +
        'This should fail - display should be 0, not 999',
    );

    expect(parsed).toEqual({
      location: 'CalculatorServiceTests.swift:37',
      message:
        'Expectation failed: (calculator.display → "0") == "999"\n' +
        '// This test is designed to fail to test error reporting\n' +
        'This should fail - display should be 0, not 999',
    });
  });

  it('strips xcresult failure prefixes without inventing a zero-line location', () => {
    expect(parseXcresultFailureMessage('AppTests.swift:0: failed - setup failed')).toEqual({
      message: 'setup failed',
    });
  });
});
