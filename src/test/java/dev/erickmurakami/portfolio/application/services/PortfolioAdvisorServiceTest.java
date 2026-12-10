package dev.erickmurakami.portfolio.application.services;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fasterxml.jackson.databind.ObjectMapper;

import dev.erickmurakami.portfolio.application.dto.AdvisorDraft;
import dev.erickmurakami.portfolio.application.dto.AdvisorResponse;
import dev.erickmurakami.portfolio.application.dto.PortfolioTip;
import dev.erickmurakami.portfolio.application.dto.RetrievedChunk;
import dev.erickmurakami.portfolio.application.dto.PortfolioSource;
import dev.erickmurakami.portfolio.domain.enums.AccessScope;
import dev.erickmurakami.portfolio.domain.enums.TipPriority;

@ExtendWith(MockitoExtension.class)
class PortfolioAdvisorServiceTest {
    @Mock
    PortfolioRetrievalService retrieval;
    @Mock
    PortfolioAdvisorAi ai;
    @Mock
    PortfolioEvidenceTools tool;
    @Spy
    ObjectMapper mapper = new ObjectMapper();
    @InjectMocks
    PortfolioAdvisorService service;

    private static final String QUESTION = "How can I improve?";
    private static final String PUBLIC = "https://github.com/synthetic/public-demo";
    private static final String PRIVATE = "https://github.com/synthetic/private-demo";

    @Test
    void shouldReturnEmptyRecommendationsWithoutCallingAiWhenNoEvidence() {
        when(retrieval.retrieve(1L, QUESTION)).thenReturn(List.of());
        var result = service.advise(1L, QUESTION);
        assertEquals("No evidence found for the developer", result.answer());
        assertTrue(result.strengths().isEmpty());
        assertTrue(result.tips().isEmpty());
        assertTrue(result.sources().isEmpty());
        verifyNoInteractions(ai, mapper);
    }

    @Test
    void shouldParseAnalysisDeduplicateSourcesAndFilterRelatedRepositories() {
        when(retrieval.retrieve(1L, QUESTION)).thenReturn(List.of(
                chunk(1, PUBLIC, AccessScope.PUBLIC, "Java"),
                chunk(2, PRIVATE, AccessScope.PRIVATE, "Synthetic backend"),
                chunk(3, PRIVATE, AccessScope.PRIVATE, "Synthetic tests"),
                chunk(4, "https://github.com/synthetic/second-private", AccessScope.PRIVATE, "SQL")));
        when(ai.analyse(anyString())).thenReturn("""
                {"answer":"Add examples", "strengths":["Java"], "tips":[null,
                  {"title":"Tests", "description":"Add integration tests", "priority":"HIGH",
                   "relatedRepos":["public-demo","Private Repository 1","Private Repository 2",
                     "public-demo","unrelated","private-demo","https://github.com/synthetic/private-demo",null]}]}
                """);
        var result = service.advise(1L, QUESTION);
        assertEquals("Add examples", result.answer());
        assertEquals(List.of("Java"), result.strengths());
        assertEquals(1, result.tips().size());
        var tip = result.tips().getFirst();
        assertEquals("Tests", tip.title());
        assertEquals("Add integration tests", tip.description());
        assertEquals(TipPriority.HIGH, tip.priority());
        assertEquals(List.of("public-demo", "Private Repository 1", "Private Repository 2"), tip.relatedRepos());
        assertEquals(List.of(new PortfolioSource("public-demo", PUBLIC, 0.9),
                new PortfolioSource("Private Repository 1", null, 0.9),
                new PortfolioSource("Private Repository 2", null, 0.9)), result.sources());
        var prompt = ArgumentCaptor.forClass(String.class);
        verify(ai).analyse(prompt.capture());
        assertTrue(prompt.getValue().contains("Developer question:\n" + QUESTION));
        assertTrue(prompt.getValue().contains("Repository: public-demo\nVisibility: PUBLIC\nContent:\nJava"));
        assertEquals(2, prompt.getValue().split("Repository: Private Repository 1", -1).length - 1);
        assertTrue(prompt.getValue().contains("Repository: Private Repository 2\nVisibility: PRIVATE\nContent:\nSQL"));
        assertFalse(prompt.getValue().contains(PRIVATE));
        assertFalse(prompt.getValue().contains("second-private"));
        verify(retrieval).retrieve(1L, QUESTION);
        verifyNoMoreInteractions(retrieval);
    }

