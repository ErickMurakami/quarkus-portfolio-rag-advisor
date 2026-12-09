package dev.erickmurakami.portfolio.interfaces.rest;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import io.quarkus.qute.Template;
import io.quarkus.qute.TemplateData;
import io.smallrye.common.annotation.Blocking;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

/** Serves the meetup slide deck. The retrieval slide renders a captured, public-only result set. */
@Path("/slides")
@ApplicationScoped
public class SlidesResource {
    private static final String CAPTURE = "/slides/captured-retrieval.json";
    private static final String MULTITENANCY = "Quarkus multitenancy";
    private static final String DOCKER = "Qual é a experiência com Docker e deploy?";

    public record Hit(String repo, String sourceReference, double similarity, String excerpt) {}

    public record Capture(String capturedAt, Map<String, Map<String, List<Hit>>> queries) {}

    @TemplateData
    public record Bar(String label, int width, int tone, String repo) {}

    @TemplateData
    public record Legend(String repo, int tone) {}

    @Inject
    Template slides;

    @Inject
    ObjectMapper mapper;

    @ConfigProperty(name = "slides.demo-developer-id", defaultValue = "1")
    long demoDeveloperId;

    private Capture capture;

    @PostConstruct
    void load() {
        try (InputStream in = SlidesResource.class.getResourceAsStream(CAPTURE)) {
            if (in == null) {
                throw new IllegalStateException("Missing " + CAPTURE);
            }
            capture = mapper.readValue(in, Capture.class);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    @GET
    @Blocking
    @Produces(MediaType.TEXT_HTML)
    public String deck() {
        Map<String, Integer> tones = new LinkedHashMap<>();
        List<Hit> focused = hits(MULTITENANCY, "FOCUSED");
        List<Hit> overview = hits(MULTITENANCY, "OVERVIEW");
        for (Hit hit : overview) {
            tones.putIfAbsent(hit.repo(), tones.size());
        }
        for (Hit hit : focused) {
            tones.putIfAbsent(hit.repo(), tones.size());
        }
        List<Legend> legend = tones.entrySet().stream().map(e -> new Legend(e.getKey(), e.getValue())).toList();
        List<Hit> dockerFocused = hits(DOCKER, "FOCUSED");
        return slides
                .data("capturedAt", capture.capturedAt())
                .data("demoUrl", "/?developerId=" + demoDeveloperId + "&from=slides")
                .data("focused", bars(focused, tones))
                .data("overview", bars(overview, tones))
                .data("focusedRepos", focused.stream().map(Hit::repo).distinct().count())
                .data("overviewRepos", overview.stream().map(Hit::repo).distinct().count())
                .data("legend", legend)
                .data("dockerFocusedCount", dockerFocused.size())
                .data("dockerFocusedMax", format(dockerFocused.getFirst().similarity()))
                .data("dockerFocusedMin", format(dockerFocused.getLast().similarity()))
                .data("dockerOverviewCount", hits(DOCKER, "OVERVIEW").size())
                .render();
    }

    private List<Hit> hits(String query, String mode) {
        return capture.queries().get(query).get(mode);
    }

    private List<Bar> bars(List<Hit> hits, Map<String, Integer> tones) {
        List<Bar> bars = new ArrayList<>();
        for (Hit hit : hits) {
            int width = (int) Math.round(35 + (hit.similarity() - 0.6) / 0.15 * 60);
            bars.add(new Bar(format(hit.similarity()), Math.max(20, Math.min(100, width)), tones.get(hit.repo()), hit.repo()));
        }
        return bars;
    }

    private static String format(double similarity) {
        return String.format(Locale.forLanguageTag("pt-BR"), "%.3f", Math.round(similarity * 1000) / 1000.0);
    }
}
