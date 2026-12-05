
'use client';

import React, { useRef, useState, useEffect } from 'react';
import {
  Send,
  ShieldCheck,
  Heart,
  Bot,
  User,
  Lock,
  AlertCircle,
  RefreshCw,
  Trash2,
  MessageCircle,
  LifeBuoy,
  Sparkles,
  X,
} from 'lucide-react';

// ==========================================
// TYPES
// ==========================================

type MessageRole = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: Date;
}

type SupportMode =
  | 'general'
  | 'emotional'
  | 'safety'
  | 'resources';

interface AIResponse {
  reply?: string;
  message?: string;
  error?: string;
}

// ==========================================
// CONFIGURATION
// ==========================================

// This matches the backend route:
// src/app/api/caimex/route.ts
//
// Never put your CAIMEX API key in this frontend file.
const AI_ENDPOINT = '/api/caimex';

const WELCOME_MESSAGE =
  "Hello. I'm your SafeSpace support assistant. I'm here to listen and help you explore available options without judging you. You are in control of this conversation. What would you like support with today?";

// ==========================================
// QUICK SUPPORT OPTIONS
// ==========================================

const QUICK_OPTIONS = [
  {
    id: 'emotional',
    label: 'I need someone to listen',
    message: 'I would like emotional support. Can you listen and help me?',
    icon: Heart,
  },
  {
    id: 'safety',
    label: 'Help me think about my safety',
    message: 'I would like help creating a personal safety plan.',
    icon: ShieldCheck,
  },
  {
    id: 'resources',
    label: 'Find support services',
    message: 'How can I find support services in Zimbabwe?',
    icon: LifeBuoy,
  },
  {
    id: 'general',
    label: 'I have a question',
    message: 'I have a question and would like some guidance.',
    icon: MessageCircle,
  },
];

// ==========================================
// COMPONENT
// ==========================================

