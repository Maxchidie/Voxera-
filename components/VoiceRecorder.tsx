
import React, { useState, useRef, useEffect } from 'react';

interface VoiceRecorderProps {
  onRecordingComplete: (audioBlob: Blob) => void;
  targetText: string;
}

const VoiceRecorder: React.FC<VoiceRecorderProps> = ({ onRecordingComplete, targetText }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        onRecordingComplete(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setDuration(0);
      timerRef.current = window.setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);
    } catch (err) {
      alert("Microphone access denied.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col items-center space-y-10 w-full p-10 glass-panel rounded-[4rem] shadow-2xl relative overflow-hidden group transition-all duration-700 hover:bg-white/5 border-white/10">
      <div className="absolute -top-32 -left-32 w-64 h-64 bg-violet-600/10 blur-[120px] pointer-events-none group-hover:bg-violet-600/20 transition-colors"></div>
      <div className="absolute -bottom-32 -right-32 w-64 h-64 bg-cyan-600/10 blur-[120px] pointer-events-none group-hover:bg-cyan-600/20 transition-colors"></div>

      <div className="text-center relative z-10 space-y-2">
        <h3 className="text-3xl font-black text-white tracking-tight">Identity Sample</h3>
        <p className="text-slate-500 text-[11px] font-black tracking-[0.5em] uppercase opacity-70">Acoustic Signature Required</p>
      </div>

      <div className="glass-panel !bg-black/40 p-10 rounded-[2.5rem] border-white/5 w-full italic text-slate-300 leading-relaxed text-xl text-center relative z-10 font-serif shadow-inner group-hover:border-white/10 transition-glass">
        "{targetText}"
      </div>

      <div className="flex flex-col items-center space-y-8 relative z-10 w-full">
        {isRecording && (
          <div className="flex items-center space-x-4 px-6 py-3 glass-panel !bg-rose-500/10 !border-rose-500/20 rounded-full shadow-[0_0_30px_rgba(244,63,94,0.2)]">
            <div className="w-3 h-3 bg-rose-500 rounded-full animate-ping shadow-[0_0_10px_#f43f5e]" />
            <span className="text-2xl font-black text-rose-400 font-mono tracking-tighter neon-glow-rose">{formatDuration(duration)}</span>
          </div>
        )}

        <div className="relative">
          {!isRecording ? (
            <button
              onClick={startRecording}
              className="bg-white text-black w-28 h-28 rounded-full flex items-center justify-center transition-glass shadow-[0_0_50px_rgba(255,255,255,0.2)] hover:scale-110 active:scale-90 group relative z-10"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 group-hover:scale-110 transition-transform" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
              </svg>
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="bg-rose-600 text-white w-28 h-28 rounded-full flex items-center justify-center transition-glass shadow-[0_0_50px_rgba(225,29,72,0.5)] hover:scale-110 active:scale-90 group relative z-10"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 group-hover:scale-90 transition-transform" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 7a1 1 0 00-1 1v4a1 1 0 001 1h4a1 1 0 001-1V8a1 1 0 00-1-1H8z" clipRule="evenodd" />
              </svg>
            </button>
          )}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-36 bg-white/10 rounded-full -z-10 animate-pulse"></div>
        </div>
      </div>
      
      <p className="text-[10px] font-black text-slate-600 uppercase tracking-[0.5em] mt-4 opacity-50 group-hover:opacity-100 transition-opacity">Biometric Telemetry Secured</p>
    </div>
  );
};

export default VoiceRecorder;
