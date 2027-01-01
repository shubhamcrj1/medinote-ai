# MediNote AI — Clinical Intake, Lab Trends & RRF Hybrid RAG Copilot

A full-stack **Java 21 + Spring Boot 3.4 + React 18/TypeScript** clinical intelligence platform engineered for explainable retrieval, deterministic clinical guardrails, and longitudinal patient tracking.

## Key Capabilities

- **Deterministic Clinical Safety Guardrails (`ClinicalSafetyService`):** Flags critical hypoxia, hypertensive crisis, tachycardia, high fever, cardiopulmonary red flags, and critical lab biomarkers independently of the LLM output.
- **Longitudinal Biomarker Trends (`/api/v1/labs/trends`):** Automatically aggregates extracted biomarkers across multiple lab uploads into chronological SVG sparklines with `%` delta badges, direction arrows, and reference-range context.
- **RRF Hybrid RAG Copilot (`HybridRagService`):** Combines dense vector cosine similarity and BM25-style lexical relevance via **Reciprocal Rank Fusion (RRF)** with **per-patient scoped cache eviction**, latency/cache telemetry, and verifiable citation score breakdowns (`vectorScore`, `keywordScore`, `rrfScore`).
- **Live Intake Risk Preview & Quick Scenarios:** Real-time vital-sign warning preview while typing, 1-click realistic clinical scenarios (*Acute Chest Pain*, *Diabetes Follow-Up*, *High Fever & Cough*), and smart polling until async lab extraction completes.
- **Admin Observability & Immutable Audit Trail (`/api/v1/admin/metrics`):** Exposes triage distribution, RAG cache hit rate, average latency, critical lab counts, searchable audit logs, and CSV export.
- **Extensible AI Provider SPI:** Seamlessly routes between **Google Gemini**, **OpenAI-compatible providers (Groq/Ollama)**, and the deterministic `MockClinicalAiProvider`.

## Architecture

```mermaid
flowchart LR
  UI["React 18 + TS Dashboards"] -->|JWT + RBAC| API["Spring Boot 3.4 API"]
  API --> TR["TriageRuleEngine + ClinicalSafetyService"]
  API --> LAB["Async PDFBox + Biomarker Trends"]
  API --> RAG["HybridRagService (RRF + Scoped Cache)"]
  RAG --> AI["AiProviderRouter (Gemini / OpenAI / Mock)"]
  API --> OBS["Admin Observability + AuditLog"]
  API --> DB[("PostgreSQL / pgvector / H2")]
```

## Quick Start

```bash
# Backend (:8080)
cd medinote-backend && mvn spring-boot:run

# Frontend (:5173)
cd medinote-frontend && npm install && npm run dev
```

### Demo Accounts (Password: `password123`)
- **Doctor:** `doctor@medinote.ai`
- **Patient:** `patient@medinote.ai`
- **Admin:** `admin@medinote.ai`
