import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Web Speech API 한국어(ko-KR) 음성 받아쓰기 훅
 * - 브라우저 내장 음성 인식 사용, 미지원 브라우저에서는 isSupported=false 반환
 */
export function useSpeechDictation() {
  const [isSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [activeField, setActiveField] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const stopDictation = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setActiveField(null);
  }, []);

  const toggleDictation = useCallback(
    (fieldKey: string, onTranscript: (spokenText: string) => void) => {
      setSpeechError(null);
      if (activeField === fieldKey) {
        stopDictation();
        return;
      }

      stopDictation();
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setSpeechError('이 브라우저는 음성 받아쓰기를 지원하지 않습니다. (Chrome/Edge 권장)');
        return;
      }

      try {
        const recognition = new Ctor();
        recognition.lang = 'ko-KR';
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onresult = (event) => {
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            if (result.isFinal && result[0]?.transcript) {
              finalText += `${result[0].transcript.trim()} `;
            }
          }
          const cleaned = finalText.trim();
          if (cleaned) {
            onTranscript(cleaned);
          }
        };

        recognition.onerror = (event) => {
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            setSpeechError('마이크 권한을 확인하거나 다시 시도해 주세요.');
          }
          setActiveField(null);
          recognitionRef.current = null;
        };

        recognition.onend = () => {
          setActiveField(null);
          recognitionRef.current = null;
        };

        recognitionRef.current = recognition;
        setActiveField(fieldKey);
        recognition.start();
      } catch {
        setSpeechError('음성 인식을 시작할 수 없습니다.');
        setActiveField(null);
      }
    },
    [activeField, stopDictation],
  );

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return {
    isSupported,
    activeField,
    speechError,
    toggleDictation,
    stopDictation,
  };
}
