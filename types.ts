
export enum OnboardingStep {
  INTERCEPT = 'INTERCEPT',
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

export interface Book {
  id: string;
  title: string;
  author: string;
  cover: string;
  text: string;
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
