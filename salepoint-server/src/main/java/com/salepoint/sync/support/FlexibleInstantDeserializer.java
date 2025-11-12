package com.salepoint.sync.support;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;

import java.io.IOException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * Jackson deserializer that accepts both ISO-8601 instants and legacy
 * "yyyy-MM-dd HH:mm:ss" strings (assumed UTC).
 */
public class FlexibleInstantDeserializer extends JsonDeserializer<Instant> {

    private static final DateTimeFormatter LEGACY = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Override
    public Instant deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        String value = p.getValueAsString();
        if (value == null || value.isBlank()) {
            return null;
        }

        try {
            return Instant.parse(value);
        } catch (DateTimeParseException ignored) {
            try {
                return LocalDateTime.parse(value, LEGACY).toInstant(ZoneOffset.UTC);
            } catch (DateTimeParseException ex) {
                throw ctxt.weirdStringException(value, Instant.class, "Unsupported timestamp format");
            }
        }
    }
}
