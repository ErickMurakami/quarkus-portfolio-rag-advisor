
package dev.erickmurakami.portfolio.application.services;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;

import org.junit.jupiter.api.Test;

import dev.erickmurakami.portfolio.domain.enums.AccessScope;
import dev.erickmurakami.portfolio.domain.enums.DocumentSource;
import dev.erickmurakami.portfolio.domain.models.DocumentChunk;
import dev.erickmurakami.portfolio.infrastructure.github.ReadmeContent;

class DocumentChunkingServiceTest {

        private final DocumentChunkingService service = new DocumentChunkingService();

        private static final Long DEV_ID = 1L;

        @Test
        void shouldSplitMarkdownByHeadings() {
                String markdown = """
                                # Econolyze
                                Personal finance platform.

                                ## Architecture
                                Built using Clean Architecture.

                                ## Security
                                Authentication with JWT.
                                """;

                List<DocumentChunk> chunks = service.chunkReadme(
                                DEV_ID,
                                readme(markdown, AccessScope.PUBLIC));

                assertEquals(3, chunks.size());
                assertTrue(chunks.get(0).getContent().startsWith("# Econolyze"));
                assertTrue(chunks.get(1).getContent().startsWith("## Architecture"));
                assertTrue(chunks.get(2).getContent().startsWith("## Security"));
        }

        @Test
        void shouldSplitLongSectionsWithOverlap() {
                String markdown = "# Architecture\n" + "Java Quarkus ".repeat(250);

                List<DocumentChunk> chunks = service.chunkReadme(
                                DEV_ID,
                                readme(markdown, AccessScope.PUBLIC));

                assertTrue(chunks.size() > 1);

                for (DocumentChunk chunk : chunks) {
                        assertTrue(chunk.getContent().length() <= 2000);
                        assertFalse(chunk.getContent().isBlank());
                }

                String first = chunks.get(0).getContent();
                String second = chunks.get(1).getContent();

                // The second chunk must begin with text
                // already present in the first chunk.
                String overlappingText = second.substring(
                                0,
                                Math.min(50, second.length()));

                assertTrue(
                                first.contains(overlappingText),
                                "Consecutive chunks should share overlapping text");
        }

        @Test
        void shouldPreservePrivateAccessScope() {
                List<DocumentChunk> chunks = service.chunkReadme(
                                DEV_ID,
                                readme("# Internal project\nSynthetic private details.", AccessScope.PRIVATE));

                assertEquals(1, chunks.size());
                assertEquals(
                                AccessScope.PRIVATE,
                                chunks.getFirst().getAccessScope());
                assertEquals(
                                DocumentSource.GITHUB,
                                chunks.getFirst().getSource());
                assertEquals(DEV_ID, chunks.getFirst().getDevId());
                assertNull(chunks.getFirst().getId());
        }

        @Test
        void shouldPreserveSourceReference() {
                List<DocumentChunk> chunks = service.chunkReadme(
                                DEV_ID,
                                readme("# Econolyze\nSynthetic body.", AccessScope.PUBLIC));

                assertEquals(
                                "https://github.com/ErickMurakami/Econolyze",
                                chunks.getFirst().getSourceReference());
        }

        @Test
        void shouldDropSectionsWithoutUsefulContent() {
                String markdown = "# Title only\n\n---\n\n## Real section\nSynthetic body.\n\n## Empty\n";

                List<DocumentChunk> chunks = service.chunkReadme(DEV_ID, readme(markdown, AccessScope.PUBLIC));

                assertEquals(1, chunks.size());
                assertTrue(chunks.getFirst().getContent().startsWith("## Real section"));
                assertTrue(service.chunkReadme(DEV_ID, readme("# Only a heading", AccessScope.PUBLIC)).isEmpty());
        }

        @Test
        void shouldNormalizeWindowsLineEndings() {
                List<DocumentChunk> chunks = service.chunkReadme(DEV_ID,
                                readme("# A\r\nBody A\r\n\r\n## B\r\nBody B\r\n", AccessScope.PUBLIC));

                assertEquals(2, chunks.size());
                assertFalse(chunks.get(0).getContent().contains("\r"));
        }

        @Test
        void shouldNotChunkNullReadme() {
                assertTrue(service.chunkReadme(DEV_ID, null).isEmpty());
        }

        @Test
        void shouldReturnEmptyListForBlankReadme() {
                List<DocumentChunk> chunks = service.chunkReadme(
                                DEV_ID,
                                readme("   ", AccessScope.PUBLIC));

                assertTrue(chunks.isEmpty());
        }

        @Test
        void shouldRejectMissingDeveloperId() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> service.chunkReadme(
                                                null,
                                                readme("# Econolyze", AccessScope.PUBLIC)));
        }

        private ReadmeContent readme(
                        String content,
                        AccessScope scope) {
                return new ReadmeContent(
                                "Econolyze",
                                content,
                                scope,
                                "https://github.com/ErickMurakami/Econolyze");
        }
}
