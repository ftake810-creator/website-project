import React, {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, Eye, Trash2} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {AdSlot, type AdUnit} from '../streaming/AdSlot';

export const AdsterraManager: React.FC = () => {
  const [ads, setAds] = useState<AdUnit[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<AdUnit['type']>('BANNER');
  const [placement, setPlacement] = useState<AdUnit['placement']>('HOME_TOP');
  const [code, setCode] = useState('');
  const [smartlinkUrl, setSmartlinkUrl] = useState('');
  const [showDesktop, setShowDesktop] = useState(true);
  const [showMobile, setShowMobile] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await apiRequest<any>('/api/admin/ads');
    setAds(res.ads || []);
  };

  useEffect(() => {
    load();
  }, []);

  const createAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/admin/ads', {
        method: 'POST',
        body: JSON.stringify({name, type, placement, code, smartlinkUrl, showDesktop, showMobile, enabled: true}),
      });
      setName('');
      setCode('');
      setSmartlinkUrl('');
      setMsg('Adsterra placement saved and isolated inside sandboxed frame.');
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save ad unit.');
    }
  };

  const toggle = async (ad: AdUnit, field: 'enabled' | 'showDesktop' | 'showMobile') => {
    await apiRequest(`/api/admin/ads/${ad.id}`, {
      method: 'PATCH',
      body: JSON.stringify({[field]: !ad[field]}),
    });
    await load();
  };

  const remove = async (id: string) => {
    await apiRequest(`/api/admin/ads/${id}`, {method: 'DELETE'});
    setMsg('Ad unit deleted.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-4 text-xs text-[#E5C158] leading-relaxed">
        Paste only your real publisher codes from the Adsterra dashboard. All script snippets are rendered strictly inside isolated sandboxed iframes so they cannot read site cookies, tokens, or user data. Incentivized ad views and artificial clicks are disabled.
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-2.5 text-xs text-[#E5C158]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-[#ed003b]/40 bg-[#ed003b]/10 px-4 py-2.5 text-xs text-[#ff8aa8]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      <form onSubmit={createAd} className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-4">
        <h3 className="text-base font-semibold text-white">Add Adsterra Placement</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Unit Name (e.g. Home Top 728x90)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
          <select value={type} onChange={(e) => setType(e.target.value as AdUnit['type'])} className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white">
            <option value="BANNER">Banner Code</option>
            <option value="NATIVE">Native Banner Code</option>
            <option value="SOCIAL_BAR">Social Bar Code</option>
            <option value="POPUNDER">Approved Popunder Code</option>
            <option value="SMARTLINK">Smartlink URL</option>
          </select>
          <select value={placement} onChange={(e) => setPlacement(e.target.value as AdUnit['placement'])} className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white">
            <option value="HOME_TOP">Homepage Banner</option>
            <option value="BETWEEN_SECTIONS">Between Video Sections</option>
            <option value="VIDEO_DETAIL">Video Detail Page</option>
            <option value="SIDEBAR">Sidebar</option>
            <option value="FOOTER">Footer</option>
          </select>
        </div>

        {type === 'SMARTLINK' ? (
          <input type="url" required value={smartlinkUrl} onChange={(e) => setSmartlinkUrl(e.target.value)} placeholder="https://... Adsterra Smartlink URL" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
        ) : (
          <textarea rows={4} required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste your real Adsterra publisher snippet here..." className="w-full rounded-lg border border-white/10 bg-[#0D0D10] p-3 font-mono-num text-xs text-white" />
        )}

        <div className="flex flex-wrap items-center gap-6 text-xs text-[#C4C4CC]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showDesktop} onChange={(e) => setShowDesktop(e.target.checked)} className="h-4 w-4 accent-[#ed003b]" />
            <span>Show on Desktop</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showMobile} onChange={(e) => setShowMobile(e.target.checked)} className="h-4 w-4 accent-[#ed003b]" />
            <span>Show on Mobile</span>
          </label>
        </div>

        <button type="submit" className="min-h-[42px] rounded-lg bg-[#ed003b] px-5 text-sm font-semibold text-white cursor-pointer">
          Save Ad Unit
        </button>
      </form>

      <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
        {ads.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#9E9EA7]">No Adsterra placements configured yet.</p>
        ) : (
          ads.map((ad) => (
            <div key={ad.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">{ad.name}</div>
                  <div className="text-xs text-[#9E9EA7]">
                    {ad.type} · {ad.placement}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => toggle(ad, 'showDesktop')} className={`rounded-md border px-2.5 py-1 text-[11px] cursor-pointer ${ad.showDesktop ? 'border-[#D4AF37]/40 text-[#E5C158]' : 'border-white/10 text-[#7D7D87]'}`}>
                    Desktop: {ad.showDesktop ? 'ON' : 'OFF'}
                  </button>
                  <button type="button" onClick={() => toggle(ad, 'showMobile')} className={`rounded-md border px-2.5 py-1 text-[11px] cursor-pointer ${ad.showMobile ? 'border-[#D4AF37]/40 text-[#E5C158]' : 'border-white/10 text-[#7D7D87]'}`}>
                    Mobile: {ad.showMobile ? 'ON' : 'OFF'}
                  </button>
                  <button type="button" onClick={() => toggle(ad, 'enabled')} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${ad.enabled ? 'bg-[#ed003b] text-white' : 'border border-white/15 text-[#9E9EA7]'}`}>
                    {ad.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button type="button" onClick={() => setPreviewId(previewId === ad.id ? null : ad.id)} className="rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-white inline-flex items-center gap-1 cursor-pointer">
                    <Eye className="h-3 w-3" /> Preview
                  </button>
                  <button type="button" onClick={() => remove(ad.id)} className="p-1.5 text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer" aria-label="Delete ad">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {previewId === ad.id && (
                <div className="pt-2">
                  <AdSlot ads={[ad]} placement={ad.placement} />
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
