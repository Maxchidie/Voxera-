
export enum OnboardingStep {
  LIBRARY = 'LIBRARY',
  BOOK_ENTRY_GATE = 'BOOK_ENTRY_GATE',
  BOOK_DETAIL = 'BOOK_DETAIL',
  INTERCEPT = 'INTERCEPT', // Landing/Marketing
  TEASER = 'TEASER',
  AUTH = 'AUTH', // Login
  SIGNUP = 'SIGNUP',
  CAPTURE = 'CAPTURE',
  PREVIEW = 'PREVIEW',
  READER = 'READER',
  PROFILE = 'PROFILE'
}

export enum UserRole {
  READER = 'READER',
  AUTHOR = 'AUTHOR'
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  isGuest: boolean;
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
  // Metadata for Detail Page
  duration?: string;
  pages?: number;
  language?: string;
  year?: number;
  authorBio?: string;
  rating?: number;
  isOwned?: boolean;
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
