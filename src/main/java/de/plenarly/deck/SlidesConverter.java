package de.plenarly.deck;

import java.util.List;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Slides are always read and written together, so they live in one JSON column. */
@Converter
public class SlidesConverter implements AttributeConverter<List<Slide>, String> {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final TypeReference<List<Slide>> TYPE = new TypeReference<>() {
    };

    @Override
    public String convertToDatabaseColumn(List<Slide> slides) {
        return MAPPER.writeValueAsString(slides == null ? List.of() : slides);
    }

    @Override
    public List<Slide> convertToEntityAttribute(String json) {
        return json == null ? List.of() : MAPPER.readValue(json, TYPE);
    }
}
