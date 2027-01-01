package com.medinote.controller;

import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.AuditLog;
import com.medinote.domain.Role;
import com.medinote.repository.UserRepository;
import com.medinote.service.AuditService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class AdminController {

    private final AuditService auditService;
    private final AiProviderRouter aiProviderRouter;
    private final UserRepository userRepository;

    public AdminController(
            AuditService auditService,
            AiProviderRouter aiProviderRouter,
            UserRepository userRepository
    ) {
        this.auditService = auditService;
        this.aiProviderRouter = aiProviderRouter;
        this.userRepository = userRepository;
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
