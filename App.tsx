
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { OnboardingStep, VoiceType, Book, ScoreResult } from './types';
import { getTTSAudio, decodeBase64Audio, decodeAudioData, analyzeReadingScore } from './services/gemini';
import VoiceRecorder from './components/VoiceRecorder';

const MOCK_BOOK: Book = {
  id: '1',
  title: 'The Alchemist',
  author: 'Paulo Coelho',
  cover: 'https://picsum.photos/400/600',
  text: 'The boy name was Santiago. He arrived with his herd at an abandoned church just as night was falling. The roof had fallen in long ago, and a huge sycamore had grown on the spot where the sacristy had once stood.'
};

const CLONE_TARGET_TEXT = "I agree to let Voxera clone my voice. This allows me to hear my favorite books read back in my own unique tone, enhancing my learning and focus. My voice is personal to me, and I trust Voxera to keep it secure and used only for my personal listening experience.";

const App: React.FC = () => {
  const [step, setStep] = useState<OnboardingStep>(OnboardingStep.INTERCEPT);
  const [currentVoice, setCurrentVoice] = useState<VoiceType>(VoiceType.AUTHOR);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState(-1);
  const [score, setScore] = useState<ScoreResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  
  // Speech recognition for read-along scoring
  const recognitionRef = useRef<any>(null);
  const capturedTranscriptRef = useRef<string>("");

  // Initialize Audio Context on demand
  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    return audioContextRef.current;
  }, []);

  const playTTS = async (text: string, voice: VoiceType) => {
    const voiceName = voice === VoiceType.AUTHOR ? 'Kore' : 'Puck'; // Kore=Author, Puck=User Simulation
    const base64Audio = await getTTSAudio(text, voiceName);
    
    if (base64Audio) {
      const ctx = getAudioContext();
      const bytes = decodeBase64Audio(base64Audio);
      const buffer = await decodeAudioData(bytes, ctx);
      
      stopAudio();
      
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      
      source.onended = () => {
        setIsPlaying(false);
        setCurrentWordIndex(-1);
        if (recognitionRef.current) {
          recognitionRef.current.stop();
        }
      };

      audioBufferRef.current = buffer;
      audioSourceRef.current = source;
      startTimeRef.current = ctx.currentTime;
      source.start();
      setIsPlaying(true);
      
      // Start Word Highlighting Animation
      const words = text.split(' ');
      const avgWordDuration = buffer.duration / words.length;
      
      let index = 0;
      const highlightTimer = window.setInterval(() => {
        if (index < words.length) {
          setCurrentWordIndex(index);
          index++;
        } else {
          clearInterval(highlightTimer);
        }
      }, avgWordDuration * 1000);
      
      timerRef.current = highlightTimer;

      // Start Speech Recognition for Scoring (if in Reader mode)
      if (step === OnboardingStep.READER && 'webkitSpeechRecognition' in window) {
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

  const stopAudio = () => {
    if (audioSourceRef.current) {
      audioSourceRef.current.stop();
      audioSourceRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    setIsPlaying(false);
  };

  const handleScoreAnalysis = async () => {
    if (!capturedTranscriptRef.current) return;
    setIsAnalyzing(true);
    const result = await analyzeReadingScore(MOCK_BOOK.text, capturedTranscriptRef.current);
    setScore(result);
    setIsAnalyzing(false);
  };

  // UI Handlers
  const handleTeaserStart = () => {
    setStep(OnboardingStep.TEASER);
    playTTS(MOCK_BOOK.text, VoiceType.AUTHOR);
  };

  const handleCaptureComplete = (blob: Blob) => {
    setStep(OnboardingStep.PREVIEW);
  };

  // Rendering logic
  const renderIntercept = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 text-center bg-gradient-to-br from-blue-600 to-indigo-900 text-white">
      <div className="mb-8 p-4 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20">
        <img src={MOCK_BOOK.cover} alt="Cover" className="w-48 h-72 object-cover rounded-lg shadow-2xl mb-4 mx-auto" />
        <h2 className="text-sm font-semibold tracking-widest uppercase opacity-75">New Release</h2>
        <h1 className="text-3xl font-bold mt-1">{MOCK_BOOK.title}</h1>
        <p className="opacity-80 italic">by {MOCK_BOOK.author}</p>
      </div>
      
      <div className="space-y-4 w-full max-w-sm">
        <h2 className="text-xl font-medium">Before you read... hear this book</h2>
        <button 
          onClick={handleTeaserStart}
          className="w-full py-4 bg-white text-blue-700 rounded-xl font-bold text-lg shadow-xl hover:bg-gray-100 transition-all flex items-center justify-center space-x-2"
        >
          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
          <span>Hear the Author (30 sec)</span>
        </button>
        <button 
          onClick={() => setStep(OnboardingStep.AUTH)}
          className="w-full py-4 bg-blue-500/30 text-white border border-white/30 rounded-xl font-bold text-lg backdrop-blur-sm hover:bg-blue-500/40 transition-all flex items-center justify-center space-x-2"
        >
          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" /></svg>
          <span>Hear it in my voice</span>
        </button>
      </div>
    </div>
  );

  const renderTeaser = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 bg-white">
      <div className="w-full max-w-lg">
        <div className="flex items-center space-x-4 mb-8">
          <img src={MOCK_BOOK.cover} className="w-16 h-24 object-cover rounded shadow" alt="Cover" />
          <div>
            <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Read by the Author</span>
            <h1 className="text-xl font-bold">{MOCK_BOOK.title}</h1>
            <p className="text-gray-500 text-sm">Now Playing Sample</p>
          </div>
        </div>

        <div className="relative p-6 bg-gray-50 rounded-2xl border border-gray-100 mb-8 min-h-[200px] flex flex-wrap content-start">
          {MOCK_BOOK.text.split(' ').map((word, i) => (
            <span 
              key={i} 
              className={`mr-1.5 mb-1.5 transition-all duration-300 ${i === currentWordIndex ? 'text-blue-600 font-bold scale-110' : 'text-gray-400'}`}
            >
              {word}
            </span>
          ))}
        </div>

        <div className="flex flex-col space-y-3">
          <button 
            onClick={() => { stopAudio(); setStep(OnboardingStep.AUTH); }}
            className="w-full py-4 bg-blue-600 text-white rounded-xl font-bold text-lg shadow-lg hover:bg-blue-700 transition-all"
          >
            Continue Listening
          </button>
          <button 
            onClick={() => { stopAudio(); setStep(OnboardingStep.CAPTURE); }}
            className="w-full py-4 bg-gray-100 text-gray-700 rounded-xl font-bold text-lg hover:bg-gray-200 transition-all"
          >
            Switch to my voice
          </button>
        </div>
      </div>
    </div>
  );

  const renderAuth = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 bg-white text-center">
      <div className="w-full max-w-sm space-y-8">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">One final step</h2>
          <p className="text-gray-500 mt-2">Create an account to save your voice profile securely.</p>
        </div>

        <div className="space-y-4">
          <button onClick={() => setStep(OnboardingStep.CAPTURE)} className="w-full flex items-center justify-center space-x-3 py-3 px-4 border border-gray-300 rounded-xl hover:bg-gray-50 transition-all">
             <img src="https://www.gstatic.com/images/branding/product/1x/gsa_512dp.png" className="w-5 h-5" alt="G" />
             <span className="font-semibold text-gray-700">Continue with Google</span>
          </button>
          <button onClick={() => setStep(OnboardingStep.CAPTURE)} className="w-full py-3 px-4 bg-gray-900 text-white rounded-xl font-semibold hover:bg-gray-800 transition-all">
             Continue with Email
          </button>
        </div>
        
        <p className="text-xs text-gray-400 px-8">By continuing, you agree to our Terms of Service and Privacy Policy regarding voice biometric data.</p>
      </div>
    </div>
  );

  const renderCapture = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 bg-gray-50">
      <div className="w-full max-w-lg mb-8 text-center">
        <h2 className="text-2xl font-bold mb-2">Voice Embedding</h2>
        <p className="text-gray-500">Read this short paragraph aloud. We'll match your voice—nothing else.</p>
      </div>
      <VoiceRecorder targetText={CLONE_TARGET_TEXT} onRecordingComplete={handleCaptureComplete} />
      <div className="mt-8 flex items-center space-x-2 text-xs text-gray-400">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
        <span>End-to-end encrypted voice processing</span>
      </div>
    </div>
  );

  const renderPreview = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 bg-white text-center">
      <div className="w-full max-w-sm space-y-12">
        <div className="space-y-2">
           <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600 mb-4">
              <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
           </div>
           <h2 className="text-2xl font-bold">Voice Cloned!</h2>
           <p className="text-gray-500">Listen to the comparison</p>
        </div>

        <div className="space-y-4">
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between">
            <div className="text-left">
              <span className="text-xs font-bold text-gray-400 uppercase">Author</span>
              <p className="font-semibold">Paulo Coelho</p>
            </div>
            <button onClick={() => playTTS("This is how Paulo Coelho sounds.", VoiceType.AUTHOR)} className="text-blue-600 bg-blue-50 p-3 rounded-full hover:bg-blue-100">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
            </button>
          </div>

          <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 flex items-center justify-between">
            <div className="text-left">
              <span className="text-xs font-bold text-blue-400 uppercase">My Voice</span>
              <p className="font-semibold text-blue-900">User Profile V1</p>
            </div>
            <button onClick={() => playTTS("This is how your cloned voice sounds.", VoiceType.USER)} className="text-white bg-blue-600 p-3 rounded-full hover:bg-blue-700">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
            </button>
          </div>
        </div>

        <div className="flex flex-col space-y-3">
          <button onClick={() => setStep(OnboardingStep.READER)} className="w-full py-4 bg-blue-600 text-white rounded-xl font-bold text-lg shadow-lg">
            Use my voice
          </button>
          <button onClick={() => setStep(OnboardingStep.CAPTURE)} className="w-full py-3 text-gray-500 font-semibold text-sm">
            Re-record
          </button>
        </div>
      </div>
    </div>
  );

  const renderReader = () => (
    <div className="flex flex-col min-h-screen bg-white">
      {/* Header */}
      <header className="p-4 border-b flex items-center justify-between sticky top-0 bg-white z-10">
        <div className="flex items-center space-x-3">
          <button onClick={() => setStep(OnboardingStep.INTERCEPT)} className="text-gray-500">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div>
            <h1 className="text-sm font-bold">{MOCK_BOOK.title}</h1>
            <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold">Chapter 1</p>
          </div>
        </div>
        <div className="flex items-center bg-gray-100 p-1 rounded-full border">
          <button 
            onClick={() => setCurrentVoice(VoiceType.AUTHOR)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${currentVoice === VoiceType.AUTHOR ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
          >
            Author
          </button>
          <button 
            onClick={() => setCurrentVoice(VoiceType.USER)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${currentVoice === VoiceType.USER ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
          >
            Me
          </button>
        </div>
      </header>

      {/* Reader Text Area */}
      <main className="flex-1 p-8 overflow-y-auto max-w-2xl mx-auto">
        <div className="text-2xl leading-relaxed text-gray-800 transition-all">
          {MOCK_BOOK.text.split(' ').map((word, i) => (
            <span 
              key={i} 
              className={`mr-2 mb-2 inline-block transition-all duration-200 ${i === currentWordIndex ? 'text-blue-600 font-bold scale-110' : 'text-gray-700'} ${score?.missedWords.includes(word.replace(/[.,]/g, "").toLowerCase()) ? 'border-b-2 border-red-400' : ''}`}
            >
              {word}
            </span>
          ))}
        </div>

        {score && (
          <div className="mt-12 p-6 bg-blue-50 rounded-2xl border border-blue-100 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-blue-900 text-lg">Reading Analysis</h3>
                <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${score.pace === 'good' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                  {score.pace} Pace
                </span>
             </div>
             <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-white p-3 rounded-xl border border-blue-100">
                   <p className="text-[10px] uppercase font-bold text-gray-400">Fluency</p>
                   <p className="text-2xl font-bold text-blue-600">{score.fluency}%</p>
                </div>
                <div className="bg-white p-3 rounded-xl border border-blue-100">
                   <p className="text-[10px] uppercase font-bold text-gray-400">Timing</p>
                   <p className="text-2xl font-bold text-blue-600">{score.timing}%</p>
                </div>
             </div>
             <p className="text-sm text-blue-800 leading-relaxed italic">"{score.feedback}"</p>
             <button onClick={() => setScore(null)} className="mt-4 text-xs font-bold text-blue-400 hover:text-blue-600">Clear Results</button>
          </div>
        )}
      </main>

      {/* Playback Controls */}
      <footer className="p-6 border-t bg-white sticky bottom-0">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
             <div className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-green-500 animate-pulse' : 'bg-gray-300'}`} />
             <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">{isPlaying ? 'Live Read-Along Mode' : 'Ready to Start'}</span>
          </div>
          {isPlaying && (
            <div className="text-xs font-bold text-blue-500">
              🎤 Listening to your voice...
            </div>
          )}
        </div>
        
        <div className="flex items-center justify-center space-x-8">
           <button className="text-gray-400"><svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" /></svg></button>
           
           {!isPlaying ? (
             <button 
               onClick={() => playTTS(MOCK_BOOK.text, currentVoice)}
               className="bg-blue-600 text-white p-6 rounded-full shadow-xl hover:scale-105 transition-all"
             >
                <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
             </button>
           ) : (
             <button 
               onClick={() => { stopAudio(); handleScoreAnalysis(); }}
               className="bg-red-500 text-white p-6 rounded-full shadow-xl hover:scale-105 transition-all"
             >
                <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24"><path stroke="currentColor" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
             </button>
           )}

           <button className="text-gray-400"><svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z" /></svg></button>
        </div>

        {isAnalyzing && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center">
             <div className="flex flex-col items-center space-y-2">
                <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                <p className="text-sm font-bold text-blue-600">Analyzing your reading...</p>
             </div>
          </div>
        )}
      </footer>
    </div>
  );

  return (
    <div className="min-h-screen font-sans selection:bg-blue-100 selection:text-blue-900">
      {step === OnboardingStep.INTERCEPT && renderIntercept()}
      {step === OnboardingStep.TEASER && renderTeaser()}
      {step === OnboardingStep.AUTH && renderAuth()}
      {step === OnboardingStep.CAPTURE && renderCapture()}
      {step === OnboardingStep.PREVIEW && renderPreview()}
      {step === OnboardingStep.READER && renderReader()}
    </div>
  );
};

export default App;
