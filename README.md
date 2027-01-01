# MediNote AI — Clinical Intake, Lab Triage & Hybrid RAG Copilot

An extensible, full-stack **Java 21 + Spring Boot 3.4 + React/TypeScript** clinical intelligence platform featuring:

- **Priority Clinical Triage Engine**: Deterministic red-flag vital & symptom rules (`CRITICAL`, `HIGH`, `MODERATE`, `LOW`) combined with AI-drafted SOAP notes.
- **Async Lab Report Pipeline**: Multipart PDF/text ingestion via Apache PDFBox (`@Async` worker pool), automated biomarker extraction with reference-range & critical-threshold flagging, and automatic RAG indexing.
- **Hybrid RAG Clinical Copilot**: Combines vector cosine similarity + keyword overlap over patient encounters and lab documents, returning grounded answers with exact source citations and Redis/in-memory caching.
- **Strict RBAC & Immutable Audit Trail**: Stateless JWT authentication with role-isolated access (`PATIENT`, `DOCTOR`, `ADMIN`), optimistic locking (`@Version`) on clinical encounters, and an immutable `audit_logs` trail.
- **Extensible AI Provider SPI (`AiProvider`)**: Plug in **Google Gemini**, **Groq / OpenAI / Ollama**, or run 100% free out-of-the-box with the deterministic `MockClinicalAiProvider`.

---

## Quick Start

### Option 1: Docker Compose (PostgreSQL + pgvector + Redis + Backend + Frontend)
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API / Swagger UI: `http://localhost:8080/swagger-ui.html`

### Option 2: Local Dev Mode (Zero External Dependencies)
Backend (`dev` profile uses H2 + in-memory cache):
```bash
cd medinote-backend
mvn spring-boot:run
```
Frontend:
```bash
cd medinote-frontend
npm install && npm run dev
```

### Optional: Connect Free AI Keys
```bash
export GEMINI_API_KEY="your-free-gemini-key"
# OR use Groq / OpenAI / Ollama:
export OPENAI_API_KEY="your-groq-or-openai-key"
export OPENAI_BASE_URL="https://api.groq.com/openai/v1"
```

---

## Demo Accounts (Password: `password123`)
- **Doctor:** `doctor@medinote.ai`
- **Patient:** `patient@medinote.ai`
- **Admin:** `admin@medinote.ai`

---

## Extending MediNote
1. **Add a new LLM Provider:** Implement `com.medinote.ai.AiProvider` and register it in `AiProviderRouter`.
2. **Add new Lab Biomarkers:** Add a `BiomarkerRule` entry in `com.medinote.ingestion.BiomarkerExtractor`.
3. **Add new Triage Rules:** Extend `com.medinote.triage.TriageRuleEngine`.
