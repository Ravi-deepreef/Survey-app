import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../../src/api/client';
import { AiQuestion } from '../../src/components/AiQuestion';
import { QuestionDrawer } from '../../src/components/QuestionDrawer';
import { QuestionView } from '../../src/components/QuestionView';
import { ReviewView } from '../../src/components/ReviewView';
import { useUi } from '../../src/components/ui';
import { useI18n } from '../../src/i18n';
import { useCurrentSurvey } from '../../src/survey/load';
import {
  hiddenAnsweredIds,
  nextVisibleIndex,
  prevVisibleIndex,
  type Answers,
} from '../../src/logic/visibility';
import type { AiAnswer, AnswerSource } from '../../src/logic/aiMachine';
import {
  setCurrentResponse,
  setLastSubmit,
  type AnswerValue,
  type StartedResponse,
  type SubmitResult,
} from '../../src/survey/store';

type ResponseDetail = StartedResponse & {
  answers: { question_id: number; value: AnswerValue; source: AnswerSource }[];
};

const MANUAL = { source: 'manual' as const, transcript: null, confidence: null, attempts: 0 };

// M04/M05 one question at a time · M06 drawer · M12 review + submit.
export default function ResponseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const ui = useUi();
  const { t } = useI18n();
  // Reloads in the new language if it changed after the survey was loaded (same question ids).
  const loaded = useCurrentSurvey();

  const [response, setResponse] = useState<ResponseDetail | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<'question' | 'review'>('question');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiOn, setAiOn] = useState(false);
  const [sources, setSources] = useState<Record<number, AnswerSource>>({});
  const [threshold, setThreshold] = useState<number | undefined>(undefined);
  // Latest answers/index for callbacks fired from AI timers (avoid stale closures).
  const answersRef = useRef<Answers>({});
  const indexRef = useRef(0);
  answersRef.current = answers;
  indexRef.current = index;

  // X5: the admin can change the AI confidence threshold (Settings). Default 0.7 if this fails.
  useEffect(() => {
    api<{ confidence_threshold: number }>('/mobile/config')
      .then((c) => setThreshold(c.confidence_threshold))
      .catch(() => setThreshold(undefined));
  }, []);

  // Load the response (and any answers already saved, so it can be resumed).
  useEffect(() => {
    api<ResponseDetail>(`/responses/${id}`)
      .then((r) => {
        setResponse(r);
        setCurrentResponse(r);
        setAnswers(Object.fromEntries(r.answers.map((a) => [a.question_id, a.value])));
        setSources(Object.fromEntries(r.answers.map((a) => [a.question_id, a.source])));
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  if (!loaded) return <Redirect href="/" />;
  const questions = loaded.questions;

  type Meta = Omit<AiAnswer, 'value'>;

  const saveAnswer = (questionId: number, value: AnswerValue | null, meta: Meta = MANUAL) =>
    api(`/responses/${id}/answers/${questionId}`, {
      method: 'PUT',
      body: { value, ...meta },
    }).catch((e: Error) => setError(e.message));

  /** Save on change, then clear answers of questions that just became hidden. */
  const answer = (questionId: number, value: AnswerValue | null, meta: Meta = MANUAL) => {
    const next: Answers = { ...answersRef.current, [questionId]: value ?? undefined };
    const stale = hiddenAnsweredIds(questions, next);
    for (const qid of stale) delete next[qid];
    answersRef.current = next;
    setAnswers(next);
    setSources((s) => ({ ...s, [questionId]: meta.source }));
    setError(null);
    saveAnswer(questionId, value, meta);
    for (const qid of stale) saveAnswer(qid, null);
  };

  const goNext = (force = false) => {
    const current = answersRef.current;
    const i = indexRef.current;
    const q = questions[i];
    if (!force && q.required && !current[q.id]) {
      setError(t('question.errors.required'));
      return;
    }
    setError(null);
    const n = nextVisibleIndex(questions, current, i);
    if (n === -1) setMode('review');
    else setIndex(n);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const onAiSave = useCallback((a: AiAnswer) => answer(questions[indexRef.current].id, a.value, a), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const onAiAdvance = useCallback((force?: boolean) => goNext(force), []);
  const onAiManual = useCallback(() => setAiOn(false), []);

  const goPrev = () => {
    const p = prevVisibleIndex(questions, answers, index);
    if (p !== -1) {
      setError(null);
      setIndex(p);
    }
  };

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api<SubmitResult>(`/responses/${id}/submit`, { method: 'POST' });
      setLastSubmit(res);
      router.replace('/done');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('question.errors.submitFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!response && !error) {
    return (
      <View style={[ui.safe, { justifyContent: 'center' }]}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <SafeAreaView style={ui.safe} testID="response-screen">
      {mode === 'review' ? (
        <ReviewView
          survey={loaded}
          respondentName={response?.respondent_name ?? ''}
          startedAt={response?.started_at ?? null}
          answers={answers}
          sources={sources}
          error={error}
          submitting={submitting}
          onBack={() => {
            setError(null);
            setMode('question');
          }}
          onEdit={(i) => {
            setIndex(i);
            setError(null);
            setMode('question');
          }}
          onSubmit={submit}
        />
      ) : (
        <QuestionView
          question={questions[index]}
          index={index}
          questions={questions}
          value={answers[questions[index].id]}
          error={error}
          canGoBack={prevVisibleIndex(questions, answers, index) !== -1}
          onChange={(v) => answer(questions[index].id, v)}
          onNext={() => goNext()}
          onPrev={goPrev}
          onOpenDrawer={() => setDrawerOpen(true)}
          aiOn={aiOn}
          onToggleAi={() => {
            setError(null);
            setAiOn((on) => !on);
          }}
          aiSlot={
            aiOn ? (
              <AiQuestion
                key={questions[index].id}
                question={questions[index]}
                threshold={threshold}
                onSave={onAiSave}
                onClear={() => answer(questions[index].id, null)}
                onAdvance={onAiAdvance}
                onManual={onAiManual}
              />
            ) : undefined
          }
        />
      )}

      <QuestionDrawer
        visible={drawerOpen}
        survey={loaded}
        respondent={response ? { name: response.respondent_name, mobile: response.respondent_mobile } : null}
        answers={answers}
        current={index}
        onClose={() => setDrawerOpen(false)}
        onJump={(i) => {
          setIndex(i);
          setError(null);
          setMode('question');
          setDrawerOpen(false);
        }}
        onReview={() => {
          setDrawerOpen(false);
          setError(null);
          setMode('review');
        }}
      />
    </SafeAreaView>
  );
}