    @ParameterizedTest
    @ValueSource(strings = { "{\"answer\":\"OK\"}",
            "{\"answer\":\"OK\",\"strengths\":null,\"tips\":null}",
            "{\"answer\":\"OK\",\"strengths\":[],\"tips\":[]}" })
    void shouldNormalizeMissingNullAndEmptyLists(String json) {
        evidenceAndResponse(json);
        var result = service.advise(1L, QUESTION);
        assertTrue(result.strengths().isEmpty());
        assertTrue(result.tips().isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = { "null", "[]" })
    void shouldNormalizeNullAndEmptyRelatedRepositories(String relatedRepos) {
        evidenceAndResponse("{\"answer\":\"OK\",\"tips\":[{\"relatedRepos\":" + relatedRepos + "}]}");
        assertTrue(service.advise(1L, QUESTION).tips().getFirst().relatedRepos().isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = { "not JSON", "", " ", "{", "{\"answer\":\"OK\",\"tips\":[{\"priority\":\"URGENT\"}]}" })
    void shouldRejectInvalidJson(String json) {
        evidenceAndResponse(json);
        var error = assertThrows(IllegalStateException.class, () -> service.advise(1L, QUESTION));
        assertEquals("AI returned invalid JSON", error.getMessage());
        assertNotNull(error.getCause());
    }

    @ParameterizedTest
    @ValueSource(strings = { "null", "{}", "{\"answer\":null}", "{\"answer\":\"\"}", "{\"answer\":\"   \"}" })
    void shouldRejectEmptyAnalysis(String json) {
        evidenceAndResponse(json);
        assertEquals("AI returned an empty analysis.", assertThrows(IllegalStateException.class,
                () -> service.advise(1L, QUESTION)).getMessage());
    }

    @Test
    void shouldReplaceKnownPrivateIdentifiersEverywhereAndKeepTechnicalEvidence() {
        String content = "Uses Redis and Flyway in private-demo; see " + PRIVATE + "/blob/main/README.md. "
                + "Synthetic client ACME-TEST stays as technical text.";
        when(retrieval.retrieve(1L, "What about Private Demo?")).thenReturn(List.of(
                chunk(1, PRIVATE, AccessScope.PRIVATE, content),
                chunk(2, PUBLIC, AccessScope.PUBLIC, "Public Java service")));
        when(ai.analyse(anyString())).thenAnswer(invocation -> {
            String prompt = invocation.getArgument(0);
            assertFalse(prompt.toLowerCase().contains("private-demo"));
            assertFalse(prompt.toLowerCase().contains("private demo"));
            assertFalse(prompt.contains(PRIVATE));
            assertTrue(prompt.contains("What about Private Repository 1?"));
            assertTrue(prompt.contains("Uses Redis and Flyway in Private Repository 1; see Private Repository 1"));
            assertFalse(prompt.contains("blob/main"));
            assertTrue(prompt.contains("ACME-TEST"));
            return mapper.writeValueAsString(new AdvisorDraft(
                    "Strong backend in PRIVATE_DEMO (" + PRIVATE + ")",
                    List.of("Flyway in PrivateDemo", "Redis", " "),
                    List.of(new PortfolioTip("Publish " + PRIVATE, "Extract a demo of private demo",
                            TipPriority.HIGH, List.of("private-demo", PRIVATE, "public-demo")))));
        });

        var result = service.advise(1L, "What about Private Demo?");

        assertEquals("Strong backend in Private Repository 1 (Private Repository 1)", result.answer());
        assertEquals(List.of("Flyway in Private Repository 1", "Redis", " "), result.strengths());
        var tip = result.tips().getFirst();
        assertEquals("Publish Private Repository 1", tip.title());
        assertEquals("Extract a demo of Private Repository 1", tip.description());
        assertEquals(List.of("Private Repository 1", "public-demo"), tip.relatedRepos());
        assertEquals("Private Repository 1", result.sources().getFirst().repo());
        assertNull(result.sources().getFirst().sourceReference());
        assertEquals(PUBLIC, result.sources().get(1).sourceReference());
        assertNoKnownPrivateIdentifier(result);
    }

    @ParameterizedTest
    @ValueSource(strings = { "private-demo", "Private-Demo", "PRIVATE_DEMO", "private demo", "privatedemo",
            "PrivateDemo", "(private-demo)", "private-demo," })
    void shouldSanitiseRepositoryNameFormats(String variant) {
        evidenceWithPrivate();
        when(ai.analyse(anyString())).thenReturn("{\"answer\":\"Work in " + variant + " is solid\"}");

        String answer = service.advise(1L, QUESTION).answer();

        assertTrue(answer.contains("Private Repository 1"), answer);
        assertFalse(answer.toLowerCase().replaceAll("[\\s_-]", "").contains("privatedemo"), answer);
    }

    @ParameterizedTest
    @ValueSource(strings = { PRIVATE, PRIVATE + "/", PRIVATE + "/blob/main/src/App.java", PRIVATE + "?tab=readme",
            PRIVATE + "#architecture", "HTTPS://GITHUB.COM/SYNTHETIC/PRIVATE-DEMO/tree/main" })
    void shouldSanitisePrivateUrlsIncludingPathsAndCase(String url) {
        evidenceWithPrivate();
        when(ai.analyse(anyString())).thenReturn("{\"answer\":\"See " + url + " now\"}");

        String answer = service.advise(1L, QUESTION).answer();

        assertTrue(answer.startsWith("See Private Repository 1"), answer);
        assertFalse(answer.toLowerCase().contains("github.com"), answer);
    }

    @Test
    void shouldNotSanitiseInsideLongerWordsOrPublicRepositories() {
        evidenceWithPrivate();
        when(ai.analyse(anyString())).thenReturn(
                "{\"answer\":\"private-demonstration and public-demo stay; xprivate-demo too\"}");

        assertEquals("private-demonstration and public-demo stay; xprivate-demo too",
                service.advise(1L, QUESTION).answer());
    }

    @Test
    void shouldKeepAliasesStableAcrossPromptAnswerTipsAndSourcesForSeveralPrivateRepositories() {
        String second = "https://github.com/synthetic/second-private";
        when(retrieval.retrieve(1L, QUESTION)).thenReturn(List.of(
                chunk(1, second, AccessScope.PRIVATE, "second-private uses Kafka"),
                chunk(2, PUBLIC, AccessScope.PUBLIC, "Java"),
                chunk(3, PRIVATE, AccessScope.PRIVATE, "private-demo uses SQL")));
        when(ai.analyse(anyString())).thenAnswer(invocation -> {
            String prompt = invocation.getArgument(0);
            assertTrue(prompt.contains("Repository: Private Repository 1\nVisibility: PRIVATE\nContent:\nPrivate Repository 1 uses Kafka"));
            assertTrue(prompt.contains("Repository: Private Repository 2\nVisibility: PRIVATE\nContent:\nPrivate Repository 2 uses SQL"));
            return "{\"answer\":\"second-private and private-demo\",\"tips\":[{\"priority\":\"LOW\","
                    + "\"relatedRepos\":[\"second-private\",\"private-demo\"]}]}";
        });

        var result = service.advise(1L, QUESTION);

        assertEquals("Private Repository 1 and Private Repository 2", result.answer());
        assertEquals(List.of("Private Repository 1", "Private Repository 2"), result.tips().getFirst().relatedRepos());
        assertEquals(List.of("Private Repository 1", "public-demo", "Private Repository 2"),
                result.sources().stream().map(PortfolioSource::repo).toList());
        assertNoKnownPrivateIdentifier(result);
    }

    @Test
    void shouldDistinguishDemonstratedSkillFromPublicVisibilityInPrompt() {
        evidenceWithPrivate();
        when(ai.analyse(anyString())).thenReturn("{\"answer\":\"OK\"}");

        service.advise(1L, QUESTION);

        var prompt = ArgumentCaptor.forClass(String.class);
        verify(ai).analyse(prompt.capture());
        String text = prompt.getValue();
        assertTrue(text.contains("Visibility: PRIVATE"));
        assertTrue(text.contains("Distinguish technical capability from public"));
        assertTrue(text.contains("A private repository can demonstrate a skill"));
        assertTrue(text.contains("Do not claim that public evidence does not exist"));
        assertTrue(text.contains("opaque aliases"));
    }

    @Test
    void shouldBeginAndClearEvidenceToolAroundEachAnalysisIncludingFailures() {
        evidenceWithPrivate();
        when(ai.analyse(anyString())).thenReturn("{\"answer\":\"OK\"}");
        service.advise(1L, QUESTION);
        var order = inOrder(tool);
        order.verify(tool).begin(1L);
        order.verify(tool).additionalEvidence();
        order.verify(tool).clear();

        when(ai.analyse(anyString())).thenThrow(new IllegalStateException("model unavailable"));
        assertThrows(IllegalStateException.class, () -> service.advise(1L, QUESTION));
        verify(tool, times(2)).begin(1L);
        verify(tool, times(2)).clear();
    }

    @Test
    void shouldPropagateIntegrationFailuresWithoutLeakingPartialResults() {
        when(retrieval.retrieve(1L, QUESTION)).thenThrow(new IllegalStateException("embedding unavailable"));
        assertEquals("embedding unavailable", assertThrows(IllegalStateException.class,
                () -> service.advise(1L, QUESTION)).getMessage());
        verifyNoInteractions(ai, tool);
    }

    @Test
    void shouldIncludeToolEvidenceInSourcesButNeverDuplicateInitialChunks() {
        String extra = "https://github.com/synthetic/tool-only";
        when(retrieval.retrieve(1L, QUESTION)).thenReturn(List.of(chunk(1, PUBLIC, AccessScope.PUBLIC, "Java")));
        when(tool.additionalEvidence()).thenReturn(List.of(
                chunk(1, PUBLIC, AccessScope.PUBLIC, "Java"), chunk(9, extra, AccessScope.PUBLIC, "Flyway")));
        when(ai.analyse(anyString())).thenReturn("{\"answer\":\"ok\"}");

        var sources = service.advise(1L, QUESTION).sources();

        assertEquals(2, sources.size());
    }

    @Test
    void shouldNameRepositoriesFoundOnlyThroughEvidenceTool() {
        String extra = "https://github.com/synthetic/tool-only";
        when(retrieval.retrieve(1L, QUESTION)).thenReturn(List.of(chunk(1, PUBLIC, AccessScope.PUBLIC, "Java")));
        when(tool.additionalEvidence()).thenReturn(List.of(chunk(9, extra, AccessScope.PUBLIC, "Flyway")));
        when(ai.analyse(anyString())).thenReturn("""
                {"answer":"ok","strengths":[],"tips":[{"title":"t","description":"d","priority":"LOW",
                "relatedRepos":["tool-only"]}]}""");

        var result = service.advise(1L, QUESTION);

        assertEquals(List.of(
                new PortfolioSource("public-demo", PUBLIC, 0.9),
                new PortfolioSource("tool-only", extra, 0.9)), result.sources());
        assertEquals(List.of("tool-only"), result.tips().getFirst().relatedRepos());
    }

    private void evidenceWithPrivate() {
        when(retrieval.retrieve(1L, QUESTION)).thenReturn(List.of(
                chunk(1, PRIVATE, AccessScope.PRIVATE, "Synthetic backend"),
                chunk(2, PUBLIC, AccessScope.PUBLIC, "Java")));
    }

    private static void assertNoKnownPrivateIdentifier(AdvisorResponse response) {
        String all = response.answer() + response.strengths() + response.tips() + response.sources();
        String normalised = all.toLowerCase().replaceAll("[\\s_-]", "");
        assertFalse(normalised.contains("privatedemo"), all);
        assertFalse(normalised.contains("secondprivate"), all);
        assertFalse(all.contains("synthetic/private"), all);
        assertFalse(all.contains("synthetic/second"), all);
    }

    private void evidenceAndResponse(String response) {
        when(retrieval.retrieve(1L, QUESTION)).thenReturn(List.of(chunk(1, PUBLIC, AccessScope.PUBLIC, "Java")));
        when(ai.analyse(anyString())).thenReturn(response);
    }

    private RetrievedChunk chunk(long id, String reference, AccessScope scope, String content) {
        return new RetrievedChunk(id, content, reference, scope, 0.9);
    }
}
