import { generateGeminiText, isGeminiConfigured } from './geminiClient.js';

// Basic non-AI safety filter (always runs, even when Gemini is unavailable)
const SPAM_PATTERNS = [
  /(https?:\/\/\S+.*){2,}/i,
  /\b(buy now|free money|click here|crypto giveaway|earn \$\d+|whatsapp \+?\d+)\b/i,
  /(.)\1{9,}/, // excessive repeated characters like aaaaaaaaaaa
];

const SEVERE_ABUSE_PATTERNS = [
  /\b(i will kill you|kill yourself|go die|i'll hurt you|bomb threat)\b/i,
  /\b(stupid idiot|f\*+k you|bitch|asshole|bastard)\b/i,
];

function runRuleBasedModeration(message) {
  const trimmed = message.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Message cannot be empty.', source: 'RULE_BASED' };
  }
  if (trimmed.length > 300) {
    return { allowed: false, reason: 'Message exceeds maximum length of 300 characters.', source: 'RULE_BASED' };
  }

  for (const pattern of SEVERE_ABUSE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        reason: 'Message violates community guidelines (abusive or threatening content).',
        source: 'RULE_BASED',
      };
    }
  }

  for (const pattern of SPAM_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        reason: 'Message flagged as spam or promotional content.',
        source: 'RULE_BASED',
      };
    }
  }

  return { allowed: true, reason: null, source: 'RULE_BASED' };
}

/**
 * Moderates a fan chat message server-side before broadcasting.
 * Fallback policy:
 *  - Always runs deterministic rule-based checks first.
 *  - Uses Gemini when configured with a short 5s timeout.
 *  - If Gemini is missing, times out, or errors, falls back safely to the rule-based result
 *    with source "FALLBACK" so harmless chat keeps flowing while obvious abuse/spam stays blocked.
 */
export async function moderateChatMessage(message) {
  const baseline = runRuleBasedModeration(message);
  if (!baseline.allowed) {
    return baseline;
  }

  if (!isGeminiConfigured()) {
    return { allowed: true, reason: null, source: 'FALLBACK' };
  }

  const result = await generateGeminiText({
    systemInstruction: [
      'You are a cricket fan-chat moderator.',
      'Return ONLY a JSON object with keys: {"allowed": boolean, "reason": string}.',
      'Block abusive, harassing, threatening, sexually explicit, hateful, or promotional spam messages.',
      'Allow normal cricket discussions, enthusiasm, mild slang, and friendly rivalry banter (e.g., "Bumrah is fire!", "CSK gonna crush MI today!").',
    ].join(' '),
    prompt: `MESSAGE:\n${JSON.stringify(message.trim())}`,
    temperature: 0,
    timeoutMs: 5000,
    responseMimeType: 'application/json',
  });

  if (!result.available) {
    return { allowed: true, reason: null, source: 'FALLBACK' };
  }

  try {
    const cleaned = result.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    if (typeof parsed.allowed === 'boolean') {
      return {
        allowed: parsed.allowed,
        reason: parsed.allowed ? null : parsed.reason || 'Message blocked by AI moderation.',
        source: 'GEMINI',
      };
    }
  } catch {
    // Non-JSON response falls back safely to rule-based approval
  }

  return { allowed: true, reason: null, source: 'FALLBACK' };
}
