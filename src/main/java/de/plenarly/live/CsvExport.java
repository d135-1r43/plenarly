package de.plenarly.live;

import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import de.plenarly.deck.Slide;

/**
 * One row per answer, then one per question. People are numbered from 1 within the session; their ids stay here. With invited
 * people only, person and time are missing and the order says nothing, because together they could give somebody away.
 */
final class CsvExport {

    private CsvExport() {
    }

    static String write(LiveSession s, List<Answer> answers, List<SessionStore.Asked> questions, boolean german) {
        // Excel expects semicolons where the comma is the decimal separator
        String separator = german ? ";" : ",";
        StringBuilder csv = new StringBuilder("\uFEFF");
        row(csv, separator, german
                ? List.of("Folie", "Frage", "Art", "Person", "Antwort", "Wert", "Ausgeblendet", "Zeit (UTC)")
                : List.of("Slide", "Question", "Type", "Person", "Answer", "Value", "Hidden", "Time (UTC)"));
        boolean secret = s.invited != null;
        Map<String, Integer> people = new HashMap<>();
        if (secret) {
            answers = answers.stream().sorted(Comparator.comparing((Answer a) -> a.item, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(a -> a.idea, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(a -> a.amount, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(a -> a.text, Comparator.nullsLast(Comparator.naturalOrder()))).toList();
        }
        Map<Long, String> ideas = answers.stream().filter(a -> a.text != null).collect(Collectors.toMap(a -> a.id, a -> a.text));
        Map<String, List<Answer>> bySlide = answers.stream().collect(Collectors.groupingBy(a -> a.slideId));
        for (int i = 0; i < s.slides.size(); i++) {
            Slide slide = s.slides.get(i);
            for (Answer a : bySlide.getOrDefault(slide.id(), List.of())) {
                row(csv, separator, List.of(i + 1, slide.title(), type(slide.kind(), german), secret ? "" : person(people, a.participant),
                        answer(slide, a, ideas, german), a.amount == null ? "" : a.amount, yes(a.hidden, german),
                        secret ? "" : a.createdAt.truncatedTo(ChronoUnit.SECONDS)));
            }
        }
        for (SessionStore.Asked q : questions) {
            row(csv, separator, List.of("", "", german ? "Publikumsfrage" : "Audience question", secret ? "" : person(people, q.question().participant),
                    q.question().text, q.voters().size(), yes(q.question().state == Question.State.HIDDEN, german),
                    secret ? "" : q.question().createdAt.truncatedTo(ChronoUnit.SECONDS)));
        }
        return csv.toString();
    }

    private static String answer(Slide slide, Answer a, Map<Long, String> ideas, boolean german) {
        if (a.idea != null) {
            return ideas.get(a.idea);
        }
        if (a.item != null) {
            return slide.choices().get(a.item);
        }
        return a.text != null ? a.text : german ? "Enthaltung" : "Abstention";
    }

    private static int person(Map<String, Integer> people, String participant) {
        return people.computeIfAbsent(participant, p -> people.size() + 1);
    }

    private static String yes(boolean on, boolean german) {
        return on ? german ? "ja" : "yes" : "";
    }

    private static String type(Slide.Kind kind, boolean german) {
        return switch (kind) {
            case CONTENT -> german ? "Inhalt" : "Content";
            case CHOICE -> german ? "Umfrage" : "Poll";
            case WORDS -> german ? "Wortwolke" : "Word cloud";
            case OPEN -> german ? "Offene Frage" : "Open question";
            case SCALE -> german ? "Bewertung" : "Rating";
            case ELECTION -> german ? "Wahl" : "Election";
            case IDEAS -> german ? "Ideensammlung" : "Ideas";
        };
    }

    private static void row(StringBuilder csv, String separator, List<?> cells) {
        csv.append(cells.stream().map(CsvExport::cell).collect(Collectors.joining(separator))).append("\r\n");
    }

    private static String cell(Object value) {
        String text = String.valueOf(value);
        // The audience wrote this, and spreadsheets would run a text like =HYPERLINK(...) as a formula
        if (value instanceof String && !text.isEmpty() && "=+-@\t\r".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
