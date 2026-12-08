
package dev.erickmurakami.portfolio.application.services;

import dev.erickmurakami.portfolio.application.dto.RetrievedChunk;
import dev.erickmurakami.portfolio.domain.enums.AccessScope;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PortfolioEvidenceToolsTest {

    @Mock
    PortfolioRetrievalService retrieval;

    @InjectMocks
    PortfolioEvidenceTools tools;

    @BeforeEach
    void setUp() {
        tools.begin(1L);
    }

    @Test
    void shouldSearchOnlyCurrentDeveloperPublicEvidence() {
        var chunk = new RetrievedChunk(
                10L,
                "Redis atomic operations",
                "https://github.com/example/project",
                AccessScope.PUBLIC,
                0.91);

        when(retrieval.retrievePublic(1L, "Redis"))
                .thenReturn(List.of(chunk));

        String result = tools.searchPortfolioEvidence("Redis");

        assertTrue(result.contains("Redis atomic operations"));
        assertEquals(List.of(chunk), tools.additionalEvidence());

        verify(retrieval).retrievePublic(1L, "Redis");
        verifyNoMoreInteractions(retrieval);
    }

    @Test
    void shouldLimitAdditionalSearches() {
        when(retrieval.retrievePublic(1L, "Redis"))
                .thenReturn(List.of());
        when(retrieval.retrievePublic(1L, "RabbitMQ"))
                .thenReturn(List.of());

        tools.searchPortfolioEvidence("Redis");
        tools.searchPortfolioEvidence("RabbitMQ");

        String third = tools.searchPortfolioEvidence("Kafka");

        assertEquals(
                "Additional evidence search limit reached.",
                third);

        verify(retrieval, times(2))
                .retrievePublic(eq(1L), anyString());
        verifyNoMoreInteractions(retrieval);
    }

    @Test
    void shouldRejectDuplicateQueries() {
        when(retrieval.retrievePublic(1L, "Redis"))
                .thenReturn(List.of());

        tools.searchPortfolioEvidence("Redis");

        String duplicate = tools.searchPortfolioEvidence(" redis ");

        assertEquals(
                "This query has already been executed.",
                duplicate);

        verify(retrieval, times(1))
                .retrievePublic(1L, "Redis");
    }

    @Test
    void shouldClearDeveloperContext() {
        tools.clear();

        String result = tools.searchPortfolioEvidence("Java");

        assertEquals(
                "Evidence search is unavailable.",
                result);

        verifyNoInteractions(retrieval);
    }

    @Test
    void shouldNotLeakExceptionDetailsToModel() {
        when(retrieval.retrievePublic(1L, "Redis"))
                .thenThrow(new IllegalStateException(
                        "Internal database connection details"));

        String result = tools.searchPortfolioEvidence("Redis");

        assertEquals(
                "Additional evidence search failed.",
                result);

        assertFalse(result.contains("database connection"));
    }
}
