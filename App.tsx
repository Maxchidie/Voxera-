
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { OnboardingStep, VoiceType, Book, ScoreResult, Theme, User, UserRole } from './types';
import { getTTSAudio, decodeBase64Audio, decodeAudioData, analyzeReadingScore } from './services/gemini';
import VoiceRecorder from './components/VoiceRecorder';

const PREVIEW_WORD_LIMIT = 25; // Define a limited preview word count

const MOCK_BOOKS: Book[] = [
  {
    id: '1',
    title: 'The Alchemist',
    author: 'Paulo Coelho',
    cover: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?q=80&w=800&auto=format&fit=crop',
    description: 'A global phenomenon, The Alchemist has been read and loved by over sixty-two million readers, becoming one of the best-selling books in history.',
    genre: 'Fiction',
    progress: 45,
    isVoiceEnabled: true,
    text: 'The boy name was Santiago. He arrived with his herd at an abandoned church just as night was falling. The roof had fallen in long ago, and a huge sycamore had grown on the spot where the sacristy had once stood. He decided to spend the night there. The sycamore seemed to have grown in the spot where the sacristy had once stood, and he decided to rest and see the stars through the open roof. It was a beautiful night, and the sheep were quiet. Santiago felt that the horizon was calling to him, even though he was just a simple shepherd with a small flock. The world was huge, and if he allowed the sheep to guide him, he would always discover new things.',
    duration: '4h 15m',
    pages: 208,
    language: 'English',
    year: 1988,
    rating: 4.8,
    isOwned: true,
    authorBio: 'Paulo Coelho is a Brazilian lyricist and novelist. He is the recipient of numerous international awards, amongst them the Crystal Award by the World Economic Forum.'
  },
  {
    id: '2',
    title: 'Atomic Habits',
    author: 'James Clear',
    cover: 'https://images.unsplash.com/photo-1589829085413-56de8ae18c73?q=80&w=800&auto=format&fit=crop',
    description: 'No matter your goals, Atomic Habits offers a proven framework for improving every day.',
    genre: 'Self-Help',
    progress: 12,
    isVoiceEnabled: true,
    text: 'Success is the product of daily habits—not once-in-a-lifetime transformations. You should be far more concerned with your current trajectory than with your current results. Your outcomes are a lagging measure of your habits. Your net worth is a lagging measure of your financial habits. Your weight is a lagging measure of your eating habits. Your knowledge is a lagging measure of your learning habits. Your clutter is a lagging measure of your cleaning habits. You get what you repeat.',
    duration: '5h 30m',
    pages: 320,
    language: 'English',
    year: 2018,
    rating: 4.9,
    isOwned: true,
    authorBio: 'James Clear is an author and speaker focused on habits, decision making, and continuous improvement.'
  },
  {
    id: '3',
    title: 'Deep Work',
    author: 'Cal Newport',
    cover: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?q=80&w=800&auto=format&fit=crop',
    description: 'Deep work is the ability to focus without distraction on a cognitively demanding task.',
    genre: 'Productivity',
    progress: 0,
    isVoiceEnabled: true,
    text: 'Deep work is necessary to wring every last drop of value out of your current intellectual capacity. We now know from decades of cognitive science that focus is the key to high performance. Shifting your attention from one task to another creates attention residue. To produce at your peak level you need to work for extended periods with full concentration on a single task free from distraction.',
    duration: '7h 45m',
    pages: 304,
    language: 'English',
    year: 2016,
    rating: 4.7,
    isOwned: false,
    authorBio: 'Cal Newport is a computer science professor at Georgetown University and the author of several bestsellers.'
  },
  {
    id: '4',
    title: 'Man\'s Search for Meaning',
    author: 'Viktor Frankl',
    cover: 'https://images.unsplash.com/photo-1543003923-999264224531?q=80&w=800&auto=format&fit=crop',
    description: 'Psychiatrist Viktor Frankl\'s memoir has riveted generations of readers with its descriptions of life in Nazi death camps.',
    genre: 'Philosophy',
    progress: 88,
    isVoiceEnabled: true,
    text: 'Everything can be taken from a man but one thing: the last of the human freedoms—to choose one’s attitude in any given set of circumstances, to choose one’s own way. When we are no longer able to change a situation, we are challenged to change ourselves. Between stimulus and response there is a space. In that space is our power to choose our response. In our response lies our growth and our freedom.',
    duration: '4h 50m',
    pages: 165,
    language: 'English',
    year: 1946,
    rating: 4.9,
    isOwned: true,
    authorBio: 'Viktor Emil Frankl was an Austrian neurologist and psychiatrist as well as a Holocaust survivor.'
  }
];

const CLONE_TARGET_TEXT = "I agree to let Voxera clone my voice. This allows me to hear my favorite books read back in my own unique tone, enhancing my learning and focus. My voice is personal to me, and I trust Voxera to keep it secure and used only for my personal listening experience.";

const SEEK_INTERVAL = 5;
const REVEAL_TIMEOUT = 4000;
const PREFS_TIMEOUT = 5000;

