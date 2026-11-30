import { describe, expect, it } from 'vitest'
import {
  type WorkspaceSettings,
  changedFields,
  formatThreshold,
  parseThreshold,
  toForm,
  validateSettings,
} from './settings.utils'

const saved: WorkspaceSettings = {
  workspace_name: 'NABARD Field Pilot',
  workspace_region: 'Odisha',
  confidence_threshold: 0.7,
  gemini_model: 'gemini-2.5-flash',
}

describe('formatThreshold', () => {
  it('shows two decimals', () => {
    expect(formatThreshold(0.7)).toBe('0.70')
    expect(formatThreshold(1)).toBe('1.00')
    expect(formatThreshold(0.25)).toBe('0.25')
  })
})

describe('parseThreshold', () => {
  it('parses numbers in text', () => {
    expect(parseThreshold('0.75')).toBe(0.75)
    expect(parseThreshold(' 1 ')).toBe(1)
  })
  it('returns null for blank or non-numeric text', () => {
    expect(parseThreshold('')).toBeNull()
    expect(parseThreshold('abc')).toBeNull()
  })
})

describe('toForm', () => {
  it('turns the API shape into form strings', () => {
    expect(toForm(saved)).toEqual({
      workspace_name: 'NABARD Field Pilot',
      workspace_region: 'Odisha',
      confidence_threshold: '0.7',
      gemini_model: 'gemini-2.5-flash',
    })
  })
})

describe('validateSettings', () => {
  it('accepts a valid form', () => {
    expect(validateSettings(toForm(saved))).toEqual({})
  })
  it('requires non-empty text fields', () => {
    const errors = validateSettings({
      ...toForm(saved),
      workspace_name: '  ',
      workspace_region: '',
      gemini_model: ' ',
    })
    expect(errors).toEqual({
      workspace_name: 'Workspace name is required',
      workspace_region: 'Region is required',
      gemini_model: 'Gemini model is required',
    })
  })
  it('limits text length to 120', () => {
    expect(
      validateSettings({ ...toForm(saved), workspace_name: 'x'.repeat(121) }).workspace_name,
    ).toBe('Must be at most 120 characters')
  })
  it.each(['-0.1', '1.01', 'abc', ''])('rejects threshold "%s"', (v) => {
    expect(
      validateSettings({ ...toForm(saved), confidence_threshold: v }).confidence_threshold,
    ).toBe('Enter a number between 0 and 1')
  })
  it.each(['0', '1', '0.55'])('accepts threshold %s', (v) => {
    expect(validateSettings({ ...toForm(saved), confidence_threshold: v })).toEqual({})
  })
})

describe('changedFields', () => {
  it('is empty when nothing changed', () => {
    expect(changedFields(saved, toForm(saved))).toEqual({})
  })
  it('returns only changed, trimmed values', () => {
    expect(
      changedFields(saved, {
        ...toForm(saved),
        workspace_name: '  Pilot B ',
        confidence_threshold: '0.75',
      }),
    ).toEqual({ workspace_name: 'Pilot B', confidence_threshold: 0.75 })
  })
  it('ignores whitespace-only edits and equal numbers', () => {
    expect(
      changedFields(saved, {
        ...toForm(saved),
        workspace_region: 'Odisha ',
        confidence_threshold: '0.70',
      }),
    ).toEqual({})
  })
})
