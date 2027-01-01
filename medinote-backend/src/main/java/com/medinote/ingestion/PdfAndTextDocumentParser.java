package com.medinote.ingestion;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Component
public class PdfAndTextDocumentParser {

    public String extractText(byte[] bytes, String fileName, String contentType) throws IOException {
        boolean isPdf = (contentType != null && contentType.toLowerCase().contains("pdf"))
                || (fileName != null && fileName.toLowerCase().endsWith(".pdf"));

        if (isPdf) {
            try (PDDocument doc = Loader.loadPDF(bytes)) {
                PDFTextStripper stripper = new PDFTextStripper();
                return stripper.getText(doc);
            }
        }
        return new String(bytes, StandardCharsets.UTF_8);
    }
}
