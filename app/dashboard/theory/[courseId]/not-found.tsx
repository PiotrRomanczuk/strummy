import { CourseUnavailable } from '@/components/theory/course-detail/CourseDetail.Unavailable';

export default function CourseNotFound() {
  return <CourseUnavailable reason="missing" />;
}
