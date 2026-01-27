
export enum OnboardingStep {
  LIBRARY = 'LIBRARY',
  BOOK_DETAIL = 'BOOK_DETAIL',
  INTERCEPT = 'INTERCEPT', // Landing/Marketing
  TEASER = 'TEASER',
  AUTH = 'AUTH',
  CAPTURE = 'CAPTURE',
  PREVIEW = 'PREVIEW',
  READER = 'READER'
}

export enum VoiceType {
  AUTHOR = 'AUTHOR',
  USER = 'USER'
}

export enum Theme {
  DARK = 'DARK',
  LIGHT = 'LIGHT'
}

export interface Book {
  id: string;
  title: string;
  author: string;
  cover: string;
  text: string;
  description?: string;
  genre?: string;
  progress?: number;
  isVoiceEnabled?: boolean;
}

export interface ScoreResult {
  fluency: number;
  timing: number;
  missedWords: string[];
  feedback: string;
  pace: 'slow' | 'good' | 'fast';
}

export interface AudioPart {
  word: string;
  start: number;
  end: number;
}
