import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AiQuestion } from '../src/components/AiQuestion';
import { RecTimer } from '../src/components/ai/Live';
import { sampleQuestions } from '../test-utils/questions';

// expo-speech / expo-audio come from test-utils/jestSetup.ts.
jest.mock('expo-file-system', () => ({ File: class {} }));
jest.mock('../src/api/client', () => ({ api: jest.fn() }));
const { api } = jest.requireMock('../src/api/client') as { api: jest.Mock };

const result = (option_id: string | null, confidence: number, transcript: string) => ({
  transcript,
  value: option_id ? { option_id } : null,
  confidence,
  needs_clarification: option_id === null,
  reason: 'test',
});

beforeEach(() => api.mockReset());

/** Skip reading → Stop → (mocked) /ai/interpret. */
async function answer() {
  await fireEvent.press(screen.getByRole('button', { name: 'Skip reading' }));
  await screen.findByText('Listening… speak your answer');
  await fireEvent.press(screen.getByRole('button', { name: 'Stop' }));
}

const noop = () => {};
const renderAi = (index = 0) =>
  render(
    <AiQuestion question={sampleQuestions[index]} onSave={noop} onClear={noop} onAdvance={noop} onManual={noop} />,
  );

describe('RecTimer (M08 footer)', () => {
  afterEach(() => jest.useRealTimers());

  it('ticks every second from when recording started', async () => {
    jest.useFakeTimers();
    const start = Date.now();
    await render(<RecTimer startedAt={start} stoppedAt={null} />);
    expect(screen.getByText('0:00')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(1000));
    expect(screen.getByText('0:01')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(3000));
    expect(screen.getByText('0:04')).toBeOnTheScreen();
    expect(screen.getByRole('timer', { name: 'Recording time 4 seconds' })).toBeOnTheScreen();
  });

  it('freezes when recording stops and shows 0:00 before it starts', async () => {
    jest.useFakeTimers();
    const start = Date.now();
    const { rerender } = await render(<RecTimer startedAt={null} stoppedAt={null} />);
    expect(screen.getByText('0:00')).toBeOnTheScreen();
    await rerender(<RecTimer startedAt={start} stoppedAt={start + 2500} />);
    await act(async () => jest.advanceTimersByTime(5000));
    expect(screen.getByText('0:02')).toBeOnTheScreen();
  });
});

describe('AiQuestion screens', () => {
  it('M07: speaking chip, question number, caption and muted options', async () => {
    await renderAi();
    expect(screen.getByText('AI is speaking')).toBeOnTheScreen();
    expect(screen.getByText('Question 1')).toBeOnTheScreen();
    expect(screen.getByText(/^Reading question…/)).toBeOnTheScreen();
    expect(screen.getByText('Read aloud next')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Switch to manual' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Skip reading' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Skip question' })).toBeOnTheScreen();
  });

  it('M08: listening shows the hint and Stop, with no transcript box', async () => {
    await renderAi();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip reading' }));
    expect(await screen.findByText('Listening… speak your answer')).toBeOnTheScreen();
    expect(screen.getByText('AI is listening')).toBeOnTheScreen();
    expect(screen.getByLabelText('Say Yes or No')).toBeOnTheScreen();
    expect(screen.queryByText('Your words appear here after you stop')).toBeNull();
    expect(screen.queryByText('Live transcript')).toBeNull();
    expect(screen.getByRole('timer')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeOnTheScreen();
  });

  it('M08: multi choice asks for one or more options', async () => {
    await renderAi(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip reading' }));
    expect(await screen.findByText('Say one or more options')).toBeOnTheScreen();
  });

  it('M09: captured card, highlighted answer with confidence, Undo and Change', async () => {
    api.mockResolvedValueOnce(result('q1_no', 0.94, 'nahi'));
    await renderAi();
    await answer();
    expect(await screen.findByText('Got it: No')).toBeOnTheScreen();
    expect(screen.getByText('“nahi”')).toBeOnTheScreen();
    expect(screen.getByText(/^Heard from respondent/)).toBeOnTheScreen();
    expect(screen.getByText('94% confidence')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();
    expect(screen.getByText(/^Next question in \ds$/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change' })).toBeOnTheScreen();
  });

  it('M10 → M11: re-ask banner with what was heard, then the confirm sheet with a Low pill', async () => {
    api.mockResolvedValueOnce(result('q1_yes', 0.4, 'shayad haan')).mockResolvedValueOnce(result(null, 0.2, 'pata nahi'));
    await renderAi();
    await answer();
    expect(await screen.findByText('Sorry, I didn’t catch that. Asking again (attempt 2 of 2)')).toBeOnTheScreen();
    expect(screen.getByText('Heard: “shayad haan”')).toBeOnTheScreen();
    expect(screen.getByText('Re-reading question…')).toBeOnTheScreen();
    await answer();
    expect(await screen.findByText('Please confirm the answer')).toBeOnTheScreen();
    expect(screen.getByText('The respondent’s answer was unclear after 2 attempts.')).toBeOnTheScreen();
    expect(screen.getByText('Attempt 1')).toBeOnTheScreen();
    expect(screen.getByText('Attempt 2')).toBeOnTheScreen();
    expect(screen.getByText('Low · 40%')).toBeOnTheScreen();
    expect(screen.getByText('AI-confirmed')).toBeOnTheScreen();
  });
});
