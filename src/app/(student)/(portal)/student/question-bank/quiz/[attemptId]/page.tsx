'use client';

import { Suspense, useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { QbQuizAttemptSummary, QbQuizQuestionItem } from '@/types';
import Loader from '@/components/common/Loader';
import QuizAttemptView from '@/components/student/question-bank/QuizAttemptView';

function QuizAttemptRunnerContent() {
  const params = useParams<{ attemptId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const attemptId = params.attemptId;
  const instantFeedback = searchParams.get('instant') === '1';

  const [attempt, setAttempt] = useState<QbQuizAttemptSummary | null>(null);
  const [questions, setQuestions] = useState<QbQuizQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<{
          attempt: QbQuizAttemptSummary;
          questions: QbQuizQuestionItem[];
        }>(`/question-bank/quizzes/${attemptId}`);
        if (active && res.success && res.data) {
          if (res.data.attempt.status === 'completed') {
            router.replace(`/student/question-bank/attempts/${attemptId}`);
            return;
          }
          setAttempt(res.data.attempt);
          setQuestions(res.data.questions || []);
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Unable to load quiz attempt'));
          router.replace('/student/question-bank');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attemptId, router]);

  if (loading) return <Loader text="Loading your quiz..." />;
  if (!attempt || questions.length === 0) return null;

  const courseTitle = attempt.course_code
    ? `${attempt.course_code} — ${attempt.course_title || 'Course'}`
    : attempt.course_title || 'Course Quiz';

  return (
    <QuizAttemptView
      courseTitle={courseTitle}
      attempt={attempt}
      questions={questions}
      instantFeedback={instantFeedback && attempt.quiz_mode === 'practice'}
      onCancelExit={() =>
        router.push(`/student/question-bank?courseId=${attempt.course_id}`)
      }
      onSubmitted={(result) => {
        router.replace(`/student/question-bank/attempts/${result.attempt.id}`);
      }}
    />
  );
}

export default function QuestionBankQuizPage() {
  return (
    <Suspense fallback={<Loader text="Loading your quiz..." />}>
      <QuizAttemptRunnerContent />
    </Suspense>
  );
}
