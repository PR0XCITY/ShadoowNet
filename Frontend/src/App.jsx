// ─────────────────────────────────────────────────────────────────────────────
// ShadowNet — Final Complete UI
// Drop this entire file as Frontend/src/App.jsx
// Replace ALL component imports — this is self-contained, no external components needed
// Keep your existing: hooks/useWebSocket.js, utils/colors.js
// Remove: components/ folder entirely (no longer needed)
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback, useRef } from 'react';
import { useWebSocket } from './hooks/useWebSocket';

const API_URL = 'http://127.0.0.1:8000';

// ── Color map — matches your backend's class names exactly ───────────────────
const CLASS_COLORS = {
  Benign:       '#10B981',
  DDoS:         '#F43F5E',
  DoS:          '#EF4444',
  PortScan:     '#F59E0B',
  BruteForce:   '#A78BFA',
  Bot:          '#EC4899',
  Heartbleed:   '#DC2626',
  Infiltration: '#7C3AED',
};
const CLASS_ICONS = {
  Benign: '✓', DDoS: '⚡', DoS: '⚠', PortScan: '⊙',
  BruteForce: '⊘', Bot: '◈', Heartbleed: '♥', Infiltration: '◉',
};
const getColor = (cls) => CLASS_COLORS[cls] || '#64748B';

// ── Normalise analytics — handles BOTH shapes your backend might return ──────
// Backend sends: total_flows OR total, benign_flows OR benign, etc.
function normalise(analytics) {
  if (!analytics) return { total: 0, benign: 0, threat: 0, pct: 0, by_class: {} };
  return {
    total:    analytics.total_flows    ?? analytics.total    ?? 0,
    benign:   analytics.benign_flows   ?? analytics.benign   ?? 0,
    threat:   analytics.threat_flows   ?? analytics.threat   ?? 0,
    pct:      analytics.threat_percentage ?? (
      analytics.total > 0 ? (analytics.threat / analytics.total) * 100 : 0
    ),
    by_class: analytics.class_counts   ?? analytics.by_class ?? {},
  };
}

// ── Normalise confidence — handles 0-1 OR 0-100 from backend ────────────────
function normConf(raw) {
  if (raw === null || raw === undefined) return 0;
  return raw > 1 ? raw : raw * 100;
}

// ─────────────────────────────────────────────────────────────────────────────
// SUB-COMPONENTS (inline — no imports needed)
// ─────────────────────────────────────────────────────────────────────────────

