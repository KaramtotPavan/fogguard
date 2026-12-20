import React, { useState } from 'react';
import { Car, Zap, Play, RotateCcw } from 'lucide-react';
import { resetCorridorDemo, sendTelemetry } from '../api/client.js';
import { speakAlert } from '../utils/voice.js';

/**
 * 2-Car Live Convoy & Pileup Demo Simulator.
 * Sends real POST /telemetry events to Lambda so teams can demo sudden-stop detection
 * either on a single screen or across two separate browser tabs.
 */
export default function ConvoySimulator({
  corridorId,
  convoyCode,
  myVehicleId,
  myProgressKm,
  mySpeedKmh,
  onMyTelemetryChange,
  onRefreshStatus,
  voiceEnabled,
}) {
  const [leadKm, setLeadKm] = useState(84);
  const [leadSpeed, setLeadSpeed] = useState(74);
  const [simLog, setSimLog] = useState([]);

  function appendLog(msg) {
    setSimLog((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 6));
  }

  async function sendLeadPing(km, speed) {
    const res = await sendTelemetry({
      corridorId,
      convoyCode,
      vehicleId: 'CAR-LEAD',
      label: 'Lead Car (Ahead)',
      progressKm: km,
      speedKmh: speed,
      visibilityMeters: 45,
    });
    if (res.autoHazardTriggered) {
      appendLog(`AUTO PILEUP ALERT TRIGGERED: ${res.hazard.message}`);
      speakAlert(
        'Warning: Lead vehicle stopped suddenly in dense fog ahead. Reduce speed immediately.',
        { key: 'sim-sudden-stop', cooldownMs: 3000, enabled: voiceEnabled }
      );
    } else {
      appendLog(`Lead Car ping sent: KM ${km} at ${speed} km/h`);
    }
    await onRefreshStatus();
  }

  async function runSuddenBrakeSequence() {
    appendLog(`Registering trailing car (${myVehicleId}) at KM ${myProgressKm}...`);
    await sendTelemetry({
      corridorId,
      convoyCode,
      vehicleId: myVehicleId,
      label: 'My Car (Trailing)',
      progressKm: myProgressKm,
      speedKmh: mySpeedKmh,
      visibilityMeters: 45,
    });
    appendLog('Step 1: Lead Car cruising at 76 km/h in 45m fog...');
    await sendLeadPing(leadKm, 76);

    setTimeout(async () => {
      const stoppedKm = Number((leadKm + 0.4).toFixed(1));
      setLeadKm(stoppedKm);
      setLeadSpeed(3);
      appendLog('Step 2: Lead Car slams brakes (76 → 3 km/h)! Checking Lambda auto-detection...');
      await sendLeadPing(stoppedKm, 3);
    }, 800);
  }

  async function handleResetDemo() {
    await resetCorridorDemo({ corridorId, convoyCode });
    setLeadKm(84);
    setLeadSpeed(74);
    setSimLog(['Demo state cleared. Ready for a fresh run.']);
    await onRefreshStatus();
  }

  async function sendTrailingPing() {
    await sendTelemetry({
      corridorId,
      convoyCode,
      vehicleId: myVehicleId,
      label: 'My Car (Trailing)',
      progressKm: myProgressKm,
      speedKmh: mySpeedKmh,
      visibilityMeters: 45,
    });
    appendLog(`Your Car (${myVehicleId}) pinged at KM ${myProgressKm} (${mySpeedKmh} km/h)`);
    await onRefreshStatus();
  }

  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Car size={18} /> 2-Car Live Pileup Demo (Convoy: {convoyCode || 'PUBLIC'})
          </span>
        </h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Use this panel for your 3-minute demo video—or open a second browser tab with the same Convoy Code and different Vehicle ID.
        </p>

        <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
          <div className="checkpoint-row">
            <div>
              <strong>Lead Car Position: KM {leadKm}</strong>
              <div className="muted">Current Speed: {leadSpeed} km/h (Visibility: 45m)</div>
            </div>
            <button
              type="button"
              className="tab-btn"
              onClick={() => sendLeadPing(leadKm, leadSpeed)}
            >
              Send Lead Ping
            </button>
          </div>

          <button type="button" className="action-btn danger" onClick={runSuddenBrakeSequence}>
            <Zap size={18} /> Simulate Lead Car Sudden Brake in Fog (76 → 3 km/h)
          </button>

          <button type="button" className="tab-btn" onClick={handleResetDemo} style={{ justifyContent: 'center' }}>
            <RotateCcw size={15} /> Reset Demo Vehicles &amp; Hazards
          </button>

          <div className="checkpoint-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>Your Trailing Car ({myVehicleId})</strong>
              <span className="muted">KM {myProgressKm} · {mySpeedKmh} km/h</span>
            </div>
            <label className="muted">
              Position along corridor (KM):
              <input
                type="range"
                min="0"
                max="165"
                step="0.5"
                value={myProgressKm}
                onChange={(e) => onMyTelemetryChange(Number(e.target.value), mySpeedKmh)}
                style={{ width: '100%' }}
              />
            </label>
            <label className="muted">
              Speed (km/h):
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={mySpeedKmh}
                onChange={(e) => onMyTelemetryChange(myProgressKm, Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
            <button type="button" className="action-btn primary" onClick={sendTrailingPing}>
              <Play size={16} /> Send My Car Telemetry Ping
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Live Telemetry &amp; Detection Event Log</h2>
        {simLog.length === 0 ? (
          <p className="muted">
            Click <strong>&quot;Simulate Lead Car Sudden Brake in Fog&quot;</strong> while your trailing car is 1–3 km behind (e.g., KM 83) to watch AWS Lambda auto-detect the pileup risk.
          </p>
        ) : (
          <div className="checkpoint-list">
            {simLog.map((entry, idx) => (
              <div className="checkpoint-row" key={idx} style={{ fontSize: '0.84rem' }}>
                {entry}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
