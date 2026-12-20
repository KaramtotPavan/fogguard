import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX, Mic, AlertTriangle, PhoneCall, WifiOff } from 'lucide-react';
import { isVoiceCommandSupported, listenOnceForCommand, speakAlert } from '../utils/voice.js';

export default function DriveHud({
  routeData,
  corridorStatus,
  myProgressKm,
  mySpeedKmh,
  voiceEnabled,
  onToggleVoice,
  onReportHazard,
  onTriggerSos,
  offlineMode,
  lastSosReceipt,
}) {
  const [voiceStatus, setVoiceStatus] = useState('');
  const hazardsAhead = corridorStatus?.hazardsAhead || [];
  const topHazard = hazardsAhead[0];

  const currentVisibility =
    routeData?.checkpoints?.reduce((closest, cp) =>
      Math.abs(cp.km - myProgressKm) < Math.abs(closest.km - myProgressKm) ? cp : closest
    )?.visibilityMeters ?? routeData?.minVisibilityMeters ?? 150;

  const risk =
    currentVisibility <= 75
      ? { label: 'DENSE FOG', maxSpeed: 35, cls: 'critical' }
      : currentVisibility <= 250
      ? { label: 'MODERATE FOG', maxSpeed: 55, cls: 'warning' }
      : { label: 'CLEAR', maxSpeed: 90, cls: 'safe' };

  const nearestStop = routeData?.safeStops?.reduce((best, stop) =>
    Math.abs(stop.km - myProgressKm) < Math.abs(best.km - myProgressKm) ? stop : best
  );

  // Speak top ahead hazard automatically when it appears
  useEffect(() => {
    if (!topHazard) return;
    const meters = Math.max(50, Math.round((topHazard.distanceAheadKm || 0.5) * 1000));
    const text = `Warning! ${topHazard.type.replace('_', ' ')} ${meters} meters ahead in fog. Reduce speed immediately.`;
    speakAlert(text, { key: topHazard.hazardId, cooldownMs: 12000, enabled: voiceEnabled });
  }, [topHazard, voiceEnabled]);

  function handleMicCommand() {
    setVoiceStatus('Listening... say "stalled truck", "dense fog", or "SOS"');
    listenOnceForCommand(
      (transcript) => {
        setVoiceStatus(`Heard: "${transcript}"`);
        if (transcript.includes('sos') || transcript.includes('help') || transcript.includes('emergency')) {
          onTriggerSos();
        } else if (transcript.includes('truck') || transcript.includes('stalled') || transcript.includes('accident')) {
          onReportHazard('STALLED_VEHICLE');
        } else {
          onReportHazard('DENSE_FOG_PATCH');
        }
      },
      (errMsg) => setVoiceStatus(`Voice: ${errMsg}`)
    );
  }

  return (
    <div className="card">
      <div className="card-title">
        <span>Eyes-Free Highway Drive HUD</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {offlineMode && (
            <span className="badge warning">
              <WifiOff size={13} /> Cached Offline Route Active
            </span>
          )}
          <button type="button" className="pill-toggle" onClick={onToggleVoice}>
            {voiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {voiceEnabled ? 'Voice Alerts ON' : 'Voice Muted'}
          </button>
        </div>
      </div>

      {topHazard ? (
        <div className="hud-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.1rem', fontWeight: 800 }}>
            <AlertTriangle size={24} color="#fca5a5" />
            <span>
              PILEUP / HAZARD ALERT: {topHazard.type.replace('_', ' ')} —{' '}
              {topHazard.distanceAheadKm !== null ? `${topHazard.distanceAheadKm} km ahead` : 'Ahead on route'}
            </span>
          </div>
          <p style={{ margin: '8px 0 0', color: '#fee2e2' }}>{topHazard.message}</p>
        </div>
      ) : (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            marginBottom: 16,
          }}
        >
          <strong>Corridor Ahead Clear:</strong> No stalled vehicles or sudden-stop pileup hazards detected ahead.
        </div>
      )}

      <div className="hud-metrics">
        <div className="hud-stat">
          <div className="muted">Your Speed</div>
          <div className="value" style={{ color: mySpeedKmh > risk.maxSpeed ? '#ef4444' : '#38bdf8' }}>
            {Math.round(mySpeedKmh)} <span style={{ fontSize: '1rem' }}>km/h</span>
          </div>
          <div className="muted">Safe limit: {risk.maxSpeed} km/h</div>
        </div>

        <div className="hud-stat">
          <div className="muted">Zone Visibility</div>
          <div className="value">{currentVisibility}m</div>
          <span className={`badge ${risk.cls}`}>{risk.label}</span>
        </div>

        <div className="hud-stat">
          <div className="muted">Position &amp; Nearest Safe Bay</div>
          <div className="value" style={{ fontSize: '1.5rem' }}>
            KM {Number(myProgressKm).toFixed(1)}
          </div>
          <div className="muted">
            {nearestStop ? `${nearestStop.name} (KM ${nearestStop.km})` : 'Highway shoulder clear'}
          </div>
        </div>
      </div>

      <div className="hud-actions">
        <button
          type="button"
          className="action-btn warn"
          onClick={() => onReportHazard('STALLED_VEHICLE')}
        >
          <AlertTriangle size={20} /> Report Stalled Vehicle
        </button>

        <button
          type="button"
          className="action-btn primary"
          onClick={() => onReportHazard('DENSE_FOG_PATCH')}
        >
          <AlertTriangle size={20} /> Report Dense Fog Patch
        </button>

        {isVoiceCommandSupported() && (
          <button type="button" className="action-btn safe" onClick={handleMicCommand}>
            <Mic size={20} /> Voice Command Report
          </button>
        )}

        <button type="button" className="action-btn danger" onClick={onTriggerSos}>
          <PhoneCall size={20} /> Emergency SOS (SMS)
        </button>
      </div>

      {voiceStatus && <p className="muted" style={{ marginTop: 10 }}>{voiceStatus}</p>}

      {lastSosReceipt && (
        <div
          style={{
            marginTop: 14,
            padding: 12,
            borderRadius: 12,
            background: '#1e293b',
            border: '1px solid #ef4444',
            fontSize: '0.84rem',
          }}
        >
          <strong>SNS Emergency Dispatch ({lastSosReceipt.snsReceipt?.mode}):</strong>{' '}
          {lastSosReceipt.snsReceipt?.message || 'Emergency packet published to Amazon SNS.'}
        </div>
      )}
    </div>
  );
}
