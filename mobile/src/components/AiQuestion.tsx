import { Feather } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '../api/client';
import {
  aiReducer,
  initialAiState,
  MAX_ATTEMPTS,
  type AiAnswer,
  type AnswerValue,
  type InterpretResult,
} from '../logic/aiMachine';
import { answerLabel, selectedIds } from '../logic/visibility';
import type { Question } from '../survey/store';
import { fonts, type Colors, useColors } from '../theme';
import { AiChip } from './ai/AiBadge';
import { AiGradient, Sparkle } from './ai/AiGradient';
import { MutedOptions, PickOptions, ResultOptions } from './ai/AiOptions';
import { useAiColors, type AiColors } from './ai/aiTheme';
import { confidenceLabel, estimateSpeechMs, formatClock, sayHint, SPEECH_CHARS_PER_SECOND } from './ai/aiUi';
import { BottomSheet } from './ai/BottomSheet';
import { Countdown, useSecondsLeft } from './ai/Countdown';
import { ListeningOrb, RecTimer, useElapsed } from './ai/Live';
import { FadeIn, Pop, usePulse } from './ai/Motion';
import { SoundWave, SpeakingVisual } from './ai/SoundWave';
import { File } from 'expo-file-system';

const RECORD_LIMIT_MS = 8000; // spec §8.1: tap-to-stop or ~8 s timeout
const ADVANCE_AFTER_MS = 1200; // spec §8.3: auto-advance after ~1 s
// Metering drives the mic orb with the live input level (ignored where unsupported).
const RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };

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
  const ai = useAiColors();
  const s = useMemo(() => makeStyles(colors, ai), [colors, ai]);
  const [state, dispatch] = useReducer(aiReducer, q.id, (id) => initialAiState(id, threshold));
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopping = useRef(false);
  const savedFor = useRef<AiAnswer | null>(null);
  const [picked, setPicked] = useState<AnswerValue | null>(null);
  // Wall-clock marks for the speech caption and the recording timer.
  const [speechStartedAt, setSpeechStartedAt] = useState<number | null>(null);
  const [recStartedAt, setRecStartedAt] = useState<number | null>(null);
  const [recStoppedAt, setRecStoppedAt] = useState<number | null>(null);

  // SPEAKING / RE-ASK: read the question + options aloud.
  useEffect(() => {
    if (state.status !== 'speaking' && state.status !== 'reask') return;
    const intro = state.status === 'reask' ? 'Sorry, could you repeat? ' : '';
    setSpeechStartedAt(Date.now());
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
    setRecStartedAt(null);
    setRecStoppedAt(null);
    (async () => {
      try {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) throw new Error('Microphone permission is needed for AI mode');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        if (cancelled) return;
        recorder.record();
        // The footer timer counts from here (wall clock, so it ticks even if the
        // recorder's own status never updates).
        setRecStartedAt(Date.now());
        stopTimer.current = setTimeout(() => stop(), RECORD_LIMIT_MS);
      } catch (e) {
        if (!cancelled) dispatch({ type: 'ERROR', message: (e as Error).message });
      }
    })();
    return () => {
      cancelled = true;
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
    setRecStoppedAt(Date.now());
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

  const toManual = () => dispatch({ type: 'SWITCH_TO_MANUAL' });
  const skipReading = () => dispatch({ type: 'SKIP_READING' });
  const labels = q.options.map((o) => o.label);
  const qLabel = `Question ${q.position}`;
  const recordedMs = recStartedAt !== null && recStoppedAt !== null ? recStoppedAt - recStartedAt : null;

  const skipQuestion = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Skip question"
      hitSlop={8}
      onPress={() => dispatch({ type: 'SKIP_QUESTION' })}
      style={s.skipQ}
    >
      <Text style={s.skipQText}>Skip question</Text>
    </Pressable>
  );

  const body = (() => {
    // ---------- M11 · surveyor confirmation ----------
    if (state.status === 'confirm') {
      const chosen = selectedIds(picked ?? undefined);
      const guess = state.bestGuess;
      const conf = guess
        ? { label: confidenceLabel(guess.confidence, state.threshold), low: guess.confidence < state.threshold }
        : null;
      return (
        <View style={s.root}>
          {/* The question, dimmed behind the sheet */}
          <View style={s.content} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={s.card}>
              <Text style={s.qLabel}>{qLabel}</Text>
              <Text style={[s.qBig, { marginTop: 12 }]} numberOfLines={3}>
                {q.text}
              </Text>
            </View>
            <View style={{ gap: 8, marginTop: 12 }}>
              {q.options.map((o) => (
                <View key={o.id} style={s.ghostOption} />
              ))}
            </View>
          </View>

          <BottomSheet accessibilityLabel="Please confirm the answer" onRequestClose={toManual}>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20 }} bounces={false}>
              <View style={s.sheetHead}>
                <View style={s.warnSquare}>
                  <Feather name="alert-triangle" size={20} color={ai.amberIcon} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text accessibilityRole="header" style={s.sheetTitle}>
                    Please confirm the answer
                  </Text>
                  <Text style={s.sheetSub}>
                    The respondent’s answer was unclear after {state.attempts} attempt{state.attempts === 1 ? '' : 's'}.
                  </Text>
                </View>
              </View>

              <View style={s.qBox}>
                <Text style={s.qLabel}>{qLabel}</Text>
                <Text style={s.qBoxText}>{q.text}</Text>
              </View>

              <View style={s.attempts}>
                {state.transcripts.map((t, i) => (
                  <View key={i} style={[s.attempt, i < state.transcripts.length - 1 && s.attemptDivider]}>
                    <View style={s.attemptHead}>
                      <Feather name="mic" size={13} color={colors.muted} />
                      <Text style={s.attemptLabel}>Attempt {i + 1}</Text>
                    </View>
                    <Text style={s.attemptText}>{t ? `“${t}”` : '(nothing heard)'}</Text>
                  </View>
                ))}
                {state.transcripts.length === 0 && (
                  <View style={s.attempt}>
                    <Text style={s.attemptText}>{state.error ?? '(nothing heard)'}</Text>
                  </View>
                )}
              </View>

              <View style={[s.rowBetween, { marginTop: 16 }]}>
                <Text style={s.guessLabel}>AI best guess</Text>
                <Text style={s.tapHint}>Tap to change</Text>
              </View>
              <View style={{ marginTop: 8 }}>
                <PickOptions
                  question={q}
                  chosen={chosen}
                  guess={selectedIds(guess?.value ?? undefined)}
                  confidence={conf}
                  onPick={pick}
                />
              </View>

              <View style={s.sheetActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ask again"
                  onPress={() => dispatch({ type: 'ASK_AGAIN' })}
                  style={[s.secondaryBtn, { flex: 1 }]}
                >
                  <Feather name="refresh-cw" size={18} color={colors.text} />
                  <Text style={s.secondaryText}>Ask again</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Confirm & Next"
                  accessibilityState={{ disabled: !picked }}
                  disabled={!picked}
                  onPress={() => picked && dispatch({ type: 'CONFIRM', value: picked })}
                  style={[s.primaryBtn, { flex: 1.4 }, !picked && { opacity: 0.5 }]}
                >
                  <Text style={s.primaryText}>Confirm & Next</Text>
                  <Feather name="chevron-right" size={20} color={colors.onPrimary} />
                </Pressable>
              </View>
              <View style={s.markedRow}>
                <Text style={s.markedText}>Marked as</Text>
                <View style={s.markedTag}>
                  <Feather name="check" size={12} color={ai.amberText} />
                  <Text style={s.markedTagText}>AI-confirmed</Text>
                </View>
                <Text style={s.markedText}>in results</Text>
              </View>
            </ScrollView>
          </BottomSheet>
        </View>
      );
    }

    // ---------- M09 · captured ----------
    if (state.status === 'captured' && state.answer) {
      const a = state.answer;
      const conf =
        a.confidence !== null
          ? { label: confidenceLabel(a.confidence, state.threshold), low: a.confidence < state.threshold }
          : null;
      return (
        <View style={s.root}>
          <ScrollView contentContainerStyle={s.content}>
            <FadeIn>
              <View accessibilityRole="summary" style={s.gotCard}>
                <CapturedIcon ai={ai} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.gotTitle}>
                    Got it: <Text style={{ color: ai.greenText }}>{answerLabel(q, a.value)}</Text>
                  </Text>
                  {a.transcript ? <Text style={s.gotQuote}>“{a.transcript}”</Text> : null}
                  <Text style={s.gotMeta}>
                    {a.source === 'ai_confirmed'
                      ? 'Confirmed by surveyor'
                      : `Heard from respondent${recordedMs !== null ? ` · ${formatClock(recordedMs)}` : ''}`}
                  </Text>
                </View>
              </View>
            </FadeIn>
            <Text style={[s.qLabel, { marginTop: 24 }]}>{qLabel}</Text>
            <Text style={s.qMid}>{q.text}</Text>
            <View style={{ marginTop: 20 }}>
              <ResultOptions question={q} chosen={selectedIds(a.value)} confidence={conf} />
            </View>
          </ScrollView>

          <View style={s.footerCol}>
            <NextCard s={s} />
            <View style={s.row2}>
              <Pressable accessibilityRole="button" accessibilityLabel="Undo" onPress={undo} style={s.ghostBtn}>
                <Feather name="rotate-ccw" size={18} color={colors.textSecondary} />
                <Text style={[s.ghostText, { color: colors.textSecondary }]}>Undo</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Change" onPress={toManual} style={s.ghostBtn}>
                <Feather name="edit-2" size={18} color={colors.primary} />
                <Text style={[s.ghostText, { color: colors.primary }]}>Change</Text>
              </Pressable>
            </View>
          </View>
        </View>
      );
    }

    // ---------- M10 · re-ask ----------
    if (state.status === 'reask') {
      const heard = state.last?.transcript;
      return (
        <View style={s.root}>
          <ScrollView contentContainerStyle={s.content}>
            <FadeIn from={-24} duration={250}>
              <View accessibilityRole="alert" style={s.banner}>
                <View style={s.bannerIcon}>
                  <Feather name="alert-triangle" size={16} color={ai.amberIcon} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.bannerTitle}>
                    Sorry, I didn’t catch that. Asking again (attempt {state.attempts + 1} of {MAX_ATTEMPTS})
                  </Text>
                  {state.error ? (
                    <Text style={s.bannerText}>{state.error}</Text>
                  ) : heard ? (
                    <Text style={s.bannerText}>
                      Heard: <Text style={{ fontFamily: fonts.medium }}>“{heard}”</Text>
                    </Text>
                  ) : null}
                </View>
              </View>
            </FadeIn>

            <FadeIn delay={60}>
              <View style={[s.card, { marginTop: 12 }]}>
                <View style={s.rowBetween}>
                  <Text style={s.qLabel}>{qLabel}</Text>
                  <AiChip label="Re-asking" icon="refresh-cw" small />
                </View>
                <Text accessibilityRole="header" style={[s.qBig, { marginTop: 12 }]}>
                  {q.text}
                </Text>
              </View>
            </FadeIn>

            <View style={s.reRow} accessibilityLiveRegion="polite">
              <RingIcon ai={ai} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.reTitle}>Re-reading question…</Text>
                <Text style={s.reSub}>Listening starts right after</Text>
              </View>
              <SoundWave size="mini" />
            </View>

            <View style={[s.rowBetween, { marginTop: 20, marginBottom: 8 }]}>
              <Text style={s.optionsHint}>Options read aloud · tap to answer manually</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Tap options to answer manually" onPress={toManual}>
              <MutedOptions options={q.options} dashed={false} />
            </Pressable>
            <View style={{ alignItems: 'flex-end', marginTop: 8 }}>{skipQuestion}</View>
          </ScrollView>

          <View style={s.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Answer manually"
              onPress={toManual}
              style={[s.secondaryBtn, { flex: 1 }]}
            >
              <Feather name="edit-3" size={18} color={colors.text} />
              <Text style={s.secondaryText}>Answer manually</Text>
            </Pressable>
            <SkipReading s={s} ai={ai} onPress={skipReading} />
          </View>
        </View>
      );
    }

    // ---------- M08 · listening / processing ----------
    if (state.status === 'listening' || state.status === 'processing') {
      const processing = state.status === 'processing';
      const heard = state.last?.transcript;
      return (
        <View style={s.root}>
          <ScrollView contentContainerStyle={s.content}>
            <View style={s.rowBetween}>
              <AiChip label={processing ? 'AI is thinking' : 'AI is listening'} icon="mic" dots={processing} />
              {skipQuestion}
            </View>
            <Text style={[s.qLabel, { marginTop: 12 }]}>{qLabel}</Text>
            <Text accessibilityRole="header" style={s.qMid}>
              {q.text}
            </Text>

            <ListeningOrb
              recorder={recorder}
              recording={recStartedAt !== null && recStoppedAt === null}
              processing={processing}
            />

            <FadeIn key={state.status} from={4} duration={180}>
              <Text style={s.listenTitle}>{processing ? 'Understanding your answer…' : 'Listening… speak your answer'}</Text>
              {!processing && <SayHint s={s} type={q.type} labels={labels} />}
            </FadeIn>

            <View accessibilityLiveRegion="polite" style={s.transcript}>
              <View style={s.transcriptHead}>
                <PulseDot color={ai.fuchsia} />
                <Text style={s.transcriptLabel}>{heard ? 'Last heard' : 'Live transcript'}</Text>
              </View>
              {heard ? (
                <Text style={s.transcriptText}>“{heard}”</Text>
              ) : (
                <Text style={[s.transcriptText, { color: colors.placeholder }]}>Your words appear here after you stop</Text>
              )}
            </View>

            <View style={{ marginTop: 16 }}>
              <MutedOptions options={q.options} grid />
            </View>
          </ScrollView>

          <View style={s.footer}>
            <RecTimer startedAt={recStartedAt} stoppedAt={recStoppedAt} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Stop"
              accessibilityState={{ disabled: processing }}
              disabled={processing}
              onPress={() => stop()}
              style={[s.stopBtn, processing && { opacity: 0.6 }]}
            >
              <View style={s.stopIcon}>
                <View style={s.stopSquare} />
              </View>
              <Text style={s.stopText}>{processing ? 'Processing…' : 'Stop'}</Text>
            </Pressable>
          </View>
        </View>
      );
    }

    // ---------- M07 · speaking ----------
    return (
      <View style={s.root}>
        <ScrollView contentContainerStyle={s.content}>
          <View style={s.rowBetween}>
            <AiChip label="AI is speaking" icon="volume-2" dots />
            {skipQuestion}
          </View>
          <Text style={[s.qLabel, { marginTop: 16 }]}>{qLabel}</Text>
          <SpokenText s={s} text={q.text} startedAt={speechStartedAt} />
          <SpeakingVisual />
          <SpeechCaption s={s} startedAt={speechStartedAt} totalMs={estimateSpeechMs(spoken(q))} />
          <View style={[s.rowBetween, { marginTop: 24, marginBottom: 8 }]}>
            <Text style={s.optionsHead}>Options</Text>
            <Text style={s.optionsNext}>Read aloud next</Text>
          </View>
          <MutedOptions options={q.options} />
        </ScrollView>

        <View style={s.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch to manual"
            onPress={toManual}
            style={[s.secondaryBtn, { flex: 1 }]}
          >
            <Feather name="edit-2" size={18} color={colors.text} />
            <Text style={s.secondaryText}>Switch to manual</Text>
          </Pressable>
          <SkipReading s={s} ai={ai} onPress={skipReading} />
        </View>
      </View>
    );
  })();

  // 200 ms fade/slide between states (listening → processing keeps the same orb).
  const phase = state.status === 'processing' ? 'listening' : state.status;
  return (
    <FadeIn key={phase} from={6} duration={200} style={{ flex: 1 }}>
      {body}
    </FadeIn>
  );
}

