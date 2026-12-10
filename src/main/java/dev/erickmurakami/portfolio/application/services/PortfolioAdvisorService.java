package dev.erickmurakami.portfolio.application.services;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import dev.erickmurakami.portfolio.application.dto.AdvisorDraft;
import dev.erickmurakami.portfolio.application.dto.AdvisorResponse;
import dev.erickmurakami.portfolio.application.dto.PortfolioSource;
import dev.erickmurakami.portfolio.application.dto.PortfolioTip;
import dev.erickmurakami.portfolio.application.dto.RetrievedChunk;
import dev.erickmurakami.portfolio.domain.enums.AccessScope;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

@ApplicationScoped
public class PortfolioAdvisorService {

    @Inject
    PortfolioRetrievalService retrieval;

    @Inject
    PortfolioAdvisorAi ai;

    @Inject
    PortfolioEvidenceTools tool;

    @Inject
    ObjectMapper mapper;

    public AdvisorResponse advise(Long devId, String question) {
        List<RetrievedChunk> initialChunks = retrieval.retrieve(devId, question);

        if (initialChunks.isEmpty()) {
            return new AdvisorResponse(
                    "No evidence found for the developer",
                    List.of(),
                    List.of(),
                    List.of());
        }

        tool.begin(devId);

        try {
            Map<String, String> initialAliases = repositoryAliases(initialChunks);

            List<PrivateIdentifier> privateIdentifiers = privateIdentifiers(initialChunks, initialAliases);

            String prompt = buildPrompt(
                    question,
                    initialChunks,
                    initialAliases,
                    privateIdentifiers);

            AdvisorDraft draft = parse(ai.analyse(prompt));

            Map<Long, RetrievedChunk> allChunks = new LinkedHashMap<>();

            for (RetrievedChunk chunk : initialChunks) {
                allChunks.putIfAbsent(chunk.id(), chunk);
            }

            for (RetrievedChunk chunk : tool.additionalEvidence()) {
                allChunks.putIfAbsent(chunk.id(), chunk);
            }

            List<RetrievedChunk> combinedEvidence = List.copyOf(allChunks.values());

            Map<String, String> aliases = repositoryAliases(combinedEvidence);

            privateIdentifiers = privateIdentifiers(combinedEvidence, aliases);

            Map<String, PortfolioSource> sources = new LinkedHashMap<>();

            for (RetrievedChunk chunk : combinedEvidence) {
                String reference = chunk.sourceReference();

                boolean privateRepo = chunk.accessScope() == AccessScope.PRIVATE;

                sources.putIfAbsent(
                        reference,
                        new PortfolioSource(
                                aliases.get(reference),
                                privateRepo ? null : reference,
                                chunk.similarity()));
            }

            Set<String> allowedRepos = sources.values()
                    .stream()
                    .map(r -> r.repo())
                    .collect(Collectors.toSet());

            final List<PrivateIdentifier> identifiers = privateIdentifiers;

            List<PortfolioTip> tips = draft.tips() == null
                    ? List.of()
                    : draft.tips().stream()
                            .filter(Objects::nonNull)
                            .map(tip -> new PortfolioTip(
                                    sanitise(tip.title(), identifiers),
                                    sanitise(tip.description(), identifiers),
                                    tip.priority(),
                                    tip.relatedRepos() == null
                                            ? List.of()
                                            : tip.relatedRepos().stream()
                                                    .map(repo -> sanitise(repo, identifiers))
                                                    .filter(allowedRepos::contains)
                                                    .distinct()
                                                    .toList()))
                            .toList();

            List<String> strengths = draft.strengths() == null
                    ? List.of()
                    : draft.strengths().stream()
                            .filter(Objects::nonNull)
                            .map(value -> sanitise(value, identifiers))
                            .toList();

            return new AdvisorResponse(
                    sanitise(draft.answer(), identifiers),
                    strengths,
                    tips,
                    List.copyOf(sources.values()));

        } finally {
            tool.clear();
        }
    }

