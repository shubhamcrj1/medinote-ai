package com.medinote.ingestion;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Component
public class PdfAndTextDocumentParser {

    public boolean isImage(String fileName, String contentType) {
        String ct = contentType != null ? contentType.toLowerCase(Locale.ROOT) : "";
        String fn = fileName != null ? fileName.toLowerCase(Locale.ROOT) : "";
        return ct.startsWith("image/")
                || fn.endsWith(".jpg") || fn.endsWith(".jpeg")
                || fn.endsWith(".png") || fn.endsWith(".webp")
                || fn.endsWith(".bmp") || fn.endsWith(".heic");
    }

    public boolean isPdf(String fileName, String contentType) {
        String ct = contentType != null ? contentType.toLowerCase(Locale.ROOT) : "";
        String fn = fileName != null ? fileName.toLowerCase(Locale.ROOT) : "";
        return ct.contains("pdf") || fn.endsWith(".pdf");
    }

    public String extractText(byte[] bytes, String fileName, String contentType) throws IOException {
        if (isImage(fileName, contentType)) {
            // Binary image bytes must not be decoded as UTF-8 text; handled by multimodal Vision extraction.
            return "";
        }
        if (isPdf(fileName, contentType)) {
            try (PDDocument doc = Loader.loadPDF(bytes)) {
                PDFTextStripper stripper = new PDFTextStripper();
                return stripper.getText(doc);
            }
        }
        return new String(bytes, StandardCharsets.UTF_8);
    }
}