export default function SafeSpaceAI() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: WELCOME_MESSAGE,
      timestamp: new Date(),
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [supportMode, setSupportMode] =
    useState<SupportMode>('general');

  const [showPrivacyNotice, setShowPrivacyNotice] =
    useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // ==========================================
  // SCROLL TO LATEST MESSAGE
  // ==========================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth',
    });
  }, [messages, loading]);

  // ==========================================
  // CLEAN UP REQUEST ON UNMOUNT
  // ==========================================

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // ==========================================
  // ADD MESSAGE
  // ==========================================

  function createMessage(
    role: MessageRole,
    content: string
  ): ChatMessage {
    return {
      id: crypto.randomUUID(),
      role,
      content,
      timestamp: new Date(),
    };
  }

  // ==========================================
  // SEND MESSAGE TO BACKEND
  // ==========================================

  async function sendMessage(
    customMessage?: string,
    mode?: SupportMode
  ) {
    const messageText = (customMessage ?? input).trim();

    if (!messageText || loading) return;

    if (messageText.length > 2000) {
      setError(
        'Your message is too long. Please keep it under 2,000 characters.'
      );
      return;
    }

    setError('');

    const userMessage = createMessage('user', messageText);

    const updatedMessages = [
      ...messages,
      userMessage,
    ];

    setMessages(updatedMessages);
    setInput('');

    const selectedMode = mode ?? supportMode;

    if (mode) {
      setSupportMode(mode);
    }

    setLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Send only previous conversation messages.
      // The current message is sent separately below.
      // This prevents the backend from receiving it twice.

      const conversation = updatedMessages
        .slice(-13, -1)
        .slice(-12)
        .map((message) => ({
          role: message.role,
          content: message.content,
        }));

      const response = await fetch(AI_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          message: messageText,
          history: conversation,
          mode: selectedMode,
        }),
      });

      if (!response.ok) {
        let errorMessage = `The support service returned an error (${response.status}).`;

        try {
          const errorData = await response.json();

          if (typeof errorData.error === 'string') {
            errorMessage = errorData.error;
          }
        } catch {
          // Keep the original HTTP error message.
        }

        throw new Error(errorMessage);
      }

      const data = (await response.json()) as AIResponse;

      const reply = data.reply || data.message;

      if (!reply || typeof reply !== 'string') {
        throw new Error(
          'The support service returned an invalid response.'
        );
      }

      setMessages((previous) => [
        ...previous,
        createMessage('assistant', reply),
      ]);
    } catch (err) {
      if (
        err instanceof DOMException &&
        err.name === 'AbortError'
      ) {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to the support assistant.'
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  }

  // ==========================================
  // CANCEL CURRENT REQUEST
  // ==========================================

  function cancelRequest() {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
  }

  // ==========================================
  // CLEAR CONVERSATION
  // ==========================================

  function clearConversation() {
    const confirmed = window.confirm(
      'Clear this conversation from the current screen?'
    );

    if (!confirmed) return;

    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: WELCOME_MESSAGE,
        timestamp: new Date(),
      },
    ]);

    setInput('');
    setError('');
    setLoading(false);
    setSupportMode('general');
  }

  // ==========================================
  // SEND ON ENTER
  // ==========================================

  function handleKeyDown(
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey
    ) {
      event.preventDefault();
      sendMessage();
    }
  }

  // ==========================================
  // FORMAT TIME
  // ==========================================

  function formatTime(date: Date) {
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <section className="mx-auto flex min-h-[650px] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-xl">

      {/* HEADER */}

      <header className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 p-4">

        <div className="flex items-center gap-3">

          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10">
            <Sparkles className="h-6 w-6 text-emerald-400" />
          </div>

          <div>
            <h1 className="font-bold text-white">
              SafeSpace AI Navigator
            </h1>

            <p className="mt-1 text-xs text-emerald-300">
              Supportive guidance, at your pace
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={clearConversation}
          disabled={loading}
          title="Clear conversation"
          aria-label="Clear conversation"
          className="rounded-lg border border-slate-700 p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
        >
          <Trash2 size={18} />
        </button>
      </header>

      {/* PRIVACY NOTICE */}

      {showPrivacyNotice && (
        <div className="border-b border-emerald-900/60 bg-emerald-950/30 p-4">

          <div className="flex items-start justify-between gap-3">

            <div className="flex gap-3">

              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />

              <div>
                <h2 className="text-sm font-semibold text-emerald-300">
                  Your privacy matters
                </h2>

                <p className="mt-1 text-xs leading-relaxed text-emerald-100/70">
                  Avoid sharing passwords, account numbers, exact
                  addresses or identifying details. Messages are sent
                  to the configured AI service for processing. Do not
                  use this chat for information you need to keep entirely
                  on your device.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPrivacyNotice(false)}
              aria-label="Close privacy notice"
              className="text-emerald-300 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* SUPPORT PRINCIPLE */}

      <div className="border-b border-slate-800 bg-slate-900/50 px-4 py-3">

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />

          <span>
            You are in control. You can stop, pause or leave this conversation at any time.
          </span>
        </div>
      </div>

      {/* QUICK SUPPORT OPTIONS */}

      {messages.length <= 1 && (
        <div className="border-b border-slate-800 p-4">

          <h2 className="mb-3 text-sm font-semibold text-slate-300">
            How can I support you today?
          </h2>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">

            {QUICK_OPTIONS.map((option) => {
              const Icon = option.icon;

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    sendMessage(
                      option.message,
                      option.id as SupportMode
                    )
                  }
                  className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3 text-left transition hover:border-emerald-700 hover:bg-slate-800 disabled:opacity-50"
                >
                  <div className="rounded-lg bg-emerald-500/10 p-2">
                    <Icon className="h-5 w-5 text-emerald-400" />
                  </div>

                  <span className="text-sm text-slate-200">
                    {option.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CHAT MESSAGES */}

      <div
        className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6"
        aria-live="polite"
        aria-label="Conversation"
      >

        {messages.map((message) => {
          const isUser = message.role === 'user';

          return (
            <div
              key={message.id}
              className={`flex items-start gap-3 ${
                isUser ? 'flex-row-reverse' : ''
              }`}
            >

              {/* AVATAR */}

              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  isUser
                    ? 'bg-sky-600'
                    : 'bg-emerald-500/15'
                }`}
              >
                {isUser ? (
                  <User className="h-5 w-5 text-white" />
                ) : (
                  <Bot className="h-5 w-5 text-emerald-400" />
                )}
              </div>

              {/* MESSAGE */}

              <div
                className={`max-w-[85%] rounded-2xl p-4 sm:max-w-[75%] ${
                  isUser
                    ? 'rounded-tr-sm bg-sky-700 text-white'
                    : 'rounded-tl-sm border border-slate-800 bg-slate-900 text-slate-200'
                }`}
              >

                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                  {message.content}
                </p>

                <p
                  className={`mt-2 text-[10px] ${
                    isUser
                      ? 'text-sky-200'
                      : 'text-slate-500'
                  }`}
                >
                  {formatTime(message.timestamp)}
                </p>
              </div>
            </div>
          );
        })}

        {/* THINKING INDICATOR */}

        {loading && (
          <div className="flex items-start gap-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15">
              <Bot className="h-5 w-5 text-emerald-400" />
            </div>

            <div className="rounded-2xl rounded-tl-sm border border-slate-800 bg-slate-900 p-4">

              <div className="flex items-center gap-2 text-sm text-slate-400">
                <RefreshCw className="h-4 w-4 animate-spin" />
                Preparing a response...
              </div>

              <button
                type="button"
                onClick={cancelRequest}
                className="mt-2 text-xs text-slate-500 underline hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <div className="mx-4 mb-3 flex items-start gap-2 rounded-xl border border-red-900 bg-red-950/30 p-3 text-xs text-red-300">

          <AlertCircle className="h-4 w-4 shrink-0" />

          <div className="flex-1">
            {error}

            <p className="mt-1 text-red-300/70">
              Your message may not have reached the AI service.
              You can retry when it is safe to do so.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* INPUT AREA */}

      <div className="border-t border-slate-800 bg-slate-900/80 p-4">

        <form
          onSubmit={(event) => {
            event.preventDefault();
            sendMessage();
          }}
        >

          <div className="flex items-end gap-3">

            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Write a message... You can share only what feels comfortable."
              rows={2}
              maxLength={2000}
              disabled={loading}
              className="max-h-36 min-h-12 flex-1 resize-y rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-500 disabled:opacity-50"
              aria-label="Write your message"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send size={19} />
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
            <span>Enter to send · Shift + Enter for a new line</span>
            <span>{input.length}/2000</span>
          </div>
        </form>
      </div>

      {/* SAFETY FOOTER */}

      <footer className="border-t border-slate-800 px-4 py-3">

        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          SafeSpace AI provides supportive information, not emergency
          response, professional counselling, medical treatment or legal
          representation. If you are in immediate danger, seek a safe
          place and contact a trusted person or verified emergency service
          if it is safe to do so.
        </p>
      </footer>
    </section>
  );
}
