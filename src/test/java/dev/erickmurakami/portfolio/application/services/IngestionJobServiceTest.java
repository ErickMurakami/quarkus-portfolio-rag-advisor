package dev.erickmurakami.portfolio.application.services;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import dev.erickmurakami.portfolio.domain.enums.IngestionJobStatus;
import dev.erickmurakami.portfolio.domain.models.DeveloperProfile;
import dev.erickmurakami.portfolio.domain.models.IngestionJob;
import dev.erickmurakami.portfolio.infrastructure.repository.DeveloperProfileRepository;
import dev.erickmurakami.portfolio.infrastructure.repository.IngestionJobRepository;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.NotFoundException;

class IngestionJobServiceTest {
    private final IngestionJobService service = new IngestionJobService();
    private IngestionJob job;

    @BeforeEach
    void setUp() {
        service.repository = mock(IngestionJobRepository.class);
        service.devProfileRepository = mock(DeveloperProfileRepository.class);
        job = new IngestionJob(1L, false);
        when(service.repository.findByIdOptional(job.getId())).thenReturn(Optional.of(job));
    }

    @Test
    void shouldCreatePendingJobPreservingPublicOnlyFlag() {
        when(service.devProfileRepository.findByIdOptional(1L)).thenReturn(Optional.of(new DeveloperProfile("S", "s")));
        when(service.repository.count(anyString(), eq(1L), any())).thenReturn(0L);

        var response = service.create(1L, false);

        assertEquals(IngestionJobStatus.PENDING, response.status());
        assertEquals(1L, response.devId());
        verify(service.repository).persist(argThat((IngestionJob j) -> !j.isIncludePrivate()));
    }

    @Test
    void shouldRejectMissingDeveloperAndConcurrentActiveJob() {
        when(service.devProfileRepository.findByIdOptional(2L)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.create(2L, true));
        assertThrows(NotFoundException.class, () -> service.create(null, true));

        when(service.devProfileRepository.findByIdOptional(1L)).thenReturn(Optional.of(new DeveloperProfile("S", "s")));
        when(service.repository.count(anyString(), eq(1L), any())).thenReturn(1L);
        assertEquals(409, assertThrows(ClientErrorException.class, () -> service.create(1L, true))
                .getResponse().getStatus());
        verify(service.repository, never()).persist(any(IngestionJob.class));
    }

    @Test
    void shouldReportNotFoundForUnknownJob() {
        when(service.repository.findByIdOptional(any(UUID.class))).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.findById(UUID.randomUUID()));
    }

    @Test
    void shouldStartRunningOrCompleteImmediatelyWhenThereAreNoRepositories() {
        service.start(job.getId(), 3, "first");
        assertEquals(IngestionJobStatus.RUNNING, job.getStatus());
        assertEquals(3, job.getTotalRepos());
        assertEquals("first", job.getCurrentRepository());
        assertThrows(IllegalStateException.class, () -> service.start(job.getId(), 3, "first"));

        var empty = new IngestionJob(1L, false);
        when(service.repository.findByIdOptional(empty.getId())).thenReturn(Optional.of(empty));
        service.start(empty.getId(), 0, null);
        assertEquals(IngestionJobStatus.COMPLETED, empty.getStatus());
        assertNotNull(empty.getCompletedAt());
    }

    @Test
    void shouldAdvanceCountersAndCompleteAtTheLastRepository() {
        service.start(job.getId(), 3, "a");
        service.advance(job.getId(), "b", 4, false);
        service.advance(job.getId(), "c", 0, true);
        assertEquals(1, job.getProcessedRepos());
        assertEquals(1, job.getSkippedRepos());
        assertEquals(4, job.getTotalChunks());
        assertEquals(IngestionJobStatus.RUNNING, job.getStatus());

        service.advance(job.getId(), null, 2, false);
        assertEquals(IngestionJobStatus.COMPLETED, job.getStatus());
        assertEquals(6, job.getTotalChunks());
        assertNotNull(job.getCompletedAt());
        assertThrows(IllegalStateException.class, () -> service.advance(job.getId(), null, 1, false));
        assertEquals(2, job.getProcessedRepos());
    }

    @Test
    void shouldMoveBetweenRunningAndRateLimitedWithAtLeastOneSecondDelay() {
        assertThrows(IllegalStateException.class, () -> service.rateLimited(job.getId(), 5));
        service.start(job.getId(), 1, "a");

        Instant before = Instant.now();
        service.rateLimited(job.getId(), 0);
        assertEquals(IngestionJobStatus.WAITING_RATE_LIMIT, job.getStatus());
        assertFalse(job.getNextAttemptAt().isBefore(before.plusSeconds(1)));

        assertThrows(IllegalStateException.class, () -> service.advance(job.getId(), null, 1, false));
        service.resume(job.getId());
        assertEquals(IngestionJobStatus.RUNNING, job.getStatus());
        assertNull(job.getNextAttemptAt());
        assertThrows(IllegalStateException.class, () -> service.resume(job.getId()));
    }

    @Test
    void shouldRecordFailureAndSkippedFailedRepositories() {
        service.start(job.getId(), 2, "a");
        service.skipFailed(job.getId(), "b");
        assertEquals(1, job.getFailedRepos());
        assertEquals(IngestionJobStatus.RUNNING, job.getStatus());
        service.skipFailed(job.getId(), null);
        assertEquals(IngestionJobStatus.COMPLETED, job.getStatus());

        service.fail(job.getId(), "boom");
        assertEquals(IngestionJobStatus.FAILED, job.getStatus());
        assertEquals("boom", job.getErrorMessage());
        assertNull(job.getNextAttemptAt());
        assertNotNull(job.getCompletedAt());
    }
}