type S = ReturnType<typeof makeStyles>;

function SkipReading({ s, ai, onPress }: { s: S; ai: AiColors; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Skip reading" onPress={onPress} style={s.skipReading}>
      <Text style={[s.skipReadingText, { color: ai.text }]}>Skip reading</Text>
      <Feather name="skip-forward" size={16} color={ai.text} />
    </Pressable>
  );
}

/** Question text that darkens as it is read aloud (~14 characters per second). */
function SpokenText({ s, text, startedAt }: { s: S; text: string; startedAt: number | null }) {
  const elapsed = useElapsed(startedAt);
  const done = Math.min(text.length, Math.floor((elapsed / 1000) * SPEECH_CHARS_PER_SECOND));
  // Break at a word boundary so the colour change lands between words.
  const cut = done >= text.length ? text.length : Math.max(0, text.lastIndexOf(' ', done) + 1);
  return (
    <Text accessibilityRole="header" accessibilityLabel={text} style={s.qHuge}>
      {text.slice(0, cut)}
      <Text style={s.qUnread}>{text.slice(cut)}</Text>
    </Text>
  );
}

function SpeechCaption({ s, startedAt, totalMs }: { s: S; startedAt: number | null; totalMs: number }) {
  const elapsed = Math.min(useElapsed(startedAt), totalMs);
  return (
    <Text style={s.caption}>
      Reading question…{' '}
      <Text style={s.captionTime}>
        {formatClock(elapsed)} / {formatClock(totalMs)}
      </Text>
    </Text>
  );
}

