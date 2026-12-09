package dev.erickmurakami.portfolio.interfaces.rest;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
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

    private static String read(String path) throws IOException {
        return Files.readString(Path.of(path));
    }
}
