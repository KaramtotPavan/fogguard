import React, { useCallback, useEffect, useState } from 'react';
import { CloudFog, Radio, Navigation, Layers, Car } from 'lucide-react';
import {
  fetchCorridors,
  fetchCorridorStatus,
  fetchRouteVisibility,
  loadOfflineRouteCache,
  reportHazard,
  sendTelemetry,
  triggerSosAlert,
} from './api/client.js';
import ArchitectureModal from './components/ArchitectureModal.jsx';
import ConvoySimulator from './components/ConvoySimulator.jsx';
import CorridorMap from './components/CorridorMap.jsx';
import DriveHud from './components/DriveHud.jsx';
import PreTripAdvisor from './components/PreTripAdvisor.jsx';
import { speakAlert } from './utils/voice.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('pretrip');
  const [corridors, setCorridors] = useState([
    { id: 'yamuna-expressway', name: 'Delhi → Agra (Yamuna Expressway)' },
    { id: 'nh44-ambala', name: 'Delhi → Ambala (NH-44 GT Road)' },
    { id: 'nh27-lucknow', name: 'Lucknow → Kanpur (NH-27)' },
  ]);
  const [corridorId, setCorridorId] = useState('yamuna-expressway');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [activeCustomRoute, setActiveCustomRoute] = useState(null);
  const [convoyCode, setConvoyCode] = useState('FOG2026');
  const [vehicleId, setVehicleId] = useState('CAR-TRAIL');
  const [simulateFog, setSimulateFog] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  const [routeData, setRouteData] = useState(null);
  const [corridorStatus, setCorridorStatus] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [showArchModal, setShowArchModal] = useState(false);

  const [myProgressKm, setMyProgressKm] = useState(83);
  const [mySpeedKmh, setMySpeedKmh] = useState(52);
  const [lastSosReceipt, setLastSosReceipt] = useState(null);

  useEffect(() => {
    fetchCorridors()
      .then((res) => {
        if (res?.corridors?.length) setCorridors(res.corridors);
      })
      .catch(() => {});
  }, []);

  const loadVisibility = useCallback(async () => {
    setLoadingRoute(true);
    try {
      const data = await fetchRouteVisibility(corridorId, simulateFog, activeCustomRoute);
      setRouteData(data);
      setOfflineMode(false);
    } catch {
      const cached = loadOfflineRouteCache(corridorId);
      if (cached) {
        setRouteData(cached);
        setOfflineMode(true);
      }
    } finally {
      setLoadingRoute(false);
    }
  }, [corridorId, simulateFog, activeCustomRoute]);

  const refreshStatus = useCallback(async () => {
    try {
      const status = await fetchCorridorStatus({
        corridorId,
        convoyCode,
        progressKm: myProgressKm,
        vehicleId,
      });
      setCorridorStatus(status);
      setOfflineMode(false);
    } catch {
      setOfflineMode(true);
    }
  }, [corridorId, convoyCode, myProgressKm, vehicleId]);

  useEffect(() => {
    loadVisibility();
  }, [loadVisibility]);

  useEffect(() => {
    refreshStatus();
    const timer = setInterval(refreshStatus, 2500);
    return () => clearInterval(timer);
  }, [refreshStatus]);

  async function handleReportHazard(type) {
    try {
      await reportHazard({
        corridorId,
        convoyCode,
        vehicleId,
        progressKm: myProgressKm,
        type,
        visibilityMeters: routeData?.minVisibilityMeters || 50,
      });
      speakAlert(`Reported ${type.replace('_', ' ')} to nearby convoy drivers.`, {
        key: `report-${type}`,
        cooldownMs: 3000,
        enabled: voiceEnabled,
      });
      await refreshStatus();
    } catch {
      // Handled gracefully when offline
    }
  }

  async function handleTriggerSos() {
    try {
      const receipt = await triggerSosAlert({
        corridorId,
        convoyCode,
        vehicleId,
        driverName: 'Karamtot Pavan',
        progressKm: myProgressKm,
        visibilityMeters: routeData?.minVisibilityMeters || 40,
      });
      setLastSosReceipt(receipt);
      speakAlert('Emergency SOS sent via Amazon SNS. Pull completely off the road if safe.', {
        key: 'sos-sent',
        cooldownMs: 5000,
        enabled: voiceEnabled,
      });
      await refreshStatus();
    } catch {
      // Handled gracefully when offline
    }
  }

  async function handleMyTelemetryChange(km, speed) {
    setMyProgressKm(km);
    setMySpeedKmh(speed);
    try {
      await sendTelemetry({
        corridorId,
        convoyCode,
        vehicleId,
        label: 'My Car (Trailing)',
        progressKm: km,
        speedKmh: speed,
        visibilityMeters: routeData?.minVisibilityMeters || 45,
      });
    } catch {
      // Ignore transient telemetry error
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <CloudFog size={24} />
          </div>
          <div>
            <h1>FogGuard</h1>
            <p>Automated Winter Highway Pileup &amp; Convoy Co-Pilot · Built on AWS</p>
          </div>
        </div>

        <nav className="nav-tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'pretrip' ? 'active' : ''}`}
            onClick={() => setActiveTab('pretrip')}
          >
            <Navigation size={15} /> Pre-Trip Fog Check
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'hud' ? 'active' : ''}`}
            onClick={() => setActiveTab('hud')}
          >
            <Radio size={15} /> Eyes-Free Drive HUD
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'sim' ? 'active' : ''}`}
            onClick={() => setActiveTab('sim')}
          >
            <Car size={15} /> 2-Car Pileup Demo
          </button>
          <button type="button" className="tab-btn" onClick={() => setShowArchModal(true)}>
            <Layers size={15} /> AWS Architecture
          </button>
        </nav>
      </header>

      <section className="controls-bar">
        <div className="control-group">
          <label className="muted">
            Corridor:{' '}
            <select
              value={corridorId}
              onChange={(e) => {
                setActiveCustomRoute(null);
                setCorridorId(e.target.value);
              }}
            >
              {corridors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customFrom.trim() && customTo.trim()) {
                setActiveCustomRoute({ from: customFrom.trim(), to: customTo.trim() });
              }
            }}
            style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
          >
            <input
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              placeholder="Custom From (e.g. Delhi)"
              style={{ width: 150 }}
            />
            <input
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              placeholder="To (e.g. Jaipur)"
              style={{ width: 130 }}
            />
            <button type="submit" className="tab-btn">
              Check Route
            </button>
          </form>

          <label className="muted">
            Convoy Code:{' '}
            <input
              value={convoyCode}
              onChange={(e) => setConvoyCode(e.target.value.toUpperCase())}
              style={{ width: 110 }}
              placeholder="FOG2026"
            />
          </label>

          <label className="muted">
            Vehicle ID:{' '}
            <input
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value.toUpperCase())}
              style={{ width: 115 }}
              placeholder="CAR-TRAIL"
            />
          </label>
        </div>

        <button
          type="button"
          className={`pill-toggle ${simulateFog ? 'danger-on' : ''}`}
          onClick={() => setSimulateFog((v) => !v)}
        >
          {simulateFog ? 'Dense Winter Fog Demo: ON (<50m)' : 'Live Open-Meteo Weather'}
        </button>
      </section>

      <div style={{ marginBottom: 18 }}>
        <CorridorMap
          routeData={routeData}
          vehicles={corridorStatus?.vehicles || []}
          hazards={corridorStatus?.hazards || []}
          myVehicleId={vehicleId}
        />
      </div>

      {activeTab === 'pretrip' && (
        <PreTripAdvisor routeData={routeData} loading={loadingRoute} />
      )}

      {activeTab === 'hud' && (
        <DriveHud
          routeData={routeData}
          corridorStatus={corridorStatus}
          myProgressKm={myProgressKm}
          mySpeedKmh={mySpeedKmh}
          voiceEnabled={voiceEnabled}
          onToggleVoice={() => setVoiceEnabled((v) => !v)}
          onReportHazard={handleReportHazard}
          onTriggerSos={handleTriggerSos}
          offlineMode={offlineMode}
          lastSosReceipt={lastSosReceipt}
        />
      )}

      {activeTab === 'sim' && (
        <ConvoySimulator
          corridorId={corridorId}
          convoyCode={convoyCode}
          myVehicleId={vehicleId}
          myProgressKm={myProgressKm}
          mySpeedKmh={mySpeedKmh}
          onMyTelemetryChange={handleMyTelemetryChange}
          onRefreshStatus={refreshStatus}
          voiceEnabled={voiceEnabled}
        />
      )}

      {showArchModal && <ArchitectureModal onClose={() => setShowArchModal(false)} />}
    </div>
  );
}
