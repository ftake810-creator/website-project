import React, {useState} from 'react';
import {Crown, ShieldCheck} from 'lucide-react';
import {ASSETS} from '../lib/assets';

interface AgeGateProps {
  onConfirm: () => void;
}

export const AgeGate: React.FC<AgeGateProps> = ({onConfirm}) => {
  const [declined, setDeclined] = useState(false);

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-[#050505] px-4 py-10">
      <img
        src={ASSETS.heroLounge}
        alt="POM POM GROUP"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-30"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/80 via-[#050505]/75 to-[#050505]" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#ed003b]/30 bg-[#0D0D10]/95 backdrop-blur-md p-8 text-center shadow-2xl">
        <div className="relative mx-auto mb-5 h-20 w-20 overflow-hidden rounded-2xl border border-[#D4AF37]/50 bg-[#050505]">
          <img
            src={ASSETS.emblem}
            alt="POM POM GROUP emblem"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <Crown className="absolute top-1 right-1 h-4 w-4 text-[#E5C158] drop-shadow" />
        </div>

        <div className="inline-flex items-center gap-2 justify-center">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[0.14em] text-[#E5C158] text-balance">
            POM POM GROUP
          </h1>
          <span className="rounded-md bg-[#ed003b] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
            18+
          </span>
        </div>
        <p className="mt-2 text-xs tracking-wide text-[#9E9EA7]">
          Premium 18+ Video Streaming & Community Platform
        </p>

        <div className="my-6 h-px w-full bg-white/[0.08]" />

        {!declined ? (
          <>
            <div className="mx-auto mb-3 inline-flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-[#ed003b]" />
              <span>Adults Only — Entry Confirmation</span>
            </div>
            <p className="text-sm text-[#C4C4CC] leading-relaxed">
              This platform contains age-restricted adult content strictly limited to individuals aged 18 years or older who are legally permitted to view it.
            </p>
            <p className="mt-3 text-[11px] text-[#9E9EA7] leading-relaxed">
              Notice: Self-attested confirmation alone may not constitute legally sufficient age verification in all jurisdictions. Operators remain responsible for regional compliance.
            </p>

            <div className="mt-7 flex flex-col gap-3">
              <button
                type="button"
                onClick={onConfirm}
                className="w-full min-h-[48px] rounded-xl bg-[#ed003b] px-6 py-3 text-sm font-semibold text-white hover:bg-[#c90032] transition-colors cursor-pointer"
              >
                I am 18 or older — Enter
              </button>
              <button
                type="button"
                onClick={() => setDeclined(true)}
                className="w-full min-h-[44px] rounded-xl border border-white/15 px-6 py-2.5 text-sm font-medium text-[#9E9EA7] hover:text-white hover:border-[#ff1680]/50 transition-colors cursor-pointer"
              >
                Exit
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-[#ff8aa8]">
              Access denied. POM POM GROUP is strictly restricted to adults aged 18 and above.
            </p>
            <button
              type="button"
              onClick={() => setDeclined(false)}
              className="w-full min-h-[44px] rounded-xl border border-white/15 px-6 py-2.5 text-sm font-medium text-[#D6D6DC] hover:border-[#ed003b]/50 transition-colors cursor-pointer"
            >
              Return to Entry Notice
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
