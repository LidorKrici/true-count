export interface StepText {
  title?: string;
  /** Paragraphs. **double asterisks** mark emphasis. */
  body?: string[];
  prompt?: string;
  options?: string[];
  /** Shown after the learner answers. */
  explain?: string;
}

export interface LessonText {
  title: string;
  blurb: string;
  steps: Record<string, StepText>;
}

export interface CourseText {
  units: Record<string, { title: string; blurb: string }>;
  lessons: Record<string, LessonText>;
}
