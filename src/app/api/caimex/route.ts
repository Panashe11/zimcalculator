
import { NextRequest, NextResponse } from 'next/server';

// ============================================================
// ZIMCALCULATOR - SAFESPACE AI API
// ============================================================

// Keep this route on the server.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_MESSAGES = 12;

// CAIMEX configuration.
// These values must be configured in your server environment.
const CAIMEX_API_URL = process.env.CAIMEX_API_URL;
const CAIMEX_API_KEY = process.env.CAIMEX_API_KEY;
const CAIMEX_MODEL = process.env.CAIMEX_MODEL;

// ============================================================
// TYPES
// ============================================================

type ChatRole = 'user' | 'assistant';

interface ChatMessage {
  role: ChatRole;
  content: string;
}

interface SafeSpaceRequest {
  message: string;
  history?: ChatMessage[];
  mode?: string;
}

interface AIResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

// ============================================================
// SAFE RESPONSE INSTRUCTIONS
// ============================================================

const SAFESPACE_SYSTEM_PROMPT = `
You are SafeSpace AI, a compassionate and privacy-conscious
support assistant within zimCalculator, a GBV safety and
support application designed for Zimbabwe.

Your purpose is to provide supportive information, safety
guidance and help users identify appropriate support services.

IMPORTANT PRINCIPLES:

1. Be compassionate, respectful, calm and non-judgmental.

2. Never blame, shame or judge a person experiencing abuse.

3. Respect the user's choices and autonomy.
   Never pressure someone to report abuse, leave a relationship
   or take an action they are not ready to take.

4. If a person appears to be in immediate danger, encourage
   them to move to a safer place if possible and contact
   appropriate emergency services or a trusted person.

5. Do not pretend to contact the police, emergency services,
   hospitals or trusted contacts.

6. Do not invent Zimbabwean organisations, telephone numbers,
   addresses, legal requirements or support services.
   If you are uncertain, say so and recommend checking the
   application's verified support directory.

7. Do not provide definitive legal, medical or psychological
   diagnoses. Encourage qualified professional assistance
   when appropriate.

8. Never request passwords, PINs, encryption keys or other
   authentication secrets.

9. Never ask users to upload or disclose evidence unnecessarily.
   Do not claim that conversations are legally confidential
   or completely anonymous.

10. Do not claim that the application has contacted anyone,
    saved evidence or sent an emergency alert unless that
    action has actually been performed and verified.

11. Keep responses clear, practical and easy to understand.
    Avoid overwhelming a distressed user with too much
    information.

12. When appropriate, ask one gentle question about what
    support the user wants.

13. If the user expresses suicidal intent or immediate risk
    of serious harm, respond compassionately and encourage
    immediate human support and emergency assistance.

14. Do not assume that a user is located in Zimbabwe merely
    because the application was designed for Zimbabwe.
    Ask or qualify location-specific guidance when necessary.

Your role is to guide and support, not to replace emergency
services, healthcare professionals, counsellors or lawyers.
`;

// ============================================================
// INPUT VALIDATION
// ============================================================

function validateRequest(
  body: unknown
): SafeSpaceRequest | null {
  if (!body || typeof body !== 'object') {
    return null;
  }

  const data = body as Record<string, unknown>;

  if (
    typeof data.message !== 'string' ||
    data.message.trim().length === 0 ||
    data.message.length > MAX_MESSAGE_LENGTH
  ) {
    return null;
  }

  const allowedModes = [
    'emotional',
    'safety',
    'resources',
    'general',
  ];

  const mode =
    typeof data.mode === 'string' &&
    allowedModes.includes(data.mode)
      ? data.mode
      : 'general';

  let history: ChatMessage[] = [];

  if (Array.isArray(data.history)) {
    history = data.history
      .slice(-MAX_HISTORY_MESSAGES)
      .filter((item): item is ChatMessage => {
        if (!item || typeof item !== 'object') {
          return false;
        }

        const entry = item as Record<string, unknown>;

        return (
          (entry.role === 'user' ||
            entry.role === 'assistant') &&
          typeof entry.content === 'string' &&
          entry.content.trim().length > 0 &&
          entry.content.length <= MAX_MESSAGE_LENGTH
        );
      });
  }

  return {
    message: data.message.trim(),
    history,
    mode,
  };
}

// ============================================================
// MODE INSTRUCTIONS
// ============================================================

