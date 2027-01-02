package com.medinote.controller;

import com.medinote.domain.User;
import com.medinote.dto.LabDtos.LabDocumentResponse;
import com.medinote.service.LabDocumentService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

@RestController
@RequestMapping("/api/v1/labs")
public class LabDocumentController {

    private final LabDocumentService labDocumentService;

    public LabDocumentController(LabDocumentService labDocumentService) {
        this.labDocumentService = labDocumentService;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public LabDocumentResponse upload(
            @AuthenticationPrincipal User currentUser,
            @RequestPart("file") MultipartFile file
    ) throws IOException {
        return labDocumentService.uploadAndProcessAsync(currentUser, file);
    }

    @PostMapping(value = "/upload-batch", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public List<LabDocumentResponse> uploadBatch(
            @AuthenticationPrincipal User currentUser,
            @RequestPart("files") List<MultipartFile> files
    ) throws IOException {
        return labDocumentService.uploadBatchAndProcessAsync(currentUser, files);
    }

    @GetMapping
    public List<LabDocumentResponse> list(
            @AuthenticationPrincipal User currentUser,
            @RequestParam(required = false) Long patientId
    ) {
        return labDocumentService.listDocuments(currentUser, patientId);
    }

    @GetMapping("/trends")
    public List<com.medinote.dto.LabDtos.BiomarkerTrendSeries> trends(
            @AuthenticationPrincipal User currentUser,
            @RequestParam(required = false) Long patientId
    ) {
        return labDocumentService.getBiomarkerTrends(currentUser, patientId);
    }

    @GetMapping("/{id}")
    public LabDocumentResponse getOne(
            @AuthenticationPrincipal User currentUser,
            @PathVariable Long id
    ) {
        return labDocumentService.getDocument(currentUser, id);
    }
}
