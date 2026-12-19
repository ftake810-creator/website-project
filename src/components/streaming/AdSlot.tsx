import React, {useMemo} from 'react';
import {ExternalLink} from 'lucide-react';
import {safeHref} from '../../lib/format';

export interface AdUnit {
  id: string;
  name: string;
  type: 'BANNER' | 'NATIVE' | 'SOCIAL_BAR' | 'POPUNDER' | 'SMARTLINK';
  placement: 'HOME_TOP' | 'BETWEEN_SECTIONS' | 'VIDEO_DETAIL' | 'SIDEBAR' | 'FOOTER';
  code: string;
  smartlinkUrl: string;
  enabled: boolean;
  showDesktop: boolean;
  showMobile: boolean;
  order: number;
}

interface AdSlotProps {
  ads: AdUnit[];
  placement: AdUnit['placement'];
  className?: string;
}

/**
 * Renders configured Adsterra units strictly inside a sandboxed iframe so
 * third-party scripts stay isolated from host cookies, DOM, and auth tokens.
 * Never fabricates ad scripts when none are configured.
 */
export const AdSlot: React.FC<AdSlotProps> = ({ads, placement, className = ''}) => {
  const units = useMemo(
    () => (ads || []).filter((a) => a.enabled && a.placement === placement),
    [ads, placement]
  );

  if (units.length === 0) return null;

  return (
    <div className={`space-y-3 ${className}`}>
      {units.map((ad) => {
        const visibilityClass =
          ad.showDesktop && ad.showMobile
            ? 'block'
            : ad.showDesktop
            ? 'hidden md:block'
            : ad.showMobile
            ? 'block md:hidden'
            : 'hidden';

        const link = safeHref(ad.smartlinkUrl);
        if (ad.type === 'SMARTLINK' && link) {
          return (
            <div key={ad.id} className={visibilityClass}>
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#141418] px-4 py-3 text-sm text-[#F5F5F7] hover:border-[#ed003b]/50 transition-colors"
              >
                <div>
                  <div className="text-[10px] tracking-wider text-[#9E9EA7]">Sponsored</div>
                  <div className="font-medium mt-0.5">{ad.name}</div>
                </div>
                <ExternalLink className="h-4 w-4 text-[#ff1680] shrink-0" />
              </a>
            </div>
          );
        }

        if (!ad.code.trim()) return null;

        const isolatedDoc = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>html,body{margin:0;padding:0;background:transparent;display:flex;justify-content:center;align-items:center;min-height:100%;overflow:hidden;color:#e5e5e5;font-family:sans-serif;}</style></head><body>${ad.code}</body></html>`;

        const minHeight =
          ad.type === 'NATIVE'
            ? '220px'
            : ad.type === 'SOCIAL_BAR'
            ? '70px'
            : ad.placement === 'SIDEBAR'
            ? '260px'
            : '100px';

        return (
          <div
            key={ad.id}
            className={`${visibilityClass} overflow-hidden rounded-xl border border-white/[0.06] bg-[#0D0D10]`}
          >
            <div className="px-3 py-1 text-[10px] text-[#9E9EA7] border-b border-white/[0.04]">
              Sponsored · {ad.name}
            </div>
            <iframe
              title={`Adsterra ${ad.name}`}
              srcDoc={isolatedDoc}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
              referrerPolicy="no-referrer"
              style={{width: '100%', minHeight, border: 0, display: 'block'}}
            />
          </div>
        );
      })}
    </div>
  );
};
