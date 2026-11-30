import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../../src/api/client';
import { QuestionDrawer } from '../../src/components/QuestionDrawer';
import { QuestionView } from '../../src/components/QuestionView';
import { ReviewView } from '../../src/components/ReviewView';
import { ui } from '../../src/components/ui';
import {
  hiddenAnsweredIds,
  nextVisibleIndex,
  prevVisibleIndex,
  type Answers,
} from '../../src/logic/visibility';
import {
  getCurrentSurvey,
  setCurrentResponse,
  setLastSubmit,
  type AnswerValue,
  type StartedResponse,
  type SubmitResult,
} from '../../src/survey/store';

type ResponseDetail = StartedResponse & { answers: { question_id: number; value: AnswerValue }[] };

// M04/M05 one question at a time · M06 drawer · M12 review + submit.
export default function ResponseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const loaded = getCurrentSurvey();

  const [response, setResponse] = useState<ResponseDetail | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<'question' | 'review'>('question');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Load the response (and any answers already saved, so it can be resumed).
  useEffect(() => {
    api<ResponseDetail>(`/responses/${id}`)
      .then((r) => {
        setResponse(r);
        setCurrentResponse(r);
        setAnswers(Object.fromEntries(r.answers.map((a) => [a.question_id, a.value])));
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  if (!loaded) return <Redirect href="/" />;
  const questions = loaded.questions;

  const saveAnswer = (questionId: number, value: AnswerValue | null) =>
    api(`/responses/${id}/answers/${questionId}`, {
      method: 'PUT',
      body: { value, source: 'manual', transcript: null, confidence: null, attempts: 0 },
    }).catch((e: Error) => setError(e.message));

  /** Save on change, then clear answers of questions that just became hidden. */
  const answer = (questionId: number, value: AnswerValue | null) => {
    const next: Answers = { ...answers, [questionId]: value ?? undefined };
    const stale = hiddenAnsweredIds(questions, next);
    for (const qid of stale) delete next[qid];
    setAnswers(next);
    setError(null);
    saveAnswer(questionId, value);
    for (const qid of stale) saveAnswer(qid, null);
  };

  const goNext = () => {
    const q = questions[index];
    if (q.required && !answers[q.id]) {
      setError('Answer this question to continue');
      return;
    }
    setError(null);
    const n = nextVisibleIndex(questions, answers, index);
    if (n === -1) setMode('review');
    else setIndex(n);
  };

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
      setError(e instanceof Error ? e.message : 'Submit failed');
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
    <SafeAreaView style={ui.safe}>
      {mode === 'review' ? (
        <ReviewView
          survey={loaded}
          respondentName={response?.respondent_name ?? ''}
          startedAt={response?.started_at ?? null}
          answers={answers}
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
          onNext={goNext}
          onPrev={goPrev}
          onOpenDrawer={() => setDrawerOpen(true)}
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
