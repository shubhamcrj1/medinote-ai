package com.medinote.domain;

public enum TriageLevel {
    LOW(1),
    MODERATE(2),
    HIGH(3),
    CRITICAL(4);

    private final int severityRank;

    TriageLevel(int severityRank) {
        this.severityRank = severityRank;
    }

    public int getSeverityRank() {
        return severityRank;
    }
}
