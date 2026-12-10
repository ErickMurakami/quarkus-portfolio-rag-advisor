package dev.erickmurakami.portfolio.application.services;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import dev.erickmurakami.portfolio.application.dto.RepositoryInfo;
import dev.erickmurakami.portfolio.domain.enums.AccessScope;
import dev.erickmurakami.portfolio.domain.enums.DocumentSource;
import dev.erickmurakami.portfolio.domain.models.DeveloperProfile;
import dev.erickmurakami.portfolio.domain.models.DocumentChunk;
import dev.erickmurakami.portfolio.infrastructure.github.ReadmeContent;
import dev.erickmurakami.portfolio.infrastructure.repository.DeveloperProfileRepository;
import dev.erickmurakami.portfolio.infrastructure.repository.DocumentChunkRepository;
import dev.langchain4j.data.embedding.Embedding;
import dev.langchain4j.exception.RateLimitException;
import dev.langchain4j.model.embedding.EmbeddingModel;
import dev.langchain4j.model.output.Response;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.WebApplicationException;

/** Unit tests with synthetic data only: no GitHub, Gemini or database access. */
class RepositoryIngestionServiceTest {
    private final RepositoryIngestionService service = new RepositoryIngestionService();
    private final DocumentChunkingService realChunker = new DocumentChunkingService();

    @BeforeEach
    void setUp() {
        service.githubService = mock(GithubService.class);
        service.documentChunkingService = realChunker;
        service.model = mock(EmbeddingModel.class);
        service.repository = mock(DocumentChunkRepository.class);
        service.developerProfileRepository = mock(DeveloperProfileRepository.class);
    }

    @Test
    void shouldChunkEmbedAndReplaceDocumentWith1024DimensionalVectors() {
        var readme = readme("demo", "# Demo\nSynthetic intro.\n\n## Design\nSynthetic design.", AccessScope.PUBLIC);
        when(service.githubService.findPublicReadme("synthetic", "demo")).thenReturn(readme);
        when(service.model.embedAll(anyList())).thenAnswer(inv -> Response.from(
                ((List<?>) inv.getArgument(0)).stream().map(x -> Embedding.from(new float[1024])).toList()));

        assertEquals(2, service.ingestRepository(1L, "synthetic", "demo", false));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<DocumentChunk>> saved = ArgumentCaptor.forClass(List.class);
        verify(service.repository).replaceDocument(eq(1L), eq(readme.sourceReference()), saved.capture());
        assertEquals(2, saved.getValue().size());
        for (DocumentChunk chunk : saved.getValue()) {
            assertEquals(1024, chunk.getEmbedding().length);
            assertEquals(AccessScope.PUBLIC, chunk.getAccessScope());
            assertEquals(DocumentSource.GITHUB, chunk.getSource());
            assertEquals(readme.sourceReference(), chunk.getSourceReference());
        }
    }

    @Test
    void shouldUseAuthenticatedReadmeAndKeepPrivateScopeOnlyWhenPrivateIsRequested() {
        var readme = readme("secret", "# Secret\nSynthetic private body.", AccessScope.PRIVATE);
        when(service.githubService.findAuthenticatedReadme("synthetic", "secret")).thenReturn(readme);
        when(service.model.embedAll(anyList())).thenReturn(Response.from(List.of(Embedding.from(new float[1024]))));

        assertEquals(1, service.ingestRepository(1L, "synthetic", "secret", true));

        verify(service.githubService, never()).findPublicReadme(any(), any());
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<DocumentChunk>> saved = ArgumentCaptor.forClass(List.class);
        verify(service.repository).replaceDocument(eq(1L), eq(readme.sourceReference()), saved.capture());
        assertEquals(AccessScope.PRIVATE, saved.getValue().getFirst().getAccessScope());
    }

    @Test
    void shouldNotEmbedOrReplaceWhenReadmeHasNoUsefulContent() {
        when(service.githubService.findPublicReadme("synthetic", "empty"))
                .thenReturn(readme("empty", "# Only a title", AccessScope.PUBLIC));

        assertEquals(0, service.ingestRepository(1L, "synthetic", "empty", false));

        verifyNoInteractions(service.model, service.repository);
    }

    @Test
    void shouldNotTouchStoredChunksWhenEmbeddingFailsOrCountMismatches() {
        when(service.githubService.findPublicReadme("synthetic", "demo"))
                .thenReturn(readme("demo", "# A\nBody\n\n## B\nBody", AccessScope.PUBLIC));
        when(service.model.embedAll(anyList())).thenReturn(Response.from(List.of(Embedding.from(new float[1024]))));
        assertEquals("Embedding count mismatch", assertThrows(IllegalStateException.class,
                () -> service.ingestRepository(1L, "synthetic", "demo", false)).getMessage());

        when(service.model.embedAll(anyList())).thenThrow(new RateLimitException("quota"));
        assertThrows(RateLimitException.class, () -> service.ingestRepository(1L, "synthetic", "demo", false));

        verifyNoInteractions(service.repository);
    }

