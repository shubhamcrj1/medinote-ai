package com.medinote.controller;

import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.AuditLog;
import com.medinote.domain.ClinicalEncounter;
import com.medinote.domain.Role;
import com.medinote.domain.TriageLevel;
import com.medinote.rag.HybridRagService;
import com.medinote.repository.ClinicalEncounterRepository;
import com.medinote.repository.LabDocumentRepository;
import com.medinote.repository.UserRepository;
import com.medinote.service.AuditService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class AdminController {

    private final AuditService auditService;
    private final AiProviderRouter aiProviderRouter;
    private final UserRepository userRepository;
    private final HybridRagService hybridRagService;
    private final ClinicalEncounterRepository encounterRepository;
    private final LabDocumentRepository labDocumentRepository;

    public AdminController(
            AuditService auditService,
            AiProviderRouter aiProviderRouter,
            UserRepository userRepository,
            HybridRagService hybridRagService,
            ClinicalEncounterRepository encounterRepository,
            LabDocumentRepository labDocumentRepository
    ) {
        this.auditService = auditService;
        this.aiProviderRouter = aiProviderRouter;
        this.userRepository = userRepository;
        this.hybridRagService = hybridRagService;
        this.encounterRepository = encounterRepository;
        this.labDocumentRepository = labDocumentRepository;
    }

    @GetMapping("/system/health")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "activeAiProvider", aiProviderRouter.resolve().getProviderName()
        );
    }

    @GetMapping("/admin/audit-logs")
    @PreAuthorize("hasRole('ADMIN')")
    public List<AuditLog> getAuditLogs() {
        return auditService.getRecentLogs();
    }

    @GetMapping("/admin/metrics")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> getObservabilityMetrics() {
        List<ClinicalEncounter> encounters = encounterRepository.findAll();
        Map<String, Long> triageCounts = new LinkedHashMap<>();
        for (TriageLevel level : TriageLevel.values()) {
            triageCounts.put(level.name(), encounters.stream().filter(e -> e.getTriageLevel() == level).count());
        }

        long totalLabs = labDocumentRepository.count();
        long criticalLabs = labDocumentRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(d -> d.isCriticalFlag()).count();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("activeAiProvider", aiProviderRouter.resolve().getProviderName());
        res.put("totalEncounters", encounters.size());
        res.put("triageDistribution", triageCounts);
        res.put("totalLabDocuments", totalLabs);
        res.put("criticalLabDocuments", criticalLabs);
        res.put("totalPatients", userRepository.findByRole(Role.PATIENT).size());
        res.put("rag", hybridRagService.getMetrics());
        return res;
    }

    @GetMapping("/doctors/patients")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN')")
    public List<Map<String, Object>> listPatients() {
        return userRepository.findByRole(Role.PATIENT).stream()
                .map(u -> Map.<String, Object>of(
                        "id", u.getId(),
                        "fullName", u.getFullName(),
                        "email", u.getEmail()
                ))
                .toList();
    }
}
