// AI mode, per question (PROJECT_CONTEXT §8.3). A pure reducer: no React, timers or I/O.
// The screen speaks / records / calls /ai/interpret and feeds the outcomes in as events.

export const CONFIDENCE_THRESHOLD = 0.7;
export const MAX_ATTEMPTS = 2;

export type AnswerValue = { option_id: string } | { option_ids: string[] } | { text: string };
export type AnswerSource = 'manual' | 'ai' | 'ai_confirmed';

/** Body of POST /api/ai/interpret (§8.2). */
export type InterpretResult = {
  transcript: string;
  value: AnswerValue | null;
  confidence: number;
  needs_clarification: boolean;
  reason: string;
};

export type Heard = { transcript: string; value: AnswerValue | null; confidence: number };

export type AiAnswer = {
  value: AnswerValue;
  source: AnswerSource;
  transcript: string | null;
  confidence: number | null;
  attempts: number;
};

export type AiStatus =
  | 'speaking' // reading the question + options (M07)
  | 'listening' // recording (M08)
  | 'processing' // waiting for /ai/interpret
  | 'captured' // answer saved, screen can auto-advance (M09)
  | 'reask' // speaking "Sorry, could you repeat?" then the question (M10)
  | 'confirm' // surveyor confirms the best guess (M11)
  | 'skipped' // moved on with no answer
  | 'manual'; // AI mode switched off

export type AiState = {
  questionId: number;
  /** Accept at confidence >= threshold (default 0.7; GET /mobile/config can change it). */
  threshold: number;
  status: AiStatus;
  /** Completed attempts (interpreted recordings or errors). The one in progress is attempts + 1. */
  attempts: number;
  transcripts: string[];
  last: Heard | null;
  /** Highest-confidence non-null value so far, pre-filled on the confirm sheet. */
  bestGuess: Heard | null;
  error: string | null;
  answer: AiAnswer | null;
};

export type AiEvent =
  | { type: 'SPEECH_DONE' }
  | { type: 'SKIP_READING' }
  | { type: 'RECORDING_DONE' }
  | { type: 'RESULT'; result: InterpretResult }
  | { type: 'ERROR'; message: string }
  | { type: 'UNDO' }
  | { type: 'ASK_AGAIN' }
  | { type: 'CONFIRM'; value: AnswerValue }
  | { type: 'SKIP_QUESTION' }
  | { type: 'SWITCH_TO_MANUAL' };

export const initialAiState = (questionId: number, threshold = CONFIDENCE_THRESHOLD): AiState => ({
  questionId,
  threshold,
  status: 'speaking',
  attempts: 0,
  transcripts: [],
  last: null,
  bestGuess: null,
  error: null,
  answer: null,
});

// A failed attempt: re-ask until MAX_ATTEMPTS, then hand over to the surveyor.
const failed = (state: AiState, changes: Partial<AiState>): AiState => {
  const attempts = state.attempts + 1;
  return { ...state, ...changes, attempts, status: attempts < MAX_ATTEMPTS ? 'reask' : 'confirm' };
};

export function aiReducer(state: AiState, event: AiEvent): AiState {
  const { status } = state;

  switch (event.type) {
    case 'SWITCH_TO_MANUAL':
      return status === 'manual' ? state : { ...state, status: 'manual' };
    case 'SKIP_QUESTION':
      return status === 'manual' || status === 'skipped' ? state : { ...state, status: 'skipped', answer: null };
    case 'SPEECH_DONE':
    case 'SKIP_READING':
      return status === 'speaking' || status === 'reask' ? { ...state, status: 'listening' } : state;
    case 'RECORDING_DONE':
      return status === 'listening' ? { ...state, status: 'processing' } : state;
    case 'ERROR':
      return status === 'processing' || status === 'listening' ? failed(state, { error: event.message }) : state;
    case 'RESULT': {
      if (status !== 'processing') return state;
      const { transcript, value, confidence } = event.result;
      const heard: Heard = { transcript, value, confidence };
      const seen = { last: heard, transcripts: [...state.transcripts, transcript], error: null };
      if (value !== null && confidence >= state.threshold) {
        const attempts = state.attempts + 1;
        return {
          ...state,
          ...seen,
          attempts,
          status: 'captured',
          answer: { value, source: 'ai', transcript, confidence, attempts },
        };
      }
      const better = value !== null && (!state.bestGuess || confidence > state.bestGuess.confidence);
      return failed(state, { ...seen, bestGuess: better ? heard : state.bestGuess });
    }
    case 'CONFIRM': {
      if (status !== 'confirm') return state;
      const guess = state.bestGuess ?? state.last;
      return {
        ...state,
        status: 'captured',
        answer: {
          value: event.value,
          source: 'ai_confirmed',
          transcript: guess?.transcript ?? null,
          confidence: guess?.confidence ?? null,
          attempts: state.attempts,
        },
      };
    }
    case 'UNDO':
      return status === 'captured' ? initialAiState(state.questionId, state.threshold) : state;
    case 'ASK_AGAIN':
      return status === 'confirm' ? initialAiState(state.questionId, state.threshold) : state;
  }
}
