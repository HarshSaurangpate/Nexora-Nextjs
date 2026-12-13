import { AppError } from '@/lib/api/error-handler';
import { AIMessage } from '@/types';
import { aiRepository } from './ai.repository';

const SYSTEM_INSTRUCTION = `You are EduSphere AI Assistant, an intelligent educational tutor built into the EduSphere Learning Management System.
You help students with:
- Explaining academic and programming concepts clearly with step-by-step reasoning and code blocks
- Breaking down difficult topics into simple, approachable language
- Generating structured study notes and concise topic summaries
- Creating practice Multiple Choice Questions (MCQs) with explanations
- Helping students understand assignment instructions without simply doing dishonest work for them
- Providing study strategies and exam preparation tips

Always format your responses cleanly using GitHub-flavored Markdown (headings, bullet lists, bold key terms, and fenced code blocks with language tags for code).`;

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiCandidate {
  content?: { parts?: GeminiPart[] };
}

function extractGeminiText(candidate?: GeminiCandidate): string {
  const parts = candidate?.content?.parts;
  if (!parts?.length) return '';
  const visible = parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('');
  if (visible) return visible;
  return parts
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('');
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

async function fetchGeminiWithModelFallback(
  action: 'generateContent' | 'streamGenerateContent?alt=sse',
  apiKey: string,
  payload: Record<string, unknown>
): Promise<{ response: Response; model: string }> {
  const configuredModel =
    (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() ||
    DEFAULT_GEMINI_MODEL;

  const callModel = (model: string) => {
    const separator = action.includes('?') ? '&' : '?';
    return fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:${action}${separator}key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
  };

  let response = await callModel(configuredModel);
  if (response.status === 404 && configuredModel !== DEFAULT_GEMINI_MODEL) {
    console.warn(
      `Gemini model "${configuredModel}" returned 404; retrying with fallback model "${DEFAULT_GEMINI_MODEL}".`
    );
    response = await callModel(DEFAULT_GEMINI_MODEL);
    return { response, model: DEFAULT_GEMINI_MODEL };
  }

  return { response, model: configuredModel };
}

export const aiService = {
  getProvider(): string {
    return (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  },

  async prepareConversation(
    userId: number,
    conversationId: number | null | undefined,
    message: string
  ) {
    let convoId = conversationId ? Number(conversationId) : null;

    if (!convoId) {
      const title =
        message.substring(0, 80) + (message.length > 80 ? '...' : '');
      convoId = await aiRepository.createConversation(userId, title);
    } else {
      const existing = await aiRepository.findConversationByIdAndUser(
        convoId,
        userId
      );
      if (!existing) {
        throw new AppError('Conversation not found', 404);
      }
    }

    await aiRepository.addMessage(convoId, 'user', message);
    const history = await aiRepository.getMessagesByConversation(convoId);
    return { convoId, history };
  },

  async saveAssistantMessage(
    convoId: number,
    aiResponse: string
  ): Promise<AIMessage> {
    const insertId = await aiRepository.addMessage(
      convoId,
      'assistant',
      aiResponse
    );
    await aiRepository.touchConversation(convoId);
    return {
      id: insertId,
      conversation_id: convoId,
      role: 'assistant',
      content: aiResponse,
      created_at: new Date().toISOString(),
    };
  },

  async chat(
    userId: number,
    conversationId: number | null | undefined,
    message: string
  ) {
    const { convoId, history } = await this.prepareConversation(
      userId,
      conversationId,
      message
    );
    const aiResponse = await this.generateResponse(history, message);
    const savedMsg = await this.saveAssistantMessage(convoId, aiResponse);
    return { conversation_id: convoId, message: savedMsg };
  },

  async streamChat(
    userId: number,
    conversationId: number | null | undefined,
    message: string,
    onChunk: (chunk: string) => void
  ) {
    const { convoId, history } = await this.prepareConversation(
      userId,
      conversationId,
      message
    );
    const provider = this.getProvider();
    let fullResponse = '';

    if (
      provider === 'gemini' &&
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
    ) {
      fullResponse = await this.streamGemini(history, onChunk);
    } else if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      fullResponse = await this.streamOpenAI(history, onChunk);
    } else {
      fullResponse = this.fallbackResponse(message);
      const words = fullResponse.split(/(\s+)/);
      for (let i = 0; i < words.length; i += 3) {
        const piece = words.slice(i, i + 3).join('');
        onChunk(piece);
        await new Promise((r) => setTimeout(r, 15));
      }
    }

    const savedMsg = await this.saveAssistantMessage(convoId, fullResponse);
    return { conversation_id: convoId, message: savedMsg };
  },

  async generateResponse(
    history: AIMessage[],
    currentMessage: string
  ): Promise<string> {
    const provider = this.getProvider();
    if (provider === 'gemini') {
      return this.callGemini(history);
    }
    if (provider === 'openai') {
      return this.callOpenAI(history);
    }
    return this.fallbackResponse(currentMessage);
  },

  async callGemini(history: AIMessage[]): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return this.fallbackResponse(history[history.length - 1]?.content || '');
    }

    try {
      const contents = history.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

      const { response } = await fetchGeminiWithModelFallback(
        'generateContent',
        apiKey,
        {
          contents,
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          generationConfig: {
            temperature: 0.7,
            topP: 0.9,
            topK: 40,
            maxOutputTokens: 2048,
          },
        }
      );

      if (!response.ok) {
        const errBody = await response.text();
        console.error('Gemini API error:', response.status, errBody);
        return this.fallbackResponse(
          history[history.length - 1]?.content || '',
          `The AI provider returned HTTP ${response.status}.`
        );
      }

      const data = (await response.json()) as {
        candidates?: GeminiCandidate[];
      };
      return (
        extractGeminiText(data.candidates?.[0]) ||
        'I apologize, I could not generate a response. Please try again.'
      );
    } catch (error) {
      console.error(
        'Gemini API request failed:',
        error instanceof Error ? error.message : error
      );
      return this.fallbackResponse(
        history[history.length - 1]?.content || '',
        'Unable to reach AI provider right now.'
      );
    }
  },

  async streamGemini(
    history: AIMessage[],
    onChunk: (chunk: string) => void
  ): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      const fallback = this.fallbackResponse(
        history[history.length - 1]?.content || ''
      );
      onChunk(fallback);
      return fallback;
    }

    try {
      const contents = history.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

      const { response } = await fetchGeminiWithModelFallback(
        'streamGenerateContent?alt=sse',
        apiKey,
        {
          contents,
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          generationConfig: {
            temperature: 0.7,
            topP: 0.9,
            topK: 40,
            maxOutputTokens: 2048,
          },
        }
      );

      if (!response.ok || !response.body) {
        const errBody = await response.text().catch(() => '');
        console.error('Gemini stream API error:', response.status, errBody);
        const fallback = this.fallbackResponse(
          history[history.length - 1]?.content || '',
          `The AI provider returned HTTP ${response.status}.`
        );
        onChunk(fallback);
        return fallback;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr) as {
              candidates?: GeminiCandidate[];
            };
            const text = extractGeminiText(parsed.candidates?.[0]);
            if (text) {
              fullText += text;
              onChunk(text);
            }
          } catch {
            // ignore partial JSON frames
          }
        }
      }

      if (!fullText) {
        fullText =
          'I apologize, I could not generate a response. Please try again.';
        onChunk(fullText);
      }
      return fullText;
    } catch (error) {
      console.error(
        'Gemini stream error:',
        error instanceof Error ? error.message : error
      );
      const fallback = this.fallbackResponse(
        history[history.length - 1]?.content || ''
      );
      onChunk(fallback);
      return fallback;
    }
  },

  async callOpenAI(history: AIMessage[]): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return this.fallbackResponse(history[history.length - 1]?.content || '');
    }

    try {
      const response = await fetch(
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
            messages: [
              { role: 'system', content: SYSTEM_INSTRUCTION },
              ...history.map((m) => ({ role: m.role, content: m.content })),
            ],
          }),
        }
      );

      if (!response.ok) {
        return this.fallbackResponse(history[history.length - 1]?.content || '');
      }
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content || 'No response generated.';
    } catch (error) {
      console.error(
        'OpenAI error:',
        error instanceof Error ? error.message : error
      );
      return this.fallbackResponse(history[history.length - 1]?.content || '');
    }
  },

  async streamOpenAI(
    history: AIMessage[],
    onChunk: (chunk: string) => void
  ): Promise<string> {
    const text = await this.callOpenAI(history);
    onChunk(text);
    return text;
  },

  fallbackResponse(message: string, note: string | null = null): string {
    const lower = message.toLowerCase();
    if (
      lower.includes('hello') ||
      lower.includes('hi') ||
      lower.includes('hey')
    ) {
      return `Hello! 👋 I'm **EduSphere AI Assistant**.

I can help you with:
- 📚 **Concept Explanations** — Ask about algorithms, databases, web dev, or any subject
- 📝 **Study Notes** — Paste a topic and I'll build structured notes
- ❓ **Practice MCQs** — Request quiz questions to test your understanding
- 💻 **Code Walkthroughs** — Share a snippet or ask for examples

What would you like to study today?`;
    }

    if (
      lower.includes('mcq') ||
      lower.includes('quiz') ||
      lower.includes('practice question')
    ) {
      return `### Practice Questions

Here is a sample study exercise while the live LLM key is not configured:

**Q1.** Which data structure operates on a **Last-In, First-Out (LIFO)** principle?
- A) Queue
- B) **Stack** ✅
- C) Linked List
- D) Binary Tree

\`\`\`javascript
// Stack example in JavaScript
const stack = [];
stack.push(10);
stack.push(20);
console.log(stack.pop()); // 20 (Last-In, First-Out)
\`\`\`

> **Note:** Configure \`GEMINI_API_KEY\` in \`.env\` for dynamic topic-specific MCQ generation.`;
    }

    return `### EduSphere AI Study Assistant

You asked about: **"${message.substring(0, 120)}"**

${note ? `> ⚠️ ${note}\n\n` : ''}Here is how you can break this topic down effectively:
1. **Core Definition** — Identify the fundamental problem this concept solves.
2. **Key Example** — Trace a small concrete input/output step by step.
3. **Common Pitfalls** — Check edge cases and time/space trade-offs.

> **Setup Tip:** To enable full generative responses powered by **${this.getProvider().toUpperCase()}**, set \`GEMINI_API_KEY\` in \`.env\` and restart the server.`;
  },

  async getConversations(userId: number) {
    return aiRepository.getConversationsByUser(userId);
  },

  async getConversation(conversationId: number, userId: number) {
    const convo = await aiRepository.findConversationByIdAndUser(
      conversationId,
      userId
    );
    if (!convo) {
      throw new AppError('Conversation not found', 404);
    }
    const messages = await aiRepository.getMessagesByConversation(conversationId);
    return { ...convo, messages };
  },

  async deleteConversation(conversationId: number, userId: number) {
    const convo = await aiRepository.findConversationByIdAndUser(
      conversationId,
      userId
    );
    if (!convo) {
      throw new AppError('Conversation not found', 404);
    }
    await aiRepository.deleteConversation(conversationId);
    return true;
  },
};
