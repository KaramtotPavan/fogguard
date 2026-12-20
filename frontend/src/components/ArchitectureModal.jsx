import React from 'react';
import { X } from 'lucide-react';

export default function ArchitectureModal({ onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-title">
          <span>FogGuard — AWS Serverless Architecture</span>
          <button type="button" className="tab-btn" onClick={onClose}>
            <X size={16} /> Close
          </button>
        </div>

        <p className="muted">
          Built with an event-driven AWS serverless stack (defined in <code>backend/template.yaml</code>):
        </p>

        <div className="checkpoint-list">
          <div className="checkpoint-row">
            <strong>1. AWS Amplify (Frontend + Offline Cache)</strong>
            <span className="muted">React Drive HUD, Corridor Radar, Web Speech API</span>
          </div>
          <div className="checkpoint-row">
            <strong>2. Amazon API Gateway (HTTP API)</strong>
            <span className="muted">/route-visibility, /telemetry, /corridor-status, /report, /sos</span>
          </div>
          <div className="checkpoint-row">
            <strong>3. AWS Lambda (Node.js 22)</strong>
            <span className="muted">Sudden-stop anomaly detector + Open-Meteo fog scorer</span>
          </div>
          <div className="checkpoint-row">
            <strong>4. Amazon DynamoDB (TTL Enabled)</strong>
            <span className="muted">Auto-expires stale vehicle pings (2m) &amp; old hazards (5m)</span>
          </div>
          <div className="checkpoint-row">
            <strong>5. Amazon EventBridge + Amazon SNS</strong>
            <span className="muted">Hourly corridor checks + instant emergency SOS SMS</span>
          </div>
        </div>
      </div>
    </div>
  );
}
