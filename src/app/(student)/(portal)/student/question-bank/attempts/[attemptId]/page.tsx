'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { QbQuizAnswerReviewItem, QbQuizAttemptSummary } from '@/types';
import Loader from '@/components/common/Loader';
import QuizResultView from '@/components/student/question-bank/QuizResultView';

export default function QuestionBankAttemptResultPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const attemptId = params.attemptId;

  const [data, setData] = useState<{
    attempt: QbQuizAttemptSummary;
    reviews: QbQuizAnswerReviewItem[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<{
          attempt: QbQuizAttemptSummary;
          reviews: QbQuizAnswerReviewItem[];
        }>(`/question-bank/quizzes/${attemptId}/result`);
        if (active && res.success && res.data) {
          setData(res.data);
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Unable to load quiz result'));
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

  if (loading) return <Loader text="Loading quiz review..." />;
  if (!data) return null;

  return (
    <QuizResultView
      attempt={data.attempt}
      reviews={data.reviews}
      onBackToBank={() => router.push('/student/question-bank')}
    />
  );
}
