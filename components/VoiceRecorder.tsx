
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
    <div className="flex flex-col items-center space-y-8 w-full p-8 glass-panel rounded-[3rem] shadow-2xl relative overflow-hidden">
      <div className="absolute -top-24 -left-24 w-48 h-48 bg-violet-600/20 blur-[100px] pointer-events-none"></div>
      <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-cyan-600/20 blur-[100px] pointer-events-none"></div>

      <div className="text-center relative z-10">
        <h3 className="text-2xl font-black text-white mb-2 tracking-tight">Biometric Signature</h3>
        <p className="text-slate-400 text-sm font-medium tracking-wide uppercase opacity-60">Sample Acquisition Required</p>
      </div>

      <div className="glass-panel !bg-black/20 p-8 rounded-3xl border-white/5 w-full italic text-slate-300 leading-relaxed text-lg text-center relative z-10 font-serif">
        "{targetText}"
      </div>

      <div className="flex flex-col items-center space-y-6 relative z-10">
        {isRecording && (
          <div className="flex items-center space-x-3 px-4 py-2 glass-panel !bg-rose-500/10 !border-rose-500/20 rounded-full">
            <div className="w-2 h-2 bg-rose-500 rounded-full animate-ping" />
            <span className="text-xl font-black text-rose-400 font-mono tracking-tighter">{formatDuration(duration)}</span>
          </div>
        )}

        {!isRecording ? (
          <button
            onClick={startRecording}
            className="bg-white text-black w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-[0_0_30px_rgba(255,255,255,0.2)] hover:scale-105 active:scale-95 group"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 group-hover:scale-110 transition-transform" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
            </svg>
          </button>
        ) : (
          <button
            onClick={stopRecording}
            className="bg-rose-600 text-white w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-[0_0_30px_rgba(225,29,72,0.4)] hover:scale-105 active:scale-95 group"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 group-hover:scale-90 transition-transform" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 7a1 1 0 00-1 1v4a1 1 0 001 1h4a1 1 0 001-1V8a1 1 0 00-1-1H8z" clipRule="evenodd" />
            </svg>
          </button>
        )}
      </div>
      
      <p className="text-[10px] font-black text-slate-600 uppercase tracking-[0.3em]">Identity Secure Encryption Active</p>
    </div>
  );
};

export default VoiceRecorder;
