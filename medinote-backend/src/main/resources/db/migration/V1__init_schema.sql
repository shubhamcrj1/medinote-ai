CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role VARCHAR(30) NOT NULL,
    specialty VARCHAR(120),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE clinical_encounters (
    id BIGSERIAL PRIMARY KEY,
    patient_id BIGINT NOT NULL REFERENCES users(id),
    assigned_doctor_id BIGINT REFERENCES users(id),
    chief_complaint VARCHAR(500) NOT NULL,
    symptoms_detail TEXT NOT NULL,
    duration_days INT,
    heart_rate INT,
    systolic_bp INT,
    diastolic_bp INT,
    temperature_c DOUBLE PRECISION,
    spo2 INT,
    triage_level VARCHAR(20) NOT NULL,
    triage_reasons TEXT,
    status VARCHAR(30) NOT NULL,
    soap_subjective TEXT,
    soap_objective TEXT,
    soap_assessment TEXT,
    soap_plan TEXT,
    patient_friendly_summary TEXT,
    doctor_notes TEXT,
    ai_provider_used VARCHAR(60),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE lab_documents (
    id BIGSERIAL PRIMARY KEY,
    patient_id BIGINT NOT NULL REFERENCES users(id),
    encounter_id BIGINT REFERENCES clinical_encounters(id),
    file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    status VARCHAR(30) NOT NULL,
    extracted_text TEXT,
    biomarkers_json TEXT,
    abnormal_count INT NOT NULL DEFAULT 0,
    critical_flag BOOLEAN NOT NULL DEFAULT FALSE,
    ai_summary TEXT,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE document_chunks (
    id BIGSERIAL PRIMARY KEY,
    patient_id BIGINT NOT NULL REFERENCES users(id),
    source_type VARCHAR(40) NOT NULL,
    source_id BIGINT NOT NULL,
    source_title VARCHAR(255) NOT NULL,
    chunk_index INT NOT NULL,
    content TEXT NOT NULL,
    embedding_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_email VARCHAR(180) NOT NULL,
    actor_role VARCHAR(30) NOT NULL,
    action VARCHAR(80) NOT NULL,
    resource_type VARCHAR(60) NOT NULL,
    resource_id VARCHAR(80),
    details TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_encounters_patient ON clinical_encounters(patient_id);
CREATE INDEX idx_encounters_triage ON clinical_encounters(triage_level, status);
CREATE INDEX idx_lab_docs_patient ON lab_documents(patient_id);
CREATE INDEX idx_chunks_patient ON document_chunks(patient_id);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);