/** "Say **Yes** or **No**" (single) / "Say one or more options" (multi). */
function SayHint({ s, type, labels }: { s: S; type: string; labels: string[] }) {
  const plain = sayHint(type, labels);
  if (type !== 'single_choice' || labels.length === 0) return <Text style={s.hint}>{plain}</Text>;
  return (
    <Text style={s.hint} accessibilityLabel={plain}>
      Say{' '}
      {labels.map((l, i) => (
        <Text key={`${i}-${l}`}>
          {i > 0 && (i === labels.length - 1 ? ' or ' : ', ')}
          <Text style={s.hintStrong}>{l}</Text>
        </Text>
      ))}
    </Text>
  );
}

function PulseDot({ color }: { color: string }) {
  const opacity = usePulse(1, 0.35, 1200);
  return <Animated.View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color, opacity }} />;
}

/** M10 speaker icon with a soft pulsing ring. */
function RingIcon({ ai }: { ai: AiColors }) {
  const scale = usePulse(1, 1.25, 1600);
  return (
    <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: ai.glow, transform: [{ scale }] }}
      />
      <AiGradient style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="volume-2" size={18} color="#FFFFFF" />
      </AiGradient>
    </View>
  );
}

/** M09 sparkle in a gradient circle that pops in, with a burst ring and twinkles. */
function CapturedIcon({ ai }: { ai: AiColors }) {
  const burst = usePulse(1, 1.5, 1600);
  const twinkle = usePulse(1, 0.3, 1400);
  return (
    <View style={{ width: 52, height: 52 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View
        style={{
          position: 'absolute',
          width: 52,
          height: 52,
          borderRadius: 26,
          borderWidth: 2,
          borderColor: ai.ring,
          opacity: burst.interpolate({ inputRange: [1, 1.5], outputRange: [0.6, 0] }),
          transform: [{ scale: burst }],
        }}
      />
      <Animated.View
        style={{ position: 'absolute', top: -4, right: -6, width: 8, height: 8, borderRadius: 4, backgroundColor: ai.fuchsia, opacity: twinkle }}
      />
      <Animated.View
        style={{ position: 'absolute', bottom: -2, left: -6, width: 6, height: 6, borderRadius: 3, backgroundColor: ai.violet, opacity: twinkle }}
      />
      <Pop>
        <AiGradient style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }}>
          <Sparkle size={26} strokeWidth={1.75} />
        </AiGradient>
      </Pop>
    </View>
  );
}

