package com.medinote.repository;

import com.medinote.domain.LabDocument;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabDocumentRepository extends JpaRepository<LabDocument, Long> {
    List<LabDocument> findByPatientIdOrderByCreatedAtDesc(Long patientId);
    List<LabDocument> findAllByOrderByCreatedAtDesc();
}
