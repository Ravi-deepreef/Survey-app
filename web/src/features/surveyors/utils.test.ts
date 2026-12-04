import { generatePassword, initials, timeAgo, validateSurveyor } from './utils'

describe('surveyors utils', () => {
  it('validates name, username format and password length', () => {
    expect(validateSurveyor({ name: '', username: '', password: '' })).toEqual({
      name: 'Enter a name',
      username: 'Enter a username',
      password: 'Use at least 8 characters',
    })
    expect(validateSurveyor({ name: 'A', username: 'x', password: '1234567' })).toHaveProperty('password')
    expect(validateSurveyor({ name: 'A', username: 'Has Space', password: '12345678' })).toHaveProperty('username')
    expect(validateSurveyor({ name: 'A', username: 'deepak.mishra', password: '12345678' })).toEqual({})
  })

  it('accepts Hindi usernames (same rule as the backend)', () => {
    expect(validateSurveyor({ name: 'सुनीता देवी', username: 'सुनीता', password: '12345678' })).toEqual({})
    expect(validateSurveyor({ name: 'A', username: 'सुनीता देवी', password: '12345678' })).toHaveProperty('username')
    expect(validateSurveyor({ name: 'A', username: 'சுனிதா', password: '12345678' })).toHaveProperty('username')
  })

  it('generates passwords, initials and relative times', () => {
    expect(generatePassword()).toMatch(/^[A-Za-z0-9]{12}$/)
    expect(initials('Anita Sharma')).toBe('AS')
    const now = Date.parse('2026-11-30T11:00:00Z')
    expect(timeAgo('2026-11-30T10:48:00Z', now)).toBe('12 min ago')
    expect(timeAgo('2026-11-30T10:00:00Z', now)).toBe('1 h ago')
    expect(timeAgo(null, now)).toBe('Never')
  })
})
