import { PracticeLoading } from '@/clubhouse/screens/practice/PracticeLoading';
import '@/clubhouse/styles/coachhelm-plan.css';
import '@/clubhouse/styles/practice.css';

/** The print studio in waiting: its head, then the options beside the first sheet. */
export default function Loading() {
  return <PracticeLoading page="print" />;
}