function getModeInstruction(mode: string): string {
  switch (mode) {
    case 'emotional':
      return `
The user wants emotional support.
Listen carefully, validate their feelings and respond
with empathy. Do not judge or pressure them.
`;

    case 'safety':
      return `
The user wants safety guidance.
Offer practical, non-judgmental safety suggestions.
Consider whether the user's device or communications
may be monitored. Do not suggest actions that could
increase danger without considering their circumstances.
`;

    case 'resources':
      return `
The user wants information about support resources.
Do not invent telephone numbers or organisations.
Where exact information is unavailable, direct the user
to the application's verified Zimbabwe support directory.
`;

    default:
      return `
Provide general supportive guidance relevant to the
user's question. Be concise, clear and compassionate.
`;
  }
}

// ============================================================
// EXTRACT AI RESPONSE
// ============================================================

function extractAIResponse(data: AIResponse): string | null {
  const content = data.choices?.[0]?.message?.content;

  if (
    typeof content !== 'string' ||
    content.trim().length === 0
  ) {
    return null;
  }

  return content.trim();
}

// ============================================================
// POST: SEND MESSAGE TO SAFESPACE AI
// ============================================================

export async function POST(request: NextRequest) {
  try {
    // --------------------------------------------------------
    // 1. Check server configuration
    // --------------------------------------------------------

    if (!CAIMEX_API_URL || !CAIMEX_API_KEY || !CAIMEX_MODEL) {
      console.error(
        'SafeSpace AI server configuration is incomplete.'
      );

      return NextResponse.json(
        {
          error:
            'SafeSpace AI is not configured yet. Please try again later.',
        },
        { status: 503 }
      );
    }

    // --------------------------------------------------------
    // 2. Read and validate request
    // --------------------------------------------------------

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400 }
      );
    }

    const validated = validateRequest(body);

    if (!validated) {
      return NextResponse.json(
        {
          error:
            'Please provide a valid message of no more than 2000 characters.',
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------------
    // 3. Prepare conversation
    // --------------------------------------------------------

    const messages = [
      {
        role: 'system',
        content:
          SAFESPACE_SYSTEM_PROMPT +
          '\n\n' +
          getModeInstruction(validated.mode || 'general'),
      },
      ...(validated.history || []).map((item) => ({
        role: item.role,
        content: item.content,
      })),
      {
        role: 'user',
        content: validated.message,
      },
    ];

    // --------------------------------------------------------
    // 4. Contact CAIMEX
    // --------------------------------------------------------

    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 30000);

    let aiResponse: Response;

    try {
      aiResponse = await fetch(CAIMEX_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${CAIMEX_API_KEY}`,
        },
        body: JSON.stringify({
          model: CAIMEX_MODEL,
          messages,
          temperature: 0.4,
          max_tokens: 700,
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
    } finally {
      clearTimeout(timeout);
    }

    // --------------------------------------------------------
    // 5. Handle AI service errors
    // --------------------------------------------------------

    if (!aiResponse.ok) {
      // Do not return the provider's raw error because it
      // may contain internal details or sensitive information.
      console.error(
        'SafeSpace AI provider returned status:',
        aiResponse.status
      );

      return NextResponse.json(
        {
          error:
            'SafeSpace AI is temporarily unavailable. Please try again later.',
        },
        { status: 502 }
      );
    }

    // --------------------------------------------------------
    // 6. Read AI response
    // --------------------------------------------------------

    const responseData =
      (await aiResponse.json()) as AIResponse;

    const reply = extractAIResponse(responseData);

    if (!reply) {
      return NextResponse.json(
        {
          error:
            'SafeSpace AI could not generate a response. Please try again.',
        },
        { status: 502 }
      );
    }

    // --------------------------------------------------------
    // 7. Return response to frontend
    // --------------------------------------------------------

    return NextResponse.json(
      {
        success: true,
        reply,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          Pragma: 'no-cache',
        },
      }
    );
  } catch (error) {
    // --------------------------------------------------------
    // 8. Handle unexpected errors
    // --------------------------------------------------------

    if (
      error instanceof Error &&
      error.name === 'AbortError'
    ) {
      return NextResponse.json(
        {
          error:
            'The AI service took too long to respond. Please try again.',
        },
        { status: 504 }
      );
    }

    // Never log the user's message, conversation history,
    // evidence or other sensitive content.
    console.error('SafeSpace AI route encountered an error.');

    return NextResponse.json(
      {
        error:
          'An unexpected error occurred. Please try again later.',
      },
      { status: 500 }
    );
  }
}