// ── SVG Donut chart ───────────────────────────────────────────────────────────
function DonutChart({ byClass, size = 140 }) {
  const entries = Object.entries(byClass).filter(([, v]) => v > 0);
  if (entries.length === 0) {
    return (
      <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width={size} height={size}>
          <circle cx={size/2} cy={size/2} r={size/2 - 6} fill="none" stroke="#1E293B" strokeWidth={1} strokeDasharray="4 3" />
          <text x={size/2} y={size/2 + 4} textAnchor="middle" fill="#334155" fontSize={10} fontFamily="monospace">no data</text>
        </svg>
      </div>
    );
  }
  const total = entries.reduce((s, [, v]) => s + v, 0);
  const cx = size / 2, cy = size / 2;
  const R = size / 2 - 5, r = R * 0.54;
  let angle = -Math.PI / 2;
  const slices = entries.map(([name, value]) => {
    const sweep = (value / total) * 2 * Math.PI;
    const x1 = cx + R * Math.cos(angle), y1 = cy + R * Math.sin(angle);
    const ix1 = cx + r * Math.cos(angle), iy1 = cy + r * Math.sin(angle);
    angle += sweep;
    const x2 = cx + R * Math.cos(angle), y2 = cy + R * Math.sin(angle);
    const ix2 = cx + r * Math.cos(angle), iy2 = cy + r * Math.sin(angle);
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M${x1},${y1} A${R},${R} 0 ${large},1 ${x2},${y2} L${ix2},${iy2} A${r},${r} 0 ${large},0 ${ix1},${iy1}Z`;
    return { name, value, d, pct: (value / total * 100).toFixed(1) };
  });
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {slices.map((s, i) => (
        <path key={i} d={s.d} fill={getColor(s.name)} opacity={0.88} />
      ))}
    </svg>
  );
}

// ── Threat ring gauge ─────────────────────────────────────────────────────────
function ThreatRing({ pct }) {
  const R = 34, circ = 2 * Math.PI * R;
  const safe = Math.min(Math.max(pct, 0), 100);
  const dash = (safe / 100) * circ;
  const color = safe > 50 ? '#F43F5E' : safe > 15 ? '#F59E0B' : '#10B981';
  return (
    <svg width={88} height={88} viewBox="0 0 88 88">
      <circle cx={44} cy={44} r={R} fill="none" stroke="#1E293B" strokeWidth={5} />
      <circle cx={44} cy={44} r={R} fill="none" stroke={color} strokeWidth={5}
        strokeDasharray={`${dash} ${circ - dash}`} strokeLinecap="round"
        transform="rotate(-90 44 44)"
        style={{ transition: 'stroke-dasharray 0.6s ease, stroke 0.4s ease' }} />
      <text x={44} y={40} textAnchor="middle" fill={color} fontSize={13} fontWeight={700} fontFamily="monospace">
        {safe.toFixed(0)}%
      </text>
      <text x={44} y={53} textAnchor="middle" fill="#334155" fontSize={8} fontFamily="monospace" letterSpacing={1}>
        THREAT
      </text>
    </svg>
  );
}

// ── Single flow row ───────────────────────────────────────────────────────────
function FlowRow({ flow, flash }) {
  const conf = normConf(flow.confidence);
  const color = getColor(flow.classification);
  const isThreat = flow.is_threat;
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 72px 120px 58px',
      gap: 8, alignItems: 'center',
      padding: '7px 16px',
      background: isThreat ? 'rgba(244,63,94,0.05)' : 'rgba(255,255,255,0.012)',
      borderLeft: `2px solid ${isThreat ? color : 'transparent'}`,
      borderBottom: '1px solid #080E1A',
      fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5,
      animation: flash ? 'rowIn 0.28s ease forwards' : 'none',
      opacity: flash ? 0 : 1,
    }}>
      {/* Connection */}
      <span style={{ color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', gap: 4, alignItems: 'center' }}>
        <span style={{ color: '#3B5268' }}>{flow.src_ip}</span>
        <span style={{ color: '#1E293B', fontSize: 9 }}>▶</span>
        <span style={{ color: '#3B5268' }}>{flow.dst_ip}</span>
        <span style={{ color: '#1E293B' }}>:{flow.dst_port}</span>
      </span>
      {/* Protocol */}
      <span style={{ color: '#4C6480', fontSize: 10, background: 'rgba(99,102,241,0.1)', borderRadius: 3, padding: '1px 6px', textAlign: 'center' }}>
        {flow.protocol}
      </span>
      {/* Class */}
      <span style={{ display: 'flex', alignItems: 'center', gap: 5, color, fontWeight: 700, fontSize: 11 }}>
        <span style={{ fontSize: 10 }}>{CLASS_ICONS[flow.classification] || '○'}</span>
        {flow.classification}
      </span>
      {/* Confidence */}
      <span style={{ color: conf > 90 ? color : '#334155', textAlign: 'right', fontWeight: conf > 90 ? 700 : 400 }}>
        {conf.toFixed(1)}%
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN APP
// ─────────────────────────────────────────────────────────────────────────────
export default function App() {
  const [backendStatus, setBackendStatus] = useState('checking');
  const [uploadData, setUploadData]       = useState(null);
  const [uploading, setUploading]         = useState(false);
  const [file, setFile]                   = useState(null);
  const [dragOver, setDragOver]           = useState(false);
  const [flashIdx, setFlashIdx]           = useState(-1);
  const fileInputRef = useRef(null);

  const {
    status: wsStatus,
    flows,
    analytics: rawAnalytics,
    statusMessage,
    error: wsError,
    isComplete,
    startReplay,
  } = useWebSocket();

  const analytics = normalise(rawAnalytics);

  // ── Backend health check ──────────────────────────────────────────────────
  const checkBackend = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(3000) });
      setBackendStatus(res.ok ? 'online' : 'offline');
    } catch { setBackendStatus('offline'); }
  }, []);

  useEffect(() => {
    checkBackend();
    const t = setInterval(checkBackend, 15000);
    return () => clearInterval(t);
  }, [checkBackend]);

  // ── Flash animation on new flow ───────────────────────────────────────────
  useEffect(() => {
    if (flows.length > 0) {
      setFlashIdx(flows.length - 1);
      const t = setTimeout(() => setFlashIdx(-1), 350);
      return () => clearTimeout(t);
    }
  }, [flows.length]);

  // ── File handling ─────────────────────────────────────────────────────────
  const handleFile = (f) => {
    if (f && (f.name.endsWith('.pcap') || f.name.endsWith('.pcapng'))) setFile(f);
  };

  const handleUpload = async () => {
    if (!file || uploading) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch(`${API_URL}/upload-pcap`, { method: 'POST', body: fd });
      const data = await res.json();
      setUploadData(data);
    } catch (e) { alert('Upload failed: ' + e.message); }
    setUploading(false);
  };

  const isRunning = wsStatus === 'connected' || wsStatus === 'connecting';
  const statusDot = backendStatus === 'online' ? '#10B981' : backendStatus === 'offline' ? '#F43F5E' : '#F59E0B';

  return (
    <div style={{ minHeight: '100vh', background: '#050810', color: '#CBD5E1', fontFamily: "'Inter',system-ui,sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #050810; }
        ::-webkit-scrollbar { width: 3px; height: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #1E293B; border-radius: 2px; }
        @keyframes rowIn   { from { opacity:0; transform:translateX(-8px); } to { opacity:1; transform:translateX(0); } }
        @keyframes fadeUp  { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
        @keyframes breathe { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes spin    { to { transform:rotate(360deg); } }
        .upload-btn:hover:not(:disabled) { opacity: 0.85 !important; }
        .replay-btn:hover:not(:disabled) { opacity: 0.85 !important; }
        .chip:hover { border-color: rgba(99,102,241,0.4) !important; color: #A5B4FC !important; }
      `}</style>

      {/* ══════════════════════════════════════════
          TOP BAR
      ══════════════════════════════════════════ */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 100,
        borderBottom: '1px solid #0A1020',
        background: 'rgba(5,8,16,0.96)', backdropFilter: 'blur(16px)',
        height: 52, display: 'flex', alignItems: 'center',
        padding: '0 28px', gap: 16,
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: 'linear-gradient(135deg,#6366F1,#8B5CF6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>🌐</div>
          <span style={{ fontWeight: 800, fontSize: 16, color: '#F1F5F9', letterSpacing: '-0.03em' }}>Shadow<span style={{ color: '#6366F1' }}>Net</span></span>
          <span style={{ fontSize: 9, color: '#1E293B', letterSpacing: '0.15em', marginLeft: 2 }}>TRAFFIC ANALYZER</span>
        </div>

        <div style={{ flex: 1 }} />

        {/* Live indicator */}
        {isRunning && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#F59E0B', animation: 'breathe 0.9s infinite' }} />
            <span style={{ fontSize: 10, color: '#F59E0B', letterSpacing: '0.1em', fontWeight: 600 }}>ANALYZING</span>
          </div>
        )}
        {isComplete && !isRunning && (
          <span style={{ fontSize: 10, color: '#10B981', letterSpacing: '0.1em', fontWeight: 600 }}>✓ ANALYSIS COMPLETE</span>
        )}

        {/* Backend status pill */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid #1A2535', borderRadius: 20, padding: '4px 12px' }}>
          <div style={{ width: 5, height: 5, borderRadius: '50%', background: statusDot, animation: backendStatus === 'checking' ? 'breathe 1s infinite' : 'none' }} />
          <span style={{ fontSize: 10, color: '#3B5268', letterSpacing: '0.08em' }}>
            {backendStatus === 'online' ? 'BACKEND ONLINE' : backendStatus === 'offline' ? 'OFFLINE' : 'CONNECTING'}
          </span>
        </div>
      </nav>

      {/* ══════════════════════════════════════════
          PAGE BODY
      ══════════════════════════════════════════ */}
      <main style={{ maxWidth: 1300, margin: '0 auto', padding: '28px 24px 64px' }}>

        {/* Error banner */}
        {(wsError || backendStatus === 'offline') && (
          <div style={{ background: 'rgba(244,63,94,0.07)', border: '1px solid rgba(244,63,94,0.18)', borderRadius: 8, padding: '10px 16px', marginBottom: 20, fontSize: 13, color: '#FCA5A5', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>⚠</span>
            <span>{wsError || 'Backend unavailable — start the FastAPI server on port 8000'}</span>
          </div>
        )}

        {/* ── STAT CARDS ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 24, animation: 'fadeUp 0.3s ease' }}>
          {[
            { label: 'TOTAL FLOWS',  value: analytics.total,             color: '#6366F1' },
            { label: 'BENIGN',       value: analytics.benign,            color: '#10B981' },
            { label: 'THREATS',      value: analytics.threat,            color: '#F43F5E' },
            { label: 'THREAT RATE',  value: `${analytics.pct.toFixed(1)}%`, color: '#F59E0B' },
          ].map((c) => (
            <div key={c.label} style={{ background: 'rgba(255,255,255,0.02)', border: `1px solid ${c.color}18`, borderRadius: 10, padding: '14px 18px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg,${c.color},transparent)` }} />
              <div style={{ fontSize: 9, color: '#2A3B50', letterSpacing: '0.12em', marginBottom: 7, fontWeight: 600 }}>{c.label}</div>
              <div style={{ fontSize: 32, fontWeight: 800, color: c.color, fontFamily: "'JetBrains Mono',monospace", letterSpacing: '-0.02em', lineHeight: 1, transition: 'all 0.3s' }}>
                {c.value}
              </div>
            </div>
          ))}
        </div>

        {/* ── TWO-COLUMN LAYOUT ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 18, alignItems: 'start' }}>

          {/* ── LEFT PANEL ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Upload card */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid #1A2535', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', borderBottom: '1px solid #0A1020', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 9, color: '#2A3B50', letterSpacing: '0.12em', fontWeight: 700 }}>PCAP UPLOAD</span>
              </div>
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Drop zone */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); }}
                  style={{
                    border: `1px dashed ${dragOver ? '#6366F1' : file ? '#10B98160' : '#1A2535'}`,
                    borderRadius: 8, padding: '18px 12px', textAlign: 'center', cursor: 'pointer',
                    background: dragOver ? 'rgba(99,102,241,0.07)' : file ? 'rgba(16,185,129,0.04)' : 'transparent',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ fontSize: 22, marginBottom: 7 }}>{file ? '📦' : '📂'}</div>
                  <div style={{ fontSize: 12, color: file ? '#10B981' : '#3B5268', fontWeight: 600, marginBottom: 3 }}>
                    {file ? file.name : 'Drop .pcap file here'}
                  </div>
                  {!file && <div style={{ fontSize: 10, color: '#1E293B' }}>or click to browse</div>}
                  <input ref={fileInputRef} type="file" accept=".pcap,.pcapng" style={{ display: 'none' }} onChange={(e) => handleFile(e.target.files[0])} />
                </div>

                {/* Upload button */}
                <button
                  className="upload-btn"
                  onClick={handleUpload}
                  disabled={!file || uploading || isRunning || !!uploadData}
                  style={{
                    width: '100%', padding: '9px 0', border: `1px solid ${file && !uploadData ? '#6366F160' : '#1A2535'}`,
                    borderRadius: 7, background: file && !uploadData && !uploading ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.02)',
                    color: file && !uploadData ? '#A5B4FC' : '#2A3B50', fontSize: 12, fontWeight: 700,
                    cursor: file && !uploadData && !uploading ? 'pointer' : 'default',
                    fontFamily: 'inherit', transition: 'opacity 0.15s',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  }}
                >
                  {uploading && <div style={{ width: 11, height: 11, border: '2px solid #334155', borderTopColor: '#A5B4FC', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />}
                  {uploading ? 'Uploading...' : uploadData ? `✓ ${uploadData.filename || 'Uploaded'}` : 'Upload PCAP'}
                </button>

                {/* Replay button */}
                {uploadData && (
                  <button
                    className="replay-btn"
                    onClick={() => startReplay(uploadData.file_id)}
                    disabled={isRunning}
                    style={{
                      width: '100%', padding: '10px 0', border: 'none', borderRadius: 7,
                      background: isRunning ? '#1A2535' : 'linear-gradient(135deg,#6366F1,#8B5CF6)',
                      color: isRunning ? '#2A3B50' : '#fff',
                      fontSize: 13, fontWeight: 700, cursor: isRunning ? 'default' : 'pointer',
                      fontFamily: 'inherit', transition: 'opacity 0.15s',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                  >
                    {isRunning && <div style={{ width: 12, height: 12, border: '2px solid #334155', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />}
                    {isRunning ? 'Analyzing...' : isComplete ? '↺ Run Again' : '▶ Start Analysis'}
                  </button>
                )}

                {statusMessage && (
                  <div style={{ fontSize: 10, color: '#2A3B50', textAlign: 'center', fontFamily: "'JetBrains Mono',monospace" }}>
                    {statusMessage}
                  </div>
                )}
              </div>
            </div>

            {/* Chart card */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid #1A2535', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', borderBottom: '1px solid #0A1020' }}>
                <span style={{ fontSize: 9, color: '#2A3B50', letterSpacing: '0.12em', fontWeight: 700 }}>TRAFFIC COMPOSITION</span>
              </div>
              <div style={{ padding: 14 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
                  <DonutChart byClass={analytics.by_class} size={120} />
                  <ThreatRing pct={analytics.pct} />
                </div>
                {/* Legend bars */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {Object.entries(analytics.by_class).sort((a, b) => b[1] - a[1]).map(([name, count]) => {
                    const pct = analytics.total > 0 ? (count / analytics.total * 100) : 0;
                    const color = getColor(name);
                    return (
                      <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <div style={{ width: 5, height: 5, borderRadius: 1, background: color, flexShrink: 0 }} />
                        <span style={{ fontSize: 11, color: '#3B5268', flex: 1, fontFamily: "'JetBrains Mono',monospace" }}>{name}</span>
                        <div style={{ width: 52, height: 3, background: '#1A2535', borderRadius: 2, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 0.6s ease' }} />
                        </div>
                        <span style={{ fontSize: 10, color: '#2A3B50', fontFamily: "'JetBrains Mono',monospace", minWidth: 28, textAlign: 'right' }}>{count}</span>
                      </div>
                    );
                  })}
                  {Object.keys(analytics.by_class).length === 0 && (
                    <div style={{ fontSize: 11, color: '#1E293B', textAlign: 'center', padding: '8px 0' }}>Upload a PCAP to see distribution</div>
                  )}
                </div>
              </div>
            </div>

            {/* Model card */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid #1A2535', borderRadius: 10, padding: '10px 14px' }}>
              <div style={{ fontSize: 9, color: '#2A3B50', letterSpacing: '0.12em', fontWeight: 700, marginBottom: 10 }}>MODEL INFO</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {[['Classifier','XGBoost'], ['Dataset','CICIDS-2017'], ['Accuracy','99.72%'], ['Macro F1','0.93'], ['Classes','8'], ['Features','20']].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                    <span style={{ color: '#2A3B50' }}>{k}</span>
                    <span style={{ color: '#4C6480', fontFamily: "'JetBrains Mono',monospace" }}>{v}</span>
                  </div>
                ))}
              </div>
              {/* Known limitation note */}
              <div style={{ marginTop: 12, padding: '8px 10px', background: 'rgba(236,72,153,0.06)', border: '1px solid rgba(236,72,153,0.12)', borderRadius: 6 }}>
                <div style={{ fontSize: 9, color: '#EC4899', fontWeight: 700, marginBottom: 3, letterSpacing: '0.08em' }}>KNOWN LIMITATION</div>
                <div style={{ fontSize: 10, color: '#3B5268', lineHeight: 1.5 }}>Bot recall: 39% — insufficient training samples (1,956 flows). By design: botnets vary ports to evade detection.</div>
              </div>
            </div>
          </div>

          {/* ── RIGHT PANEL: LIVE FEED ── */}
          <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid #1A2535', borderRadius: 10, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {/* Feed header */}
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #0A1020', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 9, color: '#2A3B50', letterSpacing: '0.12em', fontWeight: 700 }}>LIVE FLOW FEED</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                {isRunning && <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#F59E0B', animation: 'breathe 0.8s infinite' }} />}
                <span style={{ fontSize: 10, color: '#2A3B50', fontFamily: "'JetBrains Mono',monospace" }}>
                  {flows.length} flows
                </span>
              </div>
            </div>

            {/* Column labels */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 72px 120px 58px', gap: 8, padding: '6px 16px', borderBottom: '1px solid #0A1020', background: 'rgba(0,0,0,0.2)' }}>
              {['CONNECTION', 'PROTO', 'CLASS', 'CONF'].map(h => (
                <span key={h} style={{ fontSize: 9, color: '#1E293B', letterSpacing: '0.12em', fontFamily: "'JetBrains Mono',monospace" }}>{h}</span>
              ))}
            </div>

            {/* Rows */}
            <div style={{ overflowY: 'auto', minHeight: 420, maxHeight: 580 }}>
              {flows.length === 0 ? (
                <div style={{ height: 300, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  <div style={{ fontSize: 28, opacity: 0.15 }}>◌</div>
                  <div style={{ fontSize: 12, color: '#1E293B' }}>Upload a PCAP and start analysis</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                    {Object.entries(CLASS_COLORS).map(([name, color]) => (
                      <span key={name} style={{ fontSize: 10, color, padding: '2px 8px', borderRadius: 3, border: `1px solid ${color}30`, background: `${color}08` }}>
                        {CLASS_ICONS[name]} {name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                [...flows].reverse().map((flow, i) => (
                  <FlowRow
                    key={`${flow.src_ip}-${flow.dst_ip}-${flow.dst_port}-${i}`}
                    flow={flow}
                    flash={i === 0 && flashIdx >= 0}
                  />
                ))
              )}
            </div>

            {/* Threat summary bar */}
            {flows.length > 0 && (
              <div style={{ padding: '10px 16px', borderTop: '1px solid #0A1020', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 9, color: '#1E293B', letterSpacing: '0.1em' }}>THREATS:</span>
                {Object.entries(analytics.by_class)
                  .filter(([k]) => k !== 'Benign' && analytics.by_class[k] > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([name, count]) => (
                    <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <div style={{ width: 5, height: 5, borderRadius: 1, background: getColor(name) }} />
                      <span style={{ fontSize: 10, color: '#3B5268', fontFamily: "'JetBrains Mono',monospace" }}>{name}</span>
                      <span style={{ fontSize: 10, color: getColor(name), fontWeight: 700, fontFamily: "'JetBrains Mono',monospace" }}>{count}</span>
                    </div>
                  ))}
                {analytics.threat === 0 && <span style={{ fontSize: 10, color: '#10B981' }}>✓ No threats detected</span>}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ══════════════════════════════════════════
          FOOTER
      ══════════════════════════════════════════ */}
      <footer style={{ borderTop: '1px solid #0A1020', padding: '14px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 10, color: '#1E293B', letterSpacing: '0.08em' }}>
          SHADOWNET v1.0 — XGBoost · CICIDS-2017 · 99.72% Accuracy · Macro F1: 0.93
        </span>
        <span style={{ fontSize: 10, color: '#1E293B' }}>CSE Cybersecurity Portfolio</span>
      </footer>
    </div>
  );
}
