package dev.erickmurakami.portfolio.interfaces.rest;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;

@QuarkusTest
@TestProfile(PortfolioPageTestProfile.class)
class SlidesResourceTest {
    private static final Pattern CODE = Pattern.compile("<code class=\"language-(?:sql|java)\">(.*?)</code>", Pattern.DOTALL);

    @Test
    void shouldRenderDeckWithCapturedRetrievalAndSpeakerNotes() {
        String html = given().when().get("/slides").then().statusCode(200).contentType("text/html")
                .body(containsString("Vector <em>Search</em> com Quarkus"),
                        containsString("class=\"row tone-0\""),
                        containsString("0,743"),
                        containsString("class=\"notes\""),
                        containsString("/deck/vendor/reveal.js"))
                .extract().asString();
        assertTrue(html.split("<section", -1).length - 1 >= 14);
    }

    @Test
    void shouldLinkDemoSlideToTheAppAndBackToTheSlides() {
        given().when().get("/slides").then().statusCode(200)
                .body(containsString("href=\"/?developerId=1&amp;from=slides\""));
        given().when().get("/").then().statusCode(200)
                .body(containsString("id=\"back-to-slides\""), containsString("href=\"/slides#/12\""));
    }

    @Test
    void shouldServeDeckAssetsLocallyForOfflineUse() {
        for (String asset : new String[] { "deck.css", "deck.js", "vendor/reveal.js", "vendor/reveal.css",
                "vendor/notes.js", "vendor/highlight.js" }) {
            given().when().get("/deck/" + asset).then().statusCode(200);
        }
    }

    @Test
    void shouldShowOnlyCodeLinesThatExistInTheRealSources() throws IOException {
        String sources = read("src/main/java/dev/erickmurakami/portfolio/infrastructure/repository/DocumentChunkRepository.java")
                + read("src/main/resources/db/migration/V2__document_embeddings.sql")
                + read("src/main/java/dev/erickmurakami/portfolio/application/services/PortfolioRetrievalService.java")
                + read("src/main/java/dev/erickmurakami/portfolio/application/services/RepositoryIngestionService.java");
        String html = given().when().get("/slides").then().statusCode(200).extract().asString();
        Matcher matcher = CODE.matcher(html);
        int snippets = 0;
        while (matcher.find()) {
            snippets++;
            String code = matcher.group(1).replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
            for (String line : code.split("\n")) {
                String trimmed = line.strip();
                if (!trimmed.isEmpty()) {
                    assertTrue(sources.contains(trimmed), "Slide code line not found in sources: " + trimmed);
                }
            }
        }
        assertTrue(snippets >= 2);
    }

    @Test
    void shouldKeepDemoBackLinkPointedAtTheActualDemoSlideAndNotesOnEverySlide() {
        String html = given().when().get("/slides").then().statusCode(200).extract().asString();
        String[] sections = html.split("<section", -1);
        // Reveal indexes are zero-based: "#/12" is the 13th section, which must hold the demo link.
        assertTrue(sections[13].contains("from=slides"), "Slide #/12 is not the demo slide");
        // Only a code continuation slide may share the previous slide's notes.
        for (int i = 1; i < sections.length; i++) {
            if (!sections[i].contains("class=\"notes\"")) {
                assertTrue(sections[i].startsWith(" class=\"code"), "Slide #/" + (i - 1) + " has no speaker notes");
            }
        }
    }

    @Test
    void shouldNotDependOnExternalHostsAndShouldNotRevealPrivateRepositories() {
        String html = given().when().get("/slides").then().statusCode(200).extract().asString();
        assertFalse(Pattern.compile("(?:src|href)=\"https?://(?!github\\.com/ErickMurakami)").matcher(html).find(),
                "Deck must work offline");
        assertFalse(html.contains("Private Repository"));
        assertFalse(html.toLowerCase().contains("access_scope = 'private'"));
    }

    @Test
    void shouldCiteTheSameSimilarityThresholdAsTheRepositoryAndOnlyShowCapturedHitsAboveIt() throws IOException {
        String repository = read("src/main/java/dev/erickmurakami/portfolio/infrastructure/repository/DocumentChunkRepository.java");
        Matcher sql = Pattern.compile("similarity >= (\\d\\.\\d+)").matcher(repository);
        assertTrue(sql.find());
        String threshold = sql.group(1);
        assertEquals(2, repository.split("similarity >= " + Pattern.quote(threshold), -1).length - 1,
                "FOCUSED and OVERVIEW must share the same threshold");
        String pt = threshold.replace('.', ',');

        String html = given().when().get("/slides").then().statusCode(200).extract().asString();
        assertTrue(html.contains("≥ " + pt), "Deck must cite the real threshold " + pt);
        assertFalse(html.contains("Sem limiar mínimo") || html.contains("só no modo OVERVIEW"));
        Matcher cited = Pattern.compile("≥ (\\d,\\d+)").matcher(html);
        while (cited.find()) {
            assertEquals(pt, cited.group(1));
        }

        double min = Double.parseDouble(threshold);
        Matcher similarity = Pattern.compile("\"similarity\"\\s*:\\s*([0-9.]+)")
                .matcher(read("src/main/resources/slides/captured-retrieval.json"));
        int hits = 0;
        while (similarity.find()) {
            hits++;
            assertTrue(Double.parseDouble(similarity.group(1)) >= min, "Captured hit below threshold: " + similarity.group(1));
        }
        assertTrue(hits > 0);
    }

    private static String read(String path) throws IOException {
        return Files.readString(Path.of(path));
    }
}
