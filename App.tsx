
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
  const [userConsent, setUserConsent] = useState(false);
  const [userAudioBlob, setUserAudioBlob] = useState<Blob | null>(null);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const timerRef = useRef<number | null>(null);
  
  const recognitionRef = useRef<any>(null);
  const capturedTranscriptRef = useRef<string>("");

  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    return audioContextRef.current;
  }, []);

  const playTTS = async (text: string, voice: VoiceType) => {
    const voiceName = voice === VoiceType.AUTHOR ? 'Kore' : 'Puck'; 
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
        if (recognitionRef.current) recognitionRef.current.stop();
      };

      audioBufferRef.current = buffer;
      audioSourceRef.current = source;
      source.start();
      setIsPlaying(true);
      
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

  const playRawBlob = (blob: Blob) => {
    stopAudio();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.play();
    setIsPlaying(true);
    audio.onended = () => setIsPlaying(false);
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

  // Helper for layered waveform
  const renderLayeredWaveform = () => {
    const bars = 40;
    return (
      <div className="flex items-end justify-center space-x-1 h-12 w-full opacity-60">
        {[...Array(bars)].map((_, i) => (
          <div 
            key={i} 
            className={`w-1 rounded-full transition-all duration-300 ${currentVoice === VoiceType.AUTHOR ? 'bg-cyan-400' : 'bg-violet-400'}`}
            style={{ 
              height: isPlaying ? `${Math.random() * 100}%` : '4px',
              animation: isPlaying ? `wave ${0.5 + Math.random()}s ease-in-out infinite` : 'none',
              animationDelay: `${i * 0.05}s`,
              boxShadow: isPlaying ? `0 0 8px ${currentVoice === VoiceType.AUTHOR ? '#22d3ee' : '#a78bfa'}` : 'none'
            }}
          />
        ))}
      </div>
    );
  };

  const renderIntercept = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 text-center relative overflow-hidden">
      {/* Parallax Background Element */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-cyan-600/10 rounded-full blur-[100px] animate-pulse pointer-events-none"></div>
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-violet-600/10 rounded-full blur-[100px] animate-pulse pointer-events-none" style={{ animationDelay: '2s' }}></div>

      <div className="z-10 animate-in fade-in zoom-in duration-1000">
        <div className="mb-12 p-3 glass-panel rounded-[2.5rem] inline-block shadow-2xl animate-float !overflow-visible">
          <div className="rounded-[1.8rem] overflow-hidden">
            <img src={MOCK_BOOK.cover} alt="Cover" className="w-56 h-80 object-cover" />
          </div>
          <div className="absolute -bottom-2 -right-3 bg-cyan-400 text-black px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] shadow-[0_0_20px_rgba(34,211,238,0.7)] z-20">New Release</div>
        </div>
        
        <div className="space-y-4 mb-12">
          <h1 className="text-7xl font-black tracking-tighter text-white neon-glow-cyan">Voxera</h1>
          <p className="text-xl text-slate-400 font-light italic max-w-sm mx-auto leading-relaxed">Identity-to-Voice: Experience any literature in your own signature tone.</p>
        </div>
        
        <div className="space-y-4 w-full max-w-sm mx-auto">
          <button 
            onClick={() => { setStep(OnboardingStep.TEASER); playTTS(MOCK_BOOK.text, VoiceType.AUTHOR); }}
            className="w-full py-6 glass-panel text-cyan-400 rounded-2xl font-black text-lg hover:bg-white/5 transition-all flex items-center justify-center space-x-3 group active:scale-95"
          >
            <svg className="w-6 h-6 group-hover:scale-110 transition-transform" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
            <span className="neon-glow-cyan tracking-widest uppercase text-sm">Preview Author</span>
          </button>
          <button 
            onClick={() => setStep(OnboardingStep.AUTH)}
            className="w-full py-6 glass-panel text-violet-400 border-violet-500/20 rounded-2xl font-black text-lg hover:bg-white/5 transition-all flex items-center justify-center space-x-3 group active:scale-95"
          >
            <svg className="w-6 h-6 group-hover:scale-110 transition-transform" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" /></svg>
            <span className="neon-glow-violet tracking-widest uppercase text-sm">Clone My Identity</span>
          </button>
        </div>
      </div>
    </div>
  );

  const renderTeaser = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 animate-in slide-in-from-bottom duration-700">
      <div className="w-full max-w-lg">
        <div className="glass-panel p-10 rounded-[3rem] mb-10 relative shadow-2xl">
          <div className="flex items-center space-x-8 mb-10">
            <img src={MOCK_BOOK.cover} className="w-24 h-32 object-cover rounded-2xl shadow-2xl border border-white/5" alt="Cover" />
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <span className="bg-cyan-500/10 text-cyan-300 text-[10px] px-3 py-1 rounded-full font-black uppercase tracking-[0.2em] border border-cyan-500/20">Verified Identity</span>
              </div>
              <h1 className="text-3xl font-black text-white leading-tight">{MOCK_BOOK.title}</h1>
              <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px]">Narration by {MOCK_BOOK.author}</p>
            </div>
          </div>

          <div className="min-h-[220px] flex flex-wrap content-start">
            {MOCK_BOOK.text.split(' ').map((word, i) => (
              <span 
                key={i} 
                className={`mr-3 mb-3 text-2xl transition-all duration-300 ${i === currentWordIndex ? 'word-glow-cyan' : 'text-slate-400 opacity-20 font-light'}`}
              >
                {word}
              </span>
            ))}
          </div>
          
          <div className="mt-8">
             {renderLayeredWaveform()}
          </div>
        </div>

        <div className="flex flex-col space-y-4">
          <button 
            onClick={() => { stopAudio(); setStep(OnboardingStep.AUTH); }}
            className="w-full py-6 bg-cyan-500 text-black rounded-3xl font-black text-xl shadow-[0_0_40px_rgba(34,211,238,0.3)] hover:scale-[1.02] active:scale-95 transition-all uppercase tracking-widest"
          >
            Continue Journey
          </button>
          <button 
            onClick={() => { stopAudio(); setStep(OnboardingStep.CAPTURE); }}
            className="w-full py-5 glass-panel text-slate-400 rounded-3xl font-bold text-lg hover:bg-white/5 transition-all"
          >
            Use My Own Voice
          </button>
        </div>
      </div>
    </div>
  );

  const renderAuth = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 animate-in fade-in duration-1000">
      <div className="w-full max-sm text-center">
        <div className="mb-14 relative group">
          <div className="w-28 h-28 glass-panel rounded-[2.5rem] flex items-center justify-center mx-auto relative z-10 text-violet-400 border-violet-500/30 group-hover:scale-105 transition-transform">
            <svg className="w-14 h-14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A10.003 10.003 0 0012 3c1.268 0 2.39.234 3.414.659m-1.474 1.579A10.001 10.001 0 0112 21a9.96 9.96 0 01-5.46-1.61" /></svg>
          </div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 bg-violet-600/10 blur-[80px] pulse-ring"></div>
        </div>

        <h2 className="text-5xl font-black text-white tracking-tighter mb-4 neon-glow-violet">Identity Vault</h2>
        <p className="text-slate-400 font-medium mb-14 leading-relaxed px-4">Secure biometric encryption. Your voice remains your own, used only for your listening experience.</p>

        <div className="space-y-4">
          <button 
            onClick={() => setStep(OnboardingStep.CAPTURE)}
            className="w-full py-6 bg-violet-600 text-white rounded-[2rem] font-black text-xl shadow-[0_0_40px_rgba(124,58,237,0.3)] hover:scale-[1.02] active:scale-95 transition-all uppercase tracking-widest"
          >
            Begin Bioscan
          </button>
          <button 
            onClick={() => setStep(OnboardingStep.INTERCEPT)}
            className="text-slate-600 font-black text-xs uppercase tracking-[0.3em] hover:text-white transition-colors"
          >
            Abort Protocol
          </button>
        </div>
      </div>
    </div>
  );

  const renderCapture = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 animate-in fade-in duration-500">
      <div className="w-full max-w-lg mb-12 text-center space-y-4">
        <h2 className="text-4xl font-black text-white tracking-tight">Vocal Acquisition</h2>
        <div className="flex items-center justify-center space-x-2">
           <div className="w-2 h-2 rounded-full bg-violet-500 animate-pulse"></div>
           <p className="text-slate-500 font-bold text-[10px] uppercase tracking-[0.3em]">Encrypted Stream Active</p>
        </div>
      </div>
      
      <div className="w-full max-w-lg mb-8">
        <div className="glass-panel p-8 rounded-[2.5rem] border-white/5 space-y-4 shadow-2xl group transition-all">
          <div className="flex items-start space-x-5">
            <div className="relative pt-1">
              <input 
                type="checkbox" 
                id="consent" 
                checked={userConsent} 
                onChange={(e) => setUserConsent(e.target.checked)}
                className="w-6 h-6 rounded-lg border-white/10 bg-black/40 text-violet-600 focus:ring-violet-500 transition-all cursor-pointer appearance-none checked:bg-violet-600 border relative after:content-['✓'] after:absolute after:inset-0 after:flex after:items-center after:justify-center after:text-white after:hidden checked:after:flex" 
              />
            </div>
            <label htmlFor="consent" className="text-sm text-slate-400 leading-relaxed cursor-pointer select-none group-hover:text-slate-200 transition-colors">
              <strong className="text-white block mb-1 text-base tracking-tight">Biometric Release Consent</strong>
              I authorize Voxera to analyze my vocal frequencies for local identity generation.
            </label>
          </div>
        </div>
      </div>

      <div className={`w-full max-w-lg ${userConsent ? 'opacity-100 scale-100' : 'opacity-20 scale-95 pointer-events-none'} transition-all duration-700`}>
        <VoiceRecorder 
          targetText={CLONE_TARGET_TEXT} 
          onRecordingComplete={(blob) => { setUserAudioBlob(blob); setStep(OnboardingStep.PREVIEW); }} 
        />
      </div>
    </div>
  );

  const renderPreview = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 text-center">
      <div className="w-full max-w-md space-y-12 animate-in zoom-in duration-700">
        <div>
           <div className="w-28 h-28 bg-green-500/10 rounded-[3rem] flex items-center justify-center mx-auto text-green-400 shadow-[0_0_40px_rgba(34,197,94,0.2)] mb-10 border border-green-500/20 pulse-ring">
              <svg className="w-14 h-14" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
           </div>
           <h2 className="text-5xl font-black text-white tracking-tighter">Profile Matched</h2>
           <p className="text-slate-400 mt-3 font-medium">Validation complete. Compare the signatures.</p>
        </div>

        <div className="space-y-5">
          <div className="p-8 glass-panel rounded-[2.5rem] flex items-center justify-between group hover:bg-white/5 transition-all">
            <div className="text-left">
              <span className="text-[10px] font-black text-cyan-400 uppercase tracking-[0.3em]">Master Identity</span>
              <p className="font-bold text-xl text-white">{MOCK_BOOK.author}</p>
            </div>
            <button 
              onClick={() => playTTS("This is the original author's voice.", VoiceType.AUTHOR)} 
              className="bg-black/40 hover:bg-black/60 p-5 rounded-3xl transition-all border border-white/5 shadow-xl active:scale-90"
            >
              <svg className="w-7 h-7 text-cyan-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
            </button>
          </div>

          <div className="p-8 glass-panel rounded-[2.5rem] flex items-center justify-between border-violet-500/10 group hover:bg-violet-600/5 transition-all">
            <div className="text-left">
              <span className="text-[10px] font-black text-violet-400 uppercase tracking-[0.3em]">Cloned Identity</span>
              <p className="font-bold text-xl text-white">Digital Core v1</p>
            </div>
            <button 
              onClick={() => userAudioBlob && playRawBlob(userAudioBlob)} 
              className="bg-violet-600 p-5 rounded-3xl shadow-2xl shadow-violet-600/30 hover:scale-105 active:scale-90 transition-all"
            >
              <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
            </button>
          </div>
        </div>

        <div className="flex flex-col space-y-5 pt-10">
          <button onClick={() => setStep(OnboardingStep.READER)} className="w-full py-6 bg-violet-600 text-white rounded-[2.2rem] font-black text-xl shadow-[0_0_50px_rgba(124,58,237,0.3)] uppercase tracking-widest active:scale-95 transition-all">
            Initialize Reader
          </button>
          <button onClick={() => setStep(OnboardingStep.CAPTURE)} className="text-slate-600 font-black text-xs uppercase tracking-widest hover:text-white transition-colors">
            Recalibrate Signature
          </button>
        </div>
      </div>
    </div>
  );

  const renderReader = () => (
    <div className="flex flex-col min-h-screen">
      <header className="px-8 py-6 glass-panel !border-0 !bg-white/2 backdrop-blur-3xl sticky top-0 z-50 flex items-center justify-between shadow-2xl">
        <div className="flex items-center space-x-6">
          <button onClick={() => setStep(OnboardingStep.INTERCEPT)} className="text-slate-500 hover:text-white transition-colors">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div>
            <h1 className="text-base font-black tracking-tight text-white leading-none">{MOCK_BOOK.title}</h1>
            <p className="text-[9px] text-slate-500 uppercase tracking-[0.4em] font-black mt-1.5">Chapter One • The Call</p>
          </div>
        </div>
        
        <div className="flex items-center bg-black/40 p-1.5 rounded-[1.5rem] border border-white/5 shadow-inner">
          <button 
            onClick={() => { stopAudio(); setCurrentVoice(VoiceType.AUTHOR); }}
            className={`px-5 py-2.5 rounded-2xl text-[10px] font-black transition-all uppercase tracking-widest ${currentVoice === VoiceType.AUTHOR ? 'bg-cyan-500 text-black shadow-lg shadow-cyan-500/20 scale-105' : 'text-slate-500 hover:text-slate-300'}`}
          >
            Author
          </button>
          <button 
            onClick={() => { stopAudio(); setCurrentVoice(VoiceType.USER); }}
            className={`px-5 py-2.5 rounded-2xl text-[10px] font-black transition-all uppercase tracking-widest ${currentVoice === VoiceType.USER ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/20 scale-105' : 'text-slate-500 hover:text-slate-300'}`}
          >
            My Identity
          </button>
        </div>
      </header>

      <main className="flex-1 px-10 py-20 overflow-y-auto max-w-4xl mx-auto w-full">
        <div className="text-4xl md:text-5xl leading-[1.85] font-serif transition-all duration-700">
          {MOCK_BOOK.text.split(' ').map((word, i) => (
            <span 
              key={i} 
              className={`mr-4 mb-4 inline-block transition-all duration-300 ${i === currentWordIndex ? (currentVoice === VoiceType.AUTHOR ? 'word-glow-cyan font-bold' : 'word-glow-violet font-bold') : 'text-slate-500 opacity-40 font-light'} ${score?.missedWords.includes(word.replace(/[.,]/g, "").toLowerCase()) ? 'decoration-rose-500/40 decoration-wavy underline underline-offset-[12px] decoration-2' : ''}`}
            >
              {word}
            </span>
          ))}
        </div>

        {score && (
          <div className="mt-28 p-10 glass-panel rounded-[3.5rem] border-white/5 animate-in fade-in slide-in-from-bottom-16 duration-1000 shadow-[0_0_60px_rgba(0,0,0,0.5)]">
             <div className="flex items-center justify-between mb-10">
                <div className="space-y-1">
                  <h3 className="font-black text-white text-3xl tracking-tighter neon-glow-violet">Identity Report</h3>
                  <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em]">Synced Biometric Metrics</p>
                </div>
                <div className={`px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] border ${score.pace === 'good' ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'}`}>
                  {score.pace} Cadence
                </div>
             </div>
             
             <div className="grid grid-cols-2 gap-6 mb-10">
                <div className="bg-black/20 p-8 rounded-[2.5rem] border border-white/5 relative overflow-hidden group">
                   <div className="absolute inset-0 bg-cyan-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                   <p className="text-[10px] uppercase font-black text-slate-500 tracking-[0.3em] mb-3">Vocal Fluency</p>
                   <p className="text-5xl font-black text-white neon-glow-cyan">{score.fluency}%</p>
                </div>
                <div className="bg-black/20 p-8 rounded-[2.5rem] border border-white/5 relative overflow-hidden group">
                   <div className="absolute inset-0 bg-violet-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                   <p className="text-[10px] uppercase font-black text-slate-500 tracking-[0.3em] mb-3">Recall Value</p>
                   <p className="text-5xl font-black text-white neon-glow-violet">{score.timing}%</p>
                </div>
             </div>

             <div className="p-8 bg-black/40 rounded-[2.5rem] text-slate-300 text-lg leading-relaxed font-medium italic relative overflow-hidden border border-white/5 shadow-inner">
                <div className="absolute top-0 left-0 w-1.5 h-full bg-violet-600 shadow-[0_0_20px_#7c3aed]"></div>
                "{score.feedback}"
             </div>
             <button onClick={() => setScore(null)} className="w-full mt-10 text-[10px] font-black text-slate-600 hover:text-white uppercase tracking-[0.5em] transition-colors">Close Telemetry</button>
          </div>
        )}
      </main>

      <footer className="px-8 py-12 glass-panel !border-0 !bg-white/2 backdrop-blur-[40px] sticky bottom-0 z-50 shadow-[0_-20px_50px_rgba(0,0,0,0.5)]">
        <div className="max-w-xl mx-auto">
          <div className="flex items-center justify-between mb-10">
            <div className="flex items-center space-x-4">
               <div className={`w-3.5 h-3.5 rounded-full ${isPlaying ? (currentVoice === VoiceType.AUTHOR ? 'bg-cyan-400 shadow-[0_0_15px_#22d3ee] animate-pulse' : 'bg-violet-500 shadow-[0_0_15px_#a78bfa] animate-pulse') : 'bg-slate-800'}`} />
               <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">{isPlaying ? 'Identity Sync Active' : 'Standby Mode'}</span>
            </div>
            {isPlaying && (
              <div className="px-4 py-1.5 bg-white/5 border border-white/5 text-white text-[9px] font-black rounded-full tracking-[0.3em] animate-pulse">
                BIOMETRICS ONLINE
              </div>
            )}
          </div>
          
          <div className="flex items-center justify-center space-x-16">
             <button className="text-slate-600 hover:text-white transition-colors active:scale-75"><svg className="w-9 h-9" fill="currentColor" viewBox="0 0 24 24"><path d="M12 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" /></svg></button>
             
             {!isPlaying ? (
               <button 
                 onClick={() => playTTS(MOCK_BOOK.text, currentVoice)}
                 className={`p-12 rounded-[3.5rem] shadow-2xl hover:scale-110 active:scale-90 transition-all group relative overflow-hidden ${currentVoice === VoiceType.AUTHOR ? 'bg-cyan-500 text-black shadow-cyan-500/30' : 'bg-violet-600 text-white shadow-violet-600/30'}`}
               >
                  <svg className="w-12 h-12 relative z-10" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
               </button>
             ) : (
               <button 
                 onClick={() => { stopAudio(); handleScoreAnalysis(); }}
                 className="bg-rose-600 text-white p-12 rounded-[3.5rem] shadow-2xl shadow-rose-600/30 hover:scale-110 active:scale-90 transition-all border border-rose-400/20"
               >
                  <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
               </button>
             )}

             <button className="text-slate-600 hover:text-white transition-colors active:scale-75"><svg className="w-9 h-9" fill="currentColor" viewBox="0 0 24 24"><path d="M12 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z" /></svg></button>
          </div>
        </div>

        {isAnalyzing && (
          <div className="absolute inset-0 glass-panel !bg-black/80 backdrop-blur-[60px] flex items-center justify-center z-[100] animate-in fade-in duration-500">
             <div className="flex flex-col items-center space-y-8">
                <div className="flex items-center space-x-2.5">
                  {[1,2,3,4,5,6].map(i => <div key={i} className="w-1.5 h-14 bg-white rounded-full animate-bounce" style={{ animationDelay: `${i*0.12}s`, opacity: 0.1 + (i*0.15) }} />)}
                </div>
                <div className="space-y-2 text-center">
                   <p className="text-xs font-black text-white uppercase tracking-[0.6em] neon-glow-violet">Analyzing Identity Cadence</p>
                   <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Generating Biometric Report...</p>
                </div>
             </div>
          </div>
        )}
      </footer>
    </div>
  );

  return (
    <div className="min-h-screen selection:bg-cyan-500/30 selection:text-cyan-200">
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