/** M09 auto-advance card with the countdown ring. */
function NextCard({ s }: { s: S }) {
  const secs = useSecondsLeft(ADVANCE_AFTER_MS);
  return (
    <View
      style={s.nextCard}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`Next question in ${secs} second${secs === 1 ? '' : 's'}`}
    >
      <Countdown durationMs={ADVANCE_AFTER_MS} seconds={secs} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.nextTitle}>Next question in {secs}s</Text>
        <Text style={s.nextSub} numberOfLines={1}>
          Moving on automatically · Undo to ask again
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: Colors, ai: AiColors) =>
  StyleSheet.create({
    root: { flex: 1 },
    content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24 },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    skipQ: { paddingVertical: 6, paddingHorizontal: 4 },
    skipQText: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },

    qLabel: {
      fontFamily: fonts.semibold,
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0.72,
      textTransform: 'uppercase',
      color: colors.textTertiary,
    },
    qHuge: { marginTop: 6, fontFamily: fonts.semibold, fontSize: 27, lineHeight: 35, letterSpacing: -0.4, color: colors.text },
    qUnread: { color: colors.muted },
    qBig: { fontFamily: fonts.semibold, fontSize: 26, lineHeight: 34, letterSpacing: -0.26, color: colors.text },
    qMid: { marginTop: 4, fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2, color: colors.text },

    caption: { marginTop: 4, textAlign: 'center', fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.textTertiary },
    captionTime: { color: colors.muted, fontVariant: ['tabular-nums'] },
    optionsHead: { fontFamily: fonts.medium, fontSize: 13, color: colors.textTertiary },
    optionsNext: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    optionsHint: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },

    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 20,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    footerCol: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    secondaryBtn: {
      height: 56,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    secondaryText: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text },
    primaryBtn: {
      height: 56,
      borderRadius: 14,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      shadowColor: colors.primary,
      shadowOpacity: 0.35,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    primaryText: { fontFamily: fonts.semibold, fontSize: 17, color: colors.onPrimary },
    skipReading: { height: 56, minWidth: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
    skipReadingText: { fontFamily: fonts.semibold, fontSize: 15 },

    // M08
    listenTitle: { textAlign: 'center', fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, color: colors.text },
    hint: { marginTop: 2, textAlign: 'center', fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.textTertiary },
    hintStrong: { fontFamily: fonts.semibold, color: colors.textSecondary },
    transcript: {
      marginTop: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: ai.tintBorder,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderBottomRightRadius: 16,
      borderBottomLeftRadius: 6,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 14,
      shadowColor: ai.violet,
      shadowOpacity: 0.12,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 1,
    },
    transcriptHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    transcriptLabel: { fontFamily: fonts.semibold, fontSize: 12, color: ai.text },
    transcriptText: { marginTop: 6, fontFamily: fonts.regular, fontSize: 17, lineHeight: 24, color: colors.text },
    stopBtn: {
      flex: 1,
      height: 56,
      borderRadius: 14,
      backgroundColor: ai.stopBg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      shadowColor: '#09090B',
      shadowOpacity: 0.3,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 6 },
      elevation: 4,
    },
    stopIcon: { width: 24, height: 24, borderRadius: 7, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' },
    stopSquare: { width: 10, height: 10, borderRadius: 2, backgroundColor: '#FFFFFF' },
    stopText: { fontFamily: fonts.semibold, fontSize: 17, color: ai.stopText },

    // M09
    gotCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 16,
      padding: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: ai.tintBorder,
      borderRadius: 20,
      shadowColor: ai.violet,
      shadowOpacity: 0.18,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 2,
    },
    gotTitle: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 30, letterSpacing: -0.2, color: colors.text },
    gotQuote: { marginTop: 4, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.textTertiary },
    gotMeta: { marginTop: 6, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.muted },
    nextCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 16,
      backgroundColor: ai.tint,
      borderWidth: 1,
      borderColor: ai.tintBorder,
    },
    nextTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22, color: colors.text },
    nextSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textTertiary },
    row2: { flexDirection: 'row', gap: 8, marginTop: 8 },
    ghostBtn: { flex: 1, height: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    ghostText: { fontFamily: fonts.semibold, fontSize: 16 },

    // M10
    banner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      backgroundColor: ai.amberBg,
      borderWidth: 1,
      borderColor: ai.amberBorder,
      borderRadius: 16,
    },
    bannerIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: ai.amberIconBg, alignItems: 'center', justifyContent: 'center' },
    bannerTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: ai.amberText },
    bannerText: { marginTop: 4, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: ai.amberText },
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      paddingTop: 22,
      paddingHorizontal: 24,
      paddingBottom: 24,
      shadowColor: '#101828',
      shadowOpacity: 0.06,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 4 },
      elevation: 1,
    },
    reRow: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 10,
      paddingLeft: 10,
      paddingRight: 16,
      backgroundColor: ai.tint,
      borderWidth: 1,
      borderColor: ai.tintBorder,
      borderRadius: 16,
    },
    reTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: ai.text },
    reSub: { marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textTertiary },

    // M11
    ghostOption: { height: 56, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
    sheetHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    warnSquare: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: ai.amberBg,
      borderWidth: 1,
      borderColor: ai.amberBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetTitle: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2, color: colors.text },
    sheetSub: { marginTop: 2, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.textTertiary },
    qBox: { marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: colors.surfaceMuted, borderRadius: 12 },
    qBoxText: { marginTop: 4, fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.textSecondary },
    attempts: { marginTop: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingVertical: 4, paddingHorizontal: 14 },
    attempt: { paddingVertical: 10 },
    attemptDivider: { borderBottomWidth: 1, borderBottomColor: colors.surfaceMuted },
    attemptHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    attemptLabel: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.muted },
    attemptText: { marginTop: 4, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.text },
    guessLabel: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
    tapHint: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    sheetActions: { marginTop: 16, flexDirection: 'row', gap: 12 },
    markedRow: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    markedText: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    markedTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 20,
      paddingHorizontal: 6,
      borderRadius: 6,
      backgroundColor: ai.amberBg,
      borderWidth: 1,
      borderColor: ai.amberBorder,
    },
    markedTagText: { fontFamily: fonts.semibold, fontSize: 12, color: ai.amberText },
  });
