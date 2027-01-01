package com.medinote.service;

import com.medinote.domain.AuditLog;
import com.medinote.domain.User;
import com.medinote.repository.AuditLogRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    public void log(User actor, String action, String resourceType, String resourceId, String details) {
        String email = actor != null ? actor.getEmail() : "system";
        String role = actor != null ? actor.getRole().name() : "SYSTEM";
        auditLogRepository.save(new AuditLog(email, role, action, resourceType, resourceId, details));
    }

    public List<AuditLog> getRecentLogs() {
        return auditLogRepository.findTop100ByOrderByCreatedAtDesc();
    }
}