const App: React.FC = () => {
  const [step, setStep] = useState<OnboardingStep>(OnboardingStep.LIBRARY);
  const [currentBook, setCurrentBook] = useState<Book | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [currentVoice, setCurrentVoice] = useState<VoiceType>(VoiceType.AUTHOR);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState(-1);
  const [score, setScore] = useState<ScoreResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [userConsent, setUserConsent] = useState(false);
  const [userAudioBlob, setUserAudioBlob] = useState<Blob | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isControlsVisible, setIsControlsVisible] = useState(true);
  const [isPrefsOpen, setIsPrefsOpen] = useState(false);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [ownedBookIds, setOwnedBookIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('voxera_owned_books');
    return saved ? JSON.parse(saved) : MOCK_BOOKS.filter(b => b.isOwned).map(b => b.id);
  });

  // Auth View State (Lifted from renderAuth to prevent illegal hook usage)
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  // User & Account State
  const [user, setUser] = useState<User>(() => {
    const saved = localStorage.getItem('voxera_user');
    if (saved) return JSON.parse(saved);
    return { id: 'guest_123', email: 'guest@voxera.io', role: UserRole.READER, isGuest: true };
  });

  const [currentTheme, setCurrentTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('voxera_theme');
    if (saved) return saved as Theme;
    return Theme.DARK;
  });

  const [isManuallyRevealed, setIsManuallyRevealed] = useState(false);
  const [lastPlayedVoice, setLastPlayedVoice] = useState<VoiceType | null>(null);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const readerScrollRef = useRef<HTMLElement | null>(null);
  const lastScrollY = useRef(0);
  const revealTimeoutRef = useRef<number | null>(null);
  const prefsTimeoutRef = useRef<number | null>(null);
  
  const pausedAtRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);
  
  const recognitionRef = useRef<any>(null);
  const capturedTranscriptRef = useRef<string>("");

  useEffect(() => {
    localStorage.setItem('voxera_user', JSON.stringify(user));
  }, [user]);

  useEffect(() => {
    localStorage.setItem('voxera_owned_books', JSON.stringify(ownedBookIds));
  }, [ownedBookIds]);

  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    return audioContextRef.current;
  }, []);

  useEffect(() => {
    localStorage.setItem('voxera_theme', currentTheme);
    if (currentTheme === Theme.LIGHT) {
      document.body.classList.add('light-mode');
    } else {
      document.body.classList.remove('light-mode');
    }
  }, [currentTheme]);

  useEffect(() => {
    if (step === OnboardingStep.READER && currentWordIndex !== -1 && readerScrollRef.current && !isManuallyRevealed) {
      const activeWordElement = readerScrollRef.current.querySelector(`[data-word-index="${currentWordIndex}"]`);
      if (activeWordElement) {
        activeWordElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [currentWordIndex, step, isManuallyRevealed]);

  useEffect(() => {
    if (isPrefsOpen) {
      if (prefsTimeoutRef.current) window.clearTimeout(prefsTimeoutRef.current);
      prefsTimeoutRef.current = window.setTimeout(() => setIsPrefsOpen(false), PREFS_TIMEOUT);
    }
    return () => { if (prefsTimeoutRef.current) window.clearTimeout(prefsTimeoutRef.current); };
  }, [isPrefsOpen]);

  const clearRevealTimeout = () => {
    if (revealTimeoutRef.current) {
      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }
  };

  const revealControls = useCallback(() => {
    if (!isPlaying) return;
    setIsManuallyRevealed(true);
    setIsControlsVisible(true);
    clearRevealTimeout();
    revealTimeoutRef.current = window.setTimeout(() => {
      setIsManuallyRevealed(false);
      if (isPlaying) setIsControlsVisible(false);
    }, REVEAL_TIMEOUT);
  }, [isPlaying]);

  const handleReaderTap = (e: React.MouseEvent | React.TouchEvent) => {
    if (isPrefsOpen || isUnlockModalOpen) { 
      setIsPrefsOpen(false); 
      setIsUnlockModalOpen(false); 
      return; 
    }
    if (!isPlaying) return;
    if ((e.target as HTMLElement).closest('.glass-panel')) return;
    revealControls();
  };

  useEffect(() => {
    const handleScroll = () => {
      if (!readerScrollRef.current) return;
      const currentScrollY = readerScrollRef.current.scrollTop;
      if (isPlaying && !isManuallyRevealed) {
        if (currentScrollY > lastScrollY.current && currentScrollY > 100) {
          setIsControlsVisible(false);
        } else {
          setIsControlsVisible(true);
        }
      }
      lastScrollY.current = currentScrollY;
    };
    const container = readerScrollRef.current;
    if (container) container.addEventListener('scroll', handleScroll);
    return () => container?.removeEventListener('scroll', handleScroll);
  }, [step, isPlaying, isManuallyRevealed]);

  useEffect(() => {
    if (!isPlaying) {
      setIsControlsVisible(true);
      setIsManuallyRevealed(false);
      clearRevealTimeout();
    }
  }, [isPlaying]);

  const isBookOwned = useCallback((id?: string) => {
    if (!id) return false;
    return ownedBookIds.includes(id);
  }, [ownedBookIds]);

  const updateHighlight = useCallback(() => {
    if (!isPlaying || !audioBufferRef.current) return;
    const ctx = getAudioContext();
    const elapsed = ctx.currentTime - startTimeRef.current;
    const duration = audioBufferRef.current.duration;
    const words = currentBook?.text.split(' ') || [];
    const progress = Math.min(elapsed / duration, 1);
    const index = Math.floor(progress * words.length);

    // Check preview limit
    if (!isBookOwned(currentBook?.id) && index >= PREVIEW_WORD_LIMIT) {
      stopAudio(false);
      setIsUnlockModalOpen(true);
      return;
    }

    if (index !== currentWordIndex && index < words.length) setCurrentWordIndex(index);
    if (progress < 1) animationFrameRef.current = requestAnimationFrame(updateHighlight);
    else { setIsPlaying(false); setCurrentWordIndex(-1); pausedAtRef.current = 0; }
  }, [isPlaying, currentWordIndex, getAudioContext, currentBook, isBookOwned]);

  useEffect(() => {
    if (isPlaying) animationFrameRef.current = requestAnimationFrame(updateHighlight);
    else if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    return () => { if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current); };
  }, [isPlaying, updateHighlight]);

  const startPlayback = async (voice: VoiceType, offset: number = 0) => {
    if (!currentBook) return;
    const ctx = getAudioContext();
    if (!audioBufferRef.current || lastPlayedVoice !== voice) {
      const voiceName = voice === VoiceType.AUTHOR ? 'Kore' : 'Puck';
      const base64Audio = await getTTSAudio(currentBook.text, voiceName);
      if (base64Audio) {
        const bytes = decodeBase64Audio(base64Audio);
        audioBufferRef.current = await decodeAudioData(bytes, ctx);
      }
    }
    if (audioBufferRef.current) {
      stopAudio(false);
      const source = ctx.createBufferSource();
      source.buffer = audioBufferRef.current;
      source.connect(ctx.destination);
      const startOffset = Math.max(0, Math.min(offset, audioBufferRef.current.duration));
      source.start(0, startOffset);
      startTimeRef.current = ctx.currentTime - startOffset;
      pausedAtRef.current = startOffset;
      audioSourceRef.current = source;
      setIsPlaying(true);
      setLastPlayedVoice(voice);
      if (step === OnboardingStep.READER && 'webkitSpeechRecognition' in window && !recognitionRef.current) {
        const SpeechRecognition = (window as any).webkitSpeechRecognition;
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.onresult = (event: any) => {
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            capturedTranscriptRef.current += event.results[i][0].transcript + " ";
          }
        };
        recognition.start();
        recognitionRef.current = recognition;
        capturedTranscriptRef.current = "";
      }
    }
  };

  const stopAudio = (resetOffset: boolean = true) => {
    if (audioSourceRef.current) {
      try { audioSourceRef.current.stop(); } catch (e) {}
      audioSourceRef.current = null;
    }
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (resetOffset) { pausedAtRef.current = 0; setCurrentWordIndex(-1); }
    else { pausedAtRef.current = getAudioContext().currentTime - startTimeRef.current; }
    setIsPlaying(false);
  };

  const playRawBlob = async (blob: Blob) => {
    const ctx = getAudioContext();
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    
    stopAudio(true);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.start();
    audioSourceRef.current = source;
    setIsPlaying(true);
    source.onended = () => setIsPlaying(false);
  };

  const handleScoreAnalysis = async () => {
    if (!currentBook || !capturedTranscriptRef.current) return;
    setIsAnalyzing(true);
    try {
      const result = await analyzeReadingScore(currentBook.text, capturedTranscriptRef.current);
      setScore(result);
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    } catch (error) {
      console.error("Score analysis failed:", error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePlayClick = () => {
    if (isPlaying) stopAudio(false);
    else {
      const isVoiceSwitched = lastPlayedVoice !== null && lastPlayedVoice !== currentVoice;
      const isFinished = currentWordIndex === -1 && pausedAtRef.current === 0;
      if (isVoiceSwitched || isFinished) {
        if (readerScrollRef.current) readerScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        pausedAtRef.current = 0;
        setCurrentWordIndex(-1);
      }
      startPlayback(currentVoice, pausedAtRef.current);
    }
  };

  const handleSeek = (direction: 'forward' | 'backward') => {
    if (isManuallyRevealed) revealControls();
    if (!audioBufferRef.current) return;
    const ctx = getAudioContext();
    const currentOffset = isPlaying ? (ctx.currentTime - startTimeRef.current) : pausedAtRef.current;
    const newOffset = direction === 'forward' 
      ? Math.min(currentOffset + SEEK_INTERVAL, audioBufferRef.current.duration)
      : Math.max(currentOffset - SEEK_INTERVAL, 0);
    pausedAtRef.current = newOffset;
    if (isPlaying) startPlayback(currentVoice, newOffset);
    else {
      const words = currentBook?.text.split(' ') || [];
      const progress = newOffset / audioBufferRef.current.duration;
      setCurrentWordIndex(Math.floor(progress * words.length));
    }
  };

  const handlePurchase = () => {
    if (user.isGuest) {
      setStep(OnboardingStep.AUTH);
      setIsUnlockModalOpen(false);
      return;
    }
    if (currentBook) {
      setOwnedBookIds(prev => [...prev, currentBook.id]);
      setIsUnlockModalOpen(false);
      // Automatically resume after purchase
      setTimeout(() => {
        startPlayback(currentVoice, pausedAtRef.current);
      }, 500);
    }
  };

  const filteredBooks = useMemo(() => {
    if (!searchQuery) return MOCK_BOOKS;
    return MOCK_BOOKS.filter(b => 
      b.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      b.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.genre?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [searchQuery]);

  const renderWaveform = () => (
    <div className="flex items-center space-x-1.5 h-6">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className={`w-1 rounded-full animate-bounce ${currentVoice === VoiceType.AUTHOR ? 'bg-cyan-400' : 'bg-violet-400'}`}
          style={{
            height: `${40 + Math.random() * 60}%`,
            animationDelay: `${i * 0.1}s`,
            animationDuration: '0.8s'
          }}
        ></div>
      ))}
    </div>
  );

  const renderLibrary = () => (
    <div className={`min-h-screen pt-12 px-6 space-y-12 animate-in fade-in duration-700 overflow-x-hidden transition-colors duration-300`}>
      <div className="flex items-center justify-between mb-8 max-w-5xl mx-auto">
        <h1 className={`text-5xl font-black tracking-tighter ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>Library</h1>
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => setIsSearchActive(true)}
            className={`p-4 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-glass ${currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white'}`}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
          </button>
          <button 
            onClick={() => setStep(OnboardingStep.PROFILE)}
            className={`w-14 h-14 rounded-full glass-panel overflow-hidden border-2 ${currentTheme === Theme.LIGHT ? 'border-slate-200' : 'border-white/10'} hover:scale-105 transition-all`}
          >
            {user.isGuest ? (
              <div className="w-full h-full flex items-center justify-center bg-cyan-500/10 text-cyan-400">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
              </div>
            ) : (
              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`} alt="Avatar" className="w-full h-full object-cover" />
            )}
          </button>
        </div>
      </div>

      <section className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className={`text-xl font-black uppercase tracking-widest opacity-60 ${currentTheme === Theme.LIGHT ? 'text-slate-700' : 'text-slate-400'}`}>Continue Reading</h2>
        </div>
        <div className="flex space-x-6 overflow-x-auto pb-6 scrollbar-hide">
          {MOCK_BOOKS.filter(b => b.progress && b.progress > 0).map(book => (
            <div 
              key={book.id} 
              onClick={() => { setCurrentBook(book); setStep(OnboardingStep.BOOK_ENTRY_GATE); }}
              className="flex-shrink-0 w-64 group cursor-pointer"
            >
              <div className={`relative mb-4 aspect-[2/3] rounded-3xl overflow-hidden shadow-2xl glass-panel !border-white/5 group-hover:scale-105 transition-all duration-500`}>
                <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
                <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/20">
                  <div className="h-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.8)]" style={{ width: `${book.progress}%` }}></div>
                </div>
              </div>
              <h3 className={`font-black text-lg truncate ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>{book.title}</h3>
              <p className={`text-sm font-bold opacity-40 uppercase tracking-wider ${currentTheme === Theme.LIGHT ? 'text-slate-700' : 'text-slate-400'}`}>{book.author}</p>
            </div>
          ))}
        </div>
      </section>

      {['Recommended for You', 'Trending', 'New from Authors'].map(section => (
        <section key={section} className="max-w-5xl mx-auto">
          <h2 className={`text-xl font-black uppercase tracking-widest mb-6 opacity-60 ${currentTheme === Theme.LIGHT ? 'text-slate-700' : 'text-slate-400'}`}>{section}</h2>
          <div className="flex space-x-6 overflow-x-auto pb-6 scrollbar-hide">
            {MOCK_BOOKS.map(book => (
              <div 
                key={`${section}-${book.id}`} 
                onClick={() => { setCurrentBook(book); setStep(OnboardingStep.BOOK_ENTRY_GATE); }}
                className="flex-shrink-0 w-48 group cursor-pointer"
              >
                <div className={`relative mb-4 aspect-[2/3] rounded-2xl overflow-hidden shadow-xl glass-panel !border-white/5 group-hover:scale-105 transition-all duration-500`}>
                  <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
                  {book.isVoiceEnabled && (
                    <div className="absolute top-3 right-3 p-2 rounded-full glass-panel !bg-black/40 !border-white/10">
                      <svg className="w-3 h-3 text-cyan-400" fill="currentColor" viewBox="0 0 20 20"><path d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414zm-2.829 2.828a1 1 0 011.415 0A5.983 5.983 0 0115 10a5.984 5.984 0 01-1.757 4.243 1 1 0 01-1.415-1.415A3.984 3.984 0 0013 10a3.983 3.983 0 00-1.172-2.828 1 1 0 010-1.415z"/></svg>
                    </div>
                  )}
                </div>
                <h3 className={`font-black text-base truncate ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>{book.title}</h3>
                <p className={`text-xs font-bold opacity-40 uppercase tracking-wider ${currentTheme === Theme.LIGHT ? 'text-slate-700' : 'text-slate-400'}`}>{book.author}</p>
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className={`fixed inset-0 z-[200] transition-all duration-700 ${isSearchActive ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className={`absolute inset-0 backdrop-blur-3xl ${currentTheme === Theme.LIGHT ? 'bg-white/95' : 'bg-black/95'}`}></div>
        <div className="relative h-full max-w-4xl mx-auto flex flex-col pt-12 px-6">
          <div className="flex items-center space-x-6 mb-12">
            <button 
              onClick={() => { setIsSearchActive(false); setSearchQuery(''); }}
              className={`p-4 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-glass ${currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white'}`}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <input 
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search books..."
              className={`flex-1 bg-transparent text-4xl font-black tracking-tighter border-none focus:ring-0 placeholder:opacity-20 ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
            />
          </div>
          <div className="flex-1 overflow-y-auto space-y-8 pb-20 scrollbar-hide">
            {filteredBooks.map(book => (
              <div 
                key={`search-${book.id}`} 
                onClick={() => { setCurrentBook(book); setStep(OnboardingStep.BOOK_ENTRY_GATE); setIsSearchActive(false); setSearchQuery(''); }}
                className="flex items-center space-x-8 group cursor-pointer"
              >
                <img src={book.cover} alt={book.title} className="w-20 h-28 object-cover rounded-xl shadow-lg group-hover:scale-105 transition-transform" />
                <div>
                  <h3 className={`text-2xl font-black tracking-tight ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>{book.title}</h3>
                  <p className="font-bold opacity-40 uppercase tracking-widest text-[10px] mb-2">{book.author}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const renderBookEntryGate = () => {
    if (!currentBook) return null;
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center px-6 text-center space-y-16 animate-in fade-in zoom-in-95 duration-700 ${currentTheme === Theme.LIGHT ? 'bg-[#FAF9F7]' : 'bg-[#020617]'}`}>
        <div className="space-y-4">
          <h1 className={`text-6xl font-black tracking-tighter ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>{currentBook.title}</h1>
          <p className="text-slate-500 uppercase tracking-[0.5em] text-xs font-black opacity-60">Declare Your Intent</p>
        </div>

        <div className="flex flex-col space-y-6 w-full max-sm">
          <button 
            onClick={() => setStep(OnboardingStep.BOOK_DETAIL)}
            className="w-full py-7 bg-cyan-500 text-black rounded-[2.5rem] font-black text-xl shadow-[0_20px_60px_rgba(34,211,238,0.4)] uppercase tracking-[0.4em] active:scale-95 transition-all flex items-center justify-center space-x-4"
          >
            <span>Read & Listen</span>
          </button>
          
          <button 
            onClick={() => {
              if (user.isGuest) setStep(OnboardingStep.AUTH);
              else setStep(OnboardingStep.INTERCEPT);
            }}
            className={`w-full py-7 glass-panel rounded-[2.5rem] font-black text-xl border-white/20 uppercase tracking-[0.4em] active:scale-95 transition-all ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
          >
            Clone My Voice
          </button>
        </div>

        <button 
          onClick={() => setStep(OnboardingStep.LIBRARY)}
          className={`py-4 rounded-full font-bold opacity-40 hover:opacity-100 transition-opacity ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
        >
          Return to Library
        </button>
      </div>
    );
  };

  const renderProfile = () => (
    <div className={`min-h-screen pt-16 px-6 space-y-12 animate-in slide-in-from-bottom-12 duration-700 ${currentTheme === Theme.LIGHT ? 'bg-[#FAF9F7]' : 'bg-[#020617]'}`}>
      <header className="flex items-center justify-between max-w-2xl mx-auto">
        <button onClick={() => setStep(OnboardingStep.LIBRARY)} className={`p-4 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-glass ${currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white'}`}>
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
        </button>
        <h2 className={`text-xl font-black uppercase tracking-[0.3em] opacity-40`}>Account</h2>
        <div className="w-14"></div>
      </header>

      <div className="max-w-xl mx-auto text-center space-y-8">
        <div className="relative inline-block">
          <div className={`w-32 h-32 rounded-[3.5rem] glass-panel p-1 border-2 ${currentTheme === Theme.LIGHT ? 'border-slate-200 shadow-xl' : 'border-white/10'}`}>
            {user.isGuest ? (
              <div className="w-full h-full flex items-center justify-center bg-cyan-500/10 text-cyan-400 rounded-[3.2rem]">
                <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
              </div>
            ) : (
              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`} alt="Avatar" className="w-full h-full object-cover rounded-[3.2rem]" />
            )}
          </div>
          {!user.isGuest && (
            <div className="absolute -bottom-2 -right-2 bg-cyan-500 text-black px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg">Verified</div>
          )}
        </div>

        <div className="space-y-1">
          <h3 className={`text-4xl font-black tracking-tighter ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>{user.isGuest ? 'Guest Reader' : user.email.split('@')[0]}</h3>
          <p className="text-slate-500 font-bold uppercase tracking-[0.3em] text-xs">{user.role}</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className={`p-6 glass-panel rounded-3xl text-left border-white/5 ${currentTheme === Theme.LIGHT ? '!bg-white/50' : ''}`}>
            <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-2">Reading Streak</p>
            <p className="text-2xl font-black">12 Days</p>
          </div>
          <div className={`p-6 glass-panel rounded-3xl text-left border-white/5 ${currentTheme === Theme.LIGHT ? '!bg-white/50' : ''}`}>
            <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-2">Books Finished</p>
            <p className="text-2xl font-black">4</p>
          </div>
        </div>

        <div className="space-y-4 pt-8">
          {user.isGuest ? (
            <button 
              onClick={() => setStep(OnboardingStep.AUTH)}
              className="w-full py-6 bg-cyan-500 text-black rounded-[2rem] font-black text-lg active:scale-95 transition-all shadow-xl shadow-cyan-500/20 uppercase tracking-widest"
            >
              Sign In to Save Progress
            </button>
          ) : (
            <>
              {user.role === UserRole.READER ? (
                <button 
                  onClick={() => setUser(prev => ({ ...prev, role: UserRole.AUTHOR }))}
                  className="w-full py-6 bg-violet-600 text-white rounded-[2rem] font-black text-lg active:scale-95 transition-all shadow-xl shadow-violet-600/20 uppercase tracking-widest"
                >
                  Become an Author
                </button>
              ) : (
                <button 
                  onClick={() => alert("Redirecting to Author Studio...")}
                  className="w-full py-6 bg-cyan-500 text-black rounded-[2rem] font-black text-lg active:scale-95 transition-all shadow-xl shadow-cyan-500/20 uppercase tracking-widest"
                >
                  Enter Author Studio
                </button>
              )}
              <button 
                onClick={() => { setUser({ id: 'guest_123', email: 'guest@voxera.io', role: UserRole.READER, isGuest: true }); setStep(OnboardingStep.LIBRARY); }}
                className={`w-full py-5 glass-panel rounded-[2rem] font-black text-xs uppercase tracking-[0.3em] opacity-40 hover:opacity-100 transition-all ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
              >
                Logout
              </button>
            </>
          )}
          <button 
            onClick={() => setIsPrefsOpen(true)}
            className={`w-full py-5 glass-panel rounded-[2rem] font-black text-xs uppercase tracking-[0.3em] transition-all ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
          >
            Preferences
          </button>
        </div>
      </div>
    </div>
  );

  const renderBookDetail = () => {
    if (!currentBook) return null;
    const isSaved = wishlist.includes(currentBook.id);
    const owned = isBookOwned(currentBook.id);

    return (
      <div className={`min-h-screen animate-in slide-in-from-right-12 duration-700 pb-32 overflow-x-hidden transition-colors duration-300`}>
        {/* Background Layer */}
        <div className="fixed inset-0 pointer-events-none">
          <img src={currentBook.cover} className="w-full h-full object-cover blur-[80px] opacity-10 scale-125" alt="Blur" />
          <div className={`absolute inset-0 bg-gradient-to-t ${currentTheme === Theme.LIGHT ? 'from-[#FAF9F7]' : 'from-[#020617]'} to-transparent opacity-80`}></div>
        </div>

        {/* Content Container */}
        <div className="relative max-w-4xl mx-auto px-6 pt-12 pb-20 space-y-16">
          <header className="flex items-center justify-between">
            <button 
              onClick={() => setStep(OnboardingStep.BOOK_ENTRY_GATE)}
              className={`p-4 rounded-full glass-panel !bg-black/10 hover:!bg-black/20 ${currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white'}`}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <div className="flex items-center space-x-3">
              <button 
                onClick={() => setWishlist(prev => isSaved ? prev.filter(id => id !== currentBook.id) : [...prev, currentBook.id])}
                className={`p-4 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-all ${isSaved ? 'text-rose-500' : (currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white')}`}
              >
                <svg className="w-6 h-6" fill={isSaved ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/></svg>
              </button>
            </div>
          </header>

          <div className="flex flex-col md:flex-row items-center md:items-start md:space-x-12 space-y-12 md:space-y-0">
            {/* Cover Column */}
            <div className="w-64 aspect-[2/3] rounded-3xl overflow-hidden shadow-[0_40px_100px_rgba(0,0,0,0.4)] flex-shrink-0 animate-float">
              <img src={currentBook.cover} className="w-full h-full object-cover" alt={currentBook.title} />
            </div>

            {/* Info Column */}
            <div className="flex-1 text-center md:text-left space-y-8">
              <div className="space-y-3">
                <div className="flex flex-wrap justify-center md:justify-start gap-2">
                  <span className="text-[10px] font-black text-cyan-400 uppercase tracking-[0.4em] mb-2 block">Voxera Original</span>
                  {currentBook.genre && <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border border-white/10 ${currentTheme === Theme.LIGHT ? 'bg-black/5 text-slate-600' : 'bg-white/5 text-slate-400'}`}>{currentBook.genre}</span>}
                </div>
                <h1 className={`text-5xl md:text-6xl font-black tracking-tighter leading-none ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>{currentBook.title}</h1>
                <p className="text-xl font-bold opacity-40 tracking-widest uppercase">{currentBook.author}</p>
                <div className="flex items-center justify-center md:justify-start space-x-2">
                  {[1, 2, 3, 4, 5].map(i => (
                    <svg key={i} className={`w-4 h-4 ${i <= Math.floor(currentBook.rating || 4.5) ? 'text-yellow-400' : 'text-white/10'}`} fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                  ))}
                  <span className="text-xs font-black opacity-30 ml-2">{currentBook.rating || 4.8} / 5.0</span>
                </div>
              </div>

              {/* Metadata Row */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-8 opacity-60">
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest mb-1">Duration</span>
                  <span className="font-bold">{currentBook.duration || '4h 15m'}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest mb-1">Length</span>
                  <span className="font-bold">{currentBook.pages || 208} pages</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest mb-1">Language</span>
                  <span className="font-bold">{currentBook.language || 'English'}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest mb-1">Year</span>
                  <span className="font-bold">{currentBook.year || 1988}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                <button 
                  onClick={() => { setStep(OnboardingStep.READER); setCurrentVoice(VoiceType.AUTHOR); startPlayback(VoiceType.AUTHOR); }}
                  className="flex-1 py-7 bg-cyan-500 text-black rounded-[2.5rem] font-black text-xl shadow-[0_20px_60px_rgba(34,211,238,0.4)] uppercase tracking-[0.4em] active:scale-95 transition-all flex items-center justify-center space-x-4"
                >
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd"/></svg>
                  <span>{owned ? 'Start Session' : 'Preview Now'}</span>
                </button>
                {!owned && (
                  <button 
                    onClick={handlePurchase}
                    className={`flex-1 py-7 glass-panel rounded-[2.5rem] font-black text-xl border-white/20 uppercase tracking-[0.4em] active:scale-95 transition-all ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
                  >
                    Unlock Narrative
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Detailed Sections */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 pt-8">
            <div className="md:col-span-2 space-y-12">
              <section className="space-y-6">
                <h3 className={`text-xl font-black uppercase tracking-[0.3em] opacity-40`}>Synopsis</h3>
                <p className={`${currentTheme === Theme.LIGHT ? 'text-slate-700' : 'text-slate-400'} leading-relaxed font-medium text-lg font-serif`}>
                  {currentBook.description}
                </p>
              </section>

              <section className="space-y-6">
                <h3 className={`text-xl font-black uppercase tracking-[0.3em] opacity-40`}>Identity Cloning</h3>
                <div className={`p-8 glass-panel rounded-[2.5rem] space-y-6 border-white/5 ${currentTheme === Theme.LIGHT ? '!bg-white/50' : ''}`}>
                  <p className="text-sm opacity-60 leading-relaxed font-medium">Use our proprietary Glasphonic Identity engine to clone your own voice or any verified neural signature to experience this narrative.</p>
                  <button 
                    onClick={() => { 
                      if (user.isGuest) setStep(OnboardingStep.AUTH);
                      else setStep(OnboardingStep.INTERCEPT);
                    }}
                    className={`w-full py-5 bg-white/5 border border-white/10 rounded-2xl font-black text-xs uppercase tracking-[0.4em] hover:bg-white/10 transition-all ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
                  >
                    Deploy Neural Clone
                  </button>
                </div>
              </section>
            </div>

            <div className="space-y-12">
              <section className="space-y-6">
                <h3 className={`text-xl font-black uppercase tracking-[0.3em] opacity-40`}>The Creator</h3>
                <div className="flex items-center space-x-4">
                  <div className="w-16 h-16 rounded-full bg-cyan-500/10 flex items-center justify-center border border-cyan-500/20">
                    <svg className="w-8 h-8 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                  </div>
                  <div>
                    <p className={`font-black text-lg ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>{currentBook.author}</p>
                    <p className="text-[10px] font-black uppercase tracking-widest opacity-40">Original Narrative</p>
                  </div>
                </div>
                <p className="text-xs opacity-50 leading-loose italic">{currentBook.authorBio || 'A masterful storyteller whose works have captured the human spirit for generations.'}</p>
              </section>

              <section className="space-y-6">
                <h3 className={`text-xl font-black uppercase tracking-[0.3em] opacity-40`}>Identity Flow</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-black uppercase tracking-widest">
                    <span className="opacity-30">Pacing</span>
                    <span className="text-cyan-400">Adaptive</span>
                  </div>
                  <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                    <div className="h-full bg-cyan-400 w-[85%] rounded-full shadow-[0_0_10px_rgba(34,211,238,0.5)]"></div>
                  </div>
                  <div className="flex items-center justify-between text-xs font-black uppercase tracking-widest">
                    <span className="opacity-30">Clarity</span>
                    <span className="text-violet-400">HD-98</span>
                  </div>
                  <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                    <div className="h-full bg-violet-400 w-[98%] rounded-full shadow-[0_0_10px_rgba(167,139,250,0.5)]"></div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <section className="pt-12 space-y-8">
             <h3 className={`text-xl font-black uppercase tracking-[0.3em] opacity-40`}>Related Narratives</h3>
             <div className="flex space-x-6 overflow-x-auto pb-8 scrollbar-hide">
               {MOCK_BOOKS.filter(b => b.id !== currentBook.id).map(book => (
                 <div key={book.id} onClick={() => { setCurrentBook(book); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="w-32 flex-shrink-0 space-y-3 cursor-pointer group">
                   <div className="aspect-[2/3] rounded-2xl overflow-hidden shadow-lg group-hover:scale-105 transition-transform duration-500">
                     <img src={book.cover} className="w-full h-full object-cover" alt={book.title} />
                   </div>
                   <p className="text-[10px] font-black uppercase tracking-widest truncate opacity-60">{book.title}</p>
                 </div>
               ))}
             </div>
          </section>
        </div>
      </div>
    );
  };

  const renderReader = () => (
    <div className={`flex flex-col h-screen overflow-hidden transition-colors duration-400`}>
      <header className={`fixed top-0 left-0 right-0 z-50 px-6 py-4 transition-all duration-500 flex items-center justify-between ${isControlsVisible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0'}`}>
        <div className="flex items-center space-x-4">
          <button onClick={() => setStep(OnboardingStep.BOOK_DETAIL)} className={`p-2 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-glass ${currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white/70'}`}>
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div className="flex flex-col">
            <span className={`text-xs font-black uppercase tracking-[0.2em] opacity-50`}>{currentBook?.title}</span>
            <span className={`text-[10px] font-bold uppercase tracking-[0.1em] opacity-30`}>Identity Session</span>
          </div>
        </div>
        <button onClick={() => setIsPrefsOpen(true)} className={`p-2 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-glass flex items-center justify-center w-10 h-10 ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>
          <span className="font-serif font-bold text-lg leading-none">Aa</span>
        </button>
      </header>

      <main 
        ref={readerScrollRef} 
        onClick={handleReaderTap}
        onTouchStart={handleReaderTap}
        className={`flex-1 overflow-y-auto px-6 md:px-12 py-32 max-w-4xl mx-auto w-full scroll-smooth scrollbar-hide transition-colors duration-400`}
        style={{ backgroundColor: currentTheme === Theme.LIGHT ? 'var(--bg-surface)' : 'var(--bg-primary)' }}
      >
        <div className="text-4xl md:text-5xl lg:text-6xl leading-[1.7] font-serif transition-all duration-1000">
          {(currentBook?.text || "").split(' ').map((word, i) => (
            <span 
              key={i} 
              data-word-index={i}
              className={`mr-4 mb-4 inline-block transition-all duration-500 cursor-default ${i === currentWordIndex ? (currentVoice === VoiceType.AUTHOR ? 'word-active-cyan' : 'word-active-violet') : 'opacity-20 font-light'} ${score?.missedWords.includes(word.replace(/[.,]/g, "").toLowerCase()) ? 'decoration-rose-500/30 decoration-wavy underline underline-offset-8' : ''}`}
            >
              {word}
            </span>
          ))}
        </div>
        <div className="h-96 md:h-80"></div>
      </main>

      <div onClick={(e) => e.stopPropagation()} className={`fixed bottom-8 md:bottom-12 left-1/2 -translate-x-1/2 z-50 transition-all duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] ${isControlsVisible ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-64 opacity-0 scale-90'}`}>
        <div className={`glass-panel h-auto md:h-32 px-6 md:px-14 py-6 md:py-0 rounded-[3rem] md:rounded-full flex flex-col md:flex-row items-center justify-center space-y-6 md:space-y-0 md:space-x-12 backdrop-blur-3xl w-[calc(100vw-3rem)] md:w-auto md:min-w-[720px] ${currentTheme === Theme.LIGHT ? '!bg-[#FFF9F0]/60 !border-black/5' : ''}`}>
          <div className="flex items-center justify-between w-full md:w-auto md:space-x-12">
            <div className={`flex items-center rounded-full p-2 border ${currentTheme === Theme.LIGHT ? 'bg-black/5 border-black/5' : 'bg-white/5 border-white/5'} order-1 md:order-none`}>
              <button onClick={() => { setCurrentVoice(VoiceType.AUTHOR); isManuallyRevealed && revealControls(); }} className={`w-12 h-12 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-all ${currentVoice === VoiceType.AUTHOR ? 'bg-cyan-500 text-black shadow-lg shadow-cyan-500/30' : 'opacity-40 hover:opacity-100'}`}>
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2a8 8 0 100 16 8 8 0 000-16zm1 11H9v-2h2v2zm0-4H9V5h2v4z"/></svg>
              </button>
              <button 
                onClick={() => { 
                  if (!userAudioBlob) setStep(OnboardingStep.INTERCEPT); 
                  else { setCurrentVoice(VoiceType.USER); isManuallyRevealed && revealControls(); }
                }} 
                className={`w-12 h-12 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-all ${currentVoice === VoiceType.USER ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/30' : 'opacity-40 hover:opacity-100'}`}
              >
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"/></svg>
              </button>
            </div>
            <button onClick={handlePlayClick} className={`flex-shrink-0 w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center transition-all active:scale-90 hover:scale-105 order-2 md:order-none ${currentVoice === VoiceType.AUTHOR ? 'bg-cyan-500 text-black shadow-cyan-500/40' : 'bg-violet-600 text-white shadow-violet-600/40'}`}>
              {isPlaying ? <svg className="w-10 h-10 md:w-12 md:h-12" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd"/></svg> : <svg className="w-10 h-10 md:w-12 md:h-12" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd"/></svg>}
            </button>
            <button onClick={() => { setIsExpanded(true); isManuallyRevealed && revealControls(); }} className={`p-4 md:p-5 rounded-full hover:bg-black/5 transition-colors order-3 md:order-none opacity-40 hover:opacity-100`}>
              <svg className="w-8 h-8 md:w-10 md:h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z"/></svg>
            </button>
          </div>
          <div className="flex items-center justify-center space-x-12 md:space-x-12 w-full md:w-auto">
            <button onClick={() => handleSeek('backward')} className={`p-4 md:p-3 rounded-full hover:bg-black/5 transition-colors active:scale-90 opacity-40 hover:opacity-100`}>
              <svg className="w-10 h-10 md:w-8 md:h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12.066 11.2a1 1 0 000 1.6l5.334 4A1 1 0 0019 16V8a1 1 0 00-1.6-.8l-5.334 4zM4.066 11.2a1 1 0 000 1.6l5.334 4A1 1 0 0011 16V8a1 1 0 00-1.6-.8l-5.334 4z"/></svg>
            </button>
            <div className="hidden lg:flex flex-col items-center justify-center min-w-[120px]">
              {isPlaying ? renderWaveform() : <div className={`text-[12px] font-black uppercase tracking-[0.25em] opacity-20`}>{pausedAtRef.current > 0 ? 'Paused' : 'Ready'}</div>}
            </div>
            <button onClick={() => handleSeek('forward')} className={`p-4 md:p-3 rounded-full hover:bg-black/5 transition-colors active:scale-90 opacity-40 hover:opacity-100`}>
              <svg className="w-10 h-10 md:w-8 md:h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M11.933 12.8a1 1 0 000-1.6l-5.334-4A1 1 0 005 8v8a1 1 0 001.6.8l5.334-4zM19.933 12.8a1 1 0 000-1.6l-5.334-4A1 1 0 0013 8v8a1 1 0 001.6.8l5.334-4z"/></svg>
            </button>
          </div>
        </div>
      </div>

      <div className={`fixed inset-0 z-[100] transition-all duration-700 overflow-hidden ${isExpanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsExpanded(false)}></div>
        <div className={`absolute bottom-0 left-0 right-0 glass-panel !bg-[#020617]/90 backdrop-blur-3xl rounded-t-[3rem] p-10 border-t border-white/5 transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] ${isExpanded ? 'translate-y-0' : 'translate-y-full'}`}>
          <div className="w-12 h-1.5 bg-white/10 rounded-full mx-auto mb-8 cursor-pointer" onClick={() => setIsExpanded(false)}></div>
          <div className="max-w-xl mx-auto space-y-12">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h3 className="text-2xl font-black text-white italic tracking-tighter">Session Hub</h3>
                <p className="text-[10px] font-bold text-white/30 uppercase tracking-[0.3em]">Identity & Narrative Config</p>
              </div>
              <button onClick={() => { stopAudio(true); handleScoreAnalysis(); setIsExpanded(false); }} className="px-6 py-2 rounded-full bg-rose-600 text-white text-[11px] font-black uppercase tracking-widest shadow-xl shadow-rose-600/20 active:scale-95 transition-all">Analyze Flow</button>
            </div>
            <div className="flex justify-center pt-4">
              <button onClick={() => setIsExpanded(false)} className="text-[11px] font-black text-white/30 uppercase tracking-[0.5em] hover:text-white transition-colors">Return to Reader</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderIntercept = () => (
    <div className={`min-h-screen flex flex-col items-center justify-center px-6 text-center space-y-12 animate-in fade-in duration-1000 ${currentTheme === Theme.LIGHT ? 'bg-[#FAF9F7]' : 'bg-[#020617]'}`}>
      <div className="space-y-4">
        <h1 className={`text-6xl font-black tracking-tighter ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>Your voice, <span className="text-cyan-400">their words.</span></h1>
        <p className={`text-xl max-w-lg mx-auto ${currentTheme === Theme.LIGHT ? 'text-slate-600' : 'text-slate-400'}`}>Experience literature like never before. Clone your voice and have it read your favorite books back to you.</p>
      </div>
      <div className="flex flex-col space-y-4 w-full max-sm">
        <button 
          onClick={() => setStep(OnboardingStep.TEASER)}
          className="px-12 py-6 bg-cyan-500 text-black rounded-full font-black text-xl hover:scale-105 active:scale-95 transition-all shadow-2xl shadow-cyan-500/20"
        >
          Begin Synthesis
        </button>
        <button 
          onClick={() => setStep(OnboardingStep.LIBRARY)}
          className={`py-4 rounded-full font-bold opacity-40 hover:opacity-100 transition-opacity ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}
        >
          Return to Library
        </button>
      </div>
    </div>
  );

  const renderTeaser = () => (
    <div className={`min-h-screen flex flex-col items-center justify-center px-6 text-center space-y-12 animate-in slide-in-from-bottom-12 duration-700 ${currentTheme === Theme.LIGHT ? 'bg-[#FAF9F7]' : 'bg-[#020617]'}`}>
      <div className="w-24 h-24 bg-violet-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-violet-600/40">
        <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"/></svg>
      </div>
      <div className="space-y-2">
        <h2 className={`text-4xl font-black tracking-tight ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>Identity Synthesis</h2>
        <p className="text-slate-500 uppercase tracking-[0.4em] text-[10px] font-black">Powered by Gemini Ultra</p>
      </div>
      <p className={`max-sm ${currentTheme === Theme.LIGHT ? 'text-slate-600' : 'text-slate-400'}`}>We need a short sample of your voice to create your unique acoustic fingerprint. This process is secure and happens entirely on-device.</p>
      <button 
        onClick={() => {
          if (user.isGuest) setStep(OnboardingStep.AUTH);
          else setStep(OnboardingStep.CAPTURE);
        }}
        className="w-full max-sm py-5 bg-violet-600 text-white rounded-2xl font-black text-lg shadow-xl shadow-violet-600/20 active:scale-95 transition-all"
      >
        Continue to Capture
      </button>
    </div>
  );

  const renderAuth = () => {
    const handleLogin = () => {
      if (!emailInput || !passwordInput) return alert("Please fill in all fields.");
      setUser({ id: 'user_456', email: emailInput, role: UserRole.READER, isGuest: false });
      setStep(OnboardingStep.LIBRARY);
    };

    return (
      <div className={`min-h-screen flex flex-col items-center justify-center px-8 space-y-10 animate-in fade-in duration-700 ${currentTheme === Theme.LIGHT ? 'bg-[#FAF9F7]' : 'bg-[#020617]'}`}>
        <div className="w-full max-w-md space-y-8">
          <header className="flex items-center justify-between mb-8">
            <button onClick={() => setStep(OnboardingStep.LIBRARY)} className={`p-4 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-glass ${currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white'}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
            </button>
            <h2 className={`text-xl font-black uppercase tracking-[0.3em] opacity-40`}>Sign In</h2>
            <div className="w-14"></div>
          </header>
          
          <div className="space-y-2">
            <h2 className={`text-4xl font-black tracking-tighter ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>Identity Vault</h2>
            <p className="text-xs text-slate-500 uppercase tracking-widest font-black">Secure Access Required</p>
          </div>
          <div className="space-y-4">
            <input 
              type="email" 
              placeholder="Email Address" 
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className={`w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 focus:ring-2 focus:ring-cyan-500 outline-none transition-all ${currentTheme === Theme.LIGHT ? 'bg-black/5 border-black/5 text-slate-900' : 'text-white'}`} 
            />
            <input 
              type="password" 
              placeholder="Password" 
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              className={`w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 focus:ring-2 focus:ring-cyan-500 outline-none transition-all ${currentTheme === Theme.LIGHT ? 'bg-black/5 border-black/5 text-slate-900' : 'text-white'}`} 
            />
          </div>
          <button 
            onClick={handleLogin}
            className="w-full py-5 bg-cyan-500 text-black rounded-2xl font-black text-lg active:scale-95 transition-all"
          >
            Create Identity
          </button>
          <p className="text-center text-xs opacity-40">By continuing, you agree to our Terms of Identity Synthesis.</p>
        </div>
      </div>
    );
  };

  const renderCapture = () => (
    <div className={`min-h-screen flex items-center justify-center px-6 ${currentTheme === Theme.LIGHT ? 'bg-[#FAF9F7]' : 'bg-[#020617]'}`}>
      <div className="w-full max-w-xl">
        <header className="flex items-center justify-between mb-8 absolute top-8 left-6 right-6">
          <button onClick={() => setStep(OnboardingStep.TEASER)} className={`p-4 rounded-full glass-panel !bg-black/5 hover:!bg-black/10 transition-glass ${currentTheme === Theme.LIGHT ? 'text-slate-800' : 'text-white'}`}>
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </button>
        </header>
        <VoiceRecorder 
          targetText={CLONE_TARGET_TEXT}
          onRecordingComplete={(blob) => {
            setUserAudioBlob(blob);
            setStep(OnboardingStep.PREVIEW);
          }}
        />
      </div>
    </div>
  );

  const renderPreview = () => (
    <div className={`min-h-screen flex flex-col items-center justify-center px-6 text-center space-y-12 animate-in zoom-in-95 duration-700 ${currentTheme === Theme.LIGHT ? 'bg-[#FAF9F7]' : 'bg-[#020617]'}`}>
      <div className="w-full max-w-md space-y-12">
        <div className="space-y-4">
          <div className="w-24 h-24 bg-cyan-500/20 rounded-[2rem] flex items-center justify-center mx-auto">
             <svg className="w-12 h-12 text-cyan-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
          </div>
          <h2 className={`text-5xl font-black tracking-tighter ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>Sync Verified</h2>
          <p className="text-slate-500 font-medium opacity-80">Acoustic fingerprint matches signature patterns.</p>
        </div>

        <div className="space-y-4">
          <div className={`p-8 glass-panel rounded-[2.5rem] flex items-center justify-between group hover:bg-white/5 transition-glass`}>
            <div className="text-left">
              <span className="text-[10px] font-black text-cyan-400 uppercase tracking-[0.4em]">Primary Profile</span>
              <p className={`font-bold text-2xl tracking-tight ${currentTheme === Theme.LIGHT ? 'text-slate-900' : 'text-white'}`}>Neural Clone v1</p>
            </div>
            <button 
              onClick={() => userAudioBlob && playRawBlob(userAudioBlob)} 
              className="bg-cyan-500 p-6 rounded-[2rem] shadow-[0_20px_40px_rgba(34,211,238,0.3)] hover:scale-105 active:scale-95 transition-all"
            >
              <svg className="w-8 h-8 text-black" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
            </button>
          </div>
        </div>

        <div className="flex flex-col space-y-6 pt-6">
          <button 
            onClick={() => { setCurrentVoice(VoiceType.USER); setStep(OnboardingStep.READER); startPlayback(VoiceType.USER); }} 
            className="w-full py-7 bg-violet-600 text-white rounded-[2.5rem] font-black text-xl shadow-[0_20px_60px_rgba(124,58,237,0.3)] uppercase tracking-[0.4em] active:scale-95 transition-all"
          >
            Deploy Identity
          </button>
          <button onClick={() => setStep(OnboardingStep.CAPTURE)} className="text-slate-500 font-black text-xs uppercase tracking-[0.5em] hover:text-white transition-colors">
            Recalibrate Signal
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen selection:bg-cyan-500/40 selection:text-cyan-100 transition-colors duration-400`}>
      {step === OnboardingStep.LIBRARY && renderLibrary()}
      {step === OnboardingStep.BOOK_ENTRY_GATE && renderBookEntryGate()}
      {step === OnboardingStep.PROFILE && renderProfile()}
      {step === OnboardingStep.BOOK_DETAIL && renderBookDetail()}
      {step === OnboardingStep.INTERCEPT && renderIntercept()}
      {step === OnboardingStep.TEASER && renderTeaser()}
      {step === OnboardingStep.AUTH && renderAuth()}
      {step === OnboardingStep.CAPTURE && renderCapture()}
      {step === OnboardingStep.PREVIEW && renderPreview()}
      {step === OnboardingStep.READER && renderReader()}

      {/* Global Reading Preferences Bottom Sheet */}
      <div className={`fixed inset-0 z-[110] transition-all duration-500 ${isPrefsOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setIsPrefsOpen(false)}></div>
        <div className={`absolute bottom-0 left-0 right-0 glass-panel rounded-t-[2.5rem] p-8 border-t border-white/5 transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] max-h-[35vh] flex flex-col ${isPrefsOpen ? 'translate-y-0' : 'translate-y-full'} ${currentTheme === Theme.LIGHT ? '!bg-[#FAF9F7]/95 !border-black/5 text-slate-900' : '!bg-black/90 text-white'}`}>
          <div className={`w-12 h-1.5 rounded-full mx-auto mb-6 ${currentTheme === Theme.LIGHT ? 'bg-slate-300' : 'bg-white/10'}`}></div>
          <div className="max-w-md mx-auto w-full space-y-8">
            <h3 className={`text-center text-sm font-bold uppercase tracking-[0.3em] opacity-40`}>Reading Preferences</h3>
            <div className="space-y-4">
              <p className="text-[10px] font-black uppercase tracking-widest opacity-60">Theme</p>
              <div className={`flex p-1 rounded-2xl ${currentTheme === Theme.LIGHT ? 'bg-black/5' : 'bg-white/5'}`}>
                <button onClick={() => { setCurrentTheme(Theme.DARK); setIsPrefsOpen(false); }} className={`flex-1 py-3 rounded-xl flex items-center justify-center space-x-2 transition-all ${currentTheme === Theme.DARK ? 'bg-slate-900 text-white shadow-xl' : 'opacity-40 hover:opacity-100'}`}>
                  <span className="text-xl">🌙</span><span className="text-xs font-black uppercase tracking-wider">Dark</span>
                </button>
                <button onClick={() => { setCurrentTheme(Theme.LIGHT); setIsPrefsOpen(false); }} className={`flex-1 py-3 rounded-xl flex items-center justify-center space-x-2 transition-all ${currentTheme === Theme.LIGHT ? 'bg-white text-slate-900 shadow-xl' : 'opacity-40 hover:opacity-100'}`}>
                  <span className="text-xl">☀️</span><span className="text-xs font-black uppercase tracking-wider">Light</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Global Unlock / Purchase Bottom Sheet */}
      <div className={`fixed inset-0 z-[120] transition-all duration-500 ${isUnlockModalOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-black/40 backdrop-blur-md" onClick={() => setIsUnlockModalOpen(false)}></div>
        <div className={`absolute bottom-0 left-0 right-0 glass-panel rounded-t-[3rem] p-10 border-t border-white/5 transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] flex flex-col ${isUnlockModalOpen ? 'translate-y-0' : 'translate-y-full'} ${currentTheme === Theme.LIGHT ? '!bg-[#FFF9F0]/95 !border-black/5 text-slate-900' : '!bg-black/90 text-white'}`}>
          <div className={`w-12 h-1.5 rounded-full mx-auto mb-8 ${currentTheme === Theme.LIGHT ? 'bg-slate-300' : 'bg-white/10'}`}></div>
          <div className="max-w-lg mx-auto w-full text-center space-y-10 pb-6">
            <div className="space-y-3">
               <span className="text-[10px] font-black text-cyan-400 uppercase tracking-[0.5em]">Preview Session Paused</span>
               <h2 className="text-4xl font-black tracking-tighter leading-tight">Unlock Full Narrative Access</h2>
               <p className="text-sm opacity-60 leading-relaxed max-w-sm mx-auto">You've reached the limit of your preview session for <span className="font-bold">{currentBook?.title}</span>. Unlock full access to continue your immersive reading experience.</p>
            </div>
            
            <div className={`p-6 rounded-3xl space-y-4 border ${currentTheme === Theme.LIGHT ? 'bg-black/5 border-black/5' : 'bg-white/5 border-white/10'}`}>
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-widest">
                 <span className="opacity-40">Narrative Identity</span>
                 <span className="text-cyan-400">Unlimited</span>
              </div>
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-widest">
                 <span className="opacity-40">Read-Along Flow</span>
                 <span className="text-violet-400">Enabled</span>
              </div>
            </div>

            <div className="flex flex-col space-y-4">
              <button 
                onClick={handlePurchase}
                className="w-full py-6 bg-cyan-500 text-black rounded-[2rem] font-black text-xl shadow-2xl shadow-cyan-500/20 uppercase tracking-[0.3em] active:scale-95 transition-all"
              >
                Unlock Book
              </button>
              <button 
                onClick={() => { setIsUnlockModalOpen(false); setStep(OnboardingStep.LIBRARY); }}
                className="text-xs font-black uppercase tracking-[0.4em] opacity-40 hover:opacity-100 transition-opacity"
              >
                Return to Library
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
