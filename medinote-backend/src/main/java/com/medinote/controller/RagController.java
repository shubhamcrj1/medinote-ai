package com.medinote.controller;

import com.medinote.domain.Role;
import com.medinote.domain.User;
import com.medinote.dto.RagDtos.RagQueryRequest;
import com.medinote.dto.RagDtos.RagQueryResponse;
import com.medinote.rag.HybridRagService;
import com.medinote.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/rag")
public class RagController {

    private final HybridRagService hybridRagService;
    private final AuditService auditService;

    public RagController(HybridRagService hybridRagService, AuditService auditService) {
        this.hybridRagService = hybridRagService;
        this.auditService = auditService;
    }

    @PostMapping("/query")
    public RagQueryResponse query(
            @AuthenticationPrincipal User currentUser,
            @Valid @RequestBody RagQueryRequest request
    ) {
        if (currentUser.getRole() == Role.PATIENT && !currentUser.getId().equals(request.patientId())) {
            throw new AccessDeniedException("Patients can only query their own clinical history");
        }
        auditService.log(currentUser, "RAG_QUERY", "PATIENT_HISTORY",
                String.valueOf(request.patientId()), request.question());
        return hybridRagService.queryPatientHistory(request.patientId(), request.question());
    }
}
