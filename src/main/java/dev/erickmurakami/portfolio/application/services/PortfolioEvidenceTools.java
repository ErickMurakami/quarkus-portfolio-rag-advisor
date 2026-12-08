package dev.erickmurakami.portfolio.application.services;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import dev.erickmurakami.portfolio.application.dto.RetrievedChunk;
import dev.langchain4j.agent.tool.P;
import dev.langchain4j.agent.tool.Tool;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;

@RequestScoped
public class PortfolioEvidenceTools {

    private static final int MAX_CALLS = 2;
    private static final int MAX_QUERY_LENGTH = 240;
    private static final int MAX_CHUNK_LENGTH = 1200;

    @Inject
    PortfolioRetrievalService service;

    private Long devId;
    private int calls;

    private final Set<String> queries = new LinkedHashSet<>();
    private final LinkedHashMap<Long, RetrievedChunk> evidence = new LinkedHashMap<>();

    public void begin(Long devId) {
        if (devId == null) {
            throw new IllegalArgumentException("Developer ID cannot be null");
        }

        this.devId = devId;
        this.calls = 0;
        this.queries.clear();
        this.evidence.clear();
    }

    @Tool("""
            Search additional public GitHub README evidence for the
            developer currently being analysed.

            Use this only when the initial evidence is insufficient.
            Search for a specific technical concept or implementation.
            Do not repeat an earlier search.
            """)
    public String searchPortfolioEvidence(@P("Specific technical topic to investigate") String topic) {
        if (devId == null) {
            return "Evidence search is unavailable.";
        }
        if (calls >= MAX_CALLS) {
            return "Additional evidence search limit reached.";
        }

        // Count attempts, including invalid or duplicate requests
        calls++;

        if (topic == null || topic.isBlank()) {
            return "A non-empty topic is required";
        }

        String normalized = topic.trim().replaceAll("\\s+", " ");

        if (normalized.length() > MAX_QUERY_LENGTH) {
            return "Search query is too long";
        }

        if (!queries.add(normalized.toLowerCase(Locale.ROOT))) {
            return "This query has already been executed.";
        }

        List<RetrievedChunk> chunks;

        try {
            chunks = service.retrievePublic(devId, normalized);
        } catch (RuntimeException e) {
            return "Additional evidence search failed.";
        }

        if (chunks == null || chunks.isEmpty()) {
            return "No additional public evidence found";
        }

        for (RetrievedChunk chunk : chunks) {
            if (chunk != null && chunk.id() != null) {
                evidence.putIfAbsent(chunk.id(), chunk);
            }
        }

        StringBuilder result = new StringBuilder();
        result.append("Additional public evidence:\n");

        int index = 1;

        for (RetrievedChunk chunk : chunks) {
            if (chunk == null) {
                continue;
            }

            String content = chunk.content() == null ? "" : chunk.content();

            if (content.length() > MAX_CHUNK_LENGTH) {
                content = content.substring(0, MAX_CHUNK_LENGTH);
            }

            result.append("\nEvidence ")
                    .append(index++)
                    .append("\nSource: ")
                    .append(chunk.sourceReference())
                    .append("\nSimilarity: ")
                    .append(chunk.similarity())
                    .append("\nContent: ")
                    .append(content)
                    .append("\n");
        }
        return result.toString();
    }

    public List<RetrievedChunk> additionalEvidence() {
        return List.copyOf(new ArrayList<>(evidence.values()));
    }

    public void clear() {
        devId = null;
        calls = 0;
        queries.clear();
        evidence.clear();
    }
}
