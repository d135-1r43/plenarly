package de.plenarly.deck;

import java.util.List;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * One slide. {@code id} stays the same while the slide is edited and moved; answers refer to it. {@code options} are the
 * choices of a poll or the statements of a rating. Half-written slides are valid, because the editor saves while people
 * type; {@link #complete()} says whether the slide can be presented.
 */
public record Slide(
        @NotNull @Pattern(regexp = "[A-Za-z0-9-]{1,36}") String id,
        @NotNull Kind kind,
        @NotNull @Size(max = 160) String title,
        @Size(max = 1000) String text,
        @Pattern(regexp = "[0-9a-f-]{36}") String image,
        @NotNull @Size(max = 8) List<@NotNull @Size(max = 100) String> options,
        boolean multiple,
        boolean hideResults,
        @Size(max = 40) String low,
        @Size(max = 40) String high,
        Chart chart) {

    public enum Kind {
        CONTENT, CHOICE, WORDS, OPEN, SCALE
    }

    /** How the result of a poll is drawn. */
    public enum Chart {
        BARS, FAN
    }

    /** Slides written before there was a choice show bars. */
    public Slide {
        chart = chart == null ? Chart.BARS : chart;
    }

    /** Ratings go from 1 to this. */
    public static final int STEPS = 5;

    public boolean complete() {
        long filled = options.stream().filter(o -> !o.isBlank()).count();
        return switch (kind) {
            case CONTENT -> !title.isBlank() || text != null && !text.isBlank() || image != null;
            case CHOICE -> !title.isBlank() && filled >= 2;
            case SCALE -> !title.isBlank() && filled >= 1;
            case WORDS, OPEN -> !title.isBlank();
        };
    }

    /** What gets presented: without empty options and stray spaces. */
    public Slide tidy() {
        return new Slide(id, kind, title.strip(), strip(text), image,
                options.stream().map(String::strip).filter(o -> !o.isEmpty()).toList(), multiple, hideResults, strip(low), strip(high), chart);
    }

    private static String strip(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }
}
