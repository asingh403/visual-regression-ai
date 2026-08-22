interface ProviderIconProps {
  provider?: string;
}

type ProviderIconKind = 'openai' | 'gemini' | 'generic';

export function ProviderIcon({ provider }: ProviderIconProps) {
  const kind = providerIconKind(provider);
  const label = provider ? `${formatProviderName(provider)} provider` : 'Unknown provider';

  if (kind === 'openai') {
    return (
      <img
        className="provider-icon provider-icon--brand icon-openai"
        data-provider-icon="openai"
        src="https://upload.wikimedia.org/wikipedia/commons/a/a0/OpenAI_wordmark_2017.svg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=original"
        alt={label}
      />
    );
  }

  if (kind === 'gemini') {
    return (
      <img
        className="provider-icon provider-icon--brand icon-gemini"
        data-provider-icon="gemini"
        src="https://www.gstatic.com/lamda/images/gemini_sparkle_aurora_33f86dc0c0257da337c63.svg"
        alt="Google Gemini"
      />
    );
  }

  return (
    <svg className="provider-icon" data-provider-icon="generic" role="img" aria-label={label} viewBox="0 0 24 24">
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </svg>
  );
}

export function providerIconKind(provider?: string): ProviderIconKind {
  const normalized = provider?.trim().toLowerCase() ?? '';
  if (normalized.includes('openai')) return 'openai';
  if (normalized.includes('gemini') || normalized.includes('google')) return 'gemini';
  return 'generic';
}

export function formatProviderName(provider: string): string {
  if (provider.trim().toLowerCase() === 'openai') return 'OpenAI';
  return provider
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
