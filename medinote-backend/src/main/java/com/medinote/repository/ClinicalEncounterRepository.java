package com.medinote.repository;

import com.medinote.domain.ClinicalEncounter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ClinicalEncounterRepository extends JpaRepository<ClinicalEncounter, Long> {
    List<ClinicalEncounter> findByPatientIdOrderByCreatedAtDesc(Long patientId);

    @Query("""
           SELECT e FROM ClinicalEncounter e
           JOIN FETCH e.patient
           LEFT JOIN FETCH e.assignedDoctor
           ORDER BY
             CASE e.triageLevel
               WHEN 'CRITICAL' THEN 4
               WHEN 'HIGH' THEN 3
               WHEN 'MODERATE' THEN 2
               ELSE 1
             END DESC,
             e.createdAt DESC
           """)
    List<ClinicalEncounter> findAllOrderedByTriagePriority();
}
