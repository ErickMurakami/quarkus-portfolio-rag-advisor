package dev.erickmurakami.portfolio.application.services;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import dev.erickmurakami.portfolio.domain.enums.IngestionJobStatus;
import dev.erickmurakami.portfolio.domain.models.DeveloperProfile;
import dev.erickmurakami.portfolio.domain.models.IngestionJob;
import dev.erickmurakami.portfolio.infrastructure.repository.DeveloperProfileRepository;
import dev.langchain4j.exception.RateLimitException;
import jakarta.ws.rs.WebApplicationException;

class IngestionJobSchedulerTest {
    private final IngestionJobScheduler scheduler = new IngestionJobScheduler();
    private IngestionJob job;

    @BeforeEach
    void setUp() {
        scheduler.jobs = mock(IngestionJobService.class);
        scheduler.dev = mock(DeveloperProfileRepository.class);
        scheduler.github = mock(GithubService.class);
        scheduler.ingestion = mock(RepositoryIngestionService.class);
        job = new IngestionJob(1L, true);
        job.setStatus(IngestionJobStatus.RUNNING);
        job.setCurrentRepository("a");
        when(scheduler.dev.findByIdOptional(1L)).thenReturn(Optional.of(new DeveloperProfile("S", "synthetic")));
        when(scheduler.github.findRepoNames("synthetic", true)).thenReturn(List.of("a", "b"));
    }

    @Test
    void shouldAdvanceToNextRepositoryAndMarkEmptyReadmeAsSkipped() {
        when(scheduler.ingestion.ingestRepository(1L, "synthetic", "a", true)).thenReturn(3, 0);
        scheduler.process(job);
        verify(scheduler.jobs).advance(job.getId(), "b", 3, false);

        job.setCurrentRepository("b");
        scheduler.process(job);
        verify(scheduler.jobs).advance(job.getId(), null, 0, true);
        verify(scheduler.jobs, never()).fail(any(), any());
    }

    @Test
    void shouldStartPendingJobWithoutIngesting() {
        job.setStatus(IngestionJobStatus.PENDING);
        scheduler.process(job);
        verify(scheduler.jobs).start(job.getId(), 2, "a");
        verifyNoInteractions(scheduler.ingestion);
    }

    @Test
    void shouldResumeWaitingJobBeforeIngesting() {
        job.setStatus(IngestionJobStatus.WAITING_RATE_LIMIT);
        when(scheduler.ingestion.ingestRepository(1L, "synthetic", "a", true)).thenReturn(1);
        scheduler.process(job);
        var order = inOrder(scheduler.jobs);
        order.verify(scheduler.jobs).resume(job.getId());
        order.verify(scheduler.jobs).advance(job.getId(), "b", 1, false);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', nullValues = "NULL", value = {
            "Please retry in 12.3s|17", "Quota exceeded PerDay limit|86400",
            "Quota exceeded per day|86400", "Too many requests|70", "NULL|70" })
    void shouldKeepJobRecoverableOnRateLimitWithParsedDelay(String message, long expected) {
        when(scheduler.ingestion.ingestRepository(1L, "synthetic", "a", true)).thenThrow(new RateLimitException(message));
        scheduler.process(job);
        verify(scheduler.jobs).rateLimited(job.getId(), expected);
        verify(scheduler.jobs, never()).fail(any(), any());
        verify(scheduler.jobs, never()).advance(any(), any(), anyInt(), anyBoolean());
    }

    @Test
    void shouldSkipMissingReadmeButFailOnOtherHttpErrors() {
        when(scheduler.ingestion.ingestRepository(1L, "synthetic", "a", true))
                .thenThrow(new WebApplicationException(404));
        scheduler.process(job);
        verify(scheduler.jobs).advance(job.getId(), "b", 0, true);

        doThrow(new WebApplicationException("denied", 403))
                .when(scheduler.ingestion).ingestRepository(1L, "synthetic", "a", true);
        scheduler.process(job);
        verify(scheduler.jobs).fail(eq(job.getId()), anyString());
    }

    @Test
    void shouldFailJobWhenCursorRepositoryDisappearedOrDeveloperIsMissing() {
        job.setCurrentRepository("gone");
        scheduler.process(job);
        verify(scheduler.jobs).fail(eq(job.getId()), contains("cursor not found"));
        verifyNoInteractions(scheduler.ingestion);

        when(scheduler.dev.findByIdOptional(1L)).thenReturn(Optional.empty());
        scheduler.process(job);
        verify(scheduler.jobs, times(2)).fail(eq(job.getId()), any());
    }

    @Test
    void shouldPickOnlyRunnableJobsOnSchedule() {
        when(scheduler.jobs.findRunnable()).thenReturn(Optional.empty());
        scheduler.execute();
        verifyNoInteractions(scheduler.ingestion, scheduler.github);
    }
}
