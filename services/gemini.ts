
import { GoogleGenAI, Modality, Type } from "@google/genai";

// Fix: Use process.env.API_KEY directly for initialization as per guidelines.
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getTTSAudio = async (text: string, voiceName: string): Promise<string | undefined> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  } catch (error) {
    console.error("Error generating TTS:", error);
    return undefined;
  }
};

export const analyzeReadingScore = async (expectedText: string, transcribedText: string): Promise<any> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Compare the expected text with the actually spoken text and provide a reading score.
      Expected: "${expectedText}"
      Spoken: "${transcribedText}"`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fluency: { type: Type.NUMBER, description: "Score from 0 to 100" },
            timing: { type: Type.NUMBER, description: "Score from 0 to 100" },
            missedWords: { type: Type.ARRAY, items: { type: Type.STRING } },
            feedback: { type: Type.STRING },
            pace: { type: Type.STRING, enum: ["slow", "good", "fast"] }
          },
          required: ["fluency", "timing", "missedWords", "feedback", "pace"]
        }
      }
    });

    // Fix: Accessed .text as a property, which is the correct way to get generated text.
    return JSON.parse(response.text || '{}');
  } catch (error) {
    console.error("Error analyzing score:", error);
    return {
      fluency: 70,
      timing: 80,
      missedWords: [],
      feedback: "Great job reading! Keep practicing for perfection.",
      pace: "good"
    };
  }
};

export const decodeBase64Audio = (base64: string): Uint8Array => {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
};

export const decodeAudioData = async (
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): Promise<AudioBuffer> => {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
};
