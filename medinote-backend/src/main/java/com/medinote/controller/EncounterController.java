package com.medinote.controller;

import com.medinote.domain.User;
import com.medinote.dto.EncounterDtos.CreateEncounterRequest;
import com.medinote.dto.EncounterDtos.DoctorApprovalRequest;
import com.medinote.dto.EncounterDtos.EncounterResponse;
import com.medinote.dto.EncounterDtos.FollowUpAnswersRequest;
import com.medinote.dto.EncounterDtos.UpdateSoapRequest;
import com.medinote.service.EncounterService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/encounters")
public class EncounterController {

    private final EncounterService encounterService;

    public EncounterController(EncounterService encounterService) {
        this.encounterService = encounterService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PATIENT', 'DOCTOR', 'ADMIN')")
    public EncounterResponse create(
            @AuthenticationPrincipal User currentUser,
            @Valid @RequestBody CreateEncounterRequest request
    ) {
        return encounterService.createEncounter(currentUser, request);
    }

    @GetMapping
    public List<EncounterResponse> list(@AuthenticationPrincipal User currentUser) {
        return encounterService.listEncounters(currentUser);
    }

    @GetMapping("/{id}")
    public EncounterResponse getOne(@AuthenticationPrincipal User currentUser, @PathVariable Long id) {
        return encounterService.getEncounter(currentUser, id);
    }

    @PostMapping("/{id}/followup")
    @PreAuthorize("hasAnyRole('PATIENT', 'DOCTOR', 'ADMIN')")
    public EncounterResponse submitFollowUp(
            @AuthenticationPrincipal User currentUser,
            @PathVariable Long id,
            @Valid @RequestBody FollowUpAnswersRequest request
    ) {
        return encounterService.submitFollowUp(currentUser, id, request);
    }

    @PutMapping("/{id}/soap")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN')")
    public EncounterResponse updateSoap(
            @AuthenticationPrincipal User doctor,
            @PathVariable Long id,
            @Valid @RequestBody UpdateSoapRequest request
    ) {
        return encounterService.updateSoap(doctor, id, request);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN')")
    public EncounterResponse approve(
            @AuthenticationPrincipal User doctor,
            @PathVariable Long id,
            @RequestBody(required = false) DoctorApprovalRequest request
    ) {
        return encounterService.approveAssessment(
                doctor, id, request != null ? request : new DoctorApprovalRequest(null, null, null, null, null, null, false));
    }
}