    @Test
    void shouldIngestPublicRepositoryThroughPublicReadmeOnly() {
        var readme = readme("demo", "# Demo\nSynthetic body.", AccessScope.PUBLIC);
        when(service.githubService.findPublicReadme("owner", "demo")).thenReturn(readme);
        when(service.model.embedAll(anyList())).thenReturn(Response.from(List.of(Embedding.from(new float[1024]))));

        assertEquals(1, service.ingestPublicRepository(1L, "owner", "demo"));
        verify(service.githubService, never()).findAuthenticatedReadme(any(), any());
    }

    @Test
    void shouldAggregateBatchResultsAndClassifyOutcomes() {
        profile();
        when(service.githubService.findPublicRepositories("synthetic")).thenReturn(List.of(
                info("ok"), info("empty"), info("missing"), info("broken")));
        when(service.githubService.findPublicReadme("synthetic", "ok"))
                .thenReturn(readme("ok", "# Ok\nSynthetic body.", AccessScope.PUBLIC));
        when(service.githubService.findPublicReadme("synthetic", "empty"))
                .thenReturn(readme("empty", "   ", AccessScope.PUBLIC));
        when(service.githubService.findPublicReadme("synthetic", "missing")).thenThrow(new NotFoundException());
        when(service.githubService.findPublicReadme("synthetic", "broken")).thenThrow(new IllegalStateException("x"));
        when(service.model.embedAll(anyList())).thenReturn(Response.from(List.of(Embedding.from(new float[1024]))));

        var result = service.ingestDeveloperRepositories(1L, false);

        assertEquals(4, result.totalRepositories());
        assertEquals(1, result.processedRepositories());
        assertEquals(2, result.skippedRepositories());
        assertEquals(1, result.failedRepositories());
        assertEquals(1, result.totalChunks());
        verify(service.githubService, never()).validateAuthenticatedUser(any());
    }

    @Test
    void shouldValidateOwnerBeforeIngestingPrivateRepositories() {
        profile();
        when(service.githubService.findOwnRepositories()).thenReturn(List.of());

        var result = service.ingestDeveloperRepositories(1L, true);

        var order = inOrder(service.githubService);
        order.verify(service.githubService).validateAuthenticatedUser("synthetic");
        order.verify(service.githubService).findOwnRepositories();
        assertEquals(0, result.totalRepositories());
    }

    @Test
    void shouldNotListPrivateRepositoriesWhenOwnerValidationFails() {
        profile();
        doThrow(new IllegalStateException("token belongs to another user"))
                .when(service.githubService).validateAuthenticatedUser("synthetic");

        assertThrows(IllegalStateException.class, () -> service.ingestDeveloperRepositories(1L, true));

        verify(service.githubService, never()).findOwnRepositories();
    }

    @Test
    void shouldStopBatchOnRateLimitAndNonNotFoundHttpErrors() {
        profile();
        when(service.githubService.findPublicRepositories("synthetic")).thenReturn(List.of(info("a"), info("b")));
        when(service.githubService.findPublicReadme("synthetic", "a"))
                .thenReturn(readme("a", "# A\nBody", AccessScope.PUBLIC));
        when(service.model.embedAll(anyList())).thenThrow(new RateLimitException("slow down"));
        assertThrows(RateLimitException.class, () -> service.ingestDeveloperRepositories(1L, false));
        verify(service.githubService, never()).findPublicReadme("synthetic", "b");

        when(service.githubService.findPublicReadme("synthetic", "a")).thenThrow(new WebApplicationException(403));
        assertEquals(403, assertThrows(WebApplicationException.class,
                () -> service.ingestDeveloperRepositories(1L, false)).getResponse().getStatus());
    }

    @Test
    void shouldRejectUnknownDeveloper() {
        when(service.developerProfileRepository.findByIdOptional(9L)).thenReturn(Optional.empty());
        assertThrows(IllegalArgumentException.class, () -> service.ingestDeveloperRepositories(9L, false));
        verifyNoInteractions(service.githubService);
    }

    private void profile() {
        when(service.developerProfileRepository.findByIdOptional(1L))
                .thenReturn(Optional.of(new DeveloperProfile("Synthetic", "synthetic")));
    }

    private static RepositoryInfo info(String name) {
        return new RepositoryInfo(1L, name, null, "https://github.com/synthetic/" + name, false, List.of(), List.of());
    }

    private static ReadmeContent readme(String name, String content, AccessScope scope) {
        return new ReadmeContent(name, content, scope, "https://github.com/synthetic/" + name);
    }
}
