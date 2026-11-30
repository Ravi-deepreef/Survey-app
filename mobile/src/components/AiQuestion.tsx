import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '../api/client';
import {
  aiReducer,
  initialAiState,
  type AiAnswer,
  type AnswerValue,
  type InterpretResult,
} from '../logic/aiMachine';
import { answerLabel, selectedIds } from '../logic/visibility';
import type { Question } from '../survey/store';
import { fonts, fontSizes, radius, spacing, type Colors, useColors } from '../theme';
import { useUi } from './ui';
import { File } from 'expo-file-system';

const RECORD_LIMIT_MS = 8000; // spec §8.1: tap-to-stop or ~8 s timeout
const ADVANCE_AFTER_MS = 1200; // spec §8.3: auto-advance after ~1 s

type Props = {
  question: Question;
  threshold?: number;
  onSave: (answer: AiAnswer) => void;
  onClear: () => void;
  /** Move to the next question. `force` skips the required check (Skip question). */
  onAdvance: (force?: boolean) => void;
  onManual: () => void;
};

const spoken = (q: Question) => `${q.text} Options: ${q.options.map((o) => o.label).join(', ')}.`;

/** M07 speaking · M08 listening · M09 captured · M10 re-ask · M11 surveyor confirm. */
export function AiQuestion({ question: q, threshold, onSave, onClear, onAdvance, onManual }: Props) {
  const colors = useColors();
  const ui = useUi();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [state, dispatch] = useReducer(aiReducer, q.id, (id) => initialAiState(id, threshold));
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopping = useRef(false);
  const savedFor = useRef<AiAnswer | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [picked, setPicked] = useState<AnswerValue | null>(null);

  // SPEAKING / RE-ASK: read the question + options aloud.
  useEffect(() => {
    if (state.status !== 'speaking' && state.status !== 'reask') return;
    const intro = state.status === 'reask' ? 'Sorry, could you repeat? ' : '';
    Speech.speak(intro + spoken(q), { language: 'en-IN', onDone: () => dispatch({ type: 'SPEECH_DONE' }) });
    return () => {
      Speech.stop();
    };
  }, [state.status, state.attempts, q]);

  // LISTENING: record until Stop or the time limit.
  useEffect(() => {
    if (state.status !== 'listening') return;
    let cancelled = false;
    stopping.current = false;
    setSeconds(0);
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    (async () => {
      try {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) throw new Error('Microphone permission is needed for AI mode');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        if (cancelled) return;
        recorder.record();
        stopTimer.current = setTimeout(() => stop(), RECORD_LIMIT_MS);
      } catch (e) {
        if (!cancelled) dispatch({ type: 'ERROR', message: (e as Error).message });
      }
    })();
    return () => {
      cancelled = true;
      clearInterval(tick);
      if (stopTimer.current) clearTimeout(stopTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, state.attempts]);

  // CAPTURED: save once, say "Got it", then move on.
  useEffect(() => {
    if (state.status !== 'captured' || !state.answer || savedFor.current === state.answer) return;
    savedFor.current = state.answer;
    onSave(state.answer);
    Speech.speak(`Got it: ${answerLabel(q, state.answer.value)}`, { language: 'en-IN' });
    advanceTimer.current = setTimeout(() => onAdvance(), ADVANCE_AFTER_MS);
    return () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    };
  }, [state.status, state.answer, q, onSave, onAdvance]);

  // SKIPPED: move on without an answer.
  useEffect(() => {
    if (state.status === 'skipped') onAdvance(true);
    if (state.status === 'manual') onManual();
  }, [state.status, onAdvance, onManual]);

  // CONFIRM: pre-fill the AI's best guess.
  useEffect(() => {
    if (state.status === 'confirm') setPicked(state.bestGuess?.value ?? null);
  }, [state.status, state.bestGuess]);

  async function stop() {
    if (stopping.current) return;
    stopping.current = true;
    if (stopTimer.current) clearTimeout(stopTimer.current);
    try {
      await recorder.stop();
    } catch {
      // recorder already stopped
    }
    dispatch({ type: 'RECORDING_DONE' });
    const form = new FormData();
    // Expo's fetch only accepts string / Blob / objects with bytes() as FormData parts.
    // The old React Native {uri, name, type} object throws "Unsupported FormDataPart
    // implementation" on the device, so wrap the recording in an expo-file-system File.
    // (two-arg append: the File carries its own name and type; Node's FormData in tests
    // rejects a filename argument for non-Blob values.)
    form.append('audio', new File(recorder.uri ?? '') as unknown as Blob);
    form.append('question_id', String(q.id));
    try {
      const result = await api<InterpretResult>('/ai/interpret', { method: 'POST', body: form });
      dispatch({ type: 'RESULT', result });
    } catch (e) {
      dispatch({ type: 'ERROR', message: (e as Error).message });
    }
  }

  const undo = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    savedFor.current = null;
    onClear();
    dispatch({ type: 'UNDO' });
  };

  const pick = (optionId: string) => {
    if (q.type === 'single_choice') return setPicked({ option_id: optionId });
    const cur = selectedIds(picked ?? undefined);
    const next = cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId];
    setPicked(next.length ? { option_ids: next } : null);
  };

  const labels = q.options.map((o) => o.label);
  const hint = q.type === 'single_choice' ? `Say ${labels.join(' or ')}` : 'Say one or more options';

  if (state.status === 'confirm') {
    const chosen = selectedIds(picked ?? undefined);
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}>
          <View>
            <Text accessibilityRole="header" style={styles.title}>
              Please confirm the answer
            </Text>
            <Text style={styles.muted}>The respondent’s answer was unclear after {state.attempts} attempts.</Text>
          </View>
          <View style={[styles.box, { backgroundColor: colors.surfaceMuted }]}>
            <Text style={styles.qText}>{q.text}</Text>
          </View>
          <View style={[styles.box, { gap: spacing.md }]}>
            {state.transcripts.map((t, i) => (
              <View key={i}>
                <Text style={styles.small}>Attempt {i + 1}</Text>
                <Text style={styles.body}>{t ? `“${t}”` : '(nothing heard)'}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.small}>AI best guess · tap to change</Text>
          {q.options.map((o) => {
            const on = chosen.includes(o.id);
            const isGuess = selectedIds(state.bestGuess?.value ?? undefined).includes(o.id);
            return (
              <Pressable
                key={o.id}
                accessibilityRole={q.type === 'single_choice' ? 'radio' : 'checkbox'}
                accessibilityLabel={o.label}
                accessibilityState={{ checked: on }}
                onPress={() => pick(o.id)}
                style={[styles.option, on && styles.optionOn]}
              >
                <Text style={styles.optionText}>{o.label}</Text>
                {isGuess && state.bestGuess && (
                  <Text style={styles.guess}>AI · {Math.round(state.bestGuess.confidence * 100)}%</Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask again"
            onPress={() => dispatch({ type: 'ASK_AGAIN' })}
            style={ui.secondaryBtn}
          >
            <Text style={ui.secondaryText}>Ask again</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Confirm & Next"
            accessibilityState={{ disabled: !picked }}
            disabled={!picked}
            onPress={() => picked && dispatch({ type: 'CONFIRM', value: picked })}
            style={[ui.primaryBtn, !picked && { opacity: 0.5 }]}
          >
            <Text style={ui.primaryText}>Confirm & Next</Text>
          </Pressable>
        </View>
        <Text style={[styles.small, { textAlign: 'center', paddingBottom: spacing.md }]}>
          Marked as AI-confirmed in results
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg, alignItems: 'stretch' }}>
        <Text style={styles.qText}>{q.text}</Text>

        {(state.status === 'speaking' || state.status === 'reask') && (
          <View style={styles.center}>
            {state.status === 'reask' ? (
              <>
                <Text style={styles.title}>Sorry, could you repeat?</Text>
                <Text style={styles.muted}>
                  Attempt {state.attempts + 1} of 2
                </Text>
                {state.error && <Text style={styles.warn}>{state.error}</Text>}
              </>
            ) : (
              <View style={ui.chip}>
                <Text style={ui.chipText}>AI is reading the question</Text>
              </View>
            )}
            <Text style={styles.muted}>{labels.join(' · ')}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip reading"
              onPress={() => dispatch({ type: 'SKIP_READING' })}
              style={styles.link}
            >
              <Text style={styles.linkText}>Skip reading</Text>
            </Pressable>
          </View>
        )}

        {state.status === 'listening' && (
          <View style={styles.center}>
            <View style={styles.mic}>
              <Text style={styles.micIcon}>🎙</Text>
            </View>
            <Text style={styles.title}>Listening… speak your answer</Text>
            <Text style={styles.muted}>{hint}</Text>
            <View style={{ flexDirection: 'row', gap: spacing.md, alignSelf: 'stretch' }}>
              <View style={styles.timer}>
                <Text style={styles.body}>0:{String(seconds).padStart(2, '0')}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Stop" onPress={() => stop()} style={styles.stop}>
                <Text style={ui.primaryText}>■ Stop</Text>
              </Pressable>
            </View>
          </View>
        )}

        {state.status === 'processing' && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.ai} />
            <Text style={styles.muted}>Understanding the answer…</Text>
          </View>
        )}

        {state.status === 'captured' && state.answer && (
          <View style={styles.center}>
            <Text style={styles.got}>Got it: {answerLabel(q, state.answer.value)}</Text>
            {state.answer.transcript && <Text style={styles.muted}>“{state.answer.transcript}”</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel="Undo" onPress={undo} style={styles.link}>
              <Text style={styles.linkText}>Undo</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch to manual"
          onPress={() => dispatch({ type: 'SWITCH_TO_MANUAL' })}
          style={ui.secondaryBtn}
        >
          <Text style={ui.secondaryText}>Switch to manual</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip question"
          onPress={() => dispatch({ type: 'SKIP_QUESTION' })}
          style={ui.secondaryBtn}
        >
          <Text style={ui.secondaryText}>Skip question</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.xl, color: colors.text, textAlign: 'center' },
  qText: { fontFamily: fonts.bold, fontSize: fontSizes.xxl, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.textTertiary, textAlign: 'center' },
  small: { fontFamily: fonts.medium, fontSize: fontSizes.sm, color: colors.muted },
  body: { fontFamily: fonts.medium, fontSize: fontSizes.base, color: colors.text },
  warn: { fontFamily: fonts.medium, fontSize: fontSizes.md, color: colors.warning, textAlign: 'center' },
  got: { fontFamily: fonts.bold, fontSize: fontSizes.xl, color: colors.success },
  box: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  mic: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.ai,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 18,
    borderColor: colors.aiTint,
  },
  micIcon: { fontSize: 48 },
  timer: { borderRadius: radius.button, backgroundColor: colors.surfaceMuted, paddingHorizontal: spacing.xl, justifyContent: 'center' },
  stop: { flex: 1, height: 56, borderRadius: radius.button, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  link: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  linkText: { fontFamily: fonts.semibold, fontSize: fontSizes.base, color: colors.primary },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  optionText: { flex: 1, fontFamily: fonts.medium, fontSize: fontSizes.lg, color: colors.text },
  guess: { fontFamily: fonts.semibold, fontSize: fontSizes.sm, color: colors.ai },
  footer: { flexDirection: 'row', gap: spacing.md, padding: spacing.xl, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
});
