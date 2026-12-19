import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, ShieldAlert} from 'lucide-react';
import {apiRequest} from '../../lib/api';

interface InfoPageProps {
  page: 'about' | 'contact' | 'privacy';
  siteInfo?: Record<string, any>;
}

export const InfoPages: React.FC<InfoPageProps> = ({page, siteInfo}) => {
  const [targetId, setTargetId] = useState('');
  const [reportKind, setReportKind] = useState<'COPYRIGHT' | 'NON_CONSENSUAL' | 'UNDERAGE_SAFETY' | 'INAPPROPRIATE'>('COPYRIGHT');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [ownership, setOwnership] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentMsg, setSentMsg] = useState('');
  const [err, setErr] = useState('');

  const submitTakedown = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErr('');
    setSentMsg('');
    try {
      const res = await apiRequest<any>('/api/stream/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'VIDEO',
          reportKind,
          targetId: targetId || 'general',
          reporterEmail: email,
          reason,
          details,
          ownershipStatement: ownership,
        }),
      });
      setSentMsg(res.message);
      setTargetId('');
      setReason('');
      setDetails('');
      setOwnership('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  if (page === 'about') {
    return (
      <div className="max-w-3xl space-y-6">
        <h1 className="text-3xl font-bold text-white">About POM POM GROUP</h1>
        <p className="text-sm leading-relaxed text-[#C4C4CC]">
          {siteInfo?.aboutText ||
            'POM POM GROUP is an 18+ streaming and community platform built for fast mobile viewing, verified content governance, and responsive moderation.'}
        </p>
        <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 space-y-2">
          <h2 className="text-base font-semibold text-white">Content Safety & Verification Standards</h2>
          <p className="text-sm text-[#9E9EA7] leading-relaxed">
            Only verified, consenting, authorized, and legally compliant adult content is permitted. Any report involving non-consensual, exploitative, infringing, or underage material is escalated immediately to the moderation queue for takedown.
          </p>
        </div>
      </div>
    );
  }

  if (page === 'privacy') {
    return (
      <div className="max-w-3xl space-y-6">
        <h1 className="text-3xl font-bold text-white">Privacy Policy & Terms of Service</h1>
        <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 space-y-2">
          <h2 className="text-lg font-semibold text-white">Privacy Policy</h2>
          <p className="text-sm text-[#C4C4CC] leading-relaxed whitespace-pre-wrap">
            {siteInfo?.privacyPolicyText ||
              'We collect only the account, guest session, watch history, like, comment, and report data needed to operate the platform. Third-party ad placements run inside isolated sandboxed frames.'}
          </p>
        </section>
        <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 space-y-2">
          <h2 className="text-lg font-semibold text-white">Terms of Service & Age Notice</h2>
          <p className="text-sm text-[#C4C4CC] leading-relaxed whitespace-pre-wrap">
            {siteInfo?.termsOfServiceText ||
              'Access is strictly restricted to adults meeting legal age requirements in their jurisdiction. Note that self-attested entry confirmation alone may not satisfy jurisdiction-specific statutory age verification mandates; operators are responsible for enforcing regional compliance.'}
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-white">Contact, Copyright & Takedown</h1>
        <p className="mt-1 text-sm text-[#9E9EA7]">
          Support: {siteInfo?.supportContact || '01727936180'} · Legal / DMCA:{' '}
          {siteInfo?.dmcaContactEmail || 'legal@pompomgroup.example'}
        </p>
      </div>

      <form onSubmit={submitTakedown} className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#ff1680]">
          <ShieldAlert className="h-5 w-5" />
          <h2 className="text-lg font-semibold text-white">Submit Report or Copyright Takedown</h2>
        </div>

        {sentMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-xs text-[#E5C158]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{sentMsg}</span>
          </div>
        )}
        {err && (
          <div className="flex items-center gap-2 rounded-xl border border-[#ed003b]/40 bg-[#ed003b]/10 px-4 py-3 text-xs text-[#ff8aa8]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs text-[#C4C4CC]">Complaint Type</label>
            <select
              value={reportKind}
              onChange={(e) => setReportKind(e.target.value as any)}
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
            >
              <option value="COPYRIGHT">Copyright / DMCA Takedown</option>
              <option value="NON_CONSENSUAL">Non-Consensual Content</option>
              <option value="UNDERAGE_SAFETY">Underage / Illegal Safety Report</option>
              <option value="INAPPROPRIATE">Other Policy Violation</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#C4C4CC]">Your Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@example.com"
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
            />
          </div>
        </div>

        <input
          type="text"
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          placeholder="Video ID or link (optional)"
          className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
        />
        <input
          type="text"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Short summary of the complaint"
          className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
        />
        <textarea
          rows={3}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Additional details to help our moderation team locate and review content"
          className="w-full rounded-lg border border-white/10 bg-[#0D0D10] p-3 text-sm text-white"
        />
        {reportKind === 'COPYRIGHT' && (
          <textarea
            rows={2}
            required
            value={ownership}
            onChange={(e) => setOwnership(e.target.value)}
            placeholder="Good-faith statement confirming you are the rights owner or authorized representative"
            className="w-full rounded-lg border border-white/10 bg-[#0D0D10] p-3 text-sm text-white"
          />
        )}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[46px] rounded-xl bg-[#ed003b] px-6 text-sm font-semibold text-white hover:bg-[#c90032] disabled:opacity-50 cursor-pointer"
        >
          {submitting ? 'Submitting...' : 'Submit Report'}
        </button>
      </form>
    </div>
  );
};
