package dev.erickmurakami.portfolio.interfaces.rest;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import dev.erickmurakami.portfolio.application.dto.AdvisorRequest;
import dev.erickmurakami.portfolio.application.dto.RetrievedChunk;
import dev.erickmurakami.portfolio.application.services.PortfolioAdvisorService;
import dev.erickmurakami.portfolio.application.services.PortfolioRetrievalService;
import dev.erickmurakami.portfolio.domain.enums.AccessScope;
import dev.erickmurakami.portfolio.domain.enums.RetrievalMode;
import jakarta.ws.rs.ForbiddenException;

class RetrievalAndAdvisorResourceTest {
    private final PortfolioRetrievalResource retrieval = new PortfolioRetrievalResource();
    private final PortfolioAdvisorResource advisor = new PortfolioAdvisorResource();

    @BeforeEach
    void setUp() {
        retrieval.service = mock(PortfolioRetrievalService.class);
        advisor.service = mock(PortfolioAdvisorService.class);
    }

    @ParameterizedTest
    @EnumSource(RetrievalMode.class)
    void shouldExposeOnlyPublicRetrievalAndMapRepositoryName(RetrievalMode mode) {
        var chunk = new RetrievedChunk(1L, "Synthetic evidence", "https://github.com/synthetic/public-demo",
                AccessScope.PUBLIC, 0.7);
        when(retrieval.service.retrievePublic(5L, "Java?", mode)).thenReturn(List.of(chunk));

        var results = retrieval.retrieve(5L, new AdvisorRequest("Java?"), mode);

        assertEquals(1, results.size());
        assertEquals("public-demo", results.getFirst().repo());
        assertEquals("Synthetic evidence", results.getFirst().content());
        assertEquals(0.7, results.getFirst().similarity());
        assertEquals(chunk.sourceReference(), results.getFirst().sourceReference());
        verify(retrieval.service).retrievePublic(5L, "Java?", mode);
        verifyNoMoreInteractions(retrieval.service);
    }

    @Test
    void shouldReturnEmptyListWhenNoPublicEvidenceReachesTheThreshold() {
        when(retrieval.service.retrievePublic(5L, "Java?", RetrievalMode.FOCUSED)).thenReturn(List.of());
        assertTrue(retrieval.retrieve(5L, new AdvisorRequest("Java?"), RetrievalMode.FOCUSED).isEmpty());
    }

    @Test
    void shouldRestrictAdvisorToLocalDevelopmentBeforeAnyAnalysis() {
        assertThrows(ForbiddenException.class, () -> advisor.advise(1L, new AdvisorRequest("How can I improve?")));
        verifyNoInteractions(advisor.service);
    }
}
