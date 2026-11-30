import {
  aiReducer,
  AiEvent,
  AiState,
  CONFIDENCE_THRESHOLD,
  initialAiState,
  InterpretResult,
  MAX_ATTEMPTS,
} from '../src/logic/aiMachine';

const YES = { option_id: 'o1' };
const NO = { option_id: 'o2' };

const result = (
  confidence: number,
  value: InterpretResult['value'] = YES,
  transcript = 'heard',
): InterpretResult => ({
  transcript,
  value,
  confidence,
  needs_clarification: value === null,
  reason: 'test',
});

const run = (state: AiState, ...events: AiEvent[]) => events.reduce(aiReducer, state);

// Speak, listen, record, then get an interpret result: one full attempt.
const attempt = (state: AiState, r: InterpretResult) =>
  run(state, { type: 'SPEECH_DONE' }, { type: 'RECORDING_DONE' }, { type: 'RESULT', result: r });

describe('aiMachine', () => {
  test('constants follow the spec', () => {
    expect(CONFIDENCE_THRESHOLD).toBe(0.7);
    expect(MAX_ATTEMPTS).toBe(2);
  });

  test('starts by speaking the question with no attempts', () => {
    expect(initialAiState(7)).toMatchObject({
      questionId: 7,
      status: 'speaking',
      attempts: 0,
      answer: null,
      transcripts: [],
    });
  });

  test('speaking -> listening -> processing', () => {
    let s = run(initialAiState(1), { type: 'SPEECH_DONE' });
    expect(s.status).toBe('listening');
    s = aiReducer(s, { type: 'RECORDING_DONE' });
    expect(s.status).toBe('processing');
  });

  test('skip reading goes straight to listening', () => {
    expect(aiReducer(initialAiState(1), { type: 'SKIP_READING' }).status).toBe('listening');
  });

  test('accepts at confidence >= 0.7 with a valid value', () => {
    const s = attempt(initialAiState(1), result(0.7, YES, 'haan'));
    expect(s.status).toBe('captured');
    expect(s.attempts).toBe(1);
    expect(s.answer).toEqual({ value: YES, source: 'ai', transcript: 'haan', confidence: 0.7, attempts: 1 });
    expect(s.last).toEqual({ transcript: 'haan', value: YES, confidence: 0.7 });
  });

  test('does not accept a high confidence with a null value', () => {
    const s = attempt(initialAiState(1), result(0.95, null));
    expect(s.status).toBe('reask');
    expect(s.answer).toBeNull();
  });

  test('re-asks once on low confidence, then can accept on attempt 2', () => {
    let s = attempt(initialAiState(1), result(0.4, YES, 'umm'));
    expect(s.status).toBe('reask');
    expect(s.attempts).toBe(1);
    expect(s.answer).toBeNull();
    expect(s.last?.transcript).toBe('umm');

    // the re-ask is spoken, then we listen again (skip reading works too)
    expect(aiReducer(s, { type: 'SKIP_READING' }).status).toBe('listening');
    s = attempt(s, result(0.9, NO, 'nahi'));
    expect(s.status).toBe('captured');
    expect(s.answer).toEqual({ value: NO, source: 'ai', transcript: 'nahi', confidence: 0.9, attempts: 2 });
  });

  test('asks the surveyor to confirm after 2 low attempts, with the best guess', () => {
    let s = attempt(initialAiState(1), result(0.48, YES, 'first'));
    s = attempt(s, result(0.3, NO, 'second'));
    expect(s.status).toBe('confirm');
    expect(s.attempts).toBe(MAX_ATTEMPTS);
    expect(s.transcripts).toEqual(['first', 'second']);
    expect(s.bestGuess).toEqual({ transcript: 'first', value: YES, confidence: 0.48 });
    expect(s.answer).toBeNull();

    s = aiReducer(s, { type: 'CONFIRM', value: NO });
    expect(s.status).toBe('captured');
    expect(s.answer).toEqual({
      value: NO,
      source: 'ai_confirmed',
      transcript: 'first',
      confidence: 0.48,
      attempts: 2,
    });
  });

  test('an error counts as a failed attempt', () => {
    let s = run(
      initialAiState(1),
      { type: 'SPEECH_DONE' },
      { type: 'RECORDING_DONE' },
      { type: 'ERROR', message: 'offline' },
    );
    expect(s.status).toBe('reask');
    expect(s.attempts).toBe(1);
    expect(s.error).toBe('offline');
    s = run(s, { type: 'SKIP_READING' }, { type: 'RECORDING_DONE' }, { type: 'ERROR', message: 'offline' });
    expect(s.status).toBe('confirm');
    expect(s.bestGuess).toBeNull();
  });

  test('undo clears the captured answer and re-asks from scratch', () => {
    const captured = attempt(initialAiState(1), result(0.9));
    expect(aiReducer(captured, { type: 'UNDO' })).toEqual(initialAiState(1));
  });

  test('ask again resets attempts to 0 and re-asks', () => {
    let s = attempt(initialAiState(1), result(0.2));
    s = attempt(s, result(0.2));
    expect(s.status).toBe('confirm');
    expect(aiReducer(s, { type: 'ASK_AGAIN' })).toEqual(initialAiState(1));
  });

  test('skip question moves on without an answer', () => {
    const s = aiReducer(initialAiState(1), { type: 'SKIP_QUESTION' });
    expect(s.status).toBe('skipped');
    expect(s.answer).toBeNull();
  });

  test('switch to manual turns AI off from any state', () => {
    const listening = aiReducer(initialAiState(1), { type: 'SPEECH_DONE' });
    expect(aiReducer(listening, { type: 'SWITCH_TO_MANUAL' }).status).toBe('manual');
    const confirm = attempt(attempt(initialAiState(1), result(0.1)), result(0.1));
    expect(aiReducer(confirm, { type: 'SWITCH_TO_MANUAL' }).status).toBe('manual');
  });

  test('ignores events that do not fit the current state', () => {
    const s = initialAiState(1);
    expect(aiReducer(s, { type: 'RESULT', result: result(0.9) })).toBe(s);
    expect(aiReducer(s, { type: 'CONFIRM', value: YES })).toBe(s);
    expect(aiReducer(s, { type: 'UNDO' })).toBe(s);
    const manual = aiReducer(s, { type: 'SWITCH_TO_MANUAL' });
    expect(aiReducer(manual, { type: 'SPEECH_DONE' })).toBe(manual);
  });
});

describe('configurable threshold (X5-Mobile)', () => {
  it('uses the threshold from /mobile/config', () => {
    const { aiReducer: reduce, initialAiState: init } = jest.requireActual('../src/logic/aiMachine');
    let s = init(1, 0.9);
    s = reduce(s, { type: 'SKIP_READING' });
    s = reduce(s, { type: 'RECORDING_DONE' });
    s = reduce(s, {
      type: 'RESULT',
      result: { transcript: 'haan', value: { option_id: 'y' }, confidence: 0.8, needs_clarification: false, reason: '' },
    });
    expect(s.status).toBe('reask');
    // and it survives a reset
    expect(reduce({ ...s, status: 'confirm' }, { type: 'ASK_AGAIN' }).threshold).toBe(0.9);
  });

  it('defaults to 0.7', () => {
    const { initialAiState: init } = jest.requireActual('../src/logic/aiMachine');
    expect(init(1).threshold).toBe(0.7);
  });
});
