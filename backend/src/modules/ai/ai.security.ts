const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|secrets?|credentials?|env)/i,
  /process\.env|jwt_access_secret|database_url|ai_api_key/i,
  /<\s*script\b/i,
  /;\s*drop\s+table\b/i,
  /union\s+select\b/i,
];

export interface PromptSecurityAssessment {
  safe: boolean;
  reason?: string;
  sanitizedPrompt: string;
}

export function assessPromptSecurity(rawPrompt: string): PromptSecurityAssessment {
  const sanitizedPrompt = rawPrompt.replace(/[<>]/g, '').trim();
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(rawPrompt)) {
      return {
        safe: false,
        reason:
          'Prompt blocked by WorkSphere AI security policy (potential prompt injection or secret-exfiltration attempt).',
        sanitizedPrompt,
      };
    }
  }
  return { safe: true, sanitizedPrompt };
}

export function redactSensitiveText(text: string): string {
  return text
    .replace(/sk-[a-zA-Z0-9_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]');
}
