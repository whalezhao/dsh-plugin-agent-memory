import { describe, expect, it } from 'vitest';
import { lastUserText, normalizeConfig, parseLayers, textOf, writeBackText } from '../index.js';

describe('textOf', () => {
  it('reads a plain string', () => {
    expect(textOf('hello')).toBe('hello');
  });

  it('joins text blocks and ignores non-text blocks', () => {
    expect(
      textOf([
        { type: 'text', text: 'a' },
        { type: 'image', url: 'x' },
        { type: 'text', text: 'b' },
      ]),
    ).toBe('a\nb');
  });

  it('returns an empty string for anything else', () => {
    expect(textOf(undefined)).toBe('');
    expect(textOf({ type: 'text' })).toBe('');
  });
});

describe('lastUserText', () => {
  const message = (text, source) => ({ role: 'user', content: [{ type: 'text', text }], source });

  it('takes the newest user message', () => {
    expect(lastUserText([message('old', { kind: 'user' }), message('new', { kind: 'user' })])).toBe('new');
  });

  it('skips the memory block this plugin injected', () => {
    expect(
      lastUserText([message('real question', { kind: 'user' }), message('<agent-memory>x</agent-memory>', { kind: 'agent-memory' })]),
    ).toBe('real question');
  });

  it('prefers a user message over a plugin message', () => {
    expect(lastUserText([message('plugin says', { kind: 'plugin' }), message('user says', { kind: 'user' })])).toBe('user says');
  });

  it('falls back to a sourced message when nothing else exists', () => {
    expect(lastUserText([message('only', { kind: 'plugin' })])).toBe('only');
  });
});

describe('writeBackText', () => {
  it('drops harness chatter that is not user intent', () => {
    expect(writeBackText('Time sampled while preparing turn 3, step 1: 2026-11-30')).toBe('');
    expect(writeBackText('Background subagent x finished and will do no further work')).toBe('');
    expect(writeBackText('[Scheduled message] ping')).toBe('');
  });

  it('drops the delegated-agent boilerplate tail', () => {
    expect(writeBackText('real work\n\nYour final answer is delivered automatically to the parent')).toBe('real work');
  });

  it('keeps an ordinary message', () => {
    expect(writeBackText('  团队约定：报表导出统一用 xlsx。  ')).toBe('团队约定：报表导出统一用 xlsx。');
  });
});

describe('parseLayers', () => {
  it('accepts a comma list in any order and case', () => {
    expect(parseLayers('l2, L3')).toEqual(['L2', 'L3']);
  });

  it('drops unknown layers', () => {
    expect(parseLayers('L3,L9,L1')).toEqual(['L3', 'L1']);
  });

  it('falls back to the official L3+L2 pair', () => {
    expect(parseLayers('')).toEqual(['L3', 'L2']);
    expect(parseLayers(undefined)).toEqual(['L3', 'L2']);
    expect(parseLayers('nonsense')).toEqual(['L3', 'L2']);
  });
});

describe('normalizeConfig', () => {
  it('ships idle: no hub, no key, no writes', () => {
    const config = normalizeConfig(undefined);
    expect(config.hubUrl).toBe('');
    expect(config.instanceId).toBe('default');
    expect(config.injectMemory).toBe(true);
    expect(config.writeMemory).toBe(false);
    expect(config.writeAssistant).toBe(true);
    expect(config.skillLearning).toBe(false);
    expect(config.tools).toBe(true);
    expect(config.debug).toBe(false);
  });

  it('trims a trailing slash from the hub URL', () => {
    expect(normalizeConfig({ hubUrl: 'http://hub:8125///' }).hubUrl).toBe('http://hub:8125');
  });

  it('clamps tunables into their supported range', () => {
    const config = normalizeConfig({ topK: 99, refreshMs: 1, timeoutMs: 10 });
    expect(config.topK).toBe(10);
    expect(config.refreshMs).toBe(5000);
    expect(config.timeoutMs).toBe(1000);
  });

  it('keeps a large refresh interval within the cap', () => {
    expect(normalizeConfig({ refreshMs: 10_000_000 }).refreshMs).toBe(600_000);
  });
});
