package de.plenarly.deck;

import jakarta.ws.rs.core.HttpHeaders;

/** The few words the server itself writes into titles, in the language the browser asks for. */
public enum Wording {
    EN("Untitled presentation", " (copy)"),
    DE("Unbenannte Präsentation", " (Kopie)");

    final String untitled;
    final String copy;

    Wording(String untitled, String copy) {
        this.untitled = untitled;
        this.copy = copy;
    }

    public static Wording of(HttpHeaders headers) {
        for (var locale : headers.getAcceptableLanguages()) {
            switch (locale.getLanguage()) {
                case "de" -> {
                    return DE;
                }
                case "en" -> {
                    return EN;
                }
                default -> {
                }
            }
        }
        return EN;
    }
}
