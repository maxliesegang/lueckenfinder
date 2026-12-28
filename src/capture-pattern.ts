import { RE2JS } from "re2js";

/**
 * Compiled `extract` patterns by source, since one pattern runs once per
 * official record. `null` marks a pattern that does not compile.
 */
const compiledPatterns = new Map<string, RE2JS | null>();

/**
 * `extract` patterns arrive from imported packs and share links, so they are
 * untrusted code of a kind: the built-in RegExp backtracks, and a pattern like
 * `(a+)+$` would freeze the tab with no way to interrupt it. RE2 runs in time
 * linear in the input instead. The price is that lookarounds and
 * backreferences do not exist; such a pattern counts as invalid.
 */
function compilePattern(pattern: string): RE2JS | null {
  const known = compiledPatterns.get(pattern);
  if (known !== undefined) return known;

  let compiled: RE2JS | null = null;
  try {
    compiled = RE2JS.compile(RE2JS.translateRegExp(pattern));
  } catch {
    // Reported by returning null.
  }
  compiledPatterns.set(pattern, compiled);
  return compiled;
}

/** Whether a pattern can be run and has a capture group to extract. */
export function isValidCapturePattern(pattern: string): boolean {
  const compiled = compilePattern(pattern);
  return compiled !== null && compiled.groupCount() > 0;
}

/** The first capture group of the first match, or null when there is none. */
export function captureFirstGroup(pattern: string, value: string): string | null {
  const matcher = compilePattern(pattern)?.matcher(value);
  return matcher?.find() ? (matcher.group(1) ?? null) : null;
}
