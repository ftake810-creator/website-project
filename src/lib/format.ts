export function formatMoney(amount: number, symbol = '৳'): string {
  const num = Number(amount || 0);
  return `${symbol}${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/uploads/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getVideoEmbed(url: string): {kind: 'youtube' | 'video' | 'link'; src: string} {
  const clean = safeHref(url);
  if (!clean) return {kind: 'link', src: ''};
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const id = parsed.searchParams.get('v');
      if (id && /^[a-zA-Z0-9_-]{6,15}$/.test(id)) {
        return {kind: 'youtube', src: `https://www.youtube.com/embed/${id}`};
      }
      if (parsed.pathname.startsWith('/embed/')) {
        return {kind: 'youtube', src: clean};
      }
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1);
      if (/^[a-zA-Z0-9_-]{6,15}$/.test(id)) {
        return {kind: 'youtube', src: `https://www.youtube.com/embed/${id}`};
      }
    }
    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(parsed.pathname)) {
      return {kind: 'video', src: clean};
    }
  } catch {
    // relative
  }
  return {kind: 'link', src: clean};
}

export function statusColorClass(status: string): string {
  switch (status) {
    case 'APPROVED':
    case 'ACTIVE':
    case 'VERIFIED':
    case 'CREDITED':
    case 'PUBLISHED':
    case 'RESOLVED':
      return 'text-[#E5C158]';
    case 'PENDING':
    case 'OPEN':
    case 'DRAFT':
    case 'PAUSED':
      return 'text-[#F5B041]';
    case 'REJECTED':
    case 'BANNED':
    case 'SUSPENDED':
    case 'FLAGGED':
    case 'EXPIRED':
      return 'text-[#EF4444]';
    default:
      return 'text-[#9E9B94]';
  }
}