    private String buildPrompt(
            String question,
            List<RetrievedChunk> chunks,
            Map<String, String> aliases,
            List<PrivateIdentifier> privateIdentifiers) {

        StringBuilder prompt = new StringBuilder();

        prompt.append("Developer question:\n")
                .append(sanitise(question, privateIdentifiers))
                .append("\n\nRepository evidence\n\n");

        for (int i = 0; i < chunks.size(); i++) {
            RetrievedChunk chunk = chunks.get(i);

            String content = sanitise(
                    chunk.content(),
                    privateIdentifiers);

            prompt.append("Evidence ")
                    .append(i + 1)
                    .append("\nRepository: ")
                    .append(aliases.get(chunk.sourceReference()))
                    .append("\nVisibility: ")
                    .append(chunk.accessScope())
                    .append("\nContent:\n")
                    .append(content)
                    .append("\n\n");
        }

        prompt.append("""
                Analyse only the supplied evidence.

                Distinguish technical capability from public
                portfolio visibility.

                A private repository can demonstrate a skill,
                but its code is not publicly verifiable.

                If a skill is demonstrated only by private
                evidence in the retrieved context, recommend
                creating independent public evidence, such as
                a small demonstration project or an authorised
                technical case study.

                Do not claim that public evidence does not exist
                merely because it was not retrieved.

                Private repository names have been replaced
                with opaque aliases. Never attempt to identify
                or reconstruct their original names.

                Answer the question directly and provide
                actionable portfolio recommendations.

                Return valid JSON using the required schema.
                """);

        return prompt.toString();
    }

    private AdvisorDraft parse(String response) {
        try {
            AdvisorDraft draft = mapper.readValue(response, AdvisorDraft.class);

            if (draft == null || draft.answer() == null || draft.answer().isBlank()) {
                throw new IllegalStateException("AI returned an empty analysis.");
            }
            return draft;
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("AI returned invalid JSON", ex);
        }
    }

    private String repositoryName(String reference) {
        try {
            String[] parts = URI.create(reference).getPath().split("/");

            if (parts.length >= 3) {
                return parts[2];
            }
        } catch (IllegalArgumentException ex) {

        }
        return reference;
    }

    private Map<String, String> repositoryAliases(List<RetrievedChunk> chunks) {
        Map<String, String> aliases = new LinkedHashMap<>();
        int privateCount = 0;

        for (RetrievedChunk chunk : chunks) {
            String reference = chunk.sourceReference();

            if (aliases.containsKey(reference)) {
                continue;
            }

            if (chunk.accessScope() == AccessScope.PRIVATE) {
                aliases.put(reference, "Private Repository " + ++privateCount);
            } else {
                aliases.put(reference, repositoryName(reference));
            }
        }

        return aliases;
    }

    private List<PrivateIdentifier> privateIdentifiers(List<RetrievedChunk> chunks, Map<String, String> aliases) {
        Map<String, PrivateIdentifier> identifiers = new LinkedHashMap<>();

        for (RetrievedChunk chunk : chunks) {
            if (chunk.accessScope() != AccessScope.PRIVATE) {
                continue;
            }

            String reference = chunk.sourceReference();

            identifiers.computeIfAbsent(reference, key -> {
                String repoName = repositoryName(reference);
                String alias = aliases.get(reference);

                String separated = repoName
                        .replaceAll("(?<=[a-z0-9])(?=[A-Z])", " ")
                        .replaceAll("[-_]+", " ")
                        .trim();

                String[] words = separated.split("\\s+");

                String namePattern = java.util.Arrays.stream(words)
                        .map(Pattern::quote)
                        .collect(Collectors.joining("[\\s_-]*"));

                Pattern name = Pattern.compile(
                        "(?<![\\p{L}\\p{N}])"
                                + namePattern
                                + "(?![\\p{L}\\p{N}])",
                        Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

                Pattern url = Pattern.compile(
                        Pattern.quote(reference)
                                + "(?:[/#?][^\\s<>\"']*)?",
                        Pattern.CASE_INSENSITIVE);

                return new PrivateIdentifier(
                        alias,
                        reference,
                        name,
                        url);
            });
        }

        return List.copyOf(identifiers.values());
    }

    private String sanitise(String value, List<PrivateIdentifier> identifiers) {
        if (value == null) {
            return null;
        }

        String result = value;

        for (PrivateIdentifier identifier : identifiers) {
            String replacement = Matcher.quoteReplacement(identifier.alias());

            result = identifier.urlPattern().matcher(result).replaceAll(replacement);

            result = result.replace(identifier.reference(), identifier.alias());

            result = identifier.namePattern().matcher(result).replaceAll(replacement);
        }

        return result;
    }

    private record PrivateIdentifier(
            String alias,
            String reference,
            Pattern namePattern,
            Pattern urlPattern) {
    }
}
