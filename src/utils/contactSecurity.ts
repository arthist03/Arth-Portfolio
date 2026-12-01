const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COOLDOWN_MS = 15_000;

export interface ContactValidationOk {
  ok: true;
  senderName: string;
  senderEmail: string;
  messageBody: string;
}

export interface ContactValidationErr {
  ok: false;
  silent?: boolean;
  error: string;
}

/**
 * Strips CR/LF header injection control sequences from single-line text fields.
 */
export function stripHeaderControlChars(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Validates contact form payloads against spam bots, empty submissions, malformed emails,
 * oversized inputs, and rapid repeat-submit bursts before touching the EmailJS relay.
 */
export function validateContactForm(
  formData: FormData,
  lastSentAtMs: number
): ContactValidationOk | ContactValidationErr {
  const honeypot = String(formData.get('website_url') ?? '').trim();
  if (honeypot.length > 0) {
    return { ok: false, silent: true, error: '' };
  }

  const elapsed = Date.now() - lastSentAtMs;
  if (lastSentAtMs > 0 && elapsed < COOLDOWN_MS) {
    const waitSec = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
    return {
      ok: false,
      error: `Please wait ${waitSec}s before sending another message.`,
    };
  }

  const senderName = stripHeaderControlChars(String(formData.get('user_name') ?? ''));
  const senderEmail = stripHeaderControlChars(String(formData.get('user_email') ?? ''));
  const messageBody = String(formData.get('message') ?? '').trim();

  if (senderName.length < 2 || senderName.length > 120) {
    return { ok: false, error: 'Please enter a valid name (2–120 characters).' };
  }
  if (!EMAIL_REGEX.test(senderEmail) || senderEmail.length > 254) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (messageBody.length < 6 || messageBody.length > 2000) {
    return { ok: false, error: 'Please write a brief message (6–2000 characters).' };
  }

  return { ok: true, senderName, senderEmail, messageBody };
}

/**
 * Builds an injection-safe mailto fallback URI using validated single-line headers.
 */
export function buildSafeMailtoHref(
  recipient: string,
  senderName: string,
  senderEmail: string,
  messageBody: string
): string {
  const safeName = stripHeaderControlChars(senderName) || 'Visitor';
  const safeEmail = stripHeaderControlChars(senderEmail);
  const subject = encodeURIComponent(`Portfolio Inquiry from ${safeName}`);
  const body = encodeURIComponent(`Name: ${safeName}\nEmail: ${safeEmail}\n\n${messageBody}`);
  return `mailto:${recipient}?subject=${subject}&body=${body}`;
}
