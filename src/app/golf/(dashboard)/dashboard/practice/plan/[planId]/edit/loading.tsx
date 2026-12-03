import { PracticeLoading } from '@/clubhouse/screens/practice/PracticeLoading';
import '@/clubhouse/styles/coachhelm-plan.css';
import '@/clubhouse/styles/practice.css';

/** The plan builder in waiting: its head, Drills, the board and the Inspector on a Mac, the steps and the blocks on a phone. */
export default function Loading() {
  return <PracticeLoading page="builder" />;
}
